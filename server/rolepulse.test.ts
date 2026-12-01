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

describe("RolePulse skill-overlap match scoring", () => {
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

describe("RolePulse alert rule matching", () => {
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

describe("RolePulse job sync normalization & curated seed", () => {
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
