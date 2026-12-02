import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@apollo/server/express4";

import { typeDefs } from "./graphql/typeDefs";
import { resolvers } from "./graphql/resolvers";
import { buildContext } from "./graphql/context";
import { connectDatabase } from "./config/database";
import { env } from "./config/env";
import { apiLimiter, authLimiter } from "./middleware/rateLimiter";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

async function startServer(): Promise<void> {
  await connectDatabase();

  const app = express();

  // Trust Render's reverse proxy for secure production cookies.
  if (env.isProduction) {
    app.set("trust proxy", 1);
  }

  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is not configured");
  }

  const allowedOrigins = [
    frontendUrl.replace(/\/$/, ""),
    "https://meridian-cargo-shipment.vercel.app",
    "https://meridian-cargo-b98j1rlvt-meridian-57b7.vercel.app",
    "http://localhost:5173",
  ];

  // Allow preview deployments belonging to this Vercel project.
  const vercelPreviewPattern =
    /^https:\/\/meridian-cargo-[a-z0-9-]+-meridian-57b7\.vercel\.app$/i;

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        const normalizedOrigin = origin.replace(/\/$/, "");

        const isAllowed =
          allowedOrigins.includes(normalizedOrigin) ||
          vercelPreviewPattern.test(normalizedOrigin);

        if (isAllowed) {
          return callback(null, true);
        }

        console.error("[CORS] Blocked origin:", origin);

        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );

  app.use(cookieParser(env.cookieSecret));

  app.use(express.json({ limit: "1mb" }));

  app.use(express.urlencoded({ extended: true }));

  // Health check
  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      environment: env.nodeEnv,
    });
  });

  // Rate limiting
  app.use("/graphql", apiLimiter);

  app.use("/auth", authLimiter);

  // Apollo Server
  const apolloServer = new ApolloServer({
    typeDefs,
    resolvers,
    introspection: !env.isProduction,
  });

  await apolloServer.start();

  app.use(
    "/graphql",
    expressMiddleware(apolloServer, {
      context: async ({ req, res }) =>
        buildContext({
          req: req as any,
          res: res as any,
        }),
    }),
  );

  app.use(notFoundHandler);

  app.use(errorHandler);

  const PORT = env.port;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------------");
    console.log("[server] Meridian Cargo API started");
    console.log(`[server] Port: ${PORT}`);
    console.log(`[server] Environment: ${env.nodeEnv}`);
    console.log("[server] Allowed frontend origins:", allowedOrigins);
    console.log("--------------------------------------");
  });
}

startServer().catch((err) => {
  console.error("[server] Failed to start:", err);
  process.exit(1);
});

process.on("unhandledRejection", (err) => {
  console.error("[server] Unhandled rejection:", err);
});
