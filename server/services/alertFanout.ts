import type { InsertAlertNotification } from "../../drizzle/schema.js";
import {
  computeMatchScore,
  matchesAlertRule,
  parseJsonStringArray,
} from "../../shared/matching.js";
import {
  insertAlertNotificationsIdempotent,
  listAllActiveAlerts,
  listAllOpportunities,
  listProfilesByUserIds,
  listUserAlerts,
} from "../db.js";

export interface AlertFanoutSummary {
  evaluatedRules: number;
  matchedPairs: number;
  newNotifications: number;
}

/**
 * Evaluates active watchlist alerts against active opportunities and persists
 * unseen matches idempotently into `alertNotifications` (keyed by userId+alertId+opportunityId).
 */
export async function runAlertFanout(options?: {
  userId?: number;
  maxPerRule?: number;
}): Promise<AlertFanoutSummary> {
  const maxPerRule = options?.maxPerRule ?? 8;
  const alerts = options?.userId
    ? (await listUserAlerts(options.userId)).filter(a => a.isActive)
    : await listAllActiveAlerts();

  if (alerts.length === 0) {
    return { evaluatedRules: 0, matchedPairs: 0, newNotifications: 0 };
  }

  const [opportunities, profilesByUser] = await Promise.all([
    listAllOpportunities(),
    listProfilesByUserIds(Array.from(new Set(alerts.map(a => a.userId)))),
  ]);

  if (opportunities.length === 0) {
    return { evaluatedRules: alerts.length, matchedPairs: 0, newNotifications: 0 };
  }

  const candidateNotifications: InsertAlertNotification[] = [];

  for (const alert of alerts) {
    const profile = profilesByUser.get(alert.userId);
    const candidateInput = {
      skills: parseJsonStringArray(profile?.skillsJson),
      targetRoles: parseJsonStringArray(profile?.targetRolesJson),
      preferredWorkModes: parseJsonStringArray(profile?.preferredWorkModesJson),
      preferredRoleTypes: parseJsonStringArray(profile?.preferredRoleTypesJson),
    };
    const ruleSkills = parseJsonStringArray(alert.skillsJson);
    let ruleMatches = 0;

    for (const opp of opportunities) {
      if (ruleMatches >= maxPerRule) break;
      const oppSkills = parseJsonStringArray(opp.skillsJson);
      const match = computeMatchScore(candidateInput, {
        skills: oppSkills,
        category: opp.category,
        roleType: opp.roleType,
        workMode: opp.workMode,
      });

      const matched = matchesAlertRule(
        {
          keywords: alert.keywords ?? "",
          roleType: alert.roleType,
          category: alert.category,
          workMode: alert.workMode,
          experienceLevel: alert.experienceLevel,
          skills: ruleSkills,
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
          skills: oppSkills,
          matchScore: match.score,
        }
      );

      if (matched) {
        ruleMatches += 1;
        candidateNotifications.push({
          userId: alert.userId,
          alertId: alert.id,
          opportunityId: opp.id,
          alertName: alert.name.slice(0, 120),
          matchScore: match.score,
          isRead: false,
        });
      }
    }
  }

  const newNotifications = await insertAlertNotificationsIdempotent(
    candidateNotifications
  );

  return {
    evaluatedRules: alerts.length,
    matchedPairs: candidateNotifications.length,
    newNotifications,
  };
}
