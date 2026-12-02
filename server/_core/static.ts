import express, { type Express } from "express";
import fs from "node:fs";
import path from "node:path";
import { injectSeoIntoHtml, resolveRouteSeo } from "../services/seo.js";

export function serveStatic(app: Express): void {
  const distPath = path.resolve(process.cwd(), "dist", "public");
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
    } catch (error) {
      next(error);
    }
  });
}
