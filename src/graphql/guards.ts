import { GraphQLContext } from "./context";
import { AuthenticationError, ForbiddenError } from "../utils/validators";
import { UserDocument } from "../models/User";

interface AuthenticatedUser {
  id: string;
  role: string;
  user: UserDocument;
}

export function requireAuth(ctx: GraphQLContext): AuthenticatedUser {
  if (!ctx.user || !ctx.currentUser) {
    throw new AuthenticationError("Authentication required");
  }

  return {
    id: ctx.currentUser._id.toString(),
    role: ctx.currentUser.role,
    user: ctx.currentUser,
  };
}
export function requireAdmin(ctx: GraphQLContext): AuthenticatedUser {
  const authed = requireAuth(ctx);

  console.log("[ADMIN CHECK]", {
    id: authed.id,
    role: authed.role,
    email: authed.user.email,
  });

  if (authed.role !== "ADMIN") {
    throw new ForbiddenError("Administrator access required");
  }

  return authed;
}

export function requireCustomer(ctx: GraphQLContext): AuthenticatedUser {
  const authed = requireAuth(ctx);

  if (authed.role !== "CUSTOMER") {
    throw new ForbiddenError("Customer access required");
  }

  return authed;
}
