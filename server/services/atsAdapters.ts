import type { InsertOpportunity } from "../../drizzle/schema.js";
import {
  extractSkillsFromText,
  inferCategory,
  inferExperienceLevel,
  inferRoleType,
  inferWorkMode,
  stripHtmlToMarkdownText,
} from "./jobSync.js";

interface GreenhouseBoardConfig {
  slug: string;
  companyName: string;
  domain: string;
  maxJobs: number;
}

export const GREENHOUSE_BOARDS: GreenhouseBoardConfig[] = [
  { slug: "stripe", companyName: "Stripe", domain: "stripe.com", maxJobs: 6 },
  { slug: "figma", companyName: "Figma", domain: "figma.com", maxJobs: 5 },
  { slug: "vercel", companyName: "Vercel", domain: "vercel.com", maxJobs: 5 },
  { slug: "cloudflare", companyName: "Cloudflare", domain: "cloudflare.com", maxJobs: 6 },
  { slug: "databricks", companyName: "Databricks", domain: "databricks.com", maxJobs: 6 },
  { slug: "discord", companyName: "Discord", domain: "discord.com", maxJobs: 4 },
];

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  updated_at?: string;
  first_published?: string;
  content?: string;
  departments?: Array<{ name?: string }>;
}

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt?: number;
  descriptionPlain?: string;
  description?: string;
  workplaceType?: string;
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
  };
}

/**
 * Scores a job posting to prioritize student internships, new-grad/early-career,
 * and software/AI/data engineering roles when sampling large company ATS boards.
 */
export function scoreAtsPriority(title: string, department = ""): number {
  const blob = `${title} ${department}`.toLowerCase();
  let score = 0;
  if (/\b(intern|internship|co-op|coop|university|campus|student)\b/.test(blob)) {
    score += 100;
  }
  if (/\b(new grad|early career|entry|junior|associate|graduate|l3|ic1|sde\s*1)\b/.test(blob)) {
    score += 65;
  }
  if (/\b(software|engineer|developer|frontend|backend|full[- ]?stack|machine learning|ai|data|security|cloud|infrastructure|product)\b/.test(blob)) {
    score += 30;
  }
  if (/\b(director|vp|vice president|chief|principal|staff|head of)\b/.test(blob)) {
    score -= 25;
  }
  return score;
}

