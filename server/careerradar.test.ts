import { describe, expect, it } from "vitest";
import { computeMatchScore, matchesAlertRule } from "../shared/matching";
import {
  extractSkillsFromText,
  inferCategory,
  inferExperienceLevel,
  inferRoleType,
  inferWorkMode,
  parseCompensationHint,
  stripHtmlToMarkdownText,
} from "./services/jobSync";
import { buildCuratedSeedOpportunities } from "./services/seedData";

describe("CareerRadar skill-overlap match scoring", () => {
  it("returns 0 when candidate has no skills", () => {
    const res = computeMatchScore(
      { skills: [] },
      {
        skills: ["TypeScript", "React"],
        category: "Software Engineering",
        roleType: "internship",
        workMode: "remote",
      }
    );
    expect(res.score).toBe(0);
    expect(res.matchedSkills).toEqual([]);
    expect(res.missingSkills).toEqual(["TypeScript", "React"]);
  });

  it("computes case-insensitive skill overlap and preference alignment", () => {
    const res = computeMatchScore(
      {
        skills: ["typescript", "react", "node.js"],
        targetRoles: ["Software Engineering"],
        preferredWorkModes: ["remote"],
        preferredRoleTypes: ["internship"],
      },
      {
        skills: ["TypeScript", "React", "Node.js", "PostgreSQL"],
        category: "Software Engineering",
        roleType: "internship",
        workMode: "remote",
      }
    );
    // 3/4 * 70 = 52.5 + 15 + 10 + 5 = 82.5 -> 83
    expect(res.score).toBe(83);
    expect(res.matchedSkills).toEqual(["TypeScript", "React", "Node.js"]);
    expect(res.missingSkills).toEqual(["PostgreSQL"]);
    expect(res.categoryMatched).toBe(true);
    expect(res.workModeMatched).toBe(true);
    expect(res.roleTypeMatched).toBe(true);
  });
});

describe("CareerRadar alert rule matching", () => {
  const sampleOpp = {
    title: "Frontend Engineering Intern",
    company: "Vercel",
    summary: "Build Next.js developer tools with React and TypeScript",
    location: "Remote (Global)",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "student",
    skills: ["TypeScript", "React", "Next.js"],
    matchScore: 80,
  };

  it("matches when all active rule facets and skills align", () => {
    expect(
      matchesAlertRule(
        {
          keywords: "Next.js, Vercel",
          roleType: "internship",
          category: "Software Engineering",
          workMode: "remote",
          experienceLevel: "student",
          skills: ["React"],
          minMatchScore: 70,
        },
        sampleOpp
      )
    ).toBe(true);
  });

  it("rejects when minMatchScore or workMode is not met", () => {
    expect(
      matchesAlertRule(
        {
          keywords: "",
          roleType: "internship",
          category: "all",
          workMode: "onsite",
          experienceLevel: "all",
          skills: [],
          minMatchScore: 0,
        },
        sampleOpp
      )
    ).toBe(false);

    expect(
      matchesAlertRule(
        {
          keywords: "",
          roleType: "all",
          category: "all",
          workMode: "all",
          experienceLevel: "all",
          skills: [],
          minMatchScore: 90,
        },
        sampleOpp
      )
    ).toBe(false);
  });
});

describe("CareerRadar job sync normalization & curated seed", () => {
  it("strips HTML tags cleanly and extracts normalized skills", () => {
    const clean = stripHtmlToMarkdownText(
      "<p>We use <strong>TypeScript</strong> &amp; React with PostgreSQL and Docker.</p>"
    );
    expect(clean).toContain("TypeScript & React");
    const skills = extractSkillsFromText(clean);
    expect(skills).toEqual(
      expect.arrayContaining(["TypeScript", "React", "PostgreSQL", "Docker"])
    );
  });

  it("infers role type, experience level, work mode, and category accurately", () => {
    expect(inferRoleType("Summer Software Engineering Intern")).toBe("internship");
    expect(inferExperienceLevel("Summer Software Engineering Intern", "internship")).toBe("student");
    expect(inferExperienceLevel("Junior Backend Engineer", "full_time")).toBe("entry");
    expect(inferWorkMode("Remote (US)", false)).toBe("remote");
    expect(inferWorkMode("Hybrid - Bengaluru", false)).toBe("hybrid");
    expect(inferCategory("Cloud SRE Engineer", "", ["Kubernetes", "AWS"])).toBe("DevOps & Cloud");
  });

  it("parses hourly and annual salary strings into monthly estimates", () => {
    const hourly = parseCompensationHint("$50/hr");
    expect(hourly.stipendMonthlyMin).toBe(8000);

    const annual = parseCompensationHint("$120k–$144k/yr");
    expect(annual.stipendMonthlyMin).toBe(10000);
    expect(annual.stipendMonthlyMax).toBe(12000);
  });

  it("generates curated seed directory with unique external keys and valid apply URLs", () => {
    const seeded = buildCuratedSeedOpportunities();
    expect(seeded.length).toBeGreaterThanOrEqual(15);
    const keys = new Set(seeded.map(s => s.externalKey));
    expect(keys.size).toBe(seeded.length);
    for (const opp of seeded) {
      expect(opp.applyUrl.startsWith("https://")).toBe(true);
    }
  });
});

