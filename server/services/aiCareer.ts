import { extractText } from "unpdf";
import { POPULAR_SKILLS, ROLE_CATEGORIES } from "../../shared/matching.js";
import { invokeLLM } from "../_core/llm.js";
import { extractSkillsFromText } from "./jobSync.js";

const PRIMARY_LLM_MODEL = "gemini-3-flash-preview";

export interface ParsedResumeProfile {
  headline: string;
  university: string;
  graduationYear: number | null;
  preferredLocation: string;
  skills: string[];
  targetRoles: string[];
  summary: string;
  extractedCharCount: number;
  usedAi: boolean;
}

export interface RoleFitGapReport {
  fitVerdict: "Strong Match" | "Good Fit with Minor Gaps" | "Stretch Role";
  readinessScore: number;
  strengths: string[];
  missingKeywords: string[];
  tailoredBullets: string[];
  interviewTopics: string[];
  usedAi: boolean;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1));
        if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function readCompletionText(
  content: string | Array<{ type: string; text?: string }> | undefined
): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  return content
    .filter(p => p.type === "text" && typeof p.text === "string")
    .map(p => p.text)
    .join("\n");
}

async function invokeStructuredJson(
  systemPrompt: string,
  userPrompt: string,
  schemaName: string,
  schema: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  try {
    const res = await invokeLLM({
      model: PRIMARY_LLM_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: schemaName,
          strict: true,
          schema,
        },
      },
      maxTokens: 1200,
    });
    const text = readCompletionText(res.choices?.[0]?.message?.content);
    const parsed = extractJsonObject(text);
    if (parsed) return parsed;
  } catch (err) {
    console.warn(`[AICareer] structured json_schema call failed (${schemaName}):`, err);
  }

  // Fallback retry once without response_format per llm.md
  try {
    const retry = await invokeLLM({
      model: PRIMARY_LLM_MODEL,
      messages: [
        {
          role: "system",
          content: `${systemPrompt}\nReturn ONLY a valid raw JSON object matching the requested keys, with no Markdown prose.`,
        },
        { role: "user", content: userPrompt },
      ],
      maxTokens: 1200,
    });
    const text = readCompletionText(retry.choices?.[0]?.message?.content);
    return extractJsonObject(text);
  } catch (err) {
    console.warn(`[AICareer] fallback LLM call failed (${schemaName}):`, err);
    return null;
  }
}

export async function extractResumePlainText(params: {
  pdfBase64?: string;
  resumeText?: string;
}): Promise<string> {
  if (params.pdfBase64 && params.pdfBase64.trim().length > 0) {
    const cleanBase64 = params.pdfBase64.replace(
      /^data:application\/pdf;base64,/i,
      ""
    );
    const buffer = Buffer.from(cleanBase64, "base64");
    if (buffer.byteLength > 4 * 1024 * 1024) {
      throw new Error("Resume PDF exceeds the 4 MB limit.");
    }
    const { text } = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const normalized = (Array.isArray(text) ? text.join("\n") : text || "").trim();
    if (normalized.length < 30) {
      throw new Error(
        "Could not extract readable text from this PDF. If it is a scanned image, please paste your resume text instead."
      );
    }
    return normalized.slice(0, 14_000);
  }

  const raw = (params.resumeText || "").trim();
  if (raw.length < 30) {
    throw new Error("Please upload a PDF resume or paste at least 30 characters of resume text.");
  }
  return raw.slice(0, 14_000);
}

