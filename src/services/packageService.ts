import {
  Package,
  PackageDocument,
  ShipmentMethod,
  ShipmentStatus,
} from "../models/Package";

import { User } from "../models/User";

import { generateTrackingNumber } from "../utils/generateTrackingNumber";

import {
  NotFoundError,
  ForbiddenError,
  ValidationError,
  validateNonEmpty,
  sanitizeObject,
} from "../utils/validators";

const AIR_DELIVERY_DAYS = 5;
const SEA_DELIVERY_DAYS = 21;

// =====================================================
// DELIVERY DATE HELPERS
// =====================================================

function calculateEstimatedDelivery(
  method: ShipmentMethod,
  startDate: Date = new Date(),
): Date {
  const deliveryDate = new Date(startDate);

  const deliveryDays = method === "AIR" ? AIR_DELIVERY_DAYS : SEA_DELIVERY_DAYS;

  deliveryDate.setUTCDate(deliveryDate.getUTCDate() + deliveryDays);

  return deliveryDate;
}

function validateEstimatedDelivery(
  value: Date | string | null | undefined,
): Date | undefined {
  if (value === undefined || value === null || String(value).trim() === "") {
    return undefined;
  }

  let date: Date;

  if (value instanceof Date) {
    date = new Date(value.getTime());
  } else {
    const dateString = String(value).trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      const [year, month, day] = dateString.split("-").map(Number);

      date = new Date(Date.UTC(year, month - 1, day, 12));

      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
      ) {
        throw new ValidationError("Invalid estimated delivery date");
      }
    } else {
      date = new Date(dateString);
    }
  }

  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) {
    throw new ValidationError("Invalid estimated delivery date");
  }

  return date;
}

function hasValidEstimatedDelivery(
  value: Date | string | undefined | null,
): boolean {
  if (!value) return false;

  const date = new Date(value);

  return !Number.isNaN(date.getTime()) && date.getTime() > 0;
}

// =====================================================
// INPUT TYPES
// =====================================================

export interface CreatePackageInput {
  customerId?: string;

  senderName: string;
  senderEmail: string;
  senderPhone: string;

  receiverName: string;
  receiverEmail: string;
  receiverPhone: string;

  origin: string;
  destination: string;

  method: ShipmentMethod;

  description?: string;
  weight: number;

  dimensions: {
    length: number;
    width: number;
    height: number;
    unit: string;
  };

  specialInstructions?: string;

  estimatedCost?: number;
  estimatedDelivery?: Date | string;
}

export interface UpdatePackageInput {
  senderName?: string;
  senderEmail?: string;
  senderPhone?: string;

  receiverName?: string;
  receiverEmail?: string;
  receiverPhone?: string;

  origin?: string;
  destination?: string;

  method?: ShipmentMethod;

  description?: string;
  weight?: number;

  dimensions?: {
    length: number;
    width: number;
    height: number;
    unit: string;
  };

  specialInstructions?: string;

  estimatedCost?: number;
  estimatedDelivery?: Date | string;
}

export interface StatusUpdateInput {
  status: ShipmentStatus;
  location: string;
  description: string;
}

export interface PackageListOptions {
  page?: number;
  limit?: number;
  status?: ShipmentStatus;
  method?: ShipmentMethod;
  search?: string;
}

export interface StopPackageRouteInput {
  location: string;
  latitude: number;
  longitude: number;
  progress: number;
}

// =====================================================
// ROUTE HELPERS
// =====================================================

function getSavedProgress(pkg: PackageDocument): number {
  return Math.min(1, Math.max(0, pkg.routeProgress ?? 0));
}

