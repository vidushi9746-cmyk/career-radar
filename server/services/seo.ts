import type { Express, Request } from "express";
import { parseJsonStringArray } from "../../shared/matching.js";
import { getOpportunityById, listAllOpportunities } from "../db.js";
import { ensureCuratedSeedLoaded } from "./jobSync.js";

export const DEFAULT_OG_IMAGE_URL =
  "https://files.manuscdn.com/user_upload_by_module/session_file/310519664105716191/McWIWuiHjEoNbrgZ.png";

const SITE_NAME = "CareerRadar";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function resolvePublicOrigin(req: Request): string | null {
  const configured = process.env.PUBLIC_ORIGIN?.trim();
  if (configured && /^https:\/\/[^/\s]+$/i.test(configured)) {
    return configured.replace(/\/$/, "");
  }
  const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || req.headers.host || "";
  if (
    !host ||
    host.includes("localhost") ||
    host.includes("127.0.0.1") ||
    host.startsWith("0.0.0.0") ||
    host.includes(":3000")
  ) {
    return null;
  }
  const proto =
    (req.headers["x-forwarded-proto"] as string | undefined)
      ?.split(",")[0]
      ?.trim() || "https";
  return `${proto}://${host}`;
}

export interface RenderedPageSeo {
  status: number;
  title: string;
  description: string;
  keywords: string;
  ogType: "website" | "article";
  noindex?: boolean;
  canonicalPath?: string;
  jsonLd?: Record<string, unknown>;
  crawlerBodyHtml: string;
}