export async function parseResumeProfile(params: {
  pdfBase64?: string;
  resumeText?: string;
}): Promise<ParsedResumeProfile> {
  const plainText = await extractResumePlainText(params);
  const deterministicSkills = extractSkillsFromText(plainText);

  const schema = {
    type: "object",
    additionalProperties: false,
    required: [
      "headline",
      "university",
      "graduationYear",
      "preferredLocation",
      "skills",
      "targetRoles",
      "summary",
    ],
    properties: {
      headline: { type: "string" },
      university: { type: "string" },
      graduationYear: { type: ["integer", "null"] },
      preferredLocation: { type: "string" },
      skills: { type: "array", items: { type: "string" } },
      targetRoles: { type: "array", items: { type: "string" } },
      summary: { type: "string" },
    },
  };

  const ai = await invokeStructuredJson(
    "You are an expert technical recruiter and resume parser. Extract normalized candidate profile fields accurately from the resume text without fabricating credentials.",
    `Extract the candidate profile from this resume. Prefer canonical skill names from this reference list where applicable: ${POPULAR_SKILLS.join(", ")}. Target roles must be chosen from: ${ROLE_CATEGORIES.join(", ")}.\n\nRESUME TEXT:\n${plainText}`,
    "resume_profile_extraction",
    schema
  );

  if (ai) {
    const aiSkills = Array.isArray(ai.skills)
      ? ai.skills.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    const mergedSkills = Array.from(
      new Set([...aiSkills, ...deterministicSkills].map(s => s.trim()))
    ).slice(0, 35);

    const validCategories = new Set<string>(ROLE_CATEGORIES);
    const aiTargetRoles = Array.isArray(ai.targetRoles)
      ? ai.targetRoles.filter(
          (r): r is string => typeof r === "string" && validCategories.has(r)
        )
      : [];

    const gradYear =
      typeof ai.graduationYear === "number" &&
      ai.graduationYear >= 2000 &&
      ai.graduationYear <= 2035
        ? Math.round(ai.graduationYear)
        : null;

    return {
      headline:
        typeof ai.headline === "string"
          ? ai.headline.trim().slice(0, 180)
          : "Software Engineering Candidate",
      university:
        typeof ai.university === "string" ? ai.university.trim().slice(0, 140) : "",
      graduationYear: gradYear,
      preferredLocation:
        typeof ai.preferredLocation === "string"
          ? ai.preferredLocation.trim().slice(0, 120)
          : "",
      skills: mergedSkills,
      targetRoles:
        aiTargetRoles.length > 0 ? aiTargetRoles : ["Software Engineering"],
      summary:
        typeof ai.summary === "string"
          ? ai.summary.trim().slice(0, 360)
          : `Extracted ${mergedSkills.length} technical skills from your resume.`,
      extractedCharCount: plainText.length,
      usedAi: true,
    };
  }

  // Deterministic fallback so resume parsing always works even without LLM access
  const yearMatch = /\b(202[4-9]|203[0-5])\b/.exec(plainText);
  return {
    headline: "Early-Career Software & Tech Candidate",
    university: "",
    graduationYear: yearMatch ? Number(yearMatch[1]) : null,
    preferredLocation: "",
    skills: deterministicSkills.length > 0 ? deterministicSkills : ["Git", "REST APIs"],
    targetRoles: ["Software Engineering"],
    summary: `Extracted ${deterministicSkills.length} matching skills via deterministic resume parsing.`,
    extractedCharCount: plainText.length,
    usedAi: false,
  };
}

