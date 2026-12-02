import { Package, type PackageDocument } from "../../models/Package";
import { GraphQLContext } from "../context";
import { requireAuth, requireAdmin } from "../guards";

import {
  createPackage,
  listPackages,
  getPackageById,
  trackPackage,
  updatePackage,
  updatePackageStatus,
  cancelPackage,
  deletePackage,
  stopPackageRoute,
  resumePackageRoute,
} from "../../services/packageService";

import { mapStatusIn, mapStatusOut } from "../statusMap";

/**
 * Safely converts a MongoDB ObjectId or populated customer reference
 * into a string ID.
 */
function serializeCustomerId(customerId: unknown): string {
  if (!customerId) return "";

  if (typeof customerId === "object") {
    const value = customerId as {
      _id?: unknown;
      id?: unknown;
    };

    if (value._id) return String(value._id);
    if (value.id) return String(value.id);
  }

  return String(customerId);
}

/**
 * Safely serializes dates for GraphQL.
 */
function serializeDate(value: unknown): string | null {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value as string);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Converts optional date input into a valid Date.
 */
function parseDateInput(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  const date = value instanceof Date ? value : new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    throw new Error("Please provide a valid estimated delivery date.");
  }

  return date;
}

/**
 * Formats a MongoDB package document for GraphQL.
 */
export function formatPackage(pkg: PackageDocument) {
  const obj = pkg.toObject();

  return {
    id: String(obj._id),
    trackingNumber: obj.trackingNumber,

    customerId: serializeCustomerId(obj.customerId),

    senderName: obj.senderName,
    senderEmail: obj.senderEmail,
    senderPhone: obj.senderPhone,

    receiverName: obj.receiverName,
    receiverEmail: obj.receiverEmail,
    receiverPhone: obj.receiverPhone,

    origin: obj.origin,
    destination: obj.destination,
    method: obj.method,
    description: obj.description,
    weight: obj.weight,
    dimensions: obj.dimensions,
    specialInstructions: obj.specialInstructions,

    status: mapStatusOut(obj.status),

    estimatedCost: obj.estimatedCost ?? null,
    estimatedDelivery: serializeDate(obj.estimatedDelivery),

    holdLocation: obj.holdLocation ?? null,
    holdReason: obj.holdReason ?? null,
    paymentRequired: obj.paymentRequired ?? false,

    routeProgress: obj.routeProgress ?? 0,
    routeStatus: obj.routeStatus ?? "STOPPED",
    stopLocation: obj.stopLocation ?? null,
    stopLatitude: obj.stopLatitude ?? null,
    stopLongitude: obj.stopLongitude ?? null,

    routeDurationMs: obj.routeDurationMs ?? 0,

    routeStartedAt: serializeDate(obj.routeStartedAt),
    routeUpdatedAt: serializeDate(obj.routeUpdatedAt),

    events: (obj.events ?? []).map((event: any) => ({
      date: serializeDate(event.date) ?? new Date().toISOString(),
      location: event.location,
      description: event.description,
      status: mapStatusOut(event.status),
    })),

    createdAt: serializeDate(obj.createdAt),
    updatedAt: serializeDate(obj.updatedAt),
  };
}

