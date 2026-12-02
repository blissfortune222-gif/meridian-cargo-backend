import crypto from "crypto";

import { User, UserDocument, UserRole } from "../models/User";
import { hashPassword, comparePassword } from "../utils/password";
import { generateToken } from "../utils/generateToken";
import { sendPasswordResetOtp } from "./emailService";
import { env } from "../config/env";

import {
  validateEmail,
  validatePassword,
  validateNonEmpty,
  ConflictError,
  AuthenticationError,
  NotFoundError,
  ValidationError,
} from "../utils/validators";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  company?: string;
  phone?: string;
  country?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  company?: string;
  phone?: string;
  country?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResult {
  token: string;
  user: AuthUser;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function formatAuthUser(user: UserDocument): AuthUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    company: user.company,
    phone: user.phone,
    country: user.country,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

/**
 * Hash an OTP using a server-side secret.
 * This prevents someone with database access from
 * easily recovering six-digit OTPs.
 */
function hashOtp(otp: string): string {
  return crypto.createHmac("sha256", env.jwtSecret).update(otp).digest("hex");
}

/**
 * Register a new customer.
 */
export async function registerCustomer(
  input: RegisterInput,
): Promise<AuthResult> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  validateNonEmpty(name, "Name");
  validateEmail(email);
  validatePassword(input.password);

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new ConflictError("Email already registered");
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await User.create({
      name,
      email,
      company: input.company?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      country: input.country?.trim() || undefined,
      passwordHash,
      role: "CUSTOMER" as UserRole,
      isActive: true,
    });

    const token = generateToken({
      sub: user._id.toString(),
      role: user.role,
    });

    return {
      token,
      user: formatAuthUser(user),
    };
  } catch (error: any) {
    if (error?.code === 11000) {
      throw new ConflictError("Email already registered");
    }

    throw error;
  }
}

/**
 * Authenticate an existing user.
 */
export async function login(
  email: string,
  password: string,
): Promise<AuthResult> {
  const normalizedEmail = normalizeEmail(email);

  validateEmail(normalizedEmail);
  validateNonEmpty(password, "Password");

  const user = await User.findOne({
    email: normalizedEmail,
  }).select("+passwordHash");

  if (!user) {
    throw new AuthenticationError("Invalid credentials");
  }

  if (!user.isActive) {
    throw new AuthenticationError("Account is deactivated");
  }

  const passwordMatches = await comparePassword(password, user.passwordHash);

  if (!passwordMatches) {
    throw new AuthenticationError("Invalid credentials");
  }

  const token = generateToken({
    sub: user._id.toString(),
    role: user.role,
  });

  return {
    token,
    user: formatAuthUser(user),
  };
}

/**
 * Request a six-digit password reset OTP.
 *
 * Always returns true for a valid email input,
 * including when the email is not registered.
 */
export async function forgotPassword(email: string): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email);

  validateEmail(normalizedEmail);

  const user = await User.findOne({
    email: normalizedEmail,
  });

  // Do not reveal whether the email is registered.
  if (!user) {
    return true;
  }

  // Generate a cryptographically secure six-digit OTP.
  const otp = crypto.randomInt(100000, 1000000).toString();

  // Store only the HMAC hash.
  user.passwordResetOtpHash = hashOtp(otp);

  // OTP expires after 10 minutes.
  user.passwordResetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);

  // Reset incorrect attempt counter.
  user.passwordResetOtpAttempts = 0;

  await user.save();

  try {
    await sendPasswordResetOtp(user.email, otp);
  } catch (error) {
    // Remove the OTP if email delivery fails.
    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetOtpAttempts = 0;

    await user.save();

    console.error("Password reset email delivery failed:", error);

    throw new Error("Unable to send your verification code. Please try again.");
  }

  return true;
}

/**
 * Reset password using a six-digit OTP.
 *
 * OTP expires after 10 minutes.
 * Maximum of five incorrect attempts.
 * OTP can only be used once.
 */
