import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./_core/oauth";
import { publicPlatformScript } from "./_core/publicConfig";
import { createContext } from "./_core/context";
import { serveStatic } from "./_core/static";
import { appRouter } from "./routers";
import {
  registerScheduledRoutes,
  registerVercelCronRoute,
} from "./services/scheduledSync";
import { registerSeoDocumentRoutes } from "./services/seo";

export interface CreateAppOptions {
  serveStaticAssets?: boolean;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res
      .set("Cache-Control", "no-store")
      .type("application/javascript")
      .send(publicPlatformScript());
  });

  registerOAuthRoutes(app);
  registerScheduledRoutes(app);
  registerVercelCronRoute(app);
  registerSeoDocumentRoutes(app);

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  if (options.serveStaticAssets !== false) {
    serveStatic(app);
  }

  return app;
}