function getEstimatedDeliveryTime(pkg: PackageDocument): number {
  if (!pkg.estimatedDelivery) return 0;

  const timestamp = new Date(pkg.estimatedDelivery).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

function calculateCurrentRouteProgress(pkg: PackageDocument): number {
  const savedProgress = getSavedProgress(pkg);

  if (pkg.routeStatus !== "MOVING" || !pkg.routeStartedAt) {
    return savedProgress;
  }

  const startedAt = new Date(pkg.routeStartedAt).getTime();

  if (!Number.isFinite(startedAt)) return savedProgress;

  // Prefer the estimated-delivery schedule. This also protects older
  // records that still contain the previous 15-minute demo duration.
  const estimatedDeliveryTime = getEstimatedDeliveryTime(pkg);
  const remainingProgress = 1 - savedProgress;
  const durationFromEstimatedDelivery =
    estimatedDeliveryTime > startedAt && remainingProgress > 0
      ? (estimatedDeliveryTime - startedAt) / remainingProgress
      : 0;

  const storedDuration = Number(pkg.routeDurationMs ?? 0);
  const duration =
    durationFromEstimatedDelivery > 0
      ? durationFromEstimatedDelivery
      : storedDuration;

  if (durationFromEstimatedDelivery > 0) {
    // Keep the value returned to the frontend aligned with the ETA too.
    pkg.routeDurationMs = durationFromEstimatedDelivery;
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    return savedProgress;
  }

  const elapsed = Math.max(0, Date.now() - startedAt);

  return Math.min(1, savedProgress + elapsed / duration);
}

function markPackageArrived(
  pkg: PackageDocument,
  description = "Shipment has arrived at its destination",
): void {
  const now = new Date();

  pkg.status = "Arrived";
  pkg.routeProgress = 1;
  pkg.routeStatus = "STOPPED";
  pkg.routeStartedAt = undefined;
  pkg.routeUpdatedAt = now;

  pkg.stopLocation = undefined;
  pkg.stopLatitude = undefined;
  pkg.stopLongitude = undefined;

  pkg.events.push({
    date: now,
    location: pkg.destination,
    description,
    status: "Arrived",
  });
}

/**
 * Starts or resumes movement so the route reaches 100% at the
 * package's estimated delivery date.
 */
function startRouteUsingEstimatedDelivery(pkg: PackageDocument): boolean {
  const now = new Date();
  const estimatedDeliveryTime = getEstimatedDeliveryTime(pkg);
  const savedProgress = getSavedProgress(pkg);

  if (
    !estimatedDeliveryTime ||
    estimatedDeliveryTime <= now.getTime() ||
    savedProgress >= 1
  ) {
    markPackageArrived(
      pkg,
      "Shipment reached its destination at the estimated delivery date",
    );
    return false;
  }

  const remainingTime = estimatedDeliveryTime - now.getTime();
  const remainingProgress = 1 - savedProgress;

  pkg.routeProgress = savedProgress;
  pkg.routeDurationMs = remainingTime / remainingProgress;
  pkg.routeStatus = "MOVING";
  pkg.routeStartedAt = now;
  pkg.routeUpdatedAt = now;

  return true;
}

function stopRouteAtCurrentProgress(pkg: PackageDocument): void {
  pkg.routeProgress = calculateCurrentRouteProgress(pkg);
  pkg.routeStatus = "STOPPED";
  pkg.routeStartedAt = undefined;
  pkg.routeUpdatedAt = new Date();
}

/**
 * Persist Arrived when a moving route has reached its estimated delivery date.
 * This is checked whenever the package is retrieved from the service.
 */
function completeRouteIfDue(pkg: PackageDocument): boolean {
  if (pkg.status !== "In Transit" || pkg.routeStatus !== "MOVING") {
    return false;
  }

  if (calculateCurrentRouteProgress(pkg) < 1) {
    return false;
  }

  markPackageArrived(pkg);
  return true;
}

// =====================================================
// GENERATE UNIQUE TRACKING NUMBER
// =====================================================

async function uniqueTrackingNumber(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const candidate = generateTrackingNumber();

    const exists = await Package.findOne({
      trackingNumber: candidate,
    });

    if (!exists) {
      return candidate;
    }
  }

  throw new Error("Unable to generate a unique tracking number");
}

