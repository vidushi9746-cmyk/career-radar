import { POPULAR_SKILLS } from "../../shared/matching.js";
import type { InsertOpportunity } from "../../drizzle/schema.js";
import { buildCuratedSeedOpportunities } from "./seedData.js";
import {
  insertSyncLog,
  upsertOpportunitiesBatch,
  countOpportunities,
} from "../db.js";
import {
  fetchGreenhouseOpportunities,
  fetchLeverOpportunities,
} from "./atsAdapters.js";
import { runAlertFanout } from "./alertFanout.js";

export interface SourceSyncReport {
  source: string;
  status: "success" | "partial" | "failed";
  fetchedCount: number;
  insertedCount: number;
  dedupedCount: number;
  message: string;
}

export interface FullSyncResult {
  totalFetched: number;
  totalInserted: number;
  totalDeduped: number;
  newNotifications: number;
  reports: SourceSyncReport[];
  syncedAt: string;
}

const SKILL_MATCHERS: Array<{ label: string; pattern: RegExp }> =
  POPULAR_SKILLS.map(skill => {
    const escaped = skill
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\\\+/g, "\\+");
    // Word-boundary safe matching for short tokens like Go / C++ / SQL
    const pattern =
      skill === "C++"
        ? /(?:^|[\s,;/().:])c\+\+(?=$|[\s,;/().:!?])/i
        : skill === "Go"
          ? /(?:^|[\s,;/().:])(?:golang|go)(?=$|[\s,;/().:!?])/i
          : new RegExp(`(?:^|[\\s,;/().:])${escaped}(?=$|[\\s,;/().:!?])`, "i");
    return { label: skill, pattern };
  });

export function stripHtmlToMarkdownText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractSkillsFromText(
  text: string,
  extraTags: string[] = []
): string[] {
  const combined = `${extraTags.join(" , ")} \n ${text}`;
  const found = new Set<string>();

  for (const matcher of SKILL_MATCHERS) {
    if (matcher.pattern.test(combined)) {
      found.add(matcher.label);
    }
  }

  // Fallback: map common shorthand tags
  const lower = combined.toLowerCase();
  if (lower.includes("frontend") || lower.includes("front-end")) {
    found.add("JavaScript");
    found.add("HTML/CSS");
  }
  if (lower.includes("backend") || lower.includes("back-end")) {
    found.add("REST APIs");
    found.add("SQL");
  }
  if (lower.includes("full-stack") || lower.includes("fullstack")) {
    found.add("TypeScript");
    found.add("React");
    found.add("Node.js");
  }
  if (lower.includes("devops") || lower.includes("sre")) {
    found.add("Docker");
    found.add("CI/CD");
  }
  if (lower.includes("ai ") || lower.includes("artificial intelligence")) {
    found.add("Machine Learning");
  }

  return Array.from(found).slice(0, 8);
}

export function inferRoleType(
  title: string,
  rawType = ""
): "internship" | "full_time" | "part_time" | "contract" {
  const blob = `${title} ${rawType}`.toLowerCase();
  if (/\b(intern|internship|co-op|coop|trainee|working student|werkstudent)\b/.test(blob)) {
    return "internship";
  }
  if (/\b(part[- ]?time)\b/.test(blob)) return "part_time";
  if (/\b(contract|freelance|consultant)\b/.test(blob)) return "contract";
  return "full_time";
}

export function inferExperienceLevel(
  title: string,
  roleType: string
): "student" | "entry" | "mid" | "senior" {
  if (roleType === "internship") return "student";
  const t = title.toLowerCase();
  if (/\b(intern|student|apprentice|co-op)\b/.test(t)) return "student";
  if (/\b(junior|jr\.?|entry|new grad|graduate|associate|sde[- ]?1|i\b)\b/.test(t)) {
    return "entry";
  }
  if (/\b(senior|sr\.?|staff|principal|lead|manager|director|head|architect)\b/.test(t)) {
    return "senior";
  }
  return "mid";
}

export function inferWorkMode(
  location: string,
  isRemoteFlag = false,
  title = ""
): "remote" | "hybrid" | "onsite" {
  const blob = `${location} ${title}`.toLowerCase();
  if (blob.includes("hybrid")) return "hybrid";
  if (isRemoteFlag || blob.includes("remote") || blob.includes("anywhere") || blob.includes("worldwide")) {
    return "remote";
  }
  return "onsite";
}

