import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  alertNotifications,
  applications,
  candidateProfiles,
  jobAlerts,
  opportunities,
  scheduledSyncConfigs,
  syncLogs,
  users,
  type AlertNotification,
  type Application,
  type CandidateProfile,
  type InsertAlertNotification,
  type InsertJobAlert,
  type InsertOpportunity,
  type InsertScheduledSyncConfig,
  type InsertSyncLog,
  type InsertUser,
  type JobAlert,
  type Opportunity,
  type ScheduledSyncConfig,
  type SyncLog,
} from "../drizzle/schema.js";
import { ENV } from "./_core/env.js";

// The managed database closes a connection after about 340 seconds without
// traffic, and TCP keep-alive does not prevent it. Keep this pool when changing
// the file: it closes idle connections first, so a request after a quiet period
// does not pick up a connection the server already dropped.
const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set([
  "PROTOCOL_CONNECTION_LOST",
  "ECONNRESET",
  "EPIPE",
]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sqlStr =
    typeof query === "string"
      ? query
      : (query as { sql?: unknown } | null)?.sql;
  return typeof sqlStr === "string" && /^\s*(select|show)\b/i.test(sqlStr);
}

function createDb(uri: string) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    // mysql2 closes idle connections only when maxIdle is below connectionLimit.
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS,
  });

  // Retry a read once on another connection when its connection was lost.
  // Writes are not retried: a lost connection cannot tell whether they applied.
  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }

  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ---------------------------------------------------------------------------
// Opportunities & Sync Logs
// ---------------------------------------------------------------------------

export async function countOpportunities(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(opportunities);
  return Number(rows[0]?.count ?? 0);
}

export async function upsertOpportunitiesBatch(
  items: InsertOpportunity[]
): Promise<{ inserted: number; deduped: number }> {
  const db = await getDb();
  if (!db || items.length === 0) {
    return { inserted: 0, deduped: 0 };
  }

  // Deduplicate within the incoming batch by externalKey
  const uniqueMap = new Map<string, InsertOpportunity>();
  for (const item of items) {
    if (!uniqueMap.has(item.externalKey)) {
      uniqueMap.set(item.externalKey, item);
    }
  }
  const uniqueItems = Array.from(uniqueMap.values());
  const keys = uniqueItems.map(i => i.externalKey);

  const existingRows = await db
    .select({ externalKey: opportunities.externalKey })
    .from(opportunities)
    .where(inArray(opportunities.externalKey, keys));
  const existingSet = new Set(existingRows.map(r => r.externalKey));

  let inserted = 0;
  let deduped = items.length - uniqueItems.length;

  for (const item of uniqueItems) {
    if (existingSet.has(item.externalKey)) {
      deduped += 1;
      const isCurated = item.externalKey.startsWith("curated:");
      await db
        .update(opportunities)
        .set({
          title: item.title,
          company: item.company,
          companyLogo: item.companyLogo ?? null,
          companyDomain: item.companyDomain ?? null,
          roleType: item.roleType,
          category: item.category,
          workMode: item.workMode,
          experienceLevel: item.experienceLevel,
          location: item.location,
          compensationText: item.compensationText ?? null,
          stipendMonthlyMin: item.stipendMonthlyMin ?? null,
          stipendMonthlyMax: item.stipendMonthlyMax ?? null,
          skillsJson: item.skillsJson,
          summary: item.summary,
          description: item.description,
          applyUrl: item.applyUrl,
          ...(isCurated ? {} : { deadlineAt: item.deadlineAt ?? null }),
          isFeatured: item.isFeatured ?? false,
          updatedAt: new Date(),
        })
        .where(eq(opportunities.externalKey, item.externalKey));
    } else {
      inserted += 1;
      await db
        .insert(opportunities)
        .values(item)
        .onDuplicateKeyUpdate({
          set: {
            updatedAt: new Date(),
          },
        });
    }
  }

  return { inserted, deduped };
}

export async function listAllOpportunities(): Promise<Opportunity[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(opportunities)
    .orderBy(desc(opportunities.isFeatured), desc(opportunities.postedAt));
}

