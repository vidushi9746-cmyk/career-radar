import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./_core/oauth.js";
import { publicPlatformScript } from "./_core/publicConfig.js";
import { createContext } from "./_core/context.js";
import { serveStatic } from "./_core/static.js";
import { appRouter } from "./routers.js";
import {
  registerScheduledRoutes,
  registerVercelCronRoute,
} from "./services/scheduledSync.js";
import { registerSeoDocumentRoutes } from "./services/seo.js";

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