// =====================================================
// CREATE PACKAGE
// =====================================================

export async function createPackage(
  input: CreatePackageInput,
  ownerId: string,
  ownerRole: string,
): Promise<PackageDocument> {
  const clean = sanitizeObject<CreatePackageInput>(input);

  if (!["ADMIN", "CUSTOMER"].includes(ownerRole)) {
    throw new ForbiddenError("You are not allowed to create packages");
  }

  validateNonEmpty(clean.senderName, "Sender name");
  validateNonEmpty(clean.senderEmail, "Sender email");
  validateNonEmpty(clean.senderPhone, "Sender phone");

  validateNonEmpty(clean.receiverName, "Receiver name");
  validateNonEmpty(clean.receiverEmail, "Receiver email");
  validateNonEmpty(clean.receiverPhone, "Receiver phone");

  validateNonEmpty(clean.origin, "Origin");
  validateNonEmpty(clean.destination, "Destination");
  validateNonEmpty(clean.method, "Shipment method");

  if (!["AIR", "SEA"].includes(clean.method)) {
    throw new ValidationError("Invalid shipment method");
  }

  if (!Number.isFinite(clean.weight) || clean.weight <= 0) {
    throw new ValidationError("Weight must be greater than zero");
  }

  if (
    !clean.dimensions ||
    !Number.isFinite(clean.dimensions.length) ||
    !Number.isFinite(clean.dimensions.width) ||
    !Number.isFinite(clean.dimensions.height) ||
    clean.dimensions.length <= 0 ||
    clean.dimensions.width <= 0 ||
    clean.dimensions.height <= 0
  ) {
    throw new ValidationError("Invalid package dimensions");
  }

  if (ownerRole === "ADMIN") {
    if (
      clean.estimatedCost !== undefined &&
      (!Number.isFinite(clean.estimatedCost) || clean.estimatedCost < 0)
    ) {
      throw new ValidationError("Invalid shipping cost");
    }
  }

  // Use a custom date when the administrator supplies one.
  // Otherwise, calculate the date automatically.
  const requestedDelivery =
    ownerRole === "ADMIN"
      ? validateEstimatedDelivery(clean.estimatedDelivery)
      : undefined;

  const estimatedDelivery =
    requestedDelivery ?? calculateEstimatedDelivery(clean.method);

  const senderEmail = clean.senderEmail.trim().toLowerCase();

  let customerId = ownerId;

  // ADMIN: assign the package to a registered customer.
  if (ownerRole === "ADMIN") {
    let customer = null;

    if (clean.customerId) {
      customer = await User.findOne({
        _id: clean.customerId,
        role: "CUSTOMER",
      }).select("_id");
    } else {
      customer = await User.findOne({
        email: senderEmail,
        role: "CUSTOMER",
      }).select("_id");
    }

    if (!customer) {
      throw new ValidationError(
        "The selected customer account was not found. Select a registered customer.",
      );
    }

    customerId = customer._id.toString();
  }

  // CUSTOMER: always assign to the logged-in customer.
  if (ownerRole === "CUSTOMER") {
    customerId = ownerId;
  }

  const trackingNumber = await uniqueTrackingNumber();

  const pkg = await Package.create({
    customerId,
    trackingNumber,

    senderName: clean.senderName.trim(),
    senderEmail,
    senderPhone: clean.senderPhone.trim(),

    receiverName: clean.receiverName.trim(),
    receiverEmail: clean.receiverEmail.trim().toLowerCase(),
    receiverPhone: clean.receiverPhone.trim(),

    origin: clean.origin.trim(),
    destination: clean.destination.trim(),

    method: clean.method,

    description: clean.description?.trim() || "",

    weight: clean.weight,

    dimensions: clean.dimensions,

    specialInstructions: clean.specialInstructions?.trim() || "",

    estimatedCost: ownerRole === "ADMIN" ? clean.estimatedCost : undefined,

    estimatedDelivery,

    status: "Pending",

    routeProgress: 0,
    routeStatus: "STOPPED",
    routeDurationMs: 0,
    routeUpdatedAt: new Date(),

    events: [
      {
        date: new Date(),
        location: clean.origin.trim(),
        description: "Shipment created and awaiting processing",
        status: "Pending",
      },
    ],
  });

  console.log("[CREATE PACKAGE]", {
    trackingNumber,
    createdBy: ownerId,
    createdByRole: ownerRole,
    assignedCustomerId: customerId,
    method: pkg.method,
    estimatedCost: pkg.estimatedCost,
    estimatedDelivery: pkg.estimatedDelivery,
    deliveryDateValid: hasValidEstimatedDelivery(pkg.estimatedDelivery),
  });

  return pkg;
}

