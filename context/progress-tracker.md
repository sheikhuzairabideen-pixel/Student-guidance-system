# Progress Tracker

Update this file after every meaningful implementation change.

## Current Phase

- **Feature-complete for v1; verification and documentation in progress.**

## Current Goal

- Finish end-to-end verification, keep the offline demo path solid, and publish the project to GitHub.

## Completed

- Read the project brief and the official University of Karachi Student Handbook 2026 (61 pages).
- Extracted the handbook to page-marked text (`data/handbook.txt`) for ingestion.
- Identified KU campus anchors from OpenStreetMap (library, arts lobby, administration block, UBIT/DCS, pharmacy, departments, gymnasium, hostel, shuttle depot).
- Created the six context files and `AI.md`.
- Scaffolded Next.js 16 + TypeScript + Tailwind v4 with KU-green/brass tokens and Lora/Inter/JetBrains Mono.
- Built `supabase/migrations/20261204000000_init.sql`: pgvector, handbook documents/chunks, offices, campus nodes/edges/buildings, `match_handbook_chunks`, RLS.
- Curated 20 offices in `data/offices.json` with coordinates, services, contacts, visit requirements, and handbook source pages.
- Generated `data/campus-graph.json` (376 nodes, 412 edges, 20 offices, 20 landmarks) from OSM clipped to the campus polygon.
- Implemented `java/DijkstraRouter.java` and verified it against the TypeScript router.
- Implemented section-aware handbook chunking (110 chunks) and hybrid retrieval (pgvector + full-text, local BM25 + hashed-vector fallback).
- Implemented grounded answering with strict citation/office validation and a deterministic extractive fallback.
- Implemented deterministic intent detection and navigation decisions (visit vs. online vs. clarify).
- Implemented automatic navigation: asks for location, then builds the route without an explicit directions request.
- Built the assistant UI, Leaflet campus map, route card, and searchable office directory.
- Implemented `/api/chat`, `/api/route`, `/api/offices`, `/api/campus`, and `/api/health`.
- Added `scripts/ingest-handbook.ts`, `scripts/seed-campus.ts`, `scripts/seed.ts`, `scripts/test-route.ts`, and `scripts/test-intent.ts`.
- Verified `npm run typecheck` and `npm run build`.
- Verified API flows against the running dev server (lost ID, lost ID + location, library timings, degree verification, vehicle pass, out-of-scope, direct route).
- Added `.env.example` and a project README.
- Visually verified the empty state, suggestion chips, cited answer card, office-visit card, location prompt, and the framed route on the Leaflet map.
- Committed and pushed to GitHub (`6d76655`, `main`).

## In Progress

- Supabase end-to-end verification — **blocked**: Docker Desktop's Linux engine is not running, so `supabase start` cannot launch.

## Next Up

1. Start Docker Desktop manually, run `supabase start`, create `.env.local`, then `npm run db:reset && npm run seed`; confirm `/api/health` returns 200.
2. Re-run the chat flow against the database-backed hybrid retrieval.
3. Optional: add API tests to CI and a screenshot to the README.

## Open Questions

- Which LLM/embedding provider (if any) should be configured for the demo? The app ships with a deterministic fallback and supports any OpenAI-compatible endpoint.
- Some KU offices (Registrar, Examination Section, Students' Advisor) are not individually mapped in OpenStreetMap; their coordinates are approximate within the Administration complex and marked as such.
- Should chat history be persisted per anonymous session? Deferred; the client currently holds conversation state.

## Architecture Decisions

- **Next.js full-stack over a separate backend** — one deployable app, server-only Supabase access, simple local setup.
- **Supabase local via CLI/Docker** — matches the brief and provides Postgres + pgvector + Studio.
- **384-dimension embeddings** — compatible with both a local deterministic embedder and OpenAI `text-embedding-3-small` with `dimensions: 384`, so the schema does not change when a key is added.
- **Hybrid retrieval** — vector similarity plus PostgreSQL full-text rank, because the local embedder is lexical.
- **Section-aware chunking** — chunks follow handbook headings, so a procedure (e.g. verification, p. 25) is not diluted by unrelated headings on the same page.
- **Curated page boost** — for procedural questions, retrieval favours the handbook page curated for the matched office.
- **Java source-file execution** — `java java/DijkstraRouter.java` avoids a compile step while keeping Dijkstra in a separate Java file.
- **Curated office directory + OSM graph** — offices are curated for correctness; the walking graph comes from OSM for realistic paths.
- **No auth** — public guidance tool; keeps scope tight and matches the brief.
- **Deterministic fallback** — the app must demo without paid API keys; LLM mode is opt-in via env.

## Session Notes

- The handbook's Annex pages (55–61) are images and contain no extractable policy text; the ingest script skips empty pages.
- The handbook explicitly says verification requests go to `verifcation@uok.edu.pk` and the website, so verification is an online process and must not trigger navigation.
- Lost ID card replacement explicitly requires reporting to the Office of the Students' Advisor and paying a fee — this is a navigation case.
- Vehicle pass: apply at Office of Campus & Security Affairs, collect from Security Office within two working days — navigation case.
- Library card: Circulation Section, Dr. Mahmud Husain Library, PKR 100 bank voucher — navigation case.
- Semester drop/rejoin: prescribed form at the Semester Examination Cell — navigation case.
- Retrieval/answer fixes: the tokenizer now stems `verify`/`verification`, drops domain-generic words (`karachi`, `university`, `student`), and the extractive answer excludes the table of contents, requires a genuine query-term match, and otherwise returns the "handbook does not cover that" response.
- The PDF uses private-use glyphs (e.g. `U+F0A8`) for bullets; `cleanHandbookText` strips them before chunking/answering.
- DB hybrid retrieval fix: `match_handbook_chunks` builds an OR tsquery with prefix matching (`term:*`) instead of `websearch_to_tsquery`'s AND semantics. This stops `ts_rank` collapsing to ~0 on partial matches and bridges PostgreSQL's inconsistent stemming (`verify` → `verifi` vs `verification` → `verif`). The local embedder now shares `tokenize`/`stemToken` with BM25 and answer scoring, so both sides normalise identically.
- Current environment: Docker Desktop and the local Supabase stack are running; the database is migrated and seeded (20 offices, 376 nodes, 412 edges, 109 chunks). The offline fallback path remains functional when Supabase is stopped.
- Windows notes: use `npm.cmd`/`npx.cmd` in PowerShell; `npx tsx` resolves the `@/` alias. `@next/swc-win32-x64-msvc@16.5.0` is installed locally so `next build` does not try to download SWC.
