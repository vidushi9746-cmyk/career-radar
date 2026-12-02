import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import {
  APPLICATION_STAGES,
  computeMatchScore,
  matchesAlertRule,
  parseJsonStringArray,
  type CandidateMatchInput,
} from "../shared/matching.js";
import type { Application, CandidateProfile, Opportunity } from "../drizzle/schema.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import { systemRouter } from "./_core/systemRouter.js";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import {
  createUserAlert,
  deleteUserAlert,
  deleteUserApplication,
  getCandidateProfile,
  getOpportunityById,
  getRecentSyncLogs,
  getUserApplicationsRaw,
  listAllOpportunities,
  listScheduledSyncConfigs,
  listUserAlerts,
  listUserApplications,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateUserAlert,
  updateUserApplicationById,
  upsertCandidateProfile,
  upsertUserApplication,
} from "./db.js";
import { analyzeRoleFitGap, parseResumeProfile } from "./services/aiCareer.js";
import { runAlertFanout } from "./services/alertFanout.js";
import { ensureCuratedSeedLoaded, runMultiSourceSync } from "./services/jobSync.js";

const stageEnum = z.enum([
  "saved",
  "applied",
  "oa",
  "interviewing",
  "offer",
  "rejected",
]);

function serializeProfile(profile: CandidateProfile | undefined) {
  if (!profile) {
    return {
      headline: "",
      university: "",
      graduationYear: null as number | null,
      skills: [] as string[],
      targetRoles: [] as string[],
      preferredRoleTypes: ["internship", "full_time"] as string[],
      preferredWorkModes: ["remote", "hybrid"] as string[],
      preferredLocation: "",
      isPersisted: false,
    };
  }
  return {
    headline: profile.headline ?? "",
    university: profile.university ?? "",
    graduationYear: profile.graduationYear ?? null,
    skills: parseJsonStringArray(profile.skillsJson),
    targetRoles: parseJsonStringArray(profile.targetRolesJson),
    preferredRoleTypes: parseJsonStringArray(profile.preferredRoleTypesJson),
    preferredWorkModes: parseJsonStringArray(profile.preferredWorkModesJson),
    preferredLocation: profile.preferredLocation ?? "",
    isPersisted: true,
  };
}

function buildMatchInput(
  profile: CandidateProfile | undefined,
  guestSkills?: string[]
): CandidateMatchInput | null {
  if (profile) {
    return {
      skills: parseJsonStringArray(profile.skillsJson),
      targetRoles: parseJsonStringArray(profile.targetRolesJson),
      preferredRoleTypes: parseJsonStringArray(profile.preferredRoleTypesJson),
      preferredWorkModes: parseJsonStringArray(profile.preferredWorkModesJson),
    };
  }
  if (guestSkills && guestSkills.length > 0) {
    return { skills: guestSkills };
  }
  return null;
}

function enrichOpportunity(
  opp: Opportunity,
  matchInput: CandidateMatchInput | null,
  trackedApp?: Application
) {
  const skills = parseJsonStringArray(opp.skillsJson);
  const match = computeMatchScore(matchInput, {
    skills,
    category: opp.category,
    roleType: opp.roleType,
    workMode: opp.workMode,
  });

  return {
    id: opp.id,
    externalKey: opp.externalKey,
    title: opp.title,
    company: opp.company,
    companyLogo: opp.companyLogo,
    companyDomain: opp.companyDomain,
    roleType: opp.roleType,
    category: opp.category,
    workMode: opp.workMode,
    experienceLevel: opp.experienceLevel,
    location: opp.location,
    compensationText: opp.compensationText,
    stipendMonthlyMin: opp.stipendMonthlyMin,
    stipendMonthlyMax: opp.stipendMonthlyMax,
    skills,
    summary: opp.summary,
    description: opp.description,
    applyUrl: opp.applyUrl,
    source: opp.source,
    postedAt: opp.postedAt,
    deadlineAt: opp.deadlineAt,
    isFeatured: opp.isFeatured,
    match,
    application: trackedApp
      ? {
          id: trackedApp.id,
          stage: trackedApp.stage,
          notes: trackedApp.notes ?? "",
          nextStep: trackedApp.nextStep ?? "",
          appliedAt: trackedApp.appliedAt,
          customDeadlineAt: trackedApp.customDeadlineAt,
          updatedAt: trackedApp.updatedAt,
        }
      : null,
  };
}

