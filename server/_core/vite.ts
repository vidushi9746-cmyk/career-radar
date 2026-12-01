import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";
import { injectSeoIntoHtml, resolveRouteSeo } from "../services/seo";

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    // Keep the file-serving limits of vite.config.ts; only the options above differ here.
    server: { ...viteConfig.server, ...serverOptions },
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const seo = await resolveRouteSeo(req.originalUrl);
      const enriched = injectSeoIntoHtml(template, seo, req);
      const page = await vite.transformIndexHtml(url, enriched);
      res
        .status(seo.status)
        .set({ "Content-Type": "text/html; charset=utf-8" })
        .end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath, { index: false }));

  const indexHtmlPath = path.resolve(distPath, "index.html");
  let cachedTemplate: string | null = null;

  app.use("*", async (req, res, next) => {
    try {
      if (!cachedTemplate) {
        cachedTemplate = await fs.promises.readFile(indexHtmlPath, "utf-8");
      }
      const seo = await resolveRouteSeo(req.originalUrl);
      const enriched = injectSeoIntoHtml(cachedTemplate, seo, req);
      res
        .status(seo.status)
        .set({ "Content-Type": "text/html; charset=utf-8" })
        .send(enriched);
    } catch (e) {
      next(e);
    }
  });
}
