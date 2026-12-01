# CareerRadar — Live Internship & Job Discovery Platform

**Live Production App:** [https://rolepulse-k8hryze7.manus.space](https://rolepulse-k8hryze7.manus.space)

CareerRadar is a full-stack, mobile-installable (PWA) internship and job discovery platform built for students and early-career engineers. It continuously aggregates openings from live company ATS boards (Greenhouse & Lever) alongside multi-source job APIs (Remotive, Arbeitnow, Jobicy), computes deterministic skill-overlap match scores, runs AI-powered resume PDF parsing and role-fit gap analysis, and dispatches idempotent daily watchlist alert notifications into an in-app inbox.

---

## Key Capabilities

1. **Zero-Friction Interactive Recruiter Demo Mode** — One-click `Try Demo` experience backed by `localStorage` with a sample candidate profile, 6-stage Kanban pipeline (`Saved → Applied → OA → Interviewing → Offer`), 2 active watchlist rules, unread notifications, analytics funnel, and live AI Role-Fit analysis — zero signup required.
2. **Multi-Source Live Feed Ingestion (ATS + Aggregators)** — Parallel ingestion from **Greenhouse** (`stripe`, `figma`, `vercel`, `cloudflare`, `databricks`, `discord`), **Lever** (`spotify`), **Remotive**, **Arbeitnow**, and **Jobicy** with bounded concurrency, exponential backoff/retry, intern/early-career prioritization, HTML-to-Markdown normalization, skill extraction, and SHA-256 `externalKey` deduplication.
3. **Resume PDF Auto-Fill & AI Skill-Gap Analyzer** — Pure-JavaScript PDF text extraction (`unpdf`) combined with structured JSON LLM inference (`gemini-3-flash-preview` with deterministic fallback) to auto-populate a candidate's Profile from a PDF resume and generate missing ATS keywords, tailored resume bullets, and interview prep topics per listing.
4. **Closed-Loop Daily Watchlist Notifications** — Scheduled daily Heartbeat cron (`0 0 8 * * *` UTC → `POST /api/scheduled/daily-sync`) verifies signed JWT identity, syncs live boards, evaluates all active `jobAlerts` rules across users, deduplicates deliveries via a composite unique key `(userId, alertId, opportunityId)`, and populates the in-app **Watchlist Inbox** bell with unread counters.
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
JWT_SECRET=your-session-signing-secret
```
*(Optional for AI Resume & Gap Analysis via LLM proxy: `BUILT_IN_FORGE_API_URL` and `BUILT_IN_FORGE_API_KEY`. When omitted, CareerRadar falls back gracefully to its deterministic skill extractor and gap analyzer.)*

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

## Project Structure

```text
career-radar/
├── client/src/
│   ├── components/         # AppShell (Demo Banner + Inbox Bell), AiRoleFitCard, OpportunityCard, Drawers
│   ├── contexts/           # DemoModeContext (localStorage), ThemeContext
│   ├── pages/              # Home, Alerts, Tracker, Analytics, Profile, OpportunityDetail
│   └── lib/                # tRPC client
├── server/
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