describe("CareerRadar SEO metadata & social preview cards", () => {
  it("resolves 200 SEO metadata with Open Graph and crawler HTML for home route", async () => {
    const seo = await resolveRouteSeo("/");
    expect(seo.status).toBe(200);
    expect(seo.title).toContain("CareerRadar");
    expect(seo.title.length).toBeGreaterThanOrEqual(20);
    expect(seo.title.length).toBeLessThanOrEqual(65);
    expect(seo.description.length).toBeGreaterThanOrEqual(50);
    expect(seo.description.length).toBeLessThanOrEqual(165);
    expect(seo.crawlerBodyHtml).toContain("<h1>");

    const template = `<html><head><!--SEO_HEAD_START--><title>Old</title><!--SEO_HEAD_END--></head><body><div id="root"></div></body></html>`;
    const fakeReq = { headers: { host: "127.0.0.1:3000" } } as unknown as Request;
    const rendered = injectSeoIntoHtml(template, seo, fakeReq);
    expect(rendered).toContain(`property="og:image" content="${DEFAULT_OG_IMAGE_URL}"`);
    expect(rendered).toContain(`name="twitter:card" content="summary_large_image"`);
    expect(rendered).not.toContain("127.0.0.1");
  });

  it("returns HTTP 404 and noindex for unknown routes and missing opportunities", async () => {
    const unknownSeo = await resolveRouteSeo("/does-not-exist-xyz");
    expect(unknownSeo.status).toBe(404);
    expect(unknownSeo.noindex).toBe(true);

    const missingOpp = await resolveRouteSeo("/opportunities/999999999");
    expect(missingOpp.status).toBe(404);
    expect(missingOpp.noindex).toBe(true);
  });
});

describe("CareerRadar scheduled daily sync authentication", () => {
  it("fails closed when Heartbeat app_session_id cookie is missing", async () => {
    const reqWithoutCookie = { headers: {} } as unknown as Request;
    await expect(verifyHeartbeatRequest(reqWithoutCookie)).rejects.toThrow(
      /Missing app_session_id cookie/i
    );
  });

  it("accepts only an exact Bearer token for Vercel Cron", () => {
    expect(isVercelCronAuthorized("Bearer test-secret", "test-secret")).toBe(true);
    expect(isVercelCronAuthorized("Bearer wrong-secret", "test-secret")).toBe(false);
    expect(isVercelCronAuthorized(undefined, "test-secret")).toBe(false);
    expect(isVercelCronAuthorized("Bearer test-secret", undefined)).toBe(false);
  });
});
import { DEFAULT_OG_IMAGE_URL, injectSeoIntoHtml, resolveRouteSeo } from "./services/seo";
import {
  isVercelCronAuthorized,
  verifyHeartbeatRequest,
} from "./services/scheduledSync";
import {
  GREENHOUSE_BOARDS,
  LEVER_BOARDS,
  scoreAtsPriority,
} from "./services/atsAdapters";
import { analyzeRoleFitGap, parseResumeProfile } from "./services/aiCareer";
import type { Request } from "express";

describe("CareerRadar Greenhouse & Lever ATS adapters", () => {
  it("configures live company boards and prioritizes internships & early-career engineering roles", () => {
    expect(GREENHOUSE_BOARDS.length).toBeGreaterThanOrEqual(5);
    expect(LEVER_BOARDS.length).toBeGreaterThanOrEqual(1);

    const internScore = scoreAtsPriority(
      "Software Engineering Intern, Summer 2026",
      "Engineering"
    );
    const execScore = scoreAtsPriority("VP of Global Sales", "Sales");
    expect(internScore).toBeGreaterThan(execScore);
  });
});

describe("CareerRadar Resume Parser & AI Gap Analyzer", () => {
  it("extracts skills, graduation year, and headline from resume plain text", async () => {
    const parsed = await parseResumeProfile({
      resumeText:
        "Jane Doe — B.Tech Computer Science Student at IIT Delhi, Class of 2027. Skills: TypeScript, React, Node.js, Python, PostgreSQL, Docker, AWS. Built CareerRadar full-stack internship tracker.",
    });
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["TypeScript", "React", "Python", "Docker"])
    );
    expect(parsed.graduationYear).toBe(2027);
    expect(parsed.extractedCharCount).toBeGreaterThan(50);
  }, 20_000);

  it("returns structured role-fit gap report with tailored bullets and missing keywords", async () => {
    const report = await analyzeRoleFitGap({
      title: "Backend Engineering Intern",
      company: "Stripe",
      category: "Software Engineering",
      description:
        "Build reliable payment APIs with TypeScript, PostgreSQL, Redis, and Kubernetes.",
      requiredSkills: ["TypeScript", "PostgreSQL", "Redis", "Kubernetes"],
      candidateSkills: ["TypeScript", "React", "Node.js", "PostgreSQL"],
      candidateHeadline: "CS Undergrad · Full-Stack",
      matchScore: 68,
    });
    expect(["Strong Match", "Good Fit with Minor Gaps", "Stretch Role"]).toContain(
      report.fitVerdict
    );
    expect(report.tailoredBullets.length).toBeGreaterThanOrEqual(2);
    expect(report.interviewTopics.length).toBeGreaterThanOrEqual(2);
  }, 20_000);
});
