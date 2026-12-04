# Code Standards

## General

- Keep modules small and single-purpose. A file should have one clear reason to change.
- Fix root causes; do not layer workarounds.
- Do not mix unrelated concerns in one component or route.
- Prefer explicit, readable code over clever abstractions. Add an abstraction only when there are at least two real call sites.
- All user-facing copy is in English and uses sentence case.
- Never silently swallow errors. Log server errors with context and return a typed error to the client.

## TypeScript

- Strict mode is required (`"strict": true`).
- Avoid `any`. Use explicit interfaces, discriminated unions, or `unknown` plus validation.
- Validate all external input at system boundaries with Zod: API bodies, environment variables, seed files.
- Shared response types live in `lib/types.ts` and are imported by both server and client.
- Use `import type` for type-only imports.
- Server-only modules import `server-only` when they touch secrets or privileged clients.
- Prefer `const` and immutable data. Avoid non-null assertions; handle null explicitly.

## Next.js

- Default to server components. Add `"use client"` only for browser interactivity (chat state, map, forms).
- Route handlers stay thin: parse → validate → call lib → respond. No domain logic in `app/api`.
- Use `export const runtime = "nodejs"` for routes that spawn Java or use Node APIs.
- Dynamic-import Leaflet components with `ssr: false`; Leaflet touches `window` at import time.
- Do not fetch internal APIs from server components; call `lib/` directly.
- Metadata and fonts are defined in `app/layout.tsx`.

## Styling

- Use CSS custom property tokens from `ui-context.md`; no hardcoded hex values in components.
- Tailwind v4 with `@theme inline` mapping tokens to utilities.
- Compose class names with a small `cn()` helper (clsx + tailwind-merge) when conditional.
- Follow the radius scale: full for chips, xl for controls, 2xl for cards, 3xl for overlays.
- Mobile-first. Test at 360px, 768px, and 1440px.

## API Routes

- Validate and parse request input before any logic runs.
- Return a consistent envelope: `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.
- Use appropriate status codes: 400 validation, 404 not found, 422 decision cannot be fulfilled, 500 unexpected, 503 dependency unavailable.
- Never expose stack traces or secrets.
- Add a `requestId` to server logs for multi-step chat requests.

## Data and Storage

- Migrations are the only way to change schema. Do not create tables at runtime.
- Use parameterized SQL / Supabase query builders; never interpolate user input into SQL.
- Store embeddings as `vector(384)` and keep the embedding provider consistent between ingest and query.
- Seed scripts are idempotent and safe to re-run.
- The service-role key is server-only. The browser never sees it.
- Handbook content is the source of truth for answers; offices are the source of truth for navigation.

## AI and RAG

- The answer prompt must include only retrieved handbook chunks and must instruct the model to cite page numbers.
- The model must return structured JSON for intent decisions; validate it with Zod and reject unknown office slugs.
- Never let the model invent an office, phone number, fee, or deadline. If the retrieved context lacks it, say so.
- Keep prompts in `lib/ai/prompts.ts` so they are reviewable and versioned.
- Log token usage and retrieval counts (without student message content) for debugging.
- The deterministic fallback must produce the same response shape as the LLM path.

## Java

- Single file, no third-party dependencies, Java 17+ compatible.
- Read a documented line protocol from stdin; write JSON to stdout.
- Use `PriorityQueue` Dijkstra with a visited set and adjacency list.
- Handle disconnected graphs, invalid indices, and missing start/end with a non-zero exit and a clear stderr message.
- No `System.exit` inside reusable methods; only in `main`.
- Keep the algorithm in `DijkstraRouter.java` only — no routing logic duplicated in Java helpers.

## File Organization

- `app/` — pages, layouts, API routes.
- `components/` — UI, grouped by domain.
- `lib/` — domain logic, clients, types, validation.
- `scripts/` — ingestion, seeding, graph generation.
- `data/` — canonical seed inputs.
- `java/` — standalone Dijkstra module.
- `supabase/` — config and migrations.
- `context/` — product/engineering contracts.

## Definition of Done

- Feature works end to end in the browser.
- `npm run build` and `npm run lint` pass.
- No invariant in `architecture.md` is violated.
- `context/progress-tracker.md` is updated.
