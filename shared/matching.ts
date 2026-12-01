export const ROLE_TYPES = [
  { value: "internship", label: "Internship" },
  { value: "full_time", label: "Full-Time" },
  { value: "part_time", label: "Part-Time" },
  { value: "contract", label: "Contract" },
] as const;

export type RoleType = (typeof ROLE_TYPES)[number]["value"];

export const WORK_MODES = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
] as const;

export type WorkMode = (typeof WORK_MODES)[number]["value"];

export const EXPERIENCE_LEVELS = [
  { value: "student", label: "Student / Intern" },
  { value: "entry", label: "Entry / New Grad" },
  { value: "mid", label: "Mid-Level" },
  { value: "senior", label: "Senior" },
] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]["value"];

export const ROLE_CATEGORIES = [
  "Software Engineering",
  "Data & AI",
  "Product",
  "Design",
  "DevOps & Cloud",
  "Cybersecurity",
  "Marketing & Growth",
  "Finance & Ops",
] as const;

export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

export const APPLICATION_STAGES = [
  { value: "saved", label: "Saved", shortLabel: "Saved", accent: "slate" },
  { value: "applied", label: "Applied", shortLabel: "Applied", accent: "blue" },
  { value: "oa", label: "Online Assessment", shortLabel: "OA", accent: "violet" },
  {
    value: "interviewing",
    label: "Interviewing",
    shortLabel: "Interview",
    accent: "amber",
  },
  { value: "offer", label: "Offer", shortLabel: "Offer", accent: "emerald" },
  { value: "rejected", label: "Rejected", shortLabel: "Rejected", accent: "rose" },
] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number]["value"];

export const POPULAR_SKILLS = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "C++",
  "Go",
  "Rust",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "Tailwind CSS",
  "HTML/CSS",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST APIs",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Linux",
  "Git",
  "CI/CD",
  "Machine Learning",
  "PyTorch",
  "TensorFlow",
  "LLMs",
  "Data Analysis",
  "Pandas",
  "Spark",
  "Tableau",
  "Figma",
  "UI/UX",
  "Design Systems",
  "Product Strategy",
  "A/B Testing",
  "Cybersecurity",
  "Networking",
  "React Native",
  "Flutter",
  "Swift",
  "Kotlin",
  "System Design",
  "Agile",
  "Excel",
] as const;

export interface CandidateMatchInput {
  skills: string[];
  targetRoles?: string[];
  preferredRoleTypes?: string[];
  preferredWorkModes?: string[];
}

export interface OpportunityMatchTarget {
  skills: string[];
  category: string;
  roleType: string;
  workMode: string;
}

export interface MatchBreakdown {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  skillOverlapRatio: number;
  categoryMatched: boolean;
  workModeMatched: boolean;
  roleTypeMatched: boolean;
}

export function normalizeSkill(skill: string): string {
  return skill.trim().toLowerCase();
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === "string")
        .map(s => s.trim())
        .filter(Boolean);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Transparent, deterministic skill-overlap match scoring (0–100%).
 * - 70% weight: direct overlap between candidate skills and opportunity required skills
 * - 15% weight: target role category alignment
 * - 10% weight: preferred work mode alignment
 * - 5% weight: preferred role type alignment
 */