export async function getOpportunityById(
  id: number
): Promise<Opportunity | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(opportunities)
    .where(eq(opportunities.id, id))
    .limit(1);
  return rows[0];
}

export async function insertSyncLog(log: InsertSyncLog): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.insert(syncLogs).values(log);
}

export async function getRecentSyncLogs(limit = 12): Promise<SyncLog[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(syncLogs)
    .orderBy(desc(syncLogs.syncedAt))
    .limit(limit);
}

// ---------------------------------------------------------------------------
// Candidate Profile
// ---------------------------------------------------------------------------

export async function getCandidateProfile(
  userId: number
): Promise<CandidateProfile | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.userId, userId))
    .limit(1);
  return rows[0];
}

export async function upsertCandidateProfile(
  userId: number,
  data: {
    headline?: string | null;
    university?: string | null;
    graduationYear?: number | null;
    skills: string[];
    targetRoles: string[];
    preferredRoleTypes: string[];
    preferredWorkModes: string[];
    preferredLocation?: string | null;
  }
): Promise<CandidateProfile> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const payload = {
    userId,
    headline: data.headline?.trim() || null,
    university: data.university?.trim() || null,
    graduationYear: data.graduationYear ?? null,
    skillsJson: JSON.stringify(data.skills),
    targetRolesJson: JSON.stringify(data.targetRoles),
    preferredRoleTypesJson: JSON.stringify(data.preferredRoleTypes),
    preferredWorkModesJson: JSON.stringify(data.preferredWorkModes),
    preferredLocation: data.preferredLocation?.trim() || null,
    updatedAt: new Date(),
  };

  await db
    .insert(candidateProfiles)
    .values(payload)
    .onDuplicateKeyUpdate({
      set: {
        headline: payload.headline,
        university: payload.university,
        graduationYear: payload.graduationYear,
        skillsJson: payload.skillsJson,
        targetRolesJson: payload.targetRolesJson,
        preferredRoleTypesJson: payload.preferredRoleTypesJson,
        preferredWorkModesJson: payload.preferredWorkModesJson,
        preferredLocation: payload.preferredLocation,
        updatedAt: payload.updatedAt,
      },
    });

  const saved = await getCandidateProfile(userId);
  if (!saved) throw new Error("Failed to load saved candidate profile");
  return saved;
}

// ---------------------------------------------------------------------------
// Personal Application Tracker
// ---------------------------------------------------------------------------

export async function listUserApplications(
  userId: number
): Promise<Array<{ application: Application; opportunity: Opportunity }>> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      application: applications,
      opportunity: opportunities,
    })
    .from(applications)
    .innerJoin(opportunities, eq(applications.opportunityId, opportunities.id))
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.updatedAt));
  return rows;
}

export async function getUserApplicationsRaw(
  userId: number
): Promise<Application[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(applications)
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.updatedAt));
}

export async function upsertUserApplication(
  userId: number,
  data: {
    opportunityId: number;
    stage?: Application["stage"];
    notes?: string | null;
    nextStep?: string | null;
    customDeadlineAt?: Date | null;
  }
): Promise<Application> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await db
    .select()
    .from(applications)
    .where(
      and(
        eq(applications.userId, userId),
        eq(applications.opportunityId, data.opportunityId)
      )
    )
    .limit(1);

  const stage = data.stage ?? existing[0]?.stage ?? "saved";
  const isAppliedStage =
    stage === "applied" ||
    stage === "oa" ||
    stage === "interviewing" ||
    stage === "offer";
  const appliedAt =
    isAppliedStage && !existing[0]?.appliedAt
      ? new Date()
      : existing[0]?.appliedAt ?? null;

  if (existing[0]) {
    await db
      .update(applications)
      .set({
        stage,
        notes: data.notes !== undefined ? data.notes : existing[0].notes,
        nextStep:
          data.nextStep !== undefined ? data.nextStep : existing[0].nextStep,
        customDeadlineAt:
          data.customDeadlineAt !== undefined
            ? data.customDeadlineAt
            : existing[0].customDeadlineAt,
        appliedAt,
        updatedAt: new Date(),
      })
      .where(eq(applications.id, existing[0].id));

    const updated = await db
      .select()
      .from(applications)
      .where(eq(applications.id, existing[0].id))
      .limit(1);
    return updated[0]!;
  }

  await db.insert(applications).values({
    userId,
    opportunityId: data.opportunityId,
    stage,
    notes: data.notes ?? null,
    nextStep: data.nextStep ?? null,
    appliedAt,
    customDeadlineAt: data.customDeadlineAt ?? null,
  });

  const created = await db
    .select()
    .from(applications)
    .where(
      and(
        eq(applications.userId, userId),
        eq(applications.opportunityId, data.opportunityId)
      )
    )
    .limit(1);
  return created[0]!;
}

