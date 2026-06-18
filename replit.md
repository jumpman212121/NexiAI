# Shopify Design Agent — nexipets ai

AI-powered embedded Shopify app that analyzes your store design, applies changes via natural language, and clones designs from screenshots.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required env: `OPENAI_API_KEY`, `SESSION_SECRET`, `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM (`shopify_sessions`, `design_changes` tables)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- AI: OpenAI `gpt-4o` with vision for analyze/clone, JSON mode for structured output
- Shopify: `@shopify/shopify-api` with OAuth (Partner Dashboard app)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/db/src/schema/index.ts` — DB schema (shopify_sessions, design_changes)
- `artifacts/api-server/src/routes/shopify/auth.ts` — Shopify OAuth flow
- `artifacts/api-server/src/routes/shopify/index.ts` — Shopify themes/files proxy
- `artifacts/api-server/src/routes/ai/index.ts` — AI analyze/chat/clone/history
- `artifacts/shopify-design-agent/src/pages/` — Frontend pages (Home, Analyze, Chat, Clone)

## Architecture decisions

- OAuth-based Shopify integration (Partner Dashboard app, not custom app) — requires SHOPIFY_API_KEY + SHOPIFY_API_SECRET; access tokens stored in `shopify_sessions` DB table keyed by shop domain.
- All AI routes read `req.session.shop` to look up the stored access token — session is Postgres-backed via `connect-pg-simple`.
- OpenAPI spec has no query params — all inputs use POST bodies or path params to avoid Orval TS2308 collisions.
- Clone generates `assets/design-agent-clone.css` in the active Shopify theme via the Admin API.
- Body parser limit set to 50mb to handle base64 image uploads for clone.

## Product

- **Dashboard**: store connection status, feature overview, recent design change history
- **Analyze Store**: select theme → AI analyzes design with scored suggestions by category/priority
- **Design Chat**: natural language prompts that apply changes directly to Shopify theme files
- **Clone Design**: upload screenshot → AI replicates that design's CSS into the active theme

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run `pnpm --filter @workspace/api-spec run codegen` after editing `openapi.yaml`, then `pnpm run typecheck:libs`.
- Never add query params to the OpenAPI spec — use POST bodies instead.
- Session type augmentation lives in `artifacts/api-server/src/types/session.d.ts`.
- After OAuth, Shopify redirects to `/api/auth/callback` — make sure this URL is registered in the Partner Dashboard.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