// =====================================================
// LIST PACKAGES
// =====================================================

export async function listPackages(
  options: PackageListOptions,
  requesterId: string,
  requesterRole: string,
): Promise<{
  items: PackageDocument[];
  total: number;
  page: number;
  limit: number;
}> {
  const page = Math.max(1, options.page || 1);

  const limit = Math.min(100, Math.max(1, options.limit || 20));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};

  if (requesterRole !== "ADMIN") {
    filter.customerId = requesterId;
  }

  if (options.status) {
    filter.status = options.status;
  }

  if (options.method) {
    filter.method = options.method;
  }

  if (options.search?.trim()) {
    const search = options.search.trim();

    filter.$or = [
      {
        trackingNumber: {
          $regex: search,
          $options: "i",
        },
      },
      {
        senderName: {
          $regex: search,
          $options: "i",
        },
      },
      {
        receiverName: {
          $regex: search,
          $options: "i",
        },
      },
      {
        origin: {
          $regex: search,
          $options: "i",
        },
      },
      {
        destination: {
          $regex: search,
          $options: "i",
        },
      },
    ];
  }

  const [items, total] = await Promise.all([
    Package.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Package.countDocuments(filter),
  ]);

  await Promise.all(
    items.map(async (pkg) => {
      if (completeRouteIfDue(pkg)) {
        await pkg.save();
      }
    }),
  );

  return {
    items,
    total,
    page,
    limit,
  };
}

// =====================================================
// GET PACKAGE BY ID
// =====================================================

export async function getPackageById(
  id: string,
  requesterId: string,
  requesterRole: string,
): Promise<PackageDocument> {
  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (requesterRole !== "ADMIN" && pkg.customerId.toString() !== requesterId) {
    throw new ForbiddenError("Not allowed to view this package");
  }

  if (completeRouteIfDue(pkg)) {
    await pkg.save();
  }

  return pkg;
}

// =====================================================
// PUBLIC TRACKING
// =====================================================

export async function trackPackage(
  trackingNumber: string,
): Promise<PackageDocument> {
  const pkg = await Package.findOne({
    trackingNumber: trackingNumber.toUpperCase().trim(),
  });

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (completeRouteIfDue(pkg)) {
    await pkg.save();
  }

  return pkg;
}

// =====================================================
// UPDATE PACKAGE
// =====================================================