async function fetchJsonWithRetry<T>(
  url: string,
  timeoutMs = 7000,
  retries = 1
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "CareerRadar-ATS-Sync/1.0",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 350 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("ATS fetch failed");
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

function buildAtsSummary(cleanDesc: string, title: string, company: string): string {
  const compact = cleanDesc.replace(/\s+/g, " ").trim();
  if (compact.length >= 45) {
    const snippet = compact.slice(0, 210);
    const period = snippet.lastIndexOf(".");
    return period > 80 ? snippet.slice(0, period + 1) : `${snippet.trim()}...`;
  }
  return `Live ${company} opening for ${title} ingested directly from their official ATS board.`;
}

export async function fetchGreenhouseOpportunities(): Promise<InsertOpportunity[]> {
  const batches = await runWithConcurrency(
    GREENHOUSE_BOARDS,
    3,
    async board => {
      try {
        // Phase 1: fast lightweight index without full HTML bodies
        const data = await fetchJsonWithRetry<{ jobs?: GreenhouseJob[] }>(
          `https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs`,
          9000,
          1
        );
        const jobs = Array.isArray(data.jobs) ? data.jobs : [];
        const prioritized = [...jobs]
          .filter(j => j.id && j.title && j.absolute_url)
          .sort((a, b) => {
            const deptA = (a.departments ?? []).map(d => d.name ?? "").join(" ");
            const deptB = (b.departments ?? []).map(d => d.name ?? "").join(" ");
            const diff =
              scoreAtsPriority(b.title, deptB) - scoreAtsPriority(a.title, deptA);
            if (diff !== 0) return diff;
            const timeA = Date.parse(a.updated_at || a.first_published || "") || 0;
            const timeB = Date.parse(b.updated_at || b.first_published || "") || 0;
            return timeB - timeA;
          })
          .slice(0, board.maxJobs);

        // Phase 2: fetch full descriptions only for the selected top roles
        const detailedJobs = await runWithConcurrency(prioritized, 4, async job => {
          try {
            const detail = await fetchJsonWithRetry<GreenhouseJob>(
              `https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs/${job.id}`,
              6000,
              0
            );
            return { ...job, ...detail };
          } catch {
            return job;
          }
        });

        return detailedJobs.map<InsertOpportunity>(job => {
          const deptText = (job.departments ?? [])
            .map(d => d.name ?? "")
            .filter(Boolean)
            .join(" ");
          const decodedHtml = (job.content || "")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"');
          const cleanDesc = stripHtmlToMarkdownText(decodedHtml);
          const roleType = inferRoleType(job.title, deptText);
          const skills = extractSkillsFromText(
            `${job.title} ${deptText} ${cleanDesc.slice(0, 2200)}`
          );
          const finalSkills =
            skills.length > 0 ? skills : ["Git", "REST APIs", "System Design"];
          const category = inferCategory(job.title, deptText, finalSkills);
          const location = job.location?.name?.trim() || "Hybrid / Multiple Locations";
          const workMode = inferWorkMode(location, false, job.title);
          const experienceLevel = inferExperienceLevel(job.title, roleType);
          const postedDate = new Date(
            job.first_published || job.updated_at || Date.now()
          );
          const validPostedAt = Number.isNaN(postedDate.getTime())
            ? new Date()
            : postedDate;

          return {
            externalKey: `greenhouse:${board.slug}:${job.id}`,
            title: job.title.slice(0, 250),
            company: board.companyName,
            companyLogo: null,
            companyDomain: board.domain,
            roleType,
            category,
            workMode,
            experienceLevel,
            location: location.slice(0, 155),
            compensationText: null,
            stipendMonthlyMin: null,
            stipendMonthlyMax: null,
            skillsJson: JSON.stringify(finalSkills),
            summary: buildAtsSummary(cleanDesc, job.title, board.companyName),
            description:
              cleanDesc.slice(0, 8000) ||
              buildAtsSummary(cleanDesc, job.title, board.companyName),
            applyUrl: job.absolute_url,
            source: "greenhouse",
            postedAt: validPostedAt,
            deadlineAt: null,
            isFeatured: roleType === "internship",
          };
        });
      } catch (err) {
        console.warn(`[Greenhouse:${board.slug}] skipped:`, err);
        return [] as InsertOpportunity[];
      }
    }
  );

  return batches.flat();
}

export const LEVER_BOARDS: Array<{ slug: string; companyName: string; domain: string }> = [
  { slug: "spotify", companyName: "Spotify", domain: "spotify.com" },
];

export async function fetchLeverOpportunities(): Promise<InsertOpportunity[]> {
  const batches = await runWithConcurrency(LEVER_BOARDS, 2, async board => {
    try {
      const postings = await fetchJsonWithRetry<LeverPosting[]>(
        `https://api.lever.co/v0/postings/${board.slug}?mode=json&limit=25`,
        8000,
        1
      );
      if (!Array.isArray(postings)) return [] as InsertOpportunity[];

      const prioritized = [...postings]
        .filter(p => p.id && p.text && p.hostedUrl)
        .sort((a, b) => {
          const deptA = `${a.categories?.department ?? ""} ${a.categories?.team ?? ""}`;
          const deptB = `${b.categories?.department ?? ""} ${b.categories?.team ?? ""}`;
          return scoreAtsPriority(b.text, deptB) - scoreAtsPriority(a.text, deptA);
        })
        .slice(0, 8);

      return prioritized.map<InsertOpportunity>(posting => {
        const deptText = `${posting.categories?.department ?? ""} ${posting.categories?.team ?? ""}`.trim();
        const cleanDesc =
          posting.descriptionPlain?.trim() ||
          stripHtmlToMarkdownText(posting.description);
        const roleType = inferRoleType(
          posting.text,
          `${posting.categories?.commitment ?? ""} ${deptText}`
        );
        const skills = extractSkillsFromText(
          `${posting.text} ${deptText} ${cleanDesc.slice(0, 2200)}`
        );
        const finalSkills =
          skills.length > 0 ? skills : ["Python", "TypeScript", "Git"];
        const category = inferCategory(posting.text, deptText, finalSkills);
        const location = posting.categories?.location?.trim() || "Hybrid";
        const workMode = inferWorkMode(
          `${location} ${posting.workplaceType ?? ""}`,
          posting.workplaceType?.toLowerCase() === "remote",
          posting.text
        );
        const experienceLevel = inferExperienceLevel(posting.text, roleType);
        const postedAt =
          typeof posting.createdAt === "number" && posting.createdAt > 0
            ? new Date(posting.createdAt)
            : new Date();

        return {
          externalKey: `lever:${board.slug}:${posting.id}`,
          title: posting.text.slice(0, 250),
          company: board.companyName,
          companyLogo: null,
          companyDomain: board.domain,
          roleType,
          category,
          workMode,
          experienceLevel,
          location: location.slice(0, 155),
          compensationText: null,
          stipendMonthlyMin: null,
          stipendMonthlyMax: null,
          skillsJson: JSON.stringify(finalSkills),
          summary: buildAtsSummary(cleanDesc, posting.text, board.companyName),
          description:
            cleanDesc.slice(0, 8000) ||
            buildAtsSummary(cleanDesc, posting.text, board.companyName),
          applyUrl: posting.hostedUrl,
          source: "lever",
          postedAt,
          deadlineAt: null,
          isFeatured: roleType === "internship",
        };
      });
    } catch (err) {
      console.warn(`[Lever:${board.slug}] skipped:`, err);
      return [] as InsertOpportunity[];
    }
  });

  return batches.flat();
}
