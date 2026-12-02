export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class AuthenticationError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Not authorized") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Resource not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): void {
  if (!email || !EMAIL_REGEX.test(email)) {
    throw new ValidationError("A valid email is required");
  }
}

export function validatePassword(password: string): void {
  if (!password || password.length < 8) {
    throw new ValidationError("Password must be at least 8 characters long");
  }
}

export function validateNonEmpty(value: string, field: string): void {
  if (!value || value.trim() === "") {
    throw new ValidationError(`${field} is required`);
  }
}

export function sanitizeString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

// =====================================================
// SAFE OBJECT SANITIZER
// =====================================================

export function sanitizeObject<T>(input: unknown): T {
  // IMPORTANT:
  // Preserve Date objects instead of converting them into {}.
  if (input instanceof Date) {
    return new Date(input.getTime()) as unknown as T;
  }

  // Preserve null and primitive values.
  if (input === null || input === undefined) {
    return input as T;
  }

  // Sanitize arrays recursively.
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObject(item)) as unknown as T;
  }

  // Sanitize ordinary objects.
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(
      input as Record<string, unknown>,
    )) {
      // Block potentially unsafe MongoDB keys.
      if (key.startsWith("$") || key.includes(".")) {
        continue;
      }

      out[key] = sanitizeObject(value);
    }

    return out as T;
  }

  // Preserve strings, numbers and booleans.
  return input as T;
}