export async function updatePackage(
  id: string,
  input: UpdatePackageInput,
  requesterId: string,
  requesterRole: string,
): Promise<PackageDocument> {
  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (requesterRole !== "ADMIN" && pkg.customerId.toString() !== requesterId) {
    throw new ForbiddenError("Not allowed to update this package");
  }

  if (pkg.status === "Delivered" || pkg.status === "Cancelled") {
    throw new ValidationError("Cannot update a delivered or cancelled package");
  }

  const clean = sanitizeObject<UpdatePackageInput>(input);

  // Preserve the live progress before changing an active shipment's ETA.
  const recalculateMovingRoute =
    requesterRole === "ADMIN" &&
    clean.estimatedDelivery !== undefined &&
    pkg.status === "In Transit" &&
    pkg.routeStatus === "MOVING";

  if (recalculateMovingRoute) {
    pkg.routeProgress = calculateCurrentRouteProgress(pkg);
    pkg.routeStatus = "STOPPED";
    pkg.routeStartedAt = undefined;
  }

  // SENDER DETAILS

  if (clean.senderName !== undefined) {
    validateNonEmpty(clean.senderName, "Sender name");
    pkg.senderName = clean.senderName.trim();
  }

  if (clean.senderEmail !== undefined) {
    validateNonEmpty(clean.senderEmail, "Sender email");
    pkg.senderEmail = clean.senderEmail.trim().toLowerCase();
  }

  if (clean.senderPhone !== undefined) {
    validateNonEmpty(clean.senderPhone, "Sender phone");
    pkg.senderPhone = clean.senderPhone.trim();
  }

  // RECEIVER DETAILS

  if (clean.receiverName !== undefined) {
    validateNonEmpty(clean.receiverName, "Receiver name");
    pkg.receiverName = clean.receiverName.trim();
  }

  if (clean.receiverEmail !== undefined) {
    validateNonEmpty(clean.receiverEmail, "Receiver email");
    pkg.receiverEmail = clean.receiverEmail.trim().toLowerCase();
  }

  if (clean.receiverPhone !== undefined) {
    validateNonEmpty(clean.receiverPhone, "Receiver phone");
    pkg.receiverPhone = clean.receiverPhone.trim();
  }

  // ROUTE DETAILS

  if (clean.origin !== undefined) {
    validateNonEmpty(clean.origin, "Origin");
    pkg.origin = clean.origin.trim();
  }

  if (clean.destination !== undefined) {
    validateNonEmpty(clean.destination, "Destination");
    pkg.destination = clean.destination.trim();
  }

  // DESCRIPTION

  if (clean.description !== undefined) {
    pkg.description = clean.description.trim();
  }

  if (clean.specialInstructions !== undefined) {
    pkg.specialInstructions = clean.specialInstructions.trim();
  }

  // ADMIN-ONLY FIELDS

  if (requesterRole === "ADMIN") {
    const previousMethod = pkg.method;

    // SHIPPING METHOD

    if (clean.method !== undefined) {
      if (!["AIR", "SEA"].includes(clean.method)) {
        throw new ValidationError("Invalid shipment method");
      }

      pkg.method = clean.method;
    }

    // WEIGHT

    if (clean.weight !== undefined) {
      if (!Number.isFinite(clean.weight) || clean.weight <= 0) {
        throw new ValidationError("Weight must be greater than zero");
      }

      pkg.weight = clean.weight;
    }

    // DIMENSIONS

    if (clean.dimensions !== undefined) {
      const { length, width, height } = clean.dimensions;

      if (
        !Number.isFinite(length) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        length <= 0 ||
        width <= 0 ||
        height <= 0
      ) {
        throw new ValidationError("Invalid package dimensions");
      }

      pkg.dimensions = clean.dimensions;
    }

    // ESTIMATED SHIPPING COST

    if (clean.estimatedCost !== undefined) {
      if (!Number.isFinite(clean.estimatedCost) || clean.estimatedCost < 0) {
        throw new ValidationError("Invalid shipping cost");
      }

      pkg.estimatedCost = clean.estimatedCost;
    }

    // ESTIMATED DELIVERY DATE

    const requestedDelivery =
      clean.estimatedDelivery !== undefined
        ? validateEstimatedDelivery(clean.estimatedDelivery)
        : undefined;

    if (requestedDelivery) {
      // Use the administrator's custom date.
      pkg.estimatedDelivery = requestedDelivery;
    } else if (
      clean.estimatedDelivery !== undefined ||
      (clean.method !== undefined && clean.method !== previousMethod) ||
      !hasValidEstimatedDelivery(pkg.estimatedDelivery)
    ) {
      // Empty date, changed method, or missing old date:
      // calculate a new date automatically.
      pkg.estimatedDelivery = calculateEstimatedDelivery(pkg.method);
    }
  }

  // Repair missing or invalid dates on older packages.
  if (!hasValidEstimatedDelivery(pkg.estimatedDelivery)) {
    pkg.estimatedDelivery = calculateEstimatedDelivery(pkg.method);
  }

  // If the estimated delivery date changed during transit, keep the saved
  // progress and recalculate the remaining schedule against the new date.
  if (recalculateMovingRoute) {
    startRouteUsingEstimatedDelivery(pkg);
  }

  await pkg.save();

  console.log("[PACKAGE UPDATED]", {
    packageId: pkg._id.toString(),
    trackingNumber: pkg.trackingNumber,
    updatedBy: requesterId,
    updatedByRole: requesterRole,
    method: pkg.method,
    estimatedCost: pkg.estimatedCost,
    estimatedDelivery: pkg.estimatedDelivery,
    deliveryDateValid: hasValidEstimatedDelivery(pkg.estimatedDelivery),
  });

  return pkg;
}