export async function updateUserApplicationById(
  userId: number,
  applicationId: number,
  patch: {
    stage?: Application["stage"];
    notes?: string | null;
    nextStep?: string | null;
    customDeadlineAt?: Date | null;
  }
): Promise<Application | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await db
    .select()
    .from(applications)
    .where(
      and(eq(applications.id, applicationId), eq(applications.userId, userId))
    )
    .limit(1);

  if (!existing[0]) return undefined;

  const nextStage = patch.stage ?? existing[0].stage;
  const isAppliedStage =
    nextStage === "applied" ||
    nextStage === "oa" ||
    nextStage === "interviewing" ||
    nextStage === "offer";
  const appliedAt =
    isAppliedStage && !existing[0].appliedAt
      ? new Date()
      : existing[0].appliedAt;

  await db
    .update(applications)
    .set({
      stage: nextStage,
      notes: patch.notes !== undefined ? patch.notes : existing[0].notes,
      nextStep:
        patch.nextStep !== undefined ? patch.nextStep : existing[0].nextStep,
      customDeadlineAt:
        patch.customDeadlineAt !== undefined
          ? patch.customDeadlineAt
          : existing[0].customDeadlineAt,
      appliedAt,
      updatedAt: new Date(),
    })
    .where(
      and(eq(applications.id, applicationId), eq(applications.userId, userId))
    );

  const updated = await db
    .select()
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  return updated[0];
}

export async function deleteUserApplication(
  userId: number,
  applicationId: number
): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db
    .delete(applications)
    .where(
      and(eq(applications.id, applicationId), eq(applications.userId, userId))
    );
  return true;
}

// ---------------------------------------------------------------------------
// Custom Job Alerts & Watchlist Rules
// ---------------------------------------------------------------------------

export async function listUserAlerts(userId: number): Promise<JobAlert[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(jobAlerts)
    .where(eq(jobAlerts.userId, userId))
    .orderBy(desc(jobAlerts.createdAt));
}

export async function createUserAlert(
  userId: number,
  data: Omit<InsertJobAlert, "id" | "userId" | "createdAt" | "updatedAt">
): Promise<JobAlert> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [result] = await db.insert(jobAlerts).values({
    ...data,
    userId,
  });

  const insertId = (result as { insertId?: number }).insertId;
  if (insertId) {
    const rows = await db
      .select()
      .from(jobAlerts)
      .where(eq(jobAlerts.id, insertId))
      .limit(1);
    if (rows[0]) return rows[0];
  }

  const latest = await db
    .select()
    .from(jobAlerts)
    .where(eq(jobAlerts.userId, userId))
    .orderBy(desc(jobAlerts.id))
    .limit(1);
  return latest[0]!;
}