// Gentle server-side cooldown so public sync button stays responsive without hammering external APIs
let lastLiveSyncTimestamp = 0;

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  opportunities: router({
    list: publicProcedure
      .input(
        z
          .object({
            search: z.string().max(160).optional(),
            roleType: z.string().optional(),
            category: z.string().optional(),
            workMode: z.string().optional(),
            experienceLevel: z.string().optional(),
            location: z.string().max(120).optional(),
            minStipendMonthly: z.number().min(0).max(50000).optional(),
            maxStipendMonthly: z.number().min(0).max(50000).optional(),
            deadlineWindow: z.enum(["all", "7d", "14d", "30d"]).optional(),
            source: z.string().optional(),
            sortBy: z
              .enum(["newest", "match", "compensation", "deadline"])
              .optional(),
            guestSkills: z.array(z.string().max(50)).max(40).optional(),
          })
          .optional()
      )
      .query(async ({ ctx, input }) => {
        await ensureCuratedSeedLoaded();

        const [allOpps, profile, userApps, recentLogs] = await Promise.all([
          listAllOpportunities(),
          ctx.user ? getCandidateProfile(ctx.user.id) : Promise.resolve(undefined),
          ctx.user ? getUserApplicationsRaw(ctx.user.id) : Promise.resolve([]),
          getRecentSyncLogs(8),
        ]);

        const appByOppId = new Map<number, Application>();
        for (const app of userApps) {
          appByOppId.set(app.opportunityId, app);
        }

        const matchInput = buildMatchInput(profile, input?.guestSkills);
        const enrichedAll = allOpps.map(opp =>
          enrichOpportunity(opp, matchInput, appByOppId.get(opp.id))
        );

        // Compute dynamic facet counts from full catalog
        const categoryCounts: Record<string, number> = {};
        const sourceCounts: Record<string, number> = {};
        const roleTypeCounts: Record<string, number> = {};
        const workModeCounts: Record<string, number> = {};

        for (const opp of enrichedAll) {
          categoryCounts[opp.category] = (categoryCounts[opp.category] ?? 0) + 1;
          sourceCounts[opp.source] = (sourceCounts[opp.source] ?? 0) + 1;
          roleTypeCounts[opp.roleType] = (roleTypeCounts[opp.roleType] ?? 0) + 1;
          workModeCounts[opp.workMode] = (workModeCounts[opp.workMode] ?? 0) + 1;
        }

        // Apply multi-facet filters
        const searchTerm = input?.search?.trim().toLowerCase() ?? "";
        const locationTerm = input?.location?.trim().toLowerCase() ?? "";
        const nowMs = Date.now();
        const dayMs = 24 * 60 * 60 * 1000;

        let filtered = enrichedAll.filter(opp => {
          if (input?.roleType && input.roleType !== "all" && opp.roleType !== input.roleType) {
            return false;
          }
          if (input?.category && input.category !== "all" && opp.category !== input.category) {
            return false;
          }
          if (input?.workMode && input.workMode !== "all" && opp.workMode !== input.workMode) {
            return false;
          }
          if (
            input?.experienceLevel &&
            input.experienceLevel !== "all" &&
            opp.experienceLevel !== input.experienceLevel
          ) {
            return false;
          }
          if (input?.source && input.source !== "all" && opp.source !== input.source) {
            return false;
          }
          if (locationTerm && !opp.location.toLowerCase().includes(locationTerm)) {
            return false;
          }
          if (input?.minStipendMonthly && input.minStipendMonthly > 0) {
            const compVal = opp.stipendMonthlyMax ?? opp.stipendMonthlyMin ?? 0;
            if (compVal < input.minStipendMonthly) return false;
          }
          if (input?.maxStipendMonthly && input.maxStipendMonthly > 0) {
            const compFloor = opp.stipendMonthlyMin ?? opp.stipendMonthlyMax;
            if (compFloor === null || compFloor > input.maxStipendMonthly) return false;
          }
          if (input?.deadlineWindow && input.deadlineWindow !== "all") {
            if (!opp.deadlineAt) return false;
            const days = input.deadlineWindow === "7d" ? 7 : input.deadlineWindow === "14d" ? 14 : 30;
            const diff = opp.deadlineAt.getTime() - nowMs;
            if (diff < 0 || diff > days * dayMs) return false;
          }
          if (searchTerm) {
            const haystack = `${opp.title} ${opp.company} ${opp.location} ${opp.category} ${opp.summary} ${opp.skills.join(" ")}`.toLowerCase();
            const terms = searchTerm.split(/\s+/).filter(Boolean);
            if (!terms.every(t => haystack.includes(t))) return false;
          }
          return true;
        });

        // Sort
        const sortBy = input?.sortBy ?? "newest";
        filtered = [...filtered].sort((a, b) => {
          if (sortBy === "match") {
            return b.match.score - a.match.score || b.postedAt.getTime() - a.postedAt.getTime();
          }
          if (sortBy === "compensation") {
            const aComp = a.stipendMonthlyMax ?? a.stipendMonthlyMin ?? -1;
            const bComp = b.stipendMonthlyMax ?? b.stipendMonthlyMin ?? -1;
            return bComp - aComp || b.postedAt.getTime() - a.postedAt.getTime();
          }
          if (sortBy === "deadline") {
            const aDead = a.deadlineAt ? a.deadlineAt.getTime() : Number.MAX_SAFE_INTEGER;
            const bDead = b.deadlineAt ? b.deadlineAt.getTime() : Number.MAX_SAFE_INTEGER;
            return aDead - bDead;
          }
          // newest (featured slightly boosted only when same day, otherwise pure recency)
          return b.postedAt.getTime() - a.postedAt.getTime();
        });

        return {
          items: filtered,
          totalCatalogCount: enrichedAll.length,
          filteredCount: filtered.length,
          facets: {
            categories: categoryCounts,
            sources: sourceCounts,
            roleTypes: roleTypeCounts,
            workModes: workModeCounts,
          },
          lastSyncedAt: recentLogs[0]?.syncedAt ?? null,
          recentSyncLogs: recentLogs.slice(0, 4),
          hasActiveProfile: Boolean(matchInput && matchInput.skills.length > 0),
        };
      }),

    byId: publicProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          guestSkills: z.array(z.string().max(50)).max(40).optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        await ensureCuratedSeedLoaded();
        const opp = await getOpportunityById(input.id);
        if (!opp) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Opportunity not found",
          });
        }

        const [profile, userApps] = await Promise.all([
          ctx.user ? getCandidateProfile(ctx.user.id) : Promise.resolve(undefined),
          ctx.user ? getUserApplicationsRaw(ctx.user.id) : Promise.resolve([]),
        ]);
        const trackedApp = userApps.find(a => a.opportunityId === opp.id);
        const matchInput = buildMatchInput(profile, input.guestSkills);

        return {
          ...enrichOpportunity(opp, matchInput, trackedApp),
          hasActiveProfile: Boolean(matchInput && matchInput.skills.length > 0),
        };
      }),

    syncNow: publicProcedure
      .input(z.object({ includeLiveApis: z.boolean().optional() }).optional())
      .mutation(async ({ input }) => {
        const now = Date.now();
        const includeLive = input?.includeLiveApis ?? true;
        if (includeLive && now - lastLiveSyncTimestamp < 12_000) {
          const recent = await getRecentSyncLogs(4);
          return {
            totalFetched: recent.reduce((s, r) => s + r.fetchedCount, 0),
            totalInserted: 0,
            totalDeduped: recent.reduce((s, r) => s + r.dedupedCount, 0),
            newNotifications: 0,
            reports: recent.map(r => ({
              source: r.source,
              status: r.status,
              fetchedCount: r.fetchedCount,
              insertedCount: r.insertedCount,
              dedupedCount: r.dedupedCount,
              message: "Recently synced — showing cached telemetry.",
            })),
            syncedAt: new Date().toISOString(),
            throttled: true,
          };
        }
        lastLiveSyncTimestamp = now;
        const result = await runMultiSourceSync(includeLive);
        return { ...result, throttled: false };
      }),

    syncStatus: publicProcedure.query(async () => {
      await ensureCuratedSeedLoaded();
      const [logs, all, schedules] = await Promise.all([
        getRecentSyncLogs(10),
        listAllOpportunities(),
        listScheduledSyncConfigs(),
      ]);
      const bySource: Record<string, number> = {};
      for (const item of all) {
        bySource[item.source] = (bySource[item.source] ?? 0) + 1;
      }
      return {
        totalCount: all.length,
        bySource,
        logs,
        dailySchedule: schedules[0] ?? null,
      };
    }),
  }),

  profile: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const profile = await getCandidateProfile(ctx.user.id);
      return serializeProfile(profile);
    }),

    upsert: protectedProcedure
      .input(
        z.object({
          headline: z.string().max(180).optional().nullable(),
          university: z.string().max(180).optional().nullable(),
          graduationYear: z.number().int().min(2000).max(2035).optional().nullable(),
          skills: z.array(z.string().trim().min(1).max(50)).max(40),
          targetRoles: z.array(z.string().trim().min(1).max(80)).max(12),
          preferredRoleTypes: z.array(z.string().trim().min(1).max(32)).max(6),
          preferredWorkModes: z.array(z.string().trim().min(1).max(32)).max(4),
          preferredLocation: z.string().max(120).optional().nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const dedupedSkills = Array.from(
          new Map(input.skills.map(s => [s.toLowerCase(), s])).values()
        );
        const saved = await upsertCandidateProfile(ctx.user.id, {
          ...input,
          skills: dedupedSkills,
        });
        return serializeProfile(saved);
      }),
  }),

  applications: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const [rows, profile] = await Promise.all([
        listUserApplications(ctx.user.id),
        getCandidateProfile(ctx.user.id),
      ]);
      const matchInput = buildMatchInput(profile);
      return rows.map(({ application, opportunity }) => ({
        id: application.id,
        stage: application.stage,
        notes: application.notes ?? "",
        nextStep: application.nextStep ?? "",
        appliedAt: application.appliedAt,
        customDeadlineAt: application.customDeadlineAt,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        opportunity: enrichOpportunity(opportunity, matchInput, application),
      }));
    }),

    save: protectedProcedure
      .input(
        z.object({
          opportunityId: z.number().int().positive(),
          stage: stageEnum.optional(),
          notes: z.string().max(4000).optional().nullable(),
          nextStep: z.string().max(255).optional().nullable(),
          customDeadlineAt: z.string().datetime().optional().nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const opp = await getOpportunityById(input.opportunityId);
        if (!opp) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Opportunity not found",
          });
        }
        return upsertUserApplication(ctx.user.id, {
          opportunityId: input.opportunityId,
          stage: input.stage,
          notes: input.notes,
          nextStep: input.nextStep,
          customDeadlineAt: input.customDeadlineAt
            ? new Date(input.customDeadlineAt)
            : input.customDeadlineAt === null
              ? null
              : undefined,
        });
      }),

    updateStage: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          stage: stageEnum,
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await updateUserApplicationById(ctx.user.id, input.id, {
          stage: input.stage,
        });
        if (!updated) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Tracked application not found",
          });
        }
        return updated;
      }),

    updateDetails: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          stage: stageEnum.optional(),
          notes: z.string().max(4000).optional().nullable(),
          nextStep: z.string().max(255).optional().nullable(),
          customDeadlineAt: z.string().datetime().optional().nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await updateUserApplicationById(ctx.user.id, input.id, {
          stage: input.stage,
          notes: input.notes,
          nextStep: input.nextStep,
          customDeadlineAt: input.customDeadlineAt
            ? new Date(input.customDeadlineAt)
            : input.customDeadlineAt === null
              ? null
              : undefined,
        });
        if (!updated) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Tracked application not found",
          });
        }
        return updated;
      }),

    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await deleteUserApplication(ctx.user.id, input.id);
        return { success: true } as const;
      }),
  }),

  alerts: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      await ensureCuratedSeedLoaded();
      const [alerts, allOpps, profile, userApps] = await Promise.all([
        listUserAlerts(ctx.user.id),
        listAllOpportunities(),
        getCandidateProfile(ctx.user.id),
        getUserApplicationsRaw(ctx.user.id),
      ]);

      const appByOppId = new Map<number, Application>();
      for (const app of userApps) {
        appByOppId.set(app.opportunityId, app);
      }

      const matchInput = buildMatchInput(profile);
      const enrichedOpps = allOpps.map(o =>
        enrichOpportunity(o, matchInput, appByOppId.get(o.id))
      );

      const rulesWithMatches = alerts.map(alert => {
        const skills = parseJsonStringArray(alert.skillsJson);
        const matches = enrichedOpps.filter(opp =>
          matchesAlertRule(
            {
              keywords: alert.keywords,
              roleType: alert.roleType,
              category: alert.category,
              workMode: alert.workMode,
              experienceLevel: alert.experienceLevel,
              skills,
              minMatchScore: alert.minMatchScore,
            },
            {
              title: opp.title,
              company: opp.company,
              summary: opp.summary,
              location: opp.location,
              roleType: opp.roleType,
              category: opp.category,
              workMode: opp.workMode,
              experienceLevel: opp.experienceLevel,
              skills: opp.skills,
              matchScore: opp.match.score,
            }
          )
        );

        return {
          id: alert.id,
          name: alert.name,
          keywords: alert.keywords,
          roleType: alert.roleType,
          category: alert.category,
          workMode: alert.workMode,
          experienceLevel: alert.experienceLevel,
          skills,
          minMatchScore: alert.minMatchScore,
          isActive: alert.isActive,
          lastCheckedAt: alert.lastCheckedAt,
          createdAt: alert.createdAt,
          matchedCount: matches.length,
          matchedOpportunityIds: matches.map(m => m.id),
        };
      });

      // Combined deduplicated alert feed from all ACTIVE rules
      const matchedMap = new Map<
        number,
        {
          opportunity: (typeof enrichedOpps)[number];
          matchedRuleNames: string[];
        }
      >();
      for (const rule of rulesWithMatches) {
        if (!rule.isActive) continue;
        for (const oppId of rule.matchedOpportunityIds) {
          const opp = enrichedOpps.find(o => o.id === oppId);
          if (!opp) continue;
          const existing = matchedMap.get(oppId);
          if (existing) {
            existing.matchedRuleNames.push(rule.name);
          } else {
            matchedMap.set(oppId, {
              opportunity: opp,
              matchedRuleNames: [rule.name],
            });
          }
        }
      }

      const combinedFeed = Array.from(matchedMap.values()).sort(
        (a, b) =>
          b.opportunity.postedAt.getTime() - a.opportunity.postedAt.getTime()
      );

      return {
        rules: rulesWithMatches,
        combinedFeed,
        hasActiveProfile: Boolean(matchInput && matchInput.skills.length > 0),
      };
    }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string().trim().min(2).max(120),
          keywords: z.string().max(255).default(""),
          roleType: z.string().default("all"),
          category: z.string().default("all"),
          workMode: z.string().default("all"),
          experienceLevel: z.string().default("all"),
          skills: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
          minMatchScore: z.number().int().min(0).max(100).default(0),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const created = await createUserAlert(ctx.user.id, {
          name: input.name,
          keywords: input.keywords,
          roleType: input.roleType,
          category: input.category,
          workMode: input.workMode,
          experienceLevel: input.experienceLevel,
          skillsJson: JSON.stringify(input.skills),
          minMatchScore: input.minMatchScore,
          isActive: true,
          lastCheckedAt: new Date(),
        });
        await runAlertFanout({ userId: ctx.user.id }).catch(() => null);
        return created;
      }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().trim().min(2).max(120),
          keywords: z.string().max(255).default(""),
          roleType: z.string().default("all"),
          category: z.string().default("all"),
          workMode: z.string().default("all"),
          experienceLevel: z.string().default("all"),
          skills: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
          minMatchScore: z.number().int().min(0).max(100).default(0),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await updateUserAlert(ctx.user.id, input.id, {
          name: input.name,
          keywords: input.keywords,
          roleType: input.roleType,
          category: input.category,
          workMode: input.workMode,
          experienceLevel: input.experienceLevel,
          skillsJson: JSON.stringify(input.skills),
          minMatchScore: input.minMatchScore,
        });
        if (!updated) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Alert not found" });
        }
        await runAlertFanout({ userId: ctx.user.id }).catch(() => null);
        return updated;
      }),

    toggle: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          isActive: z.boolean(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await updateUserAlert(ctx.user.id, input.id, {
          isActive: input.isActive,
        });
        if (!updated) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Alert not found" });
        }
        return updated;
      }),

    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await deleteUserAlert(ctx.user.id, input.id);
        return { success: true } as const;
      }),
  }),

  analytics: router({
    summary: publicProcedure.query(async ({ ctx }) => {
      await ensureCuratedSeedLoaded();
      const [allOpps, userAppRows, profile] = await Promise.all([
        listAllOpportunities(),
        ctx.user ? listUserApplications(ctx.user.id) : Promise.resolve([]),
        ctx.user ? getCandidateProfile(ctx.user.id) : Promise.resolve(undefined),
      ]);

      // Market-wide analytics
      const skillFreq = new Map<string, number>();
      const categoryFreq = new Map<string, number>();
      const workModeFreq = new Map<string, number>();
      const roleTypeFreq = new Map<string, number>();
      const sourceFreq = new Map<string, number>();

      for (const opp of allOpps) {
        const skills = parseJsonStringArray(opp.skillsJson);
        for (const s of skills) {
          skillFreq.set(s, (skillFreq.get(s) ?? 0) + 1);
        }
        categoryFreq.set(opp.category, (categoryFreq.get(opp.category) ?? 0) + 1);
        workModeFreq.set(opp.workMode, (workModeFreq.get(opp.workMode) ?? 0) + 1);
        roleTypeFreq.set(opp.roleType, (roleTypeFreq.get(opp.roleType) ?? 0) + 1);
        sourceFreq.set(opp.source, (sourceFreq.get(opp.source) ?? 0) + 1);
      }

      const topSkills = Array.from(skillFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([skill, count]) => ({
          skill,
          count,
          percentage:
            allOpps.length > 0 ? Math.round((count / allOpps.length) * 100) : 0,
        }));

      const categoryDistribution = Array.from(categoryFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([category, count]) => ({ category, count }));

      const workModeDistribution = ["remote", "hybrid", "onsite"].map(mode => ({
        mode,
        label: mode === "remote" ? "Remote" : mode === "hybrid" ? "Hybrid" : "On-site",
        count: workModeFreq.get(mode) ?? 0,
      }));

      const roleTypeDistribution = [
        { roleType: "internship", label: "Internships", count: roleTypeFreq.get("internship") ?? 0 },
        { roleType: "full_time", label: "Full-Time", count: roleTypeFreq.get("full_time") ?? 0 },
        { roleType: "part_time", label: "Part-Time", count: roleTypeFreq.get("part_time") ?? 0 },
        { roleType: "contract", label: "Contract", count: roleTypeFreq.get("contract") ?? 0 },
      ].filter(item => item.count > 0 || item.roleType === "internship" || item.roleType === "full_time");

      // Personal pipeline analytics (authenticated users)
      let personal = null;
      if (ctx.user) {
        const matchInput = buildMatchInput(profile);
        const stageCounts: Record<string, number> = {};
        for (const s of APPLICATION_STAGES) {
          stageCounts[s.value] = 0;
        }
        for (const row of userAppRows) {
          stageCounts[row.application.stage] =
            (stageCounts[row.application.stage] ?? 0) + 1;
        }

        const funnel = APPLICATION_STAGES.map(s => ({
          stage: s.value,
          label: s.shortLabel,
          fullLabel: s.label,
          count: stageCounts[s.value] ?? 0,
        }));

        // Weekly activity over last 6 weeks
        const now = new Date();
        const weekMs = 7 * 24 * 60 * 60 * 1000;
        const weeklyActivity = Array.from({ length: 6 }, (_, idx) => {
          const weeksAgo = 5 - idx;
          const end = new Date(now.getTime() - weeksAgo * weekMs);
          const start = new Date(end.getTime() - weekMs);
          const label =
            weeksAgo === 0
              ? "This wk"
              : `${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
          const saved = userAppRows.filter(
            r => r.application.createdAt >= start && r.application.createdAt <= end
          ).length;
          const applied = userAppRows.filter(
            r =>
              r.application.appliedAt &&
              r.application.appliedAt >= start &&
              r.application.appliedAt <= end
          ).length;
          return { week: label, saved, applied };
        });

        const totalAppliedOrBeyond =
          (stageCounts["applied"] ?? 0) +
          (stageCounts["oa"] ?? 0) +
          (stageCounts["interviewing"] ?? 0) +
          (stageCounts["offer"] ?? 0) +
          (stageCounts["rejected"] ?? 0);

        const activeInterviewsOrOffers =
          (stageCounts["oa"] ?? 0) +
          (stageCounts["interviewing"] ?? 0) +
          (stageCounts["offer"] ?? 0);

        const responseRate =
          totalAppliedOrBeyond > 0
            ? Math.round((activeInterviewsOrOffers / totalAppliedOrBeyond) * 100)
            : 0;

        const matchScores = userAppRows.map(r =>
          computeMatchScore(matchInput, {
            skills: parseJsonStringArray(r.opportunity.skillsJson),
            category: r.opportunity.category,
            roleType: r.opportunity.roleType,
            workMode: r.opportunity.workMode,
          }).score
        );
        const avgMatchScore =
          matchScores.length > 0
            ? Math.round(
                matchScores.reduce((a, b) => a + b, 0) / matchScores.length
              )
            : 0;

        // Upcoming deadlines (next 14 days)
        const nowMs = Date.now();
        const upcomingDeadlines = userAppRows
          .map(r => {
            const effectiveDeadline =
              r.application.customDeadlineAt ?? r.opportunity.deadlineAt;
            return {
              applicationId: r.application.id,
              opportunityId: r.opportunity.id,
              title: r.opportunity.title,
              company: r.opportunity.company,
              stage: r.application.stage,
              deadlineAt: effectiveDeadline,
            };
          })
          .filter(
            item =>
              item.deadlineAt &&
              item.deadlineAt.getTime() >= nowMs &&
              item.deadlineAt.getTime() <= nowMs + 14 * 24 * 60 * 60 * 1000 &&
              item.stage !== "rejected" &&
              item.stage !== "offer"
          )
          .sort(
            (a, b) =>
              (a.deadlineAt?.getTime() ?? 0) - (b.deadlineAt?.getTime() ?? 0)
          )
          .slice(0, 6);

        personal = {
          totalTracked: userAppRows.length,
          totalAppliedOrBeyond,
          interviewsAndOffers: activeInterviewsOrOffers,
          offersCount: stageCounts["offer"] ?? 0,
          responseRate,
          avgMatchScore,
          funnel,
          weeklyActivity,
          upcomingDeadlines,
        };
      }

      return {
        market: {
          totalListings: allOpps.length,
          internshipsCount: roleTypeFreq.get("internship") ?? 0,
          fullTimeCount: roleTypeFreq.get("full_time") ?? 0,
          remoteCount: workModeFreq.get("remote") ?? 0,
          sourcesCount: sourceFreq.size,
          topSkills,
          categoryDistribution,
          workModeDistribution,
          roleTypeDistribution,
        },
        personal,
      };
    }),
  }),

  notifications: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const rows = await listUserNotifications(ctx.user.id, 30);
      const items = rows.map(({ notification, opportunity }) => ({
        id: notification.id,
        alertId: notification.alertId,
        alertName: notification.alertName,
        opportunityId: notification.opportunityId,
        matchScore: notification.matchScore,
        isRead: notification.isRead,
        createdAt: notification.createdAt,
        opportunity: {
          id: opportunity.id,
          title: opportunity.title,
          company: opportunity.company,
          roleType: opportunity.roleType,
          workMode: opportunity.workMode,
          location: opportunity.location,
          source: opportunity.source,
          compensationText: opportunity.compensationText,
        },
      }));
      const unreadCount = items.filter(item => !item.isRead).length;
      return { items, unreadCount };
    }),

    markRead: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await markNotificationRead(ctx.user.id, input.id);
        return { success: true } as const;
      }),

    markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
      await markAllNotificationsRead(ctx.user.id);
      return { success: true } as const;
    }),
  }),

  ai: router({
    parseResume: publicProcedure
      .input(
        z.object({
          pdfBase64: z.string().max(7_000_000).optional(),
          resumeText: z.string().max(35_000).optional(),
        })
      )
      .mutation(async ({ input }) => {
        if (!input.pdfBase64 && !input.resumeText?.trim()) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Provide a PDF resume upload or paste resume text.",
          });
        }
        try {
          return await parseResumeProfile(input);
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              err instanceof Error
                ? err.message
                : "Could not parse the uploaded resume.",
          });
        }
      }),

    analyzeRoleFit: publicProcedure
      .input(
        z.object({
          opportunityId: z.number().int().positive(),
          candidateSkills: z.array(z.string().trim().max(50)).max(40).optional(),
          candidateHeadline: z.string().max(200).optional(),
          targetRoles: z.array(z.string().trim().max(80)).max(12).optional(),
          preferredWorkModes: z.array(z.string().trim().max(32)).max(4).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureCuratedSeedLoaded();
        const opp = await getOpportunityById(input.opportunityId);
        if (!opp) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Opportunity not found",
          });
        }

        const savedProfile =
          ctx.user && !input.candidateSkills
            ? await getCandidateProfile(ctx.user.id)
            : undefined;

        const skills =
          input.candidateSkills ??
          (savedProfile ? parseJsonStringArray(savedProfile.skillsJson) : []);
        const targetRoles =
          input.targetRoles ??
          (savedProfile
            ? parseJsonStringArray(savedProfile.targetRolesJson)
            : []);
        const preferredWorkModes =
          input.preferredWorkModes ??
          (savedProfile
            ? parseJsonStringArray(savedProfile.preferredWorkModesJson)
            : []);
        const headline =
          input.candidateHeadline ?? savedProfile?.headline ?? "";

        if (skills.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Add skills to your Profile (or turn on Demo Mode) before running AI Gap Analysis.",
          });
        }

        const oppSkills = parseJsonStringArray(opp.skillsJson);
        const match = computeMatchScore(
          {
            skills,
            targetRoles,
            preferredWorkModes,
          },
          {
            skills: oppSkills,
            category: opp.category,
            roleType: opp.roleType,
            workMode: opp.workMode,
          }
        );

        const analysis = await analyzeRoleFitGap({
          title: opp.title,
          company: opp.company,
          category: opp.category,
          description: opp.description,
          requiredSkills: oppSkills,
          candidateSkills: skills,
          candidateHeadline: headline,
          matchScore: match.score,
        });

        return {
          opportunityId: opp.id,
          match,
          analysis,
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;