// =====================================================
// UPDATE SHIPMENT STATUS
// =====================================================

export async function updatePackageStatus(
  id: string,
  input: StatusUpdateInput,
  requesterRole: string,
): Promise<PackageDocument> {
  if (requesterRole !== "ADMIN") {
    throw new ForbiddenError("Only admins can update shipment status");
  }

  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (pkg.status === "Delivered" || pkg.status === "Cancelled") {
    throw new ValidationError(
      "Cannot change status of a delivered or cancelled package",
    );
  }

  validateNonEmpty(input.location, "Shipment location");
  validateNonEmpty(input.description, "Status description");

  const previousStatus = pkg.status;
  const now = new Date();

  if (
    previousStatus === "In Transit" &&
    input.status !== "In Transit" &&
    pkg.routeStatus === "MOVING"
  ) {
    stopRouteAtCurrentProgress(pkg);
  }

  pkg.status = input.status;

  // Starting transit uses the estimated delivery date, not a demo timer.
  if (input.status === "In Transit" && previousStatus !== "In Transit") {
    const started = startRouteUsingEstimatedDelivery(pkg);

    if (!started) {
      await pkg.save();
      return pkg;
    }
  }

  if (input.status === "Arrived") {
    pkg.routeProgress = 1;
    pkg.routeStatus = "STOPPED";
    pkg.routeStartedAt = undefined;
    pkg.routeUpdatedAt = now;
    pkg.stopLocation = undefined;
    pkg.stopLatitude = undefined;
    pkg.stopLongitude = undefined;
  }

  if (input.status === "Delivered") {
    pkg.routeProgress = 1;
    pkg.routeStatus = "STOPPED";
    pkg.routeStartedAt = undefined;
    pkg.routeUpdatedAt = now;
    pkg.stopLocation = undefined;
    pkg.stopLatitude = undefined;
    pkg.stopLongitude = undefined;
  }

  if (input.status === "Cancelled") {
    pkg.routeStatus = "STOPPED";
    pkg.routeStartedAt = undefined;
    pkg.routeUpdatedAt = now;
  }

  pkg.events.push({
    date: now,
    location: input.location.trim(),
    description: input.description.trim(),
    status: pkg.status,
  });

  await pkg.save();

  return pkg;
}

// =====================================================
// STOP SHIPMENT ROUTE AT SELECTED CHECKPOINT
// =====================================================