export function inferCategory(title: string, rawCategory = "", skills: string[] = []): string {
  const blob = `${title} ${rawCategory} ${skills.join(" ")}`.toLowerCase();
  if (/\b(security|cyber|infosec|pentest|soc analyst|appsec)\b/.test(blob)) {
    return "Cybersecurity";
  }
  if (/\b(data|machine learning|ml|ai |llm|analytics|scientist|pytorch|tensorflow|spark)\b/.test(blob)) {
    return "Data & AI";
  }
  if (/\b(devops|sre|cloud|infrastructure|kubernetes|platform engineer|site reliability)\b/.test(blob)) {
    return "DevOps & Cloud";
  }
  if (/\b(design|ux|ui\/ux|figma|visual designer|brand designer)\b/.test(blob)) {
    return "Design";
  }
  if (/\b(product manager|product owner|apm|program manager)\b/.test(blob)) {
    return "Product";
  }
  if (/\b(marketing|growth|seo|content|sales|community)\b/.test(blob)) {
    return "Marketing & Growth";
  }
  if (/\b(finance|accounting|quant|operations|business analyst|ops)\b/.test(blob)) {
    return "Finance & Ops";
  }
  return "Software Engineering";
}

export function parseCompensationHint(rawSalary: string | null | undefined): {
  compensationText: string | null;
  stipendMonthlyMin: number | null;
  stipendMonthlyMax: number | null;
} {
  if (!rawSalary || !rawSalary.trim()) {
    return { compensationText: null, stipendMonthlyMin: null, stipendMonthlyMax: null };
  }
  const clean = rawSalary.trim().slice(0, 110);
  const matches = clean.match(/\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/gi);
  if (!matches || matches.length === 0) {
    return { compensationText: clean, stipendMonthlyMin: null, stipendMonthlyMax: null };
  }

  const nums = matches
    .map(token => {
      const hasK = /k$/i.test(token.trim());
      const n = Number(token.replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(n) || n <= 0) return null;
      return hasK ? n * 1000 : n;
    })
    .filter((n): n is number => n !== null);

  if (nums.length === 0) {
    return { compensationText: clean, stipendMonthlyMin: null, stipendMonthlyMax: null };
  }

  const lower = clean.toLowerCase();
  const fxToUsd =
    clean.includes("€") || /\beur\b/i.test(clean)
      ? 1.08
      : clean.includes("£") || /\bgbp\b/i.test(clean)
        ? 1.27
        : clean.includes("₹") || /\binr\b/i.test(clean)
          ? 0.012
          : /\bcad\b/i.test(clean)
            ? 0.73
            : /\baud\b/i.test(clean)
              ? 0.65
              : 1;

  const toMonthly = (v: number) => {
    const usd = v * fxToUsd;
    if (lower.includes("/hr") || lower.includes("hour")) return Math.round(usd * 160);
    if (lower.includes("/yr") || lower.includes("year") || lower.includes("annual")) {
      return Math.round(usd / 12);
    }
    if (lower.includes("/mo") || lower.includes("month")) return Math.round(usd);
    if (usd >= 20000) return Math.round(usd / 12);
    return Math.round(usd);
  };

  const minVal = toMonthly(Math.min(...nums));
  const maxVal = toMonthly(Math.max(...nums));
  return {
    compensationText: clean,
    stipendMonthlyMin: minVal,
    stipendMonthlyMax: maxVal,
  };
}

function buildSummary(cleanText: string, title: string, company: string): string {
  const compact = cleanText.replace(/\s+/g, " ").trim();
  if (compact.length >= 40) {
    const snippet = compact.slice(0, 210);
    const lastPeriod = snippet.lastIndexOf(".");
    return lastPeriod > 80 ? snippet.slice(0, lastPeriod + 1) : `${snippet.trim()}...`;
  }
  return `Join ${company} as a ${title}. Inspect full role requirements, skill overlap, and apply directly via the official portal.`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "CareerRadar/1.0 (+https://careerradar.app)",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  company_logo?: string;
  category?: string;
  tags?: string[];
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
}