export async function resolveRouteSeo(pathname: string): Promise<RenderedPageSeo> {
  const cleanPath = pathname.split("?")[0] || "/";

  if (cleanPath === "/" || cleanPath === "") {
    await ensureCuratedSeedLoaded();
    const opps = await listAllOpportunities();
    const topOpps = opps.slice(0, 10);
    const listHtml = topOpps
      .map(
        o =>
          `<li><a href="/opportunities/${o.id}">${escapeHtml(o.title)} at ${escapeHtml(o.company)}</a> — ${escapeHtml(o.location)}${o.compensationText ? ` (${escapeHtml(o.compensationText)})` : ""}</li>`
      )
      .join("");

    return {
      status: 200,
      title: "CareerRadar — Live Internship & Job Radar",
      description:
        "Discover fresh internships and full-time jobs aggregated daily with transparent skill-overlap matching, custom watchlist alerts, and an application tracker.",
      keywords:
        "internships, jobs, software engineering internships, job alerts, application tracker, skill match",
      ogType: "website",
      canonicalPath: "/",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: SITE_NAME,
        description:
          "Live internship and job aggregator with transparent skill-overlap match scoring, custom watchlist alerts, and a 6-stage application tracker.",
      },
      crawlerBodyHtml: `<main style="max-width:960px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>CareerRadar — Live Internship &amp; Job Radar</h1><p>Aggregated internships and full-time openings scored to your exact technical stack, with custom watchlist alerts and a 6-stage application tracker.</p><h2>Latest Openings (${opps.length} active)</h2><ul>${listHtml}</ul><nav><a href="/analytics">Career Analytics</a> · <a href="/alerts">Job Alerts</a> · <a href="/tracker">Application Tracker</a> · <a href="/profile">Skill Profile</a></nav></main>`,
    };
  }

  const oppMatch = /^\/opportunities\/(\d+)$/.exec(cleanPath);
  if (oppMatch) {
    await ensureCuratedSeedLoaded();
    const id = Number(oppMatch[1]);
    const opp = Number.isInteger(id) && id > 0 ? await getOpportunityById(id) : undefined;
    if (!opp) {
      return {
        status: 404,
        title: "Opportunity Not Found — CareerRadar",
        description: "This internship or job listing could not be found on CareerRadar.",
        keywords: "internships, jobs, CareerRadar",
        ogType: "website",
        noindex: true,
        crawlerBodyHtml: `<main style="max-width:720px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Opportunity Not Found</h1><p>This listing may have expired or moved. <a href="/">Browse live internships and jobs on CareerRadar</a>.</p></main>`,
      };
    }

    const skills = parseJsonStringArray(opp.skillsJson);
    const title = `${opp.title} at ${opp.company} — CareerRadar`.slice(0, 75);
    const description =
      `${opp.company} is hiring ${opp.title} (${opp.location}${opp.compensationText ? `, ${opp.compensationText}` : ""}). ${opp.summary}`.slice(
        0,
        160
      );

    return {
      status: 200,
      title,
      description,
      keywords: [opp.company, opp.category, opp.roleType, ...skills.slice(0, 4)].join(", "),
      ogType: "article",
      canonicalPath: `/opportunities/${opp.id}`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: opp.title,
        description: opp.summary,
        datePosted: opp.postedAt.toISOString(),
        ...(opp.deadlineAt ? { validThrough: opp.deadlineAt.toISOString() } : {}),
        employmentType:
          opp.roleType === "internship"
            ? "INTERN"
            : opp.roleType === "full_time"
              ? "FULL_TIME"
              : opp.roleType === "part_time"
                ? "PART_TIME"
                : "CONTRACTOR",
        hiringOrganization: {
          "@type": "Organization",
          name: opp.company,
          ...(opp.companyDomain ? { sameAs: `https://${opp.companyDomain}` } : {}),
        },
        ...(opp.workMode === "remote"
          ? { jobLocationType: "TELECOMMUTE" }
          : {
              jobLocation: {
                "@type": "Place",
                address: {
                  "@type": "PostalAddress",
                  addressLocality: opp.location,
                },
              },
            }),
        skills: skills.join(", "),
      },
      crawlerBodyHtml: `<main style="max-width:800px;margin:0 auto;padding:24px;font-family:sans-serif"><a href="/">← All Internships &amp; Jobs</a><h1>${escapeHtml(opp.title)}</h1><h2>${escapeHtml(opp.company)} · ${escapeHtml(opp.location)}</h2><p>${escapeHtml(opp.summary)}</p><p><strong>Skills:</strong> ${escapeHtml(skills.join(", "))}</p><p><a href="${escapeHtml(opp.applyUrl)}" rel="noopener noreferrer">Apply Officially</a></p></main>`,
    };
  }

  if (cleanPath === "/analytics") {
    return {
      status: 200,
      title: "Career Analytics & Skill Demand — CareerRadar",
      description:
        "Explore top in-demand skills, remote vs hybrid hiring trends, and your personal internship and job application funnel on CareerRadar.",
      keywords: "career analytics, in-demand tech skills, internship trends, hiring funnel",
      ogType: "website",
      canonicalPath: "/analytics",
      crawlerBodyHtml: `<main style="max-width:800px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Career Analytics &amp; Market Pulse</h1><h2>Top In-Demand Skills &amp; Application Funnel</h2><p>Compare live skill demand across open internships and jobs with your personal hiring pipeline.</p></main>`,
    };
  }

  if (cleanPath === "/alerts") {
    return {
      status: 200,
      title: "Custom Job Alerts & Watchlist — CareerRadar",
      description:
        "Create personalized internship and job watchlist alerts filtered by keywords, skills, work mode, and minimum skill-match score.",
      keywords: "job alerts, internship alerts, watchlist, remote job notifications",
      ogType: "website",
      canonicalPath: "/alerts",
      crawlerBodyHtml: `<main style="max-width:800px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Job Alerts &amp; Watchlist</h1><h2>Monitor Matching Internships Automatically</h2><p>Save custom alert rules by keywords, role type, skills, and work mode.</p></main>`,
    };
  }

  if (cleanPath === "/tracker") {
    return {
      status: 200,
      title: "Application Tracker Board — CareerRadar",
      description:
        "Track every saved internship and job application across Saved, Applied, Online Assessment, Interviewing, Offer, and Rejected stages.",
      keywords: "application tracker, job search kanban, internship tracker, interview pipeline",
      ogType: "website",
      canonicalPath: "/tracker",
      crawlerBodyHtml: `<main style="max-width:800px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Personal Application Tracker</h1><h2>6-Stage Hiring Pipeline</h2><p>Organize saved roles, online assessments, interviews, notes, and custom deadlines on desktop and mobile.</p></main>`,
    };
  }

  if (cleanPath === "/profile") {
    return {
      status: 200,
      title: "Candidate Skill Profile — CareerRadar",
      description:
        "Configure your technical skills, target roles, and graduation timeline to score every internship and job opening automatically.",
      keywords: "skill profile, resume skills, skill matching, internship readiness",
      ogType: "website",
      canonicalPath: "/profile",
      crawlerBodyHtml: `<main style="max-width:800px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Candidate Skill Profile</h1><h2>Transparent Skill-Overlap Scoring</h2><p>Select your skills and preferences to compute instant match percentages on every listing.</p></main>`,
    };
  }

  return {
    status: 404,
    title: "Page Not Found — CareerRadar",
    description: "The requested page does not exist on CareerRadar.",
    keywords: "CareerRadar, internships, jobs",
    ogType: "website",
    noindex: true,
    crawlerBodyHtml: `<main style="max-width:720px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Page Not Found</h1><p><a href="/">Return to CareerRadar</a></p></main>`,
  };
}

