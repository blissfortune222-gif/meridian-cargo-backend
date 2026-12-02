import mongoose, { Schema, Document, Model } from "mongoose";

export type UserRole = "ADMIN" | "CUSTOMER";

export interface IUser {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  country?: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;

  // Password reset OTP fields
  passwordResetOtpHash?: string;
  passwordResetOtpExpires?: Date;
  passwordResetOtpAttempts?: number;

  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends IUser, Document {}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    company: {
      type: String,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["ADMIN", "CUSTOMER"],
      default: "CUSTOMER",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Hashed six-digit OTP
    passwordResetOtpHash: {
      type: String,
      select: false,
    },

    // OTP expiration date
    passwordResetOtpExpires: {
      type: Date,
      select: false,
    },

    // Maximum five verification attempts
    passwordResetOtpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    const r = ret as unknown as Record<string, unknown>;

    delete r.passwordHash;
    delete r.passwordResetOtpHash;
    delete r.passwordResetOtpExpires;
    delete r.passwordResetOtpAttempts;
    delete r.__v;

    return ret;
  },
});

export const User: Model<UserDocument> = mongoose.model<UserDocument>(
  "User",
  userSchema,
);