async function fetchRemotiveOpportunities(): Promise<InsertOpportunity[]> {
  const data = await fetchJsonWithTimeout<{ jobs?: RemotiveJob[] }>(
    "https://remotive.com/api/remote-jobs?limit=18",
    8000
  );
  const jobs = Array.isArray(data.jobs) ? data.jobs.slice(0, 18) : [];

  return jobs
    .filter(j => j.id && j.title && j.company_name && j.url)
    .map(job => {
      const cleanDesc = stripHtmlToMarkdownText(job.description);
      const roleType = inferRoleType(job.title, job.job_type);
      const skills = extractSkillsFromText(
        `${job.title} ${cleanDesc.slice(0, 1800)}`,
        job.tags ?? []
      );
      const finalSkills = skills.length > 0 ? skills : ["Git", "REST APIs"];
      const category = inferCategory(job.title, job.category, finalSkills);
      const location = job.candidate_required_location?.trim() || "Remote (Worldwide)";
      const workMode = inferWorkMode(location, true, job.title);
      const experienceLevel = inferExperienceLevel(job.title, roleType);
      const comp = parseCompensationHint(job.salary);
      const postedAt = job.publication_date ? new Date(job.publication_date) : new Date();
      const validPostedAt = Number.isNaN(postedAt.getTime()) ? new Date() : postedAt;

      return {
        externalKey: `remotive:${job.id}`,
        title: job.title.slice(0, 250),
        company: job.company_name.slice(0, 155),
        companyLogo: job.company_logo || null,
        companyDomain: null,
        roleType,
        category,
        workMode,
        experienceLevel,
        location: location.slice(0, 155),
        compensationText: comp.compensationText,
        stipendMonthlyMin: comp.stipendMonthlyMin,
        stipendMonthlyMax: comp.stipendMonthlyMax,
        skillsJson: JSON.stringify(finalSkills),
        summary: buildSummary(cleanDesc, job.title, job.company_name),
        description: cleanDesc.slice(0, 8000) || buildSummary(cleanDesc, job.title, job.company_name),
        applyUrl: job.url,
        source: "remotive",
        postedAt: validPostedAt,
        deadlineAt: null,
        isFeatured: false,
      };
    });
}

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number;
}

async function fetchArbeitnowOpportunities(): Promise<InsertOpportunity[]> {
  const data = await fetchJsonWithTimeout<{ data?: ArbeitnowJob[] }>(
    "https://www.arbeitnow.com/api/job-board-api",
    8000
  );
  const jobs = Array.isArray(data.data) ? data.data.slice(0, 18) : [];

  return jobs
    .filter(j => j.slug && j.title && j.company_name && j.url)
    .map(job => {
      const cleanDesc = stripHtmlToMarkdownText(job.description);
      const roleType = inferRoleType(job.title, (job.job_types ?? []).join(" "));
      const skills = extractSkillsFromText(
        `${job.title} ${cleanDesc.slice(0, 1800)}`,
        job.tags ?? []
      );
      const finalSkills = skills.length > 0 ? skills : ["Git", "Agile"];
      const category = inferCategory(job.title, (job.tags ?? []).join(" "), finalSkills);
      const location = job.location?.trim() || (job.remote ? "Remote (Europe)" : "Europe");
      const workMode = inferWorkMode(location, Boolean(job.remote), job.title);
      const experienceLevel = inferExperienceLevel(job.title, roleType);
      const postedAt =
        typeof job.created_at === "number" && job.created_at > 0
          ? new Date(job.created_at * 1000)
          : new Date();

      return {
        externalKey: `arbeitnow:${job.slug.slice(0, 220)}`,
        title: job.title.slice(0, 250),
        company: job.company_name.slice(0, 155),
        companyLogo: null,
        companyDomain: null,
        roleType,
        category,
        workMode,
        experienceLevel,
        location: location.slice(0, 155),
        compensationText: null,
        stipendMonthlyMin: null,
        stipendMonthlyMax: null,
        skillsJson: JSON.stringify(finalSkills),
        summary: buildSummary(cleanDesc, job.title, job.company_name),
        description: cleanDesc.slice(0, 8000) || buildSummary(cleanDesc, job.title, job.company_name),
        applyUrl: job.url,
        source: "arbeitnow",
        postedAt,
        deadlineAt: null,
        isFeatured: false,
      };
    });
}

