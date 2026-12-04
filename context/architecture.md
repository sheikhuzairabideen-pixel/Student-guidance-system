# Architecture Context

## Stack

| Layer | Technology | Role |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) + React 19 + TypeScript | UI, API routes, server-side orchestration |
| UI | Tailwind CSS v4 + custom components + Lucide icons | Design system and responsive layout |
| Map | Leaflet 1.9 + react-leaflet 5 + OpenStreetMap tiles | Campus map, markers, route polyline |
| Database | Supabase (local) + PostgreSQL 17 + pgvector | Handbook chunks, offices, campus graph |
| Auth | None (public app) | No accounts in v1 |
| AI | Provider-agnostic OpenAI-compatible chat + embeddings; local fallback | RAG answers and intent classification |
| Routing | Java 17+ `DijkstraRouter.java` | Shortest walking path over the campus graph |
| Tooling | tsx scripts, Supabase CLI, Docker Desktop | Seeding, local DB, ingestion |

## System Boundaries

- `app/` — routes and pages only. Pages compose components; they do not contain business logic.
- `app/api/` — thin request handlers. Validate input, call `lib/`, return typed JSON.
- `components/` — presentational and interactive UI. Client components only where needed.
- `lib/` — domain logic: RAG retrieval, answer composition, intent/navigation decisions, graph routing, Supabase clients, shared types.
- `lib/ai/` — provider abstraction for chat and embeddings. No provider SDK leaks into UI or routes.
- `scripts/` — offline ingestion/seeding and graph generation. Not imported by the app at runtime.
- `data/` — canonical handbook text, offices, and campus graph. Source of truth for seeding.
- `java/` — standalone Dijkstra module. No third-party Java dependencies.
- `supabase/migrations/` — schema, indexes, and SQL functions. The database is recreated from migrations.
- `context/` — product and engineering contracts. Update when decisions change.

## Storage Model

- **PostgreSQL (Supabase)**
  - `handbook_documents` — handbook metadata and ingestion status.
  - `handbook_chunks` — page-scoped passages, 384-d embeddings, generated `tsvector`, section metadata.
  - `offices` — curated office/department directory, coordinates, services, visit rules, source page.
  - `campus_nodes` — walking graph vertices (junctions, entrances, offices, landmarks).
  - `campus_edges` — undirected walking edges with distance in metres.
  - `campus_buildings` — named buildings/landmarks for map labels.
- **Files**
  - `data/handbook.txt` — extracted, page-marked handbook text (canonical ingest input).
  - `data/handbook.pdf` — original handbook for provenance.
  - `data/campus-graph.json` — generated graph + POIs (canonical seed input).
  - `data/offices.json` — curated office directory (canonical seed input).
- **No blob storage** is required in v1. The handbook PDF is a repository artifact, not user content.

## Auth and Access Model

- The app is public; there is no user authentication.
- All database access happens on the server through the Supabase service-role key. The key is never exposed to the browser.
- The browser only calls Next.js API routes. It never talks to Supabase directly.
- Rate limiting is out of scope for local development; production deployment should add a gateway limit.

## Data Flow

### Chat

1. `POST /api/chat` validates `{ message, history, location? }`.
2. `lib/rag/retrieve.ts` embeds the query and calls `match_handbook_chunks` (hybrid vector + FTS).
3. `lib/ai/intent.ts` classifies intent and selects an office slug from the retrieved context and office directory.
4. `lib/rag/answer.ts` composes a grounded answer with citations.
5. `lib/navigation/decide.ts` validates the navigation decision against the office directory.
6. If navigation is required and a location is supplied, `lib/navigation/route.ts` calls the Java Dijkstra bridge.
7. The route handler returns a typed `ChatResponse`.

### Routing

1. `lib/navigation/graph.ts` loads nodes/edges from PostgreSQL and snaps the origin/destination to graph nodes.
2. `lib/navigation/dijkstra.ts` serializes the graph and spawns `java java/DijkstraRouter.java`.
3. The Java process runs Dijkstra and prints JSON: distance, ordered path, and node coordinates.
4. Node adds walking time, turn-by-turn instructions, and returns the route.

### Ingestion

1. `scripts/ingest-handbook.ts` reads `data/handbook.txt`, strips page headers, chunks by section and page, embeds, and upserts.
2. `scripts/seed-campus.ts` validates and upserts `data/offices.json` and `data/campus-graph.json`.
3. Both scripts are idempotent: they clear/replace their own tables inside a transaction.

## Invariants

1. **Grounded answers only.** The answer prompt may use only retrieved handbook chunks. If the context is insufficient, the assistant says so.
2. **No invented offices.** A navigation target must match an `offices.slug` in the database. Unknown slugs are rejected server-side.
3. **No map for informational questions.** `navigation.required` defaults to `false`; a route is only computed when the decision is confident and the process is physical.
4. **Ask, don't assume.** Missing location or ambiguous destination produces a clarification, not a guessed route.
5. **Server-only secrets.** `SUPABASE_SERVICE_ROLE_KEY` and any AI keys are read only in server modules (`import "server-only"` where applicable).
6. **One graph, one algorithm.** Route computation always goes through the Java Dijkstra module; the TypeScript fallback exists only for environments without Java and is reported in the response.
7. **Migrations are the schema.** Tables/functions are never created ad hoc at runtime.
8. **The map is a view of data.** Office markers come from the `offices` table, not hardcoded JSX.
