import type { UserDocument } from "../../models/User";
import type { GraphQLContext } from "../context";

import {
  registerCustomer,
  login,
  updateProfile,
  changePassword,
  setAccountActive,
  forgotPassword,
  resetPasswordWithOtp,
  type AuthUser,
} from "../../services/authService";

import { AuthenticationError, ForbiddenError } from "../../utils/validators";

import { env } from "../../config/env";

// Supports both plain AuthUser objects and Mongoose documents.
function formatUser(user: AuthUser | UserDocument) {
  const source = user as AuthUser & Partial<UserDocument>;

  const id = source.id ?? source._id?.toString();

  if (!id) {
    throw new Error("Invalid user data: missing user ID.");
  }

  return {
    id: String(id),
    name: source.name,
    email: source.email,
    company: source.company ?? null,
    phone: source.phone ?? null,
    country: source.country ?? null,
    role: source.role,
    isActive: source.isActive,
    createdAt: new Date(source.createdAt).toISOString(),
    updatedAt: new Date(source.updatedAt).toISOString(),
  };
}

// Set authentication cookie.
function setAuthCookie(ctx: GraphQLContext, token: string): void {
  ctx.res.cookie("token", token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const authResolvers = {
  Query: {
    // GET CURRENT USER
    me: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      if (!ctx.currentUser) {
        return null;
      }

      return formatUser(ctx.currentUser);
    },
  },

  Mutation: {
    // REGISTER
    register: async (
      _parent: unknown,
      { input }: { input: Parameters<typeof registerCustomer>[0] },
      ctx: GraphQLContext,
    ) => {
      const result = await registerCustomer(input);

      setAuthCookie(ctx, result.token);

      return {
        token: result.token,
        user: formatUser(result.user),
      };
    },

    // LOGIN
    login: async (
      _parent: unknown,
      {
        input,
      }: {
        input: {
          email: string;
          password: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      const result = await login(input.email, input.password);

      setAuthCookie(ctx, result.token);

      return {
        token: result.token,
        user: formatUser(result.user),
      };
    },

    // LOGOUT
    logout: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      ctx.res.clearCookie("token", {
        httpOnly: true,
        secure: env.isProduction,
        sameSite: env.isProduction ? "none" : "lax",
      });

      return true;
    },

    // UPDATE PROFILE
    updateProfile: async (
      _parent: unknown,
      {
        input,
      }: {
        input: {
          name?: string;
          company?: string;
          phone?: string;
          country?: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      if (!ctx.user) {
        throw new AuthenticationError("Authentication required");
      }

      const user = await updateProfile(ctx.user.sub, input);

      return formatUser(user);
    },

    // CHANGE PASSWORD
    changePassword: async (
      _parent: unknown,
      {
        input,
      }: {
        input: {
          currentPassword: string;
          newPassword: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      if (!ctx.user) {
        throw new AuthenticationError("Authentication required");
      }

      await changePassword(
        ctx.user.sub,
        input.currentPassword,
        input.newPassword,
      );

      return true;
    },

    // REQUEST PASSWORD RESET OTP
    forgotPassword: async (_parent: unknown, { email }: { email: string }) => {
      return forgotPassword(email);
    },

    // VERIFY OTP AND RESET PASSWORD
    resetPasswordWithOtp: async (
      _parent: unknown,
      {
        email,
        otp,
        newPassword,
      }: {
        email: string;
        otp: string;
        newPassword: string;
      },
    ) => {
      return resetPasswordWithOtp(email, otp, newPassword);
    },

    // ACTIVATE / DEACTIVATE CUSTOMER
    setCustomerActive: async (
      _parent: unknown,
      {
        customerId,
        isActive,
      }: {
        customerId: string;
        isActive: boolean;
      },
      ctx: GraphQLContext,
    ) => {
      if (ctx.user?.role !== "ADMIN") {
        throw new ForbiddenError("Administrator access required");
      }

      const user = await setAccountActive(customerId, isActive);

      return formatUser(user);
    },
  },
};