interface JobicyJob {
  id: number;
  url: string;
  jobTitle: string;
  companyName: string;
  companyLogo?: string;
  jobIndustry?: string[];
  jobType?: string[];
  jobGeo?: string;
  jobLevel?: string;
  jobExcerpt?: string;
  jobDescription?: string;
  pubDate?: string;
  annualSalaryMin?: string | number;
  annualSalaryMax?: string | number;
  salaryCurrency?: string;
}

async function fetchJobicyOpportunities(): Promise<InsertOpportunity[]> {
  const data = await fetchJsonWithTimeout<{ jobs?: JobicyJob[] }>(
    "https://jobicy.com/api/v2/remote-jobs?count=15",
    8000
  );
  const jobs = Array.isArray(data.jobs) ? data.jobs.slice(0, 15) : [];

  return jobs
    .filter(j => j.id && j.jobTitle && j.companyName && j.url)
    .map(job => {
      const cleanDesc = stripHtmlToMarkdownText(job.jobDescription || job.jobExcerpt);
      const roleType = inferRoleType(job.jobTitle, (job.jobType ?? []).join(" "));
      const skills = extractSkillsFromText(
        `${job.jobTitle} ${cleanDesc.slice(0, 1800)}`,
        job.jobIndustry ?? []
      );
      const finalSkills = skills.length > 0 ? skills : ["Git", "Product Strategy"];
      const category = inferCategory(
        job.jobTitle,
        (job.jobIndustry ?? []).join(" "),
        finalSkills
      );
      const location = job.jobGeo?.trim() || "Remote";
      const workMode = inferWorkMode(location, true, job.jobTitle);
      const experienceLevel = inferExperienceLevel(
        `${job.jobTitle} ${job.jobLevel ?? ""}`,
        roleType
      );

      let compensationText: string | null = null;
      let stipendMonthlyMin: number | null = null;
      let stipendMonthlyMax: number | null = null;
      const minA = Number(job.annualSalaryMin);
      const maxA = Number(job.annualSalaryMax);
      if (Number.isFinite(minA) && minA > 0) {
        const cur = job.salaryCurrency || "USD";
        const fmtMin = Math.round(minA / 1000);
        const fmtMax = Number.isFinite(maxA) && maxA >= minA ? Math.round(maxA / 1000) : fmtMin;
        compensationText =
          cur === "USD"
            ? `$${fmtMin}k–$${fmtMax}k/yr`
            : `${cur} ${fmtMin}k–${fmtMax}k/yr`;
        const fx =
          cur === "USD"
            ? 1
            : cur === "EUR"
              ? 1.08
              : cur === "GBP"
                ? 1.27
                : cur === "CAD"
                  ? 0.73
                  : cur === "AUD"
                    ? 0.65
                    : cur === "INR"
                      ? 0.012
                      : null;
        if (fx !== null) {
          stipendMonthlyMin = Math.round((minA * fx) / 12);
          stipendMonthlyMax = Math.round(
            ((Number.isFinite(maxA) && maxA >= minA ? maxA : minA) * fx) / 12
          );
        }
      }

      const postedAt = job.pubDate ? new Date(job.pubDate) : new Date();
      const validPostedAt = Number.isNaN(postedAt.getTime()) ? new Date() : postedAt;

      return {
        externalKey: `jobicy:${job.id}`,
        title: job.jobTitle.slice(0, 250),
        company: job.companyName.slice(0, 155),
        companyLogo: job.companyLogo || null,
        companyDomain: null,
        roleType,
        category,
        workMode,
        experienceLevel,
        location: location.slice(0, 155),
        compensationText,
        stipendMonthlyMin,
        stipendMonthlyMax,
        skillsJson: JSON.stringify(finalSkills),
        summary: buildSummary(cleanDesc, job.jobTitle, job.companyName),
        description: cleanDesc.slice(0, 8000) || buildSummary(cleanDesc, job.jobTitle, job.companyName),
        applyUrl: job.url,
        source: "jobicy",
        postedAt: validPostedAt,
        deadlineAt: null,
        isFeatured: false,
      };
    });
}