export function computeMatchScore(
  candidate: CandidateMatchInput | null | undefined,
  opportunity: OpportunityMatchTarget
): MatchBreakdown {
  const oppSkills = opportunity.skills.filter(Boolean);
  if (!candidate || candidate.skills.length === 0) {
    return {
      score: 0,
      matchedSkills: [],
      missingSkills: oppSkills,
      skillOverlapRatio: 0,
      categoryMatched: false,
      workModeMatched: false,
      roleTypeMatched: false,
    };
  }

  const candidateSkillSet = new Set(candidate.skills.map(normalizeSkill));
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of oppSkills) {
    const norm = normalizeSkill(skill);
    if (candidateSkillSet.has(norm)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const skillOverlapRatio =
    oppSkills.length > 0 ? matchedSkills.length / oppSkills.length : 0.5;

  const targetRoles = (candidate.targetRoles ?? []).map(r => r.toLowerCase());
  const categoryMatched =
    targetRoles.length > 0 &&
    targetRoles.includes(opportunity.category.toLowerCase());

  const prefModes = (candidate.preferredWorkModes ?? []).map(m =>
    m.toLowerCase()
  );
  const workModeMatched =
    prefModes.length > 0 &&
    prefModes.includes(opportunity.workMode.toLowerCase());

  const prefTypes = (candidate.preferredRoleTypes ?? []).map(t =>
    t.toLowerCase()
  );
  const roleTypeMatched =
    prefTypes.length > 0 &&
    prefTypes.includes(opportunity.roleType.toLowerCase());

  // Weight distribution adapts gracefully when optional preferences aren't set
  const hasPrefs =
    targetRoles.length > 0 || prefModes.length > 0 || prefTypes.length > 0;

  let rawScore: number;
  if (!hasPrefs) {
    rawScore = skillOverlapRatio * 100;
  } else {
    const skillPoints = skillOverlapRatio * 70;
    const catPoints =
      targetRoles.length === 0 ? 10 : categoryMatched ? 15 : 0;
    const modePoints =
      prefModes.length === 0 ? 7 : workModeMatched ? 10 : 0;
    const typePoints =
      prefTypes.length === 0 ? 3 : roleTypeMatched ? 5 : 0;
    rawScore = skillPoints + catPoints + modePoints + typePoints;
  }

  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    score,
    matchedSkills,
    missingSkills,
    skillOverlapRatio,
    categoryMatched,
    workModeMatched,
    roleTypeMatched,
  };
}

export interface AlertRuleLike {
  keywords: string;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  skills: string[];
  minMatchScore: number;
}

export interface OpportunityAlertCandidate {
  title: string;
  company: string;
  summary: string;
  location: string;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  skills: string[];
  matchScore: number;
}

/**
 * Evaluates whether an opportunity matches a user's saved alert rule.
 */
export function matchesAlertRule(
  rule: AlertRuleLike,
  opp: OpportunityAlertCandidate
): boolean {
  if (rule.roleType !== "all" && opp.roleType !== rule.roleType) return false;
  if (rule.category !== "all" && opp.category !== rule.category) return false;
  if (rule.workMode !== "all" && opp.workMode !== rule.workMode) return false;
  if (
    rule.experienceLevel !== "all" &&
    opp.experienceLevel !== rule.experienceLevel
  ) {
    return false;
  }
  if (rule.minMatchScore > 0 && opp.matchScore < rule.minMatchScore) {
    return false;
  }

  if (rule.keywords.trim()) {
    const tokens = rule.keywords
      .split(/[,;]+/)
      .map(t => t.trim().toLowerCase())
      .filter(Boolean);
    const haystack =
      `${opp.title} ${opp.company} ${opp.summary} ${opp.location} ${opp.skills.join(" ")}`.toLowerCase();
    const anyMatch = tokens.some(token => haystack.includes(token));
    if (!anyMatch) return false;
  }

  if (rule.skills.length > 0) {
    const oppSkillSet = new Set(opp.skills.map(normalizeSkill));
    const hasAtLeastOneSkill = rule.skills.some(skill =>
      oppSkillSet.has(normalizeSkill(skill))
    );
    if (!hasAtLeastOneSkill) return false;
  }

  return true;
}

export function formatRoleTypeLabel(roleType: string): string {
  return (
    ROLE_TYPES.find(item => item.value === roleType)?.label ?? roleType
  );
}

export function formatWorkModeLabel(workMode: string): string {
  return (
    WORK_MODES.find(item => item.value === workMode)?.label ?? workMode
  );
}

export function formatExperienceLabel(level: string): string {
  return (
    EXPERIENCE_LEVELS.find(item => item.value === level)?.label ?? level
  );
}

export function formatStageLabel(stage: string): string {
  return (
    APPLICATION_STAGES.find(item => item.value === stage)?.label ?? stage
  );
}
