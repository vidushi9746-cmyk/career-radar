# CareerRadar — Live Internship & Job Discovery Platform

**Current live production app (Manus hosting):** [https://rolepulse-k8hryze7.manus.space](https://rolepulse-k8hryze7.manus.space)

**Vercel status:** The app-code deployment (`dpl_4a94W3YcpvHwSP2gNRyrrcZCRLxt`, commit `7d4fe6f`) reached `READY`; the follow-up documentation-only commit `ea66bd0` also reached `READY` in deployment `dpl_4TQJ42dgHyouK946UYhgnXRGbztK`. The stable project domain [https://career-radar-nine-pi.vercel.app](https://career-radar-nine-pi.vercel.app) serves the app shell and core routes, but no Vercel environment variables are configured, so database-backed listings, sign-in, persistence, and scheduled syncing are not ready. Keep the Manus-hosted URL above as the only verified full production app.

CareerRadar is a full-stack, mobile-installable (PWA) internship and job discovery platform built for students and early-career engineers. It continuously aggregates openings from live company ATS boards (Greenhouse & Lever) alongside multi-source job APIs (Remotive, Arbeitnow, Jobicy), computes deterministic skill-overlap match scores, runs AI-powered resume PDF parsing and role-fit gap analysis, and dispatches idempotent daily watchlist alert notifications into an in-app inbox.

---

## Key Capabilities

1. **Zero-Friction Interactive Recruiter Demo Mode** — One-click `Try Demo` experience backed by `localStorage` with a sample candidate profile, 6-stage Kanban pipeline (`Saved → Applied → OA → Interviewing → Offer`), 2 active watchlist rules, unread notifications, analytics funnel, and live AI Role-Fit analysis — zero signup required.
2. **Multi-Source Live Feed Ingestion (ATS + Aggregators)** — Parallel ingestion from **Greenhouse** (`stripe`, `figma`, `vercel`, `cloudflare`, `databricks`, `discord`), **Lever** (`spotify`), **Remotive**, **Arbeitnow**, and **Jobicy** with bounded concurrency, exponential backoff/retry, intern/early-career prioritization, HTML-to-Markdown normalization, skill extraction, and SHA-256 `externalKey` deduplication.
3. **Resume PDF Auto-Fill & AI Skill-Gap Analyzer** — Pure-JavaScript PDF text extraction (`unpdf`) combined with structured JSON LLM inference (`gemini-3-flash-preview` with deterministic fallback) to auto-populate a candidate's Profile from a PDF resume and generate missing ATS keywords, tailored resume bullets, and interview prep topics per listing.
4. **Closed-Loop Daily Watchlist Notifications** — The existing Manus Heartbeat cron (`0 0 8 * * *` UTC → `POST /api/scheduled/daily-sync`) verifies signed JWT identity. Vercel uses its separate daily cron (`0 8 * * *` UTC → `GET /api/scheduled/vercel-daily-sync`) protected by `CRON_SECRET`. Both sync live boards, evaluate active `jobAlerts` rules, deduplicate deliveries by `(userId, alertId, opportunityId)`, and populate the in-app **Watchlist Inbox**.
5. **Mobile-First PWA & Analytics Funnel** — Responsive bottom-tab mobile navigation, slide-up Vaul filter drawer, Recharts application funnel and skill-demand market pulse charts, and Web App Manifest + icons for iOS/Android Home Screen installation.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Client (React 19 + Vite + Tailwind v4 + PWA)"]
    UI["Explore / Alerts / Tracker / Analytics / Profile"]
    Demo["DemoModeContext (localStorage)"]
    Bell["Watchlist Inbox Bell"]
    AIUI["PDF Upload & AI Gap Analyzer"]
  end

  subgraph Server["Backend (Express 4 + tRPC 11)"]
    TRPC["tRPC Routers\nopportunities · applications · alerts\nprofile · notifications · ai · analytics"]
    Cron["POST /api/scheduled/daily-sync\n(Verified Heartbeat JWT)"]
    Sync["Multi-Source Sync Engine\nBounded Concurrency + Retry + Dedup"]
    Fanout["Closed-Loop Alert Fan-Out\nIdempotent (userId, alertId, oppId)"]
    AICareer["AI Career Service\nunpdf + Structured JSON LLM"]
  end

  subgraph External["Live External Feeds"]
    GH["Greenhouse Public Boards\nStripe · Figma · Vercel · Cloudflare · Databricks · Discord"]
    LV["Lever Public Boards\nSpotify"]
    APIs["Remotive · Arbeitnow · Jobicy"]
  end

  subgraph Data["Persistence (MySQL + Drizzle ORM)"]
    DB[(8 Normalized Tables\nusers · opportunities · candidateProfiles\napplications · jobAlerts · alertNotifications\nsyncLogs · scheduledSyncConfigs)]
  end

  UI <--> TRPC
  Bell <--> TRPC
  AIUI <--> TRPC
  UI <--> Demo
  Cron --> Sync
  TRPC --> Sync
  Sync --> GH & LV & APIs
  Sync --> DB
  Sync --> Fanout
  Fanout --> DB
  TRPC --> AICareer
  TRPC <--> DB
```

---

## Database Schema (ER Overview)

```mermaid
erDiagram
  users ||--o| candidateProfiles : "has profile"
  users ||--o{ applications : "tracks"
  users ||--o{ jobAlerts : "configures"
  users ||--o{ alertNotifications : "receives"
  opportunities ||--o{ applications : "tracked in"
  opportunities ||--o{ alertNotifications : "matched in"
  jobAlerts ||--o{ alertNotifications : "triggers"

  users {
    int id PK
    varchar openId UK
    text name
    varchar email
    enum role
  }

  opportunities {
    int id PK
    varchar externalKey UK
    varchar title
    varchar company
    varchar roleType
    varchar category
    varchar workMode
    varchar experienceLevel
    text skillsJson
    varchar source
    timestamp postedAt
    timestamp deadlineAt
  }

  candidateProfiles {
    int id PK
    int userId FK_UK
    varchar headline
    varchar university
    int graduationYear
    text skillsJson
    text targetRolesJson
  }

  applications {
    int id PK
    int userId FK
    int opportunityId FK
    enum stage
    text notes
    varchar nextStep
    timestamp customDeadlineAt
  }

  jobAlerts {
    int id PK
    int userId FK
    varchar name
    varchar keywords
    text skillsJson
    int minMatchScore
    boolean isActive
  }

  alertNotifications {
    int id PK
    int userId FK
    int alertId FK
    int opportunityId FK
    varchar alertName
    int matchScore
    boolean isRead
  }

  syncLogs {
    int id PK
    varchar source
    varchar status
    int fetchedCount
    int insertedCount
    int dedupedCount
  }

  scheduledSyncConfigs {
    int id PK
    varchar taskUid UK
    varchar cronExpression
    boolean isEnabled
    timestamp lastRunAt
  }
```

---

## Transparent Match-Scoring Algorithm

CareerRadar uses a deterministic, explainable scoring engine (`shared/matching.ts`) so candidates always see *why* a role received its score:

- **Skill Overlap (70% weight):** Case-insensitive normalized intersection between the candidate's profile skills and the listing's extracted skill stack (`matchedSkills.length / requiredSkills.length * 70`).
- **Target Role Category Alignment (15% bonus):** Awarded when the listing's `category` matches one of the candidate's `targetRoles`.
- **Work Mode Alignment (10% bonus):** Awarded when the listing's `workMode` (`remote`, `hybrid`, `onsite`) matches the candidate's `preferredWorkModes`.
- **Role Type Alignment (5% bonus):** Awarded when the listing's `roleType` (`internship`, `full_time`, etc.) matches the candidate's `preferredRoleTypes`.
- **Clamped 0–100 Output:** Returns `{ score, matchedSkills, missingSkills, categoryMatched, workModeMatched, roleTypeMatched }` shared identically between tRPC routers and client UI badges.

On top of the deterministic score, candidates can trigger the **AI Role-Fit & Resume Gap Analyzer** (`server/services/aiCareer.ts`) on any listing to surface missing ATS keywords, copy tailored resume bullet points, and review targeted interview prep topics.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS v4, Wouter, Radix UI, Vaul, Recharts, Streamdown |
| **API & Validation** | tRPC 11, SuperJSON, Zod, Express 4 |
| **Database** | MySQL 8, Drizzle ORM (`drizzle-kit` migrations) |
| **AI & Document Parsing** | `unpdf` (pure-JS PDF text extraction), Structured JSON LLM (`gemini-3-flash-preview`) with deterministic fallback |
| **Testing & Quality** | Vitest, TypeScript strict checking (`tsc --noEmit`), curl/browser E2E smoke checks |

---

## Local Development Setup

### Prerequisites
- Node.js 22+ and `pnpm`
- A MySQL 8+ database (`DATABASE_URL`)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Environment Variables
Set the following environment variables in `.env`:
```env
DATABASE_URL=mysql://user:password@localhost:3306/career_radar
MANUS_PROJECT_ID=your-manus-project-id
MANUS_JWT_SECRET=replace-with-a-long-random-session-secret
MANUS_OAUTH_API_URL=https://your-manus-oauth-api
MANUS_OAUTH_PORTAL_URL=https://your-manus-oauth-portal
# Required to enable Vercel's scheduled feed sync; keep it private.
CRON_SECRET=replace-with-a-long-random-cron-secret
# Optional production override for a fixed canonical/sitemap origin; request host is the fallback.
# PUBLIC_ORIGIN=https://your-production-domain
```

`MANUS_JWT_SECRET` is the variable the application actually reads (not `JWT_SECRET`). Set `MANUS_API_URL` and `MANUS_API_KEY` if enabling Manus-backed AI, storage, or other service-proxy features; `MANUS_API_BROWSER_KEY` is optional and intended for browser-facing configuration only. Do not expose the database URL, session secret, service API key, or cron secret to client code.

### 3. Apply Database Migrations
```bash
pnpm db:push
```

### 4. Start the Dev Server
```bash
pnpm dev
```
The full-stack app (Express API + Vite HMR client) serves at `http://localhost:3000`.

### 5. Run Verification Checks
```bash
pnpm check   # TypeScript type-check across client, server, and shared
pnpm test    # Vitest unit & integration suite
pnpm build   # Production Vite + esbuild bundle
```

---

## Vercel Deployment

### Deployment status

The private GitHub repository `vidushi9746-cmyk/career-radar` is connected to the Vercel Hobby project `career-radar`, with `main` as the production branch. The app-code deployment `dpl_4a94W3YcpvHwSP2gNRyrrcZCRLxt` from commit `7d4fe6fe18681afaf449103c42b3a4e53c5a519b` reached `READY` after the Node ESM fix. The follow-up documentation-only commit `ea66bd0068ef2b811e9ebea41bc2a2284c395e53` also reached `READY` as production deployment `dpl_4TQJ42dgHyouK946UYhgnXRGbztK`; it changed no application code. After that deployment, the stable project domain [`career-radar-nine-pi.vercel.app`](https://career-radar-nine-pi.vercel.app) returned HTTP 200 for `/`, `/api/health` (`{"status":"ok"}`), `/api/platform/config.js`, `/manifest.webmanifest`, `/alerts`, `/tracker`, `/analytics`, `/profile`, and `/robots.txt`; the generated JavaScript/CSS assets also returned HTTP 200. The four valid client routes returned route-specific canonical URLs, Open Graph titles/descriptions/images, and Twitter large-image cards; the shared PNG preview image also returned HTTP 200. The test URL `/opportunities/123` returned 404 for that unverified listing ID, so this does not verify that live listings or real opportunity details are available. The docs deployment's specific URL [`career-radar-oe574qq7h-vidushi9746-cmyk.vercel.app`](https://career-radar-oe574qq7h-vidushi9746-cmyk.vercel.app) redirects to Vercel SSO; protection remains enabled (`all_except_custom_domains`) and has not been changed. The project's environment-variable list is empty (`envs: []`, `hiddenProductionEnvCount: 0`); runtime logs from the app-code deployment warn that `MANUS_OAUTH_API_URL` is not configured. The prior Node ESM `ERR_MODULE_NOT_FOUND` failures were fixed with explicit `.js` imports. **This is a publicly reachable app shell, not a verified full-stack launch:** database-backed listings, login, user-data persistence, and daily sync remain unverified until production services are configured. Keep the Manus-hosted URL above as the only verified full production app.

### Import and build

1. The Vercel project is already linked to the private GitHub repository `vidushi9746-cmyk/career-radar` on production branch `main`; do not create a duplicate project. If recreating it, import the repository and use the repository root as the project root.
2. Use Node.js 22.x (also declared in `package.json`). The `vercel-build` script runs the existing production build and copies hashed Vite assets into the root `public/` directory for Vercel's CDN. The root `index.ts` exports the Express app and imports `./server/app.js`; relative imports in server/shared runtime modules use explicit `.js` specifiers for native Node ESM, which TypeScript's bundler resolution maps to the `.ts` sources. `vercel.json` includes the generated HTML shell in the function so the server can render route-specific SEO metadata. Do not set `dist/public` as Vercel's static output directory.
3. Add the environment variables below in **Project Settings → Environment Variables**. Use production-scoped values for Production and separate values for Preview if you enable Preview deployments. Redeploy after changing environment variables.
4. For the login callback, register `https://<your-production-domain>/api/oauth/callback` with the Manus OAuth configuration. Optionally set `PUBLIC_ORIGIN` to that exact HTTPS origin to pin canonical, `og:url`, robots, and sitemap URLs; when unset, the app falls back to Vercel's forwarded request host.
5. After configuring a MySQL 8 database, apply the Drizzle schema once with `pnpm db:push` from an environment that has the production `DATABASE_URL` available. This creates/updates schema only; it does not copy data from the existing Manus-hosted database.

| Variable | Required for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Listings, accounts, alerts, and persistence | MySQL 8+ URL reachable from Vercel. Keep it server-side. |
| `MANUS_PROJECT_ID` | Manus login and platform identity | Copy the exact ID from the Manus OAuth project. |
| `MANUS_JWT_SECRET` | Signed application sessions | Use a long random secret; do not substitute `JWT_SECRET`. |
| `MANUS_OAUTH_API_URL` | OAuth code exchange and user lookup | Copy the API URL from the existing Manus integration. |
| `MANUS_OAUTH_PORTAL_URL` | Client-side sign-in redirect | Use the matching Manus OAuth portal URL. |
| `CRON_SECRET` | Vercel scheduled daily sync | Set a strong private random value; Vercel sends it as `Authorization: Bearer …`. |
| `MANUS_API_URL`, `MANUS_API_KEY` | Optional Manus-backed AI, storage, and service proxy features | The API key is server-only. AI analysis has a deterministic fallback when its LLM service is unavailable. |
| `MANUS_API_BROWSER_KEY` | Optional browser-facing platform integrations | Public/browser-safe key only; never place a server credential here. |
| `PUBLIC_ORIGIN` | Stable canonical and crawler URLs | Optional HTTPS origin override for canonical/`og:url`, `robots.txt`, and sitemap URLs; forwarded request host is the fallback. No trailing slash. |

### Daily sync and verification

`vercel.json` schedules `GET /api/scheduled/vercel-daily-sync` for `0 8 * * *` (08:00 UTC). With the current empty Vercel environment list, that endpoint returns HTTP 503 (`Scheduled sync is not configured`) because `CRON_SECRET` is unset; it also requires a reachable MySQL `DATABASE_URL`. Authorized cron requests use `Authorization: Bearer ${CRON_SECRET}`. Vercel Hobby permits one invocation per day, with up to 59 minutes of start-time drift; this Function has a 300-second maximum duration. The existing Manus Heartbeat endpoint remains unchanged.

Production checks now pass for the public app shell, `/api/health`, `/api/platform/config.js`, the PWA manifest, valid client routes `/alerts`, `/tracker`, `/analytics`, and `/profile`, `/robots.txt`, and the generated JavaScript/CSS assets. Those client pages return route-specific canonical, Open Graph, and Twitter large-image metadata; the referenced PNG social image responds with HTTP 200. These checks do not verify database-backed listings, sign-in, persisted profiles/applications, real opportunity-detail pages, or the database-backed sitemap. No production opportunity ID was confirmed; `/opportunities/123` returned 404 for the test ID. Before treating Vercel as the full public launch, configure the database and Manus OAuth settings, register the OAuth callback, set `CRON_SECRET` and (optionally) a fixed `PUBLIC_ORIGIN`, run `pnpm db:push` against the production database, and then verify tRPC listings, login/persistence, cron sync, `/sitemap.xml`, and SEO for a real listing. Keep all credentials in Vercel Environment Variables or a secrets manager—never in this README, source files, screenshots, or commit history. Do not assume data from the existing Manus host has been migrated.

Keep all credentials in Vercel Environment Variables or a secrets manager—never in this README, source files, screenshots, or commit history. Official references: [Vercel Express deployment](https://vercel.com/docs/frameworks/backend/express), [Cron jobs](https://vercel.com/docs/schedules/cron-jobs/quickstart), and [environment variables](https://vercel.com/docs/environment-variables).

---

## Project Structure

```text
career-radar/
├── index.ts                 # Vercel Express Function entrypoint
├── vercel.json              # Vercel Function limits and daily cron schedule
├── scripts/
│   └── prepare-vercel-assets.mjs # Copy Vite assets into Vercel's root public/ directory
├── client/src/
│   ├── components/         # AppShell (Demo Banner + Inbox Bell), AiRoleFitCard, OpportunityCard, Drawers
│   ├── contexts/           # DemoModeContext (localStorage), ThemeContext
│   ├── pages/              # Home, Alerts, Tracker, Analytics, Profile, OpportunityDetail
│   └── lib/                # tRPC client
├── server/
│   ├── app.ts               # Shared Express app factory for Vercel and local hosting
│   ├── _core/
│   │   ├── index.ts         # Local/Docker server startup and Vite dev middleware
│   │   └── static.ts        # Production static-asset and route-aware SEO serving
│   ├── services/
│   │   ├── atsAdapters.ts  # Live Greenhouse & Lever company-board adapters
│   │   ├── jobSync.ts      # Multi-source ingestion, normalization & deduplication
│   │   ├── alertFanout.ts  # Idempotent closed-loop watchlist notification dispatcher
│   │   ├── aiCareer.ts     # unpdf PDF extraction + LLM structured JSON resume/gap engine
│   │   └── scheduledSync.ts# Verified Heartbeat cron endpoint (/api/scheduled/daily-sync)
│   ├── db.ts               # Drizzle query helpers
│   └── routers.ts          # tRPC procedures (opportunities, applications, alerts, notifications, ai, profile, analytics)
├── shared/
│   └── matching.ts         # Deterministic skill-overlap match engine & shared enums
└── drizzle/
    └── schema.ts           # 8-table MySQL relational schema
```
