# CareerRadar — Implementation ToDo

## 1. Brand Assets, PWA & Route Configuration
- [x] Generate and configure CareerRadar brand icon (`app.config.ts` `logoUrl`, favicon, and mobile PWA icons).
- [x] Add Web App Manifest (`client/public/manifest.webmanifest`) and mobile meta tags (`theme-color`, Apple touch icon, viewport) for Add-to-Home-Screen support.
- [x] Maintain `client/public/manus-routes.json` synchronized with all client routes (`/`, `/alerts`, `/tracker`, `/analytics`, `/profile`, `/opportunities/:id`).
- [x] Configure Typography (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`) and Swiss Editorial Radar theme tokens (light default + switchable dark mode).

## 2. Database Schema & Persistence
- [x] Extend `drizzle/schema.ts` with `opportunities`, `candidateProfiles`, `applications`, `jobAlerts`, and `syncLogs` tables (keeping `users` intact with Manus OAuth).
- [x] Apply database migrations via `pnpm db:push` and verify table creation.
- [x] Implement database helper queries in `server/db.ts` while preserving the connection pool idle timeout and read retry wrapper.

## 3. Multi-Source Opportunity Sync & Curated Directory
- [x] Build `server/services/jobSync.ts` with a seeded curated directory of fresh internships and entry-level/full-time roles plus live adapters for public job board APIs (Remotive, Arbeitnow, Jobicy).
- [x] Implement deterministic deduplication (`externalKey`), skill extraction, role-type/work-mode/experience classification, and currency-aware compensation normalization.
- [x] Record sync telemetry (`fetchedCount`, `insertedCount`, `dedupedCount`, status, timestamp) in `syncLogs` and expose one-click live sync mutation + sync status query.

## 4. Candidate Skill Profile & Transparent Match Scoring
- [x] Create `shared/matching.ts` to calculate deterministic skill-overlap match percentages (`0–100%`) with matched skills, missing skills, and alignment breakdown.
- [x] Implement `profile.get` and `profile.upsert` tRPC procedures for personal skills list, target roles, preferred role types, work modes, university, headline, and graduation year.
- [x] Allow signed-out visitors to test skill matching locally while persisting profiles to MySQL for authenticated users.

## 5. Live Internship & Job Feed, Filtering & Opportunity Details
- [x] Build `opportunities.list` (with embedded dynamic facets) and `opportunities.byId` tRPC procedures supporting multi-facet filtering by search query, role type (Internship, Full-Time, Part-Time, Contract), role category, work mode (Remote, Hybrid, On-site), experience level, location, monthly stipend/salary range (min & max), deadline window, and sorting (Newest, Best Match, Highest Compensation, Closing Soon).
- [x] Build the responsive Explore Feed page (`/`) with desktop left filter rail, mobile quick chips + slide-up Vaul filter drawer, live sync trigger, match score badges, and quick bookmark/track actions.
- [x] Build the Opportunity Detail Drawer (for fast inspection without losing scroll position) AND the shareable `/opportunities/:id` page showing full description, required skills with matched/missing highlights, compensation, deadline countdown, company details, and direct official apply link.

## 6. Personal Application Tracker Board
- [x] Implement `applications.list`, `applications.save`, `applications.updateStage`, `applications.updateDetails`, and `applications.remove` protected tRPC procedures.
- [x] Build `/tracker` with 6 hiring stages (`Saved`, `Applied`, `Online Assessment`, `Interviewing`, `Offer`, `Rejected`), interactive stage transitions, personal notes, next-step field, and custom deadline tracking.
- [x] Render a multi-column Kanban pipeline on desktop and a touch-friendly stage-tabs + card layout on mobile phones.

## 7. Custom Job Alerts & Watchlist Rules
- [x] Implement `alerts.list` (with embedded matched rules & deduplicated active feed), `alerts.create`, `alerts.update`, `alerts.toggle`, and `alerts.remove` protected tRPC procedures.
- [x] Build `/alerts` allowing users to create, edit, pause/resume, and delete alert rules by keywords, role type, category, work mode, experience level, watched skills, and minimum match score, plus view newly matched opportunities in a dedicated Alerts feed.

## 8. Career Analytics & Mobile-First Navigation
- [x] Implement `analytics.summary` tRPC procedure computing personal application funnel metrics, weekly activity trends, and market-wide top in-demand skills, role-type breakdown, and work-mode distribution across live listings.
- [x] Build `/analytics` using Recharts responsive visualizations (funnel/stage chart, weekly activity chart, top in-demand skills bar chart, work-mode breakdown).
- [x] Build the responsive AppShell with desktop top navigation + mobile fixed bottom tab bar (`Explore`, `Alerts`, `Tracker`, `Analytics`, `Profile`), theme toggle, and clean Manus OAuth sign-in/out flow.

## 9. Verification, Testing & Checkpoint Delivery
- [x] Write Vitest unit tests covering match scoring, alert evaluation, and sync normalization/seed uniqueness; pass `pnpm check`, `pnpm test`, and `pnpm build`.
- [x] Start the dev server via `webdev.config PUT runtime/dev-commands`, verify HTTP 200 on `/`, `/api/health`, `/manus-routes.json`, `/manifest.webmanifest`, and tRPC endpoints.
- [x] Run a read-only validation subagent to verify requirements and wiring, fix confirmed issues, and commit & push the checkpoint to `origin/main`.

## 10. Vercel Deployment & README
- [x] Prepare Vercel compatibility: export the shared Express app from root `index.ts`, serve generated frontend assets from root `public/`, keep route-aware HTML in the function, and add a `CRON_SECRET`-protected Vercel sync route without removing the existing Manus Heartbeat route.
- [x] Configure the Vercel Hobby daily cron for 08:00 UTC and document the Vercel build, environment variables, MySQL migration, OAuth callback, cron, and verification steps in `README.md`.
- [x] Fix Node 22 native ESM startup by replacing extensionless server/shared imports with explicit `.js` specifiers; `pnpm check`, `pnpm test`, `pnpm vercel-build`, and a plain-Node ESM/HTTP smoke test passed. Production deployment `dpl_4a94W3YcpvHwSP2gNRyrrcZCRLxt` is `READY` on commit `7d4fe6f`.
- [x] Verify the public Vercel app shell, health/config/manifest, valid client routes, JS/CSS assets, `robots.txt`, and route-specific canonical/Open Graph/Twitter metadata; the social image returns HTTP 200. SSO on deployment-specific aliases remains enabled.
- [ ] Complete the full-stack Vercel launch. The stable project hostname is publicly reachable and serves the app shell/core routes, but Vercel environment variables are empty; runtime logs warn `MANUS_OAUTH_API_URL` is missing and the daily-sync endpoint returns 503 without `CRON_SECRET`. Configure a reachable MySQL database and Manus OAuth settings, run `pnpm db:push`, set `CRON_SECRET`, optionally pin `PUBLIC_ORIGIN`, then verify live listings, login/persistence, a real opportunity detail, daily sync, sitemap, and SEO for a real listing. The deployment-specific alias still redirects to Vercel SSO (protection unchanged). Keep the Manus-hosted URL as the only verified full production app until these checks pass.