export async function analyzeRoleFitGap(params: {
  title: string;
  company: string;
  category: string;
  description: string;
  requiredSkills: string[];
  candidateSkills: string[];
  candidateHeadline?: string;
  matchScore: number;
}): Promise<RoleFitGapReport> {
  const candidateLower = new Set(params.candidateSkills.map(s => s.toLowerCase()));
  const matched = params.requiredSkills.filter(s =>
    candidateLower.has(s.toLowerCase())
  );
  const missing = params.requiredSkills.filter(
    s => !candidateLower.has(s.toLowerCase())
  );

  const schema = {
    type: "object",
    additionalProperties: false,
    required: [
      "fitVerdict",
      "readinessScore",
      "strengths",
      "missingKeywords",
      "tailoredBullets",
      "interviewTopics",
    ],
    properties: {
      fitVerdict: {
        type: "string",
        enum: ["Strong Match", "Good Fit with Minor Gaps", "Stretch Role"],
      },
      readinessScore: { type: "integer" },
      strengths: { type: "array", items: { type: "string" } },
      missingKeywords: { type: "array", items: { type: "string" } },
      tailoredBullets: { type: "array", items: { type: "string" } },
      interviewTopics: { type: "array", items: { type: "string" } },
    },
  };

  const ai = await invokeStructuredJson(
    "You are a senior engineering hiring manager coaching a student or early-career candidate. Give concise, honest, actionable feedback tailored to the exact job description and candidate skills.",
    `Role: ${params.title} at ${params.company} (${params.category})
Role Skills: ${params.requiredSkills.join(", ")}
Candidate Headline: ${params.candidateHeadline || "CS / Software Candidate"}
Candidate Skills: ${params.candidateSkills.join(", ") || "Not specified yet"}
Baseline Skill-Overlap Score: ${params.matchScore}%
Job Description Excerpt:
${params.description.slice(0, 3200)}

Provide:
- fitVerdict: one of "Strong Match", "Good Fit with Minor Gaps", or "Stretch Role"
- readinessScore: integer 0-100
- strengths: 2-3 concise bullet points referencing the candidate's actual matched skills
- missingKeywords: 3-6 specific keywords/tools from the JD not yet in the candidate's stack
- tailoredBullets: 3 crisp XYZ-format resume bullets the candidate can adapt to align their projects with this role
- interviewTopics: 3-4 concrete technical/system-design topics likely to come up in interviews for this role`,
    "role_fit_gap_analysis",
    schema
  );

  if (ai) {
    const verdict =
      ai.fitVerdict === "Strong Match" ||
      ai.fitVerdict === "Good Fit with Minor Gaps" ||
      ai.fitVerdict === "Stretch Role"
        ? ai.fitVerdict
        : params.matchScore >= 70
          ? "Strong Match"
          : params.matchScore >= 40
            ? "Good Fit with Minor Gaps"
            : "Stretch Role";

    const cleanArr = (val: unknown, fallback: string[], max = 5) => {
      if (!Array.isArray(val)) return fallback;
      const items = val
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map(x => x.trim())
        .slice(0, max);
      return items.length > 0 ? items : fallback;
    };

    const score =
      typeof ai.readinessScore === "number" && Number.isFinite(ai.readinessScore)
        ? Math.max(0, Math.min(100, Math.round(ai.readinessScore)))
        : params.matchScore;

    return {
      fitVerdict: verdict,
      readinessScore: score,
      strengths: cleanArr(
        ai.strengths,
        matched.length > 0
          ? [`Direct overlap on ${matched.join(", ")}`]
          : ["Clear opportunity to align project coursework with core stack"]
      ),
      missingKeywords: cleanArr(ai.missingKeywords, missing, 6),
      tailoredBullets: cleanArr(
        ai.tailoredBullets,
        [
          `Engineered a full-stack application using ${matched[0] || params.requiredSkills[0] || "TypeScript"} with automated tests and clean API boundaries.`,
        ],
        3
      ),
      interviewTopics: cleanArr(
        ai.interviewTopics,
        ["Data Structures & Algorithms", "API Design & Error Handling", "Testing & Debugging"],
        4
      ),
      usedAi: true,
    };
  }

  return {
    fitVerdict:
      params.matchScore >= 70
        ? "Strong Match"
        : params.matchScore >= 40
          ? "Good Fit with Minor Gaps"
          : "Stretch Role",
    readinessScore: params.matchScore,
    strengths:
      matched.length > 0
        ? [`Matched ${matched.length} of ${params.requiredSkills.length} listed skills: ${matched.join(", ")}.`]
        : ["Add your core technical skills in Profile to unlock tailored strengths."],
    missingKeywords: missing.slice(0, 6),
    tailoredBullets: [
      `Highlight measurable impact (latency, users, or test coverage) on projects using ${matched.slice(0, 2).join(" and ") || params.requiredSkills[0] || "your primary stack"}.`,
      `Build a small weekend prototype integrating ${missing[0] || "automated testing"} to directly close the top keyword gap for ${params.company}.`,
    ],
    interviewTopics: [
      `${params.category} fundamentals & debugging`,
      ...(params.requiredSkills.slice(0, 3).map(s => `Practical ${s} architecture`)),
    ],
    usedAi: false,
  };
}
