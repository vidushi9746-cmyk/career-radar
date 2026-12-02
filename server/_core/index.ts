import "dotenv/config";
import { createServer } from "http";
import { createApp } from "../app.js";
import { setupVite } from "./vite.js";

async function startServer() {
  const isDevelopment = process.env.NODE_ENV === "development";
  const app = createApp({ serveStaticAssets: !isDevelopment });
  const server = createServer(app);
  if (isDevelopment) {
    await setupVite(app, server);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
