import mongoose, { Schema, Document, Model } from "mongoose";

// =====================================================
// TYPES
// =====================================================

export type ShipmentMethod = "AIR" | "SEA";

export type ShipmentStatus =
  | "Pending"
  | "Confirmed"
  | "Processing"
  | "In Transit"
  | "Arrived"
  | "Delivered"
  | "Cancelled";

export type RouteStatus = "MOVING" | "STOPPED";

export interface IPackageDimensions {
  length: number;
  width: number;
  height: number;
  unit: string;
}

export interface IPackageEvent {
  date: Date;
  location: string;
  description: string;
  status: ShipmentStatus;
}

export interface IPackage {
  trackingNumber: string;
  customerId: mongoose.Types.ObjectId;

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
  dimensions: IPackageDimensions;
  specialInstructions?: string;

  status: ShipmentStatus;

  estimatedCost?: number;
  estimatedDelivery?: Date;

  holdLocation?: string;
  holdReason?: string;
  paymentRequired?: boolean;

  routeProgress: number;
  routeStatus: RouteStatus;

  stopLocation?: string;
  stopLatitude?: number;
  stopLongitude?: number;

  routeDurationMs: number;
  routeStartedAt?: Date;
  routeUpdatedAt?: Date;

  events: IPackageEvent[];

  createdAt: Date;
  updatedAt: Date;
}

export interface PackageDocument extends IPackage, Document {}

// =====================================================
// DELIVERY DATE HELPER
// =====================================================

export function calculateEstimatedDelivery(
  method: ShipmentMethod,
  startDate: Date = new Date(),
): Date {
  const deliveryDate = new Date(startDate);

  const deliveryDays = method === "AIR" ? 5 : 21;

  deliveryDate.setDate(deliveryDate.getDate() + deliveryDays);

  return deliveryDate;
}

// =====================================================
// DIMENSIONS SCHEMA
// =====================================================

const dimensionsSchema = new Schema<IPackageDimensions>(
  {
    length: {
      type: Number,
      required: true,
      min: 0.01,
    },

    width: {
      type: Number,
      required: true,
      min: 0.01,
    },

    height: {
      type: Number,
      required: true,
      min: 0.01,
    },

    unit: {
      type: String,
      required: true,
      default: "cm",
      trim: true,
    },
  },
  {
    _id: false,
  },
);

// =====================================================
// SHIPMENT EVENT SCHEMA
// =====================================================

const eventSchema = new Schema<IPackageEvent>(
  {
    date: {
      type: Date,
      required: true,
      default: Date.now,
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      required: true,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "In Transit",
        "Arrived",
        "Delivered",
        "Cancelled",
      ],
    },
  },
  {
    _id: false,
  },
);

// =====================================================
// PACKAGE SCHEMA
// =====================================================

const packageSchema = new Schema<PackageDocument>(
  {
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      uppercase: true,
    },

    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    senderName: {
      type: String,
      required: true,
      trim: true,
    },

    senderEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    senderPhone: {
      type: String,
      required: true,
      trim: true,
    },

    receiverName: {
      type: String,
      required: true,
      trim: true,
    },

    receiverEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    receiverPhone: {
      type: String,
      required: true,
      trim: true,
    },

    origin: {
      type: String,
      required: true,
      trim: true,
    },

    destination: {
      type: String,
      required: true,
      trim: true,
    },

    method: {
      type: String,
      required: true,
      enum: ["AIR", "SEA"],
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    weight: {
      type: Number,
      required: true,
      min: 0.01,
    },

    dimensions: {
      type: dimensionsSchema,
      required: true,
    },

    specialInstructions: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      required: true,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "In Transit",
        "Arrived",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },

    estimatedCost: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Estimated delivery date
    estimatedDelivery: {
      type: Date,

      // Calculate automatically when a new package is created.
      default: function (this: PackageDocument) {
        if (!this.method) {
          return undefined;
        }

        return calculateEstimatedDelivery(this.method);
      },

      validate: {
        validator: (value: Date | undefined) => {
          if (value === undefined || value === null) {
            return true;
          }

          return (
            value instanceof Date &&
            !Number.isNaN(value.getTime()) &&
            value.getTime() > 0
          );
        },
        message: "Estimated delivery must be a valid date.",
      },
    },

    holdLocation: {
      type: String,
      trim: true,
    },

    holdReason: {
      type: String,
      trim: true,
    },

    paymentRequired: {
      type: Boolean,
      default: false,
    },

    routeProgress: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },

    routeStatus: {
      type: String,
      enum: ["MOVING", "STOPPED"],
      default: "STOPPED",
    },

    stopLocation: {
      type: String,
      trim: true,
    },

    stopLatitude: {
      type: Number,
      min: -90,
      max: 90,
    },

    stopLongitude: {
      type: Number,
      min: -180,
      max: 180,
    },
    routeDurationMs: {
      type: Number,
      default: 0,
      min: 0,
    },

    routeStartedAt: {
      type: Date,
    },

    routeUpdatedAt: {
      type: Date,
    },

    events: {
      type: [eventSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// =====================================================
// AUTOMATIC DELIVERY DATE VALIDATION
// =====================================================

packageSchema.pre("validate", function (next) {
  if (!this.estimatedDelivery && this.method) {
    this.estimatedDelivery = calculateEstimatedDelivery(
      this.method,
      this.createdAt || new Date(),
    );
  }

  next();
});

// =====================================================
// JSON TRANSFORMATION
// =====================================================

packageSchema.set("toJSON", {
  transform: (_doc, ret) => {
    const result = ret as unknown as Record<string, unknown>;

    delete result.__v;

    return result;
  },
});

// =====================================================
// EXPORT MODEL
// =====================================================

export const Package: Model<PackageDocument> =
  mongoose.models.Package ||
  mongoose.model<PackageDocument>("Package", packageSchema);