/**
 * Ensures the curated seed directory is present in the database (idempotent).
 */
let seedPromise: Promise<void> | null = null;
export async function ensureCuratedSeedLoaded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const existing = await countOpportunities();
      if (existing > 0) return;
      const items = buildCuratedSeedOpportunities();
      const { inserted, deduped } = await upsertOpportunitiesBatch(items);
      await insertSyncLog({
        source: "curated",
        status: "success",
        fetchedCount: items.length,
        insertedCount: inserted,
        dedupedCount: deduped,
        message: "Initial curated internship and early-career directory loaded.",
      });
    } catch (error) {
      seedPromise = null;
      console.warn("[CareerRadar Seed] Failed to load curated directory:", error);
    }
  })();
  return seedPromise;
}

/**
 * Runs a full multi-source opportunity sync across curated + live public job board APIs.
 * Each adapter runs in isolation so a temporary outage on one board never breaks the sync.
 */
export async function runMultiSourceSync(includeLiveApis = true): Promise<FullSyncResult> {
  const reports: SourceSyncReport[] = [];

  // 1. Always refresh curated directory idempotently
  try {
    const curated = buildCuratedSeedOpportunities();
    const res = await upsertOpportunitiesBatch(curated);
    const report: SourceSyncReport = {
      source: "curated",
      status: "success",
      fetchedCount: curated.length,
      insertedCount: res.inserted,
      dedupedCount: res.deduped,
      message: `Synced ${curated.length} curated internship & early-career listings (${res.inserted} new, ${res.deduped} deduplicated).`,
    };
    reports.push(report);
    await insertSyncLog(report);
  } catch (err) {
    const report: SourceSyncReport = {
      source: "curated",
      status: "failed",
      fetchedCount: 0,
      insertedCount: 0,
      dedupedCount: 0,
      message: err instanceof Error ? err.message : "Curated sync error",
    };
    reports.push(report);
    await insertSyncLog(report);
  }

  // 2. Live public job board adapters in parallel
  if (includeLiveApis) {
    const adapters: Array<{ name: string; fn: () => Promise<InsertOpportunity[]> }> = [
      { name: "remotive", fn: fetchRemotiveOpportunities },
      { name: "arbeitnow", fn: fetchArbeitnowOpportunities },
      { name: "jobicy", fn: fetchJobicyOpportunities },
      { name: "greenhouse", fn: fetchGreenhouseOpportunities },
      { name: "lever", fn: fetchLeverOpportunities },
    ];

    const settled = await Promise.all(
      adapters.map(async adapter => {
        try {
          const items = await adapter.fn();
          const res = await upsertOpportunitiesBatch(items);
          const report: SourceSyncReport = {
            source: adapter.name,
            status: items.length > 0 ? "success" : "partial",
            fetchedCount: items.length,
            insertedCount: res.inserted,
            dedupedCount: res.deduped,
            message:
              items.length > 0
                ? `Fetched ${items.length} live roles (${res.inserted} new, ${res.deduped} deduplicated).`
                : "API responded with 0 new records.",
          };
          await insertSyncLog(report);
          return report;
        } catch (err) {
          const report: SourceSyncReport = {
            source: adapter.name,
            status: "failed",
            fetchedCount: 0,
            insertedCount: 0,
            dedupedCount: 0,
            message: err instanceof Error ? err.message : "Network error",
          };
          await insertSyncLog(report);
          return report;
        }
      })
    );

    reports.push(...settled);
  }

  const totalFetched = reports.reduce((sum, r) => sum + r.fetchedCount, 0);
  const totalInserted = reports.reduce((sum, r) => sum + r.insertedCount, 0);
  const totalDeduped = reports.reduce((sum, r) => sum + r.dedupedCount, 0);

  let newNotifications = 0;
  try {
    const fanout = await runAlertFanout();
    newNotifications = fanout.newNotifications;
  } catch (err) {
    console.warn("[CareerRadar Sync] Alert fan-out error:", err);
  }

  return {
    totalFetched,
    totalInserted,
    totalDeduped,
    newNotifications,
    reports,
    syncedAt: new Date().toISOString(),
  };
}