export async function updateUserAlert(
  userId: number,
  alertId: number,
  patch: Partial<Omit<InsertJobAlert, "id" | "userId" | "createdAt">>
): Promise<JobAlert | undefined> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(jobAlerts)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(jobAlerts.id, alertId), eq(jobAlerts.userId, userId)));

  const rows = await db
    .select()
    .from(jobAlerts)
    .where(and(eq(jobAlerts.id, alertId), eq(jobAlerts.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function deleteUserAlert(
  userId: number,
  alertId: number
): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db
    .delete(jobAlerts)
    .where(and(eq(jobAlerts.id, alertId), eq(jobAlerts.userId, userId)));
  return true;
}

// ---------------------------------------------------------------------------
// Scheduled Sync Configs (Heartbeat)
// ---------------------------------------------------------------------------

export async function getScheduledSyncByTaskUid(
  taskUid: string
): Promise<ScheduledSyncConfig | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(scheduledSyncConfigs)
    .where(eq(scheduledSyncConfigs.taskUid, taskUid))
    .limit(1);
  return rows[0];
}

export async function listScheduledSyncConfigs(): Promise<ScheduledSyncConfig[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(scheduledSyncConfigs)
    .orderBy(desc(scheduledSyncConfigs.createdAt));
}

export async function upsertScheduledSyncConfig(
  data: Pick<
    InsertScheduledSyncConfig,
    "taskUid" | "name" | "cronExpression" | "isEnabled"
  >
): Promise<ScheduledSyncConfig | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  await db
    .insert(scheduledSyncConfigs)
    .values({
      taskUid: data.taskUid,
      name: data.name,
      cronExpression: data.cronExpression,
      isEnabled: data.isEnabled ?? true,
    })
    .onDuplicateKeyUpdate({
      set: {
        name: data.name,
        cronExpression: data.cronExpression,
        isEnabled: data.isEnabled ?? true,
        updatedAt: new Date(),
      },
    });
  return getScheduledSyncByTaskUid(data.taskUid);
}

export async function recordScheduledSyncRun(
  taskUid: string,
  status: string,
  summary: string
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db
    .update(scheduledSyncConfigs)
    .set({
      lastRunAt: new Date(),
      lastStatus: status,
      lastSummary: summary.slice(0, 1000),
      updatedAt: new Date(),
    })
    .where(eq(scheduledSyncConfigs.taskUid, taskUid));
}

// ---------------------------------------------------------------------------
// Alert Notifications (Closed-Loop Watchlist Fan-Out)
// ---------------------------------------------------------------------------

export async function listAllActiveAlerts(): Promise<JobAlert[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(jobAlerts).where(eq(jobAlerts.isActive, true));
}

export async function listProfilesByUserIds(
  userIds: number[]
): Promise<Map<number, CandidateProfile>> {
  const result = new Map<number, CandidateProfile>();
  if (userIds.length === 0) return result;
  const db = await getDb();
  if (!db) return result;
  const rows = await db
    .select()
    .from(candidateProfiles)
    .where(inArray(candidateProfiles.userId, userIds));
  for (const row of rows) {
    result.set(row.userId, row);
  }
  return result;
}

export async function insertAlertNotificationsIdempotent(
  rows: InsertAlertNotification[]
): Promise<number> {
  if (rows.length === 0) return 0;
  const db = await getDb();
  if (!db) return 0;

  let inserted = 0;
  for (const row of rows) {
    const [res] = await db.insert(alertNotifications).ignore().values(row);
    if (
      res &&
      typeof (res as { affectedRows?: number }).affectedRows === "number"
    ) {
      inserted += (res as { affectedRows: number }).affectedRows;
    }
  }
  return inserted;
}

export async function listUserNotifications(
  userId: number,
  limit = 30
): Promise<Array<{ notification: AlertNotification; opportunity: Opportunity }>> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      notification: alertNotifications,
      opportunity: opportunities,
    })
    .from(alertNotifications)
    .innerJoin(
      opportunities,
      eq(alertNotifications.opportunityId, opportunities.id)
    )
    .where(eq(alertNotifications.userId, userId))
    .orderBy(desc(alertNotifications.createdAt))
    .limit(limit);
}

export async function markNotificationRead(
  userId: number,
  notificationId: number
): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db
    .update(alertNotifications)
    .set({ isRead: true })
    .where(
      and(
        eq(alertNotifications.id, notificationId),
        eq(alertNotifications.userId, userId)
      )
    );
  return true;
}

export async function markAllNotificationsRead(userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db
    .update(alertNotifications)
    .set({ isRead: true })
    .where(
      and(
        eq(alertNotifications.userId, userId),
        eq(alertNotifications.isRead, false)
      )
    );
  return true;
}
