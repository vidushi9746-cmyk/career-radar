# CareerRadar — Live Internship & Job Discovery Platform

**Current live production app (Manus hosting):** [https://rolepulse-k8hryze7.manus.space](https://rolepulse-k8hryze7.manus.space)

**Vercel status:** The GitHub-linked production build reached Vercel `READY` on commit `defdd833`, but live HTTP checks are failing: the configured project hostname returns `FUNCTION_INVOCATION_FAILED`, generated Vercel aliases redirect to Vercel SSO, and no Vercel environment variables are configured. Keep the Manus-hosted URL above as the live production app until runtime and public-access checks pass.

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
# Set only in production to the public HTTPS origin; omit for local development.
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

The private GitHub repository `vidushi9746-cmyk/career-radar` is connected to the Vercel Hobby project `career-radar`, with `main` as the production branch. The code deployment (`dpl_7wQLMnXGx9oY8ccmn9dxTEGTAqzd`) from commit `defdd83372108a38738f772f3d69187f9025976c` reached Vercel `READY`. Its configured project hostname, [`career-radar-nine-pi.vercel.app`](https://career-radar-nine-pi.vercel.app), returned HTTP 500 with `FUNCTION_INVOCATION_FAILED` on `/`, `/api/health`, `/api/platform/config.js`, `/manifest.webmanifest`, and `/opportunities/123`. The deployment-specific URL and two other generated Vercel aliases redirect to Vercel SSO; SSO protection remains enabled and has not been changed. The project currently has no configured environment variables. **This is not a verified public launch:** listings, login, cron execution, and live route-specific SEO/social metadata have not passed production checks. Keep the Manus-hosted URL above as the only verified live production app.

### Import and build

1. The Vercel project is already linked to the private GitHub repository `vidushi9746-cmyk/career-radar` on production branch `main`; do not create a duplicate project. If recreating it, import the repository and use the repository root as the project root.
2. Use Node.js 22.x (also declared in `package.json`). The `vercel-build` script runs the existing production build and copies hashed Vite assets into the root `public/` directory for Vercel's CDN. The root `index.ts` exports the Express app; `vercel.json` includes the generated HTML shell in the function so the server can render route-specific SEO metadata. Do not set `dist/public` as Vercel's static output directory.
3. Add the environment variables below in **Project Settings → Environment Variables**. Use production-scoped values for Production and separate values for Preview if you enable Preview deployments. Redeploy after changing environment variables.
4. For the login callback, register `https://<your-production-domain>/api/oauth/callback` with the Manus OAuth configuration. Set `PUBLIC_ORIGIN` to that exact HTTPS origin after the domain is assigned.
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
| `PUBLIC_ORIGIN` | Canonical URLs and SEO metadata | Set to the public HTTPS origin, with no trailing slash. |

### Daily sync and verification

`vercel.json` schedules `GET /api/scheduled/vercel-daily-sync` for `0 8 * * *` (08:00 UTC). That route checks `CRON_SECRET` and requires `DATABASE_URL` before syncing; the existing Manus Heartbeat endpoint remains unchanged. Vercel Hobby allows one cron run per day and its start time may drift by up to about 59 minutes. The Express function has a 300-second maximum duration. The current Vercel deployment has not passed runtime checks. After fixing the function invocation failure, configuring the required services, and resolving public access, verify `GET /api/health`, the tRPC opportunity feed, the OAuth callback setup, the cron result, and route-specific SEO/social metadata before sharing a public Vercel URL.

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
