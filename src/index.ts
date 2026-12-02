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

  app.use(
    cors({
      origin: process.env.FRONTEND_URL,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  app.use(cookieParser(env.cookieSecret));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/graphql", apiLimiter);
  // Stricter limit on auth-related mutation paths is enforced at the GraphQL layer via resolvers;
  // for transport-level limiting we apply a general limiter above.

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
        buildContext({ req: req as any, res: res as any }),
    }),
  );

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", env: env.nodeEnv });
  });

  // Apply auth limiter to a lightweight auth ping route (kept for future REST endpoints).
  app.use("/auth", authLimiter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.listen(env.port, () => {
    console.log(
      `[server] Meridian Cargo API ready at http://localhost:${env.port}/graphql`,
    );
    console.log(`[server] Environment: ${env.nodeEnv}`);
  });
}

startServer().catch((err) => {
  console.error("[server] Failed to start:", err);
  process.exit(1);
});

process.on("unhandledRejection", (err) => {
  console.error("[server] Unhandled rejection:", err);
});
