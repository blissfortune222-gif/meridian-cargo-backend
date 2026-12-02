import { BaseContext } from "@apollo/server";
import type { Response } from "express";
import { AuthedRequest } from "../middleware/auth";
import { verifyToken, TokenPayload } from "../utils/generateToken";
import { User, UserDocument } from "../models/User";

export interface GraphQLContext extends BaseContext {
  user: TokenPayload | null;
  currentUser: UserDocument | null;
  req: AuthedRequest;
  res: Response;
}

export async function buildContext({
  req,
  res,
}: {
  req: AuthedRequest;
  res: Response;
}): Promise<GraphQLContext> {
  let user: TokenPayload | null = null;
  let currentUser: UserDocument | null = null;

  const authorization = req.headers.authorization;

  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : req.cookies?.token;

  if (token) {
    try {
      const payload = verifyToken(token);

      if (!payload.sub) {
        throw new Error("Invalid authentication token");
      }

      const account = await User.findById(payload.sub);

      if (account && account.isActive) {
        user = payload;
        currentUser = account;
      }
    } catch (error) {
      console.error("[GraphQL Auth] Token verification failed:", error);
      user = null;
      currentUser = null;
    }
  }

  return {
    user,
    currentUser,
    req,
    res,
  };
}
