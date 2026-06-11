# brndn — Burndown

A local-cache-first, installable PWA for reviewing team delivery metrics across **on-premise Jira (REST API v2)** and **GitHub**. Built with React 19, TypeScript, Tailwind v4, Radix UI, TanStack Table, Dexie (IndexedDB), and Recharts.

## How it works

- **Teams** group developers (name / Jira email / GitHub ID), GitHub repos, and Jira boards. Teams live in your browser and can be exported/imported as JSON to share.
- **Selections** adapt to the team's board makeup: *Sprint* (scrum-only, merged across boards via the `YYYY-S##` naming pattern), *Sprint Range* (hybrid), or *Date Range* (kanban-only).
- **Cache-first:** each selection is fetched **once** and stored as a snapshot in IndexedDB. Re-selecting is instant and offline-capable; the **Refresh** button next to the pickers is the only thing that re-fetches. The Trends tab aggregates saved snapshots only — it never calls an API.
- Jira issues link to GitHub through issue keys (`PAY-123`) found in **branch names and PR titles**.
- GitHub calls are minimized: one paginated **GraphQL** query per repo bundles PRs with reviews, comments, and per-file stats; branch lists come from REST; avatars use `github.com/<login>.png` (no API).

## Setup

1. `npm install && npm run dev`
2. Open **Settings** (top right): add your GitHub fine-grained token, Jira base URL, and Jira bearer token. Use **Validate** to test each connection.
3. Open **Teams**: create a team, add developers, search repos by *org + app-id*, and attach Jira boards by project key.
4. Pick the team and a sprint/date range in the top bar.

Or press **Load sample data** on the welcome screen to explore with a seeded demo team.

### Reaching on-prem Jira from the browser

Browsers enforce CORS and TLS below JavaScript — a web app cannot turn them off. For requests to succeed:

- the Jira server's **CORS whitelist** must include this app's origin (Jira admin → general configuration), and
- its certificate must be **trusted by your browser** — open the Jira URL in a tab once and accept it, import the CA, or launch the browser with relaxed security for internal use.

The app surfaces a clear explanation whenever a request is blocked.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck + production build (set `BASE_PATH=/` for custom domains) |
| `npm test` | Metrics engine unit tests (Vitest) |
| `npm run lint` / `npm run typecheck` | Static checks |

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