export async function stopPackageRoute(
  id: string,
  input: StopPackageRouteInput,
  requesterRole: string,
): Promise<PackageDocument> {
  if (requesterRole !== "ADMIN") {
    throw new ForbiddenError("Only admins can stop a shipment route");
  }

  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (pkg.status !== "In Transit") {
    throw new ValidationError(
      "Only shipments currently in transit can be stopped",
    );
  }

  validateNonEmpty(input.location, "Checkpoint location");

  if (
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90
  ) {
    throw new ValidationError("Invalid checkpoint latitude");
  }

  if (
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    throw new ValidationError("Invalid checkpoint longitude");
  }

  if (
    !Number.isFinite(input.progress) ||
    input.progress < 0 ||
    input.progress > 1
  ) {
    throw new ValidationError("Route progress must be between 0 and 1");
  }

  if (pkg.routeStatus === "STOPPED" && pkg.stopLocation) {
    throw new ValidationError(
      "Shipment is already stopped at a checkpoint. Resume it before selecting another checkpoint.",
    );
  }

  pkg.routeProgress = input.progress;
  pkg.routeStatus = "STOPPED";

  pkg.stopLocation = input.location.trim();
  pkg.stopLatitude = input.latitude;
  pkg.stopLongitude = input.longitude;

  pkg.routeStartedAt = undefined;
  pkg.routeUpdatedAt = new Date();

  pkg.events.push({
    date: new Date(),
    location: input.location.trim(),
    description: `Shipment route stopped at checkpoint: ${input.location.trim()}`,
    status: pkg.status,
  });

  await pkg.save();

  return pkg;
}

// =====================================================
// RESUME SHIPMENT ROUTE
// =====================================================

export async function resumePackageRoute(
  id: string,
  requesterRole: string,
): Promise<PackageDocument> {
  if (requesterRole !== "ADMIN") {
    throw new ForbiddenError("Only admins can resume shipment routes");
  }

  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (pkg.status !== "In Transit") {
    throw new ValidationError(
      "Only shipments currently in transit can be resumed",
    );
  }

  if (pkg.routeStatus !== "STOPPED") {
    throw new ValidationError("Shipment route is not currently stopped");
  }

  const savedProgress = getSavedProgress(pkg);

  if (savedProgress >= 1) {
    throw new ValidationError("Shipment has already completed its route");
  }

  pkg.routeProgress = savedProgress;

  const started = startRouteUsingEstimatedDelivery(pkg);

  if (!started) {
    await pkg.save();
    return pkg;
  }

  pkg.stopLocation = undefined;
  pkg.stopLatitude = undefined;
  pkg.stopLongitude = undefined;

  pkg.events.push({
    date: new Date(),
    location: pkg.events[pkg.events.length - 1]?.location || pkg.origin,
    description: "Shipment route resumed from the saved checkpoint",
    status: pkg.status,
  });

  await pkg.save();

  return pkg;
}

// =====================================================
// CANCEL PACKAGE
// =====================================================

export async function cancelPackage(
  id: string,
  requesterId: string,
  requesterRole: string,
): Promise<PackageDocument> {
  const pkg = await Package.findById(id);

  if (!pkg) {
    throw new NotFoundError("Package not found");
  }

  if (requesterRole !== "ADMIN" && pkg.customerId.toString() !== requesterId) {
    throw new ForbiddenError("Not allowed to cancel this package");
  }

  if (pkg.status === "Delivered") {
    throw new ValidationError("Cannot cancel a delivered package");
  }

  if (pkg.status === "Cancelled") {
    return pkg;
  }

  if (pkg.routeStatus === "MOVING") {
    stopRouteAtCurrentProgress(pkg);
  }

  pkg.status = "Cancelled";

  pkg.routeStatus = "STOPPED";
  pkg.routeStartedAt = undefined;
  pkg.routeUpdatedAt = new Date();

  pkg.events.push({
    date: new Date(),
    location: pkg.destination,
    description: "Shipment cancelled",
    status: "Cancelled",
  });

  await pkg.save();

  return pkg;
}

// =====================================================
// DELETE PACKAGE
// =====================================================

export async function deletePackage(
  id: string,
  requesterRole: string,
): Promise<boolean> {
  if (requesterRole !== "ADMIN") {
    throw new ForbiddenError("Only admins can delete packages");
  }

  const result = await Package.deleteOne({
    _id: id,
  });

  return result.deletedCount === 1;
}
