import { timingSafeEqual } from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import { jwtVerify } from "jose";
import { ENV } from "../_core/env.js";
import {
  getScheduledSyncByTaskUid,
  recordScheduledSyncRun,
} from "../db.js";
import { runMultiSourceSync } from "./jobSync.js";

interface VerifiedHeartbeatCaller {
  openId: string;
  taskUid: string;
  name: string;
}

export function isVercelCronAuthorized(
  authorizationHeader: string | undefined,
  cronSecret: string | undefined
): boolean {
  if (!cronSecret) return false;
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  const actual = Buffer.from(authorizationHeader ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Verifies the platform Heartbeat `app_session_id` JWT and resolves its
 * authoritative `taskUid` via GetUserInfoWithJwt (scheduled-work.md contract).
 */
export async function verifyHeartbeatRequest(
  req: Request
): Promise<VerifiedHeartbeatCaller> {
  const cookies = parseCookieHeader(req.headers.cookie || "");
  const token = cookies["app_session_id"];
  if (!token) {
    throw new Error("Missing app_session_id cookie");
  }
  if (!ENV.cookieSecret || !ENV.appId || !ENV.oAuthServerUrl) {
    throw new Error("Platform Heartbeat auth environment is not configured");
  }

  const secretKey = new TextEncoder().encode(ENV.cookieSecret);
  const { payload } = await jwtVerify(token, secretKey, {
    algorithms: ["HS256"],
  });

  const openId = typeof payload.openId === "string" ? payload.openId : "";
  const appId = typeof payload.appId === "string" ? payload.appId : "";
  if (!openId.startsWith("cron_") || appId !== ENV.appId) {
    throw new Error("Invalid Heartbeat JWT claims");
  }

  const baseUrl = ENV.oAuthServerUrl.endsWith("/")
    ? ENV.oAuthServerUrl
    : `${ENV.oAuthServerUrl}/`;
  const endpoint = new URL(
    "webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt",
    baseUrl
  ).toString();

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jwt_token: token,
      project_id: ENV.appId,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`GetUserInfoWithJwt failed (${res.status}): ${detail}`);
  }

  const info = (await res.json()) as {
    openId?: string;
    projectId?: string;
    name?: string;
    taskUid?: string;
  };

  if (!info.taskUid || info.projectId !== ENV.appId) {
    throw new Error("Resolved Heartbeat identity is missing taskUid");
  }

  return {
    openId: info.openId || openId,
    taskUid: info.taskUid,
    name: info.name || "heartbeat",
  };
}

export function registerScheduledRoutes(app: Express): void {
  app.post("/api/scheduled/daily-sync", async (req: Request, res: Response) => {
    let caller: VerifiedHeartbeatCaller;
    try {
      caller = await verifyHeartbeatRequest(req);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unauthorized scheduled request";
      console.warn("[ScheduledSync] Auth failed:", message);
      res.status(401).json({ ok: false, error: message });
      return;
    }

    try {
      const configRow = await getScheduledSyncByTaskUid(caller.taskUid);
      if (!configRow) {
        console.warn(
          `[ScheduledSync] Rejecting unregistered taskUid=${caller.taskUid}`
        );
        res.status(404).json({
          ok: false,
          error: "Unknown scheduled sync taskUid",
        });
        return;
      }

      if (!configRow.isEnabled) {
        res.status(200).json({
          ok: true,
          skipped: true,
          reason: "Schedule disabled in CareerRadar config",
          taskUid: caller.taskUid,
        });
        return;
      }

      const result = await runMultiSourceSync(true);
      const summary = `Synced ${result.totalFetched} roles (${result.totalInserted} new, ${result.totalDeduped} deduplicated, ${result.newNotifications} watchlist alerts dispatched)`;
      await recordScheduledSyncRun(caller.taskUid, "success", summary);

      res.status(200).json({
        ok: true,
        taskUid: caller.taskUid,
        summary,
        totalFetched: result.totalFetched,
        totalInserted: result.totalInserted,
        totalDeduped: result.totalDeduped,
        newNotifications: result.newNotifications,
        syncedAt: result.syncedAt,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Daily sync execution failed";
      await recordScheduledSyncRun(caller.taskUid, "failed", message).catch(
        () => {}
      );
      console.error("[ScheduledSync] Execution error:", error);
      res.status(500).json({ ok: false, error: message });
    }
  });
}

export function registerVercelCronRoute(app: Express): void {
  app.get(
    "/api/scheduled/vercel-daily-sync",
    async (req: Request, res: Response) => {
      const cronSecret = process.env.CRON_SECRET;
      if (!cronSecret) {
        res.status(503).json({ ok: false, error: "Scheduled sync is not configured" });
        return;
      }
      if (!isVercelCronAuthorized(req.headers.authorization, cronSecret)) {
        res.status(401).json({ ok: false, error: "Unauthorized" });
        return;
      }
      if (!process.env.DATABASE_URL) {
        res.status(503).json({ ok: false, error: "Database is not configured" });
        return;
      }

      try {
        const result = await runMultiSourceSync(true);
        const summary = `Synced ${result.totalFetched} roles (${result.totalInserted} new, ${result.totalDeduped} deduplicated, ${result.newNotifications} watchlist alerts dispatched)`;
        res.status(200).json({
          ok: true,
          summary,
          totalFetched: result.totalFetched,
          totalInserted: result.totalInserted,
          totalDeduped: result.totalDeduped,
          newNotifications: result.newNotifications,
          syncedAt: result.syncedAt,
        });
      } catch (error) {
        console.error(
          "[VercelCron] Daily sync failed:",
          error instanceof Error ? error.message : "unknown error"
        );
        res.status(500).json({ ok: false, error: "Daily sync failed" });
      }
    }
  );
}