export async function resetPasswordWithOtp(
  email: string,
  otp: string,
  newPassword: string,
): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedOtp = otp.trim();

  validateEmail(normalizedEmail);
  validateNonEmpty(normalizedOtp, "Verification code");
  validatePassword(newPassword);

  if (!/^\d{6}$/.test(normalizedOtp)) {
    throw new ValidationError("Enter a valid 6-digit verification code.");
  }

  const user = await User.findOne({
    email: normalizedEmail,
  }).select(
    "+passwordHash +passwordResetOtpHash +passwordResetOtpExpires +passwordResetOtpAttempts",
  );

  if (!user || !user.passwordResetOtpHash || !user.passwordResetOtpExpires) {
    throw new ValidationError(
      "Invalid or expired verification code. Please request a new code.",
    );
  }

  // Check expiration.
  if (user.passwordResetOtpExpires.getTime() <= Date.now()) {
    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetOtpAttempts = 0;

    await user.save();

    throw new ValidationError(
      "Your verification code has expired. Please request a new code.",
    );
  }

  const attempts = user.passwordResetOtpAttempts || 0;

  // Stop after five incorrect attempts.
  if (attempts >= 5) {
    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetOtpAttempts = 0;

    await user.save();

    throw new ValidationError(
      "Too many incorrect attempts. Please request a new code.",
    );
  }

  // Hash the submitted OTP.
  const submittedHash = hashOtp(normalizedOtp);

  const storedBuffer = Buffer.from(user.passwordResetOtpHash, "hex");

  const submittedBuffer = Buffer.from(submittedHash, "hex");

  // Constant-time comparison.
  const isValid =
    storedBuffer.length === submittedBuffer.length &&
    crypto.timingSafeEqual(storedBuffer, submittedBuffer);

  if (!isValid) {
    user.passwordResetOtpAttempts = attempts + 1;

    if (user.passwordResetOtpAttempts >= 5) {
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpires = undefined;
      user.passwordResetOtpAttempts = 0;

      await user.save();

      throw new ValidationError(
        "Too many incorrect attempts. Please request a new code.",
      );
    }

    const remaining = 5 - user.passwordResetOtpAttempts;

    await user.save();

    throw new ValidationError(
      `Incorrect verification code. You have ${remaining} attempts remaining.`,
    );
  }

  // Update password using your existing password hashing function.
  user.passwordHash = await hashPassword(newPassword);

  // Invalidate OTP after successful password reset.
  user.passwordResetOtpHash = undefined;
  user.passwordResetOtpExpires = undefined;
  user.passwordResetOtpAttempts = 0;

  await user.save();

  return true;
}

/**
 * Get a user's profile.
 */
export async function getProfile(userId: string): Promise<UserDocument> {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return user;
}

/**
 * Update a user's profile.
 */
export async function updateProfile(
  userId: string,
  update: {
    name?: string;
    company?: string;
    phone?: string;
    country?: string;
  },
): Promise<UserDocument> {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError("User not found");
  }

  if (update.name !== undefined) {
    validateNonEmpty(update.name, "Name");
    user.name = update.name.trim();
  }

  if (update.company !== undefined) {
    user.company = update.company.trim();
  }

  if (update.phone !== undefined) {
    user.phone = update.phone.trim();
  }

  if (update.country !== undefined) {
    user.country = update.country.trim();
  }

  await user.save();

  return user;
}

/**
 * Change a user's password while logged in.
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<boolean> {
  validatePassword(newPassword);

  const user = await User.findById(userId).select("+passwordHash");

  if (!user) {
    throw new NotFoundError("User not found");
  }

  const passwordMatches = await comparePassword(
    currentPassword,
    user.passwordHash,
  );

  if (!passwordMatches) {
    throw new ValidationError("Current password is incorrect");
  }

  user.passwordHash = await hashPassword(newPassword);

  // Invalidate any outstanding password reset OTP.
  user.passwordResetOtpHash = undefined;
  user.passwordResetOtpExpires = undefined;
  user.passwordResetOtpAttempts = 0;

  await user.save();

  return true;
}

/**
 * Activate or deactivate a customer account.
 */
export async function setAccountActive(
  userId: string,
  isActive: boolean,
): Promise<UserDocument> {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError("User not found");
  }

  if (user.role === "ADMIN") {
    throw new ValidationError("Cannot deactivate an admin account");
  }

  user.isActive = isActive;

  await user.save();

  return user;
}
