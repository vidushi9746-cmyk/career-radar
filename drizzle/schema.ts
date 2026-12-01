import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing Manus OAuth auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Aggregated and curated internships and job openings.
 * `externalKey` enforces deterministic deduplication across multi-source syncs.
 */
export const opportunities = mysqlTable(
  "opportunities",
  {
    id: int("id").autoincrement().primaryKey(),
    externalKey: varchar("externalKey", { length: 255 }).notNull().unique(),
    title: varchar("title", { length: 255 }).notNull(),
    company: varchar("company", { length: 160 }).notNull(),
    companyLogo: text("companyLogo"),
    companyDomain: varchar("companyDomain", { length: 160 }),
    roleType: mysqlEnum("roleType", [
      "internship",
      "full_time",
      "part_time",
      "contract",
    ])
      .default("internship")
      .notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    workMode: mysqlEnum("workMode", ["remote", "hybrid", "onsite"])
      .default("remote")
      .notNull(),
    experienceLevel: mysqlEnum("experienceLevel", [
      "student",
      "entry",
      "mid",
      "senior",
    ])
      .default("entry")
      .notNull(),
    location: varchar("location", { length: 160 }).notNull(),
    compensationText: varchar("compensationText", { length: 120 }),
    stipendMonthlyMin: int("stipendMonthlyMin"),
    stipendMonthlyMax: int("stipendMonthlyMax"),
    skillsJson: text("skillsJson").notNull(),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    applyUrl: text("applyUrl").notNull(),
    source: varchar("source", { length: 64 }).default("curated").notNull(),
    postedAt: timestamp("postedAt").defaultNow().notNull(),
    deadlineAt: timestamp("deadlineAt"),
    isFeatured: boolean("isFeatured").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("idx_opportunities_role_type").on(table.roleType),
    index("idx_opportunities_work_mode").on(table.workMode),
    index("idx_opportunities_category").on(table.category),
    index("idx_opportunities_posted_at").on(table.postedAt),
  ]
);

export type Opportunity = typeof opportunities.$inferSelect;
export type InsertOpportunity = typeof opportunities.$inferInsert;

/**
 * Candidate skill profile used for transparent skill-overlap match scoring.
 */
export const candidateProfiles = mysqlTable("candidateProfiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  headline: varchar("headline", { length: 180 }),
  university: varchar("university", { length: 180 }),
  graduationYear: int("graduationYear"),
  skillsJson: text("skillsJson").notNull(),
  targetRolesJson: text("targetRolesJson").notNull(),
  preferredRoleTypesJson: text("preferredRoleTypesJson").notNull(),
  preferredWorkModesJson: text("preferredWorkModesJson").notNull(),
  preferredLocation: varchar("preferredLocation", { length: 120 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CandidateProfile = typeof candidateProfiles.$inferSelect;
export type InsertCandidateProfile = typeof candidateProfiles.$inferInsert;

/**
 * Personal application pipeline tracker (Saved -> Applied -> OA -> Interviewing -> Offer -> Rejected).
 */
export const applications = mysqlTable(
  "applications",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    opportunityId: int("opportunityId")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    stage: mysqlEnum("stage", [
      "saved",
      "applied",
      "oa",
      "interviewing",
      "offer",
      "rejected",
    ])
      .default("saved")
      .notNull(),
    notes: text("notes"),
    nextStep: varchar("nextStep", { length: 255 }),
    appliedAt: timestamp("appliedAt"),
    customDeadlineAt: timestamp("customDeadlineAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("uniq_user_opportunity").on(table.userId, table.opportunityId),
    index("idx_applications_user_stage").on(table.userId, table.stage),
  ]
);

export type Application = typeof applications.$inferSelect;
export type InsertApplication = typeof applications.$inferInsert;

/**
 * Custom watchlist & job alert rules per user.
 */
export const jobAlerts = mysqlTable(
  "jobAlerts",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    keywords: varchar("keywords", { length: 255 }).default("").notNull(),
    roleType: varchar("roleType", { length: 32 }).default("all").notNull(),
    category: varchar("category", { length: 80 }).default("all").notNull(),
    workMode: varchar("workMode", { length: 32 }).default("all").notNull(),
    experienceLevel: varchar("experienceLevel", { length: 32 })
      .default("all")
      .notNull(),
    skillsJson: text("skillsJson").notNull(),
    minMatchScore: int("minMatchScore").default(0).notNull(),
    isActive: boolean("isActive").default(true).notNull(),
    lastCheckedAt: timestamp("lastCheckedAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("idx_job_alerts_user").on(table.userId)]
);

export type JobAlert = typeof jobAlerts.$inferSelect;
export type InsertJobAlert = typeof jobAlerts.$inferInsert;

/**
 * Telemetry logs for multi-source opportunity synchronization runs.
 */
export const syncLogs = mysqlTable("syncLogs", {
  id: int("id").autoincrement().primaryKey(),
  source: varchar("source", { length: 64 }).notNull(),
  status: mysqlEnum("status", ["success", "partial", "failed"]).notNull(),
  fetchedCount: int("fetchedCount").default(0).notNull(),
  insertedCount: int("insertedCount").default(0).notNull(),
  dedupedCount: int("dedupedCount").default(0).notNull(),
  message: text("message"),
  syncedAt: timestamp("syncedAt").defaultNow().notNull(),
});

export type SyncLog = typeof syncLogs.$inferSelect;
export type InsertSyncLog = typeof syncLogs.$inferInsert;

/**
 * Persisted Heartbeat scheduled sync registration keyed by platform taskUid.
 */
export const scheduledSyncConfigs = mysqlTable("scheduledSyncConfigs", {
  id: int("id").autoincrement().primaryKey(),
  taskUid: varchar("taskUid", { length: 128 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  cronExpression: varchar("cronExpression", { length: 64 }).notNull(),
  isEnabled: boolean("isEnabled").default(true).notNull(),
  lastRunAt: timestamp("lastRunAt"),
  lastStatus: varchar("lastStatus", { length: 32 }),
  lastSummary: text("lastSummary"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ScheduledSyncConfig = typeof scheduledSyncConfigs.$inferSelect;
export type InsertScheduledSyncConfig = typeof scheduledSyncConfigs.$inferInsert;

/**
 * Closed-loop watchlist alert notification inbox.
 * Unique (userId, alertId, opportunityId) enforces idempotent fan-out across retries.
 */
export const alertNotifications = mysqlTable(
  "alertNotifications",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    alertId: int("alertId")
      .notNull()
      .references(() => jobAlerts.id, { onDelete: "cascade" }),
    opportunityId: int("opportunityId")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    alertName: varchar("alertName", { length: 120 }).notNull(),
    matchScore: int("matchScore").default(0).notNull(),
    isRead: boolean("isRead").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    uniqueIndex("alert_notifications_user_alert_opp_uniq").on(
      table.userId,
      table.alertId,
      table.opportunityId
    ),
    index("alert_notifications_user_read_idx").on(table.userId, table.isRead),
  ]
);

export type AlertNotification = typeof alertNotifications.$inferSelect;
export type InsertAlertNotification = typeof alertNotifications.$inferInsert;
