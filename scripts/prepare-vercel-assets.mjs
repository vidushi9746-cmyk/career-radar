import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const sourceDir = path.resolve("dist", "public");
const targetDir = path.resolve("public");

await rm(targetDir, { recursive: true, force: true });
await mkdir(targetDir, { recursive: true });
await cp(sourceDir, targetDir, { recursive: true });

// Vercel serves root public/ files from its CDN. Keep the HTML shell in the
// Express function so per-route SEO metadata can still be rendered dynamically.
await rm(path.join(targetDir, "index.html"), { force: true });
// The platform config must be generated at runtime, not frozen at build time.
await rm(path.join(targetDir, "api"), { recursive: true, force: true });