export function injectSeoIntoHtml(
  templateHtml: string,
  seo: RenderedPageSeo,
  req: Request
): string {
  const origin = resolvePublicOrigin(req);
  const fullUrl =
    origin && seo.canonicalPath ? `${origin}${seo.canonicalPath}` : null;

  const headTags = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="keywords" content="${escapeHtml(seo.keywords)}" />`,
    seo.noindex
      ? `<meta name="robots" content="noindex, nofollow" />`
      : `<meta name="robots" content="index, follow" />`,
    fullUrl ? `<link rel="canonical" href="${escapeHtml(fullUrl)}" />` : "",
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="${seo.ogType}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    fullUrl ? `<meta property="og:url" content="${escapeHtml(fullUrl)}" />` : "",
    `<meta property="og:image" content="${DEFAULT_OG_IMAGE_URL}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="CareerRadar — Live Internship & Job Radar" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="twitter:image" content="${DEFAULT_OG_IMAGE_URL}" />`,
    seo.jsonLd
      ? `<script type="application/ld+json">${escapeJsonLd(seo.jsonLd)}</script>`
      : "",
  ]
    .filter(Boolean)
    .join("\n    ");

  let html = templateHtml.replace(
    /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/,
    `<!--SEO_HEAD_START-->\n    ${headTags}\n    <!--SEO_HEAD_END-->`
  );

  html = html.replace(
    `<div id="root"></div>`,
    `<div id="root">${seo.crawlerBodyHtml}</div>`
  );

  return html;
}

export function registerSeoDocumentRoutes(app: Express): void {
  app.get("/robots.txt", (req, res) => {
    const origin = resolvePublicOrigin(req);
    const lines = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      ...(origin ? [`Sitemap: ${origin}/sitemap.xml`] : []),
    ];
    res
      .status(200)
      .set("Content-Type", "text/plain; charset=utf-8")
      .send(`${lines.join("\n")}\n`);
  });

  app.get("/sitemap.xml", async (req, res) => {
    try {
      const origin = resolvePublicOrigin(req);
      if (!origin) {
        res
          .status(404)
          .set("Content-Type", "text/plain; charset=utf-8")
          .send("Sitemap requires a public origin");
        return;
      }
      await ensureCuratedSeedLoaded();
      const opps = await listAllOpportunities();
      const nowIso = new Date().toISOString();

      const staticEntries = [
        { path: "/", priority: "1.0", changefreq: "daily", lastmod: nowIso },
        { path: "/analytics", priority: "0.7", changefreq: "daily", lastmod: nowIso },
        { path: "/alerts", priority: "0.6", changefreq: "weekly", lastmod: nowIso },
        { path: "/tracker", priority: "0.6", changefreq: "weekly", lastmod: nowIso },
        { path: "/profile", priority: "0.5", changefreq: "weekly", lastmod: nowIso },
      ];

      const oppEntries = opps.slice(0, 200).map(o => ({
        path: `/opportunities/${o.id}`,
        priority: "0.8",
        changefreq: "daily",
        lastmod: (o.updatedAt || o.postedAt || new Date()).toISOString(),
      }));

      const urlsXml = [...staticEntries, ...oppEntries]
        .map(
          entry =>
            `  <url>\n    <loc>${escapeHtml(`${origin}${entry.path}`)}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
        )
        .join("\n");

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
      res
        .status(200)
        .set("Content-Type", "application/xml; charset=utf-8")
        .send(xml);
    } catch (error) {
      console.error("[SEO] Failed to generate sitemap.xml:", error);
      res.status(500).type("text/plain").send("Failed to generate sitemap");
    }
  });
}