export const packageResolvers = {
  // ======================================================
  // QUERIES
  // ======================================================

  Query: {
    /**
     * Get paginated packages.
     *
     * Admins can access all packages.
     * Customers can only access their own packages.
     */
    packages: async (
      _parent: unknown,
      args: {
        page?: number;
        limit?: number;
        status?: string;
        method?: string;
        search?: string;
      },
      ctx: GraphQLContext,
    ) => {
      const { id, role } = requireAuth(ctx);

      const status = args.status ? mapStatusIn(args.status) : undefined;

      const result = await listPackages(
        {
          page: args.page,
          limit: args.limit,
          status,
          method: args.method as "AIR" | "SEA" | undefined,
          search: args.search,
        },
        id,
        role,
      );

      return {
        items: result.items.map(formatPackage),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    },

    /**
     * Dashboard shipment summary.
     */
    shipmentSummary: async (
      _parent: unknown,
      _args: unknown,
      ctx: GraphQLContext,
    ) => {
      const { id, role } = requireAuth(ctx);

      const filter = role === "ADMIN" ? {} : { customerId: id };

      const activeStatuses = [
        mapStatusIn("Pending"),
        mapStatusIn("Confirmed"),
        mapStatusIn("Processing"),
        mapStatusIn("In_Transit"),
        mapStatusIn("Arrived"),
      ];

      const [total, active, delivered, pending, air, sea] = await Promise.all([
        Package.countDocuments(filter),

        Package.countDocuments({
          ...filter,
          status: { $in: activeStatuses },
        }),

        Package.countDocuments({
          ...filter,
          status: mapStatusIn("Delivered"),
        }),

        Package.countDocuments({
          ...filter,
          status: mapStatusIn("Pending"),
        }),

        Package.countDocuments({
          ...filter,
          method: "AIR",
        }),

        Package.countDocuments({
          ...filter,
          method: "SEA",
        }),
      ]);

      return {
        total,
        active,
        delivered,
        pending,
        air,
        sea,
      };
    },

    /**
     * Get one package.
     */
    package: async (
      _parent: unknown,
      { id }: { id: string },
      ctx: GraphQLContext,
    ) => {
      const { id: requesterId, role } = requireAuth(ctx);

      const pkg = await getPackageById(id, requesterId, role);

      return formatPackage(pkg);
    },

    /**
     * Public shipment tracking.
     */
    trackPackage: async (
      _parent: unknown,
      { trackingNumber }: { trackingNumber: string },
      _ctx: GraphQLContext,
    ) => {
      const pkg = await trackPackage(trackingNumber);

      return formatPackage(pkg);
    },
  },

  // ======================================================
  // MUTATIONS
  // ======================================================

  Mutation: {
    /**
     * Create a package.
     */
    createPackage: async (
      _parent: unknown,
      { input }: { input: any },
      ctx: GraphQLContext,
    ) => {
      const { id, role } = requireAuth(ctx);

      const payload = {
        ...input,
        status: undefined,
        estimatedDelivery: parseDateInput(input.estimatedDelivery),
      };

      const pkg = await createPackage(payload, id, role);

      return formatPackage(pkg);
    },

    /**
     * Update package details.
     *
     * Includes estimatedCost and estimatedDelivery.
     */
    updatePackage: async (
      _parent: unknown,
      {
        id,
        input,
      }: {
        id: string;
        input: any;
      },
      ctx: GraphQLContext,
    ) => {
      const { id: requesterId, role } = requireAuth(ctx);

      const payload = {
        ...input,

        ...(Object.prototype.hasOwnProperty.call(input, "estimatedDelivery")
          ? {
              estimatedDelivery: parseDateInput(input.estimatedDelivery),
            }
          : {}),
      };

      const pkg = await updatePackage(id, payload, requesterId, role);

      return formatPackage(pkg);
    },

    /**
     * Update shipment status (admin only).
     */
    updatePackageStatus: async (
      _parent: unknown,
      {
        id,
        input,
      }: {
        id: string;
        input: {
          status: string;
          location?: string;
          description?: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      const { role } = requireAdmin(ctx);

      const pkg = await updatePackageStatus(
        id,
        {
          status: mapStatusIn(input.status),
          location: input.location ?? "",
          description: input.description ?? "",
        },
        role,
      );

      return formatPackage(pkg);
    },

    /**
     * Stop shipment route at a selected map checkpoint.
     */
    stopPackageRoute: async (
      _parent: unknown,
      {
        id,
        input,
      }: {
        id: string;
        input: {
          location: string;
          latitude: number;
          longitude: number;
          progress: number;
        };
      },
      ctx: GraphQLContext,
    ) => {
      const { role } = requireAdmin(ctx);

      const pkg = await stopPackageRoute(id, input, role);

      return formatPackage(pkg);
    },

    /**
     * Resume shipment route from its saved checkpoint.
     */
    resumePackageRoute: async (
      _parent: unknown,
      { id }: { id: string },
      ctx: GraphQLContext,
    ) => {
      const { role } = requireAdmin(ctx);

      const pkg = await resumePackageRoute(id, role);

      return formatPackage(pkg);
    },

    /**
     * Cancel package.
     */
    cancelPackage: async (
      _parent: unknown,
      { id }: { id: string },
      ctx: GraphQLContext,
    ) => {
      const { id: requesterId, role } = requireAuth(ctx);

      const pkg = await cancelPackage(id, requesterId, role);

      return formatPackage(pkg);
    },

    /**
     * Delete package (admin only).
     */
    deletePackage: async (
      _parent: unknown,
      { id }: { id: string },
      ctx: GraphQLContext,
    ) => {
      const { role } = requireAdmin(ctx);

      return deletePackage(id, role);
    },
  },
};
