import { User, UserDocument, UserRole } from "../models/User";
import { hashPassword, comparePassword } from "../utils/password";
import { generateToken } from "../utils/generateToken";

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

/**
 * Convert a Mongoose user document into a safe frontend user.
 * Never return passwordHash.
 */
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

  // Check whether this email already exists.
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new ConflictError("Email already registered");
  }

  // Hash the password before saving.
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
    // Handle duplicate-key errors, including concurrent registrations.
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
 * Change a user's password.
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
