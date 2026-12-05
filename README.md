# KU Compass

**AI student guidance and campus navigation for the University of Karachi.**

KU Compass answers student questions using **only** the official *Student Handbook 2026*, cites the printed page for every claim, and — when a task genuinely requires a physical visit — names the responsible office, explains why, asks where the student is, and draws a walking route on an OpenStreetMap campus map.

> The handbook is the source of truth. If a policy is not in the handbook, the assistant says so instead of inventing an answer.

---

## What it does

- **Grounded RAG answers** over the 61-page Student Handbook 2026, with page citations.
- **Visit vs. online decisions** made automatically:
  - *"I lost my ID card"* → Office of the Students' Advisor + walking route.
  - *"How do I verify my degree?"* → online/email process, **no map**.
- **Clarification when the office is ambiguous** (for example, change of major depends on the faculty Dean).
- **Automatic navigation**: when a visit is needed, the assistant asks for the current location and then routes there — the student does not have to ask for directions.
- **Shortest walking route** computed by a standalone **Java Dijkstra module**, with a TypeScript fallback.
- **Office directory** with search, category filters, services, contacts, and links to directions.
- **Offline demo mode**: with no API key and no database, the app still answers from a bundled lexical index and uses the bundled office/campus data.

---

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, custom KU-green + brass design tokens |
| Map | Leaflet + react-leaflet, OpenStreetMap tiles |
| Data | Supabase (PostgreSQL + pgvector) locally via Docker |
| Retrieval | pgvector cosine similarity + PostgreSQL full-text, with an in-memory BM25 + hashed-vector fallback |
| LLM | Any OpenAI-compatible chat endpoint, strict JSON output; deterministic extractive fallback |
| Routing | Dijkstra in `java/DijkstraRouter.java`, invoked over stdin/stdout |
| Embeddings | 384-d deterministic local embedder by default; optional OpenAI `text-embedding-3-small` with `dimensions: 384` |

---

## Quick start (offline demo — no Docker, no API key)

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

In this mode:

- `/api/chat`, `/api/route`, `/api/offices`, and `/api/campus` work using the bundled handbook index, office directory (`data/offices.json`), and campus graph (`data/campus-graph.json`).
- `/api/health` returns **503** and reports `database.ok: false`. That is expected — it means Supabase is not configured, not that the app is broken.
- Answers are extractive (quoted handbook sentences with page citations) rather than LLM-generated.

Requirements: Node.js 20+ and a JDK (Java 17+) for the primary Dijkstra engine. Without Java the app transparently uses the TypeScript router.

---

## Full setup (Supabase + pgvector)

### 1. Prerequisites

- Docker Desktop running (Supabase local uses Docker).
- Supabase CLI (`supabase`).
- Node.js 20+ and Java 17+.

### 2. Configure environment

```bash
cp .env.example .env.local
```

Start the local stack:

```bash
npm run db:start
```

Copy the **API URL**, **service_role key**, and **anon key** printed by the CLI into `.env.local`. The service-role key is used only server-side.

### 3. Create the schema, seed, and ingest

```bash
npm run db:reset     # applies supabase/migrations/20261204000000_init.sql
npm run seed         # offices + campus graph + handbook chunks
```

`npm run seed` runs both `scripts/seed-campus.ts` and `scripts/ingest-handbook.ts`. You can also run them separately:

```bash
npm run seed:campus
npm run ingest
```

### 4. Optional: enable LLM answers

Set at least one of `AI_API_KEY` or `OPENAI_API_KEY` in `.env.local`. `AI_BASE_URL` can point at OpenAI or any OpenAI-compatible gateway. Restart the dev server.

Free, no-card options that work with this app:

| Provider | `AI_BASE_URL` | Example `AI_CHAT_MODEL` |
| --- | --- | --- |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-3.5-flash-lite` |
| OpenRouter | `https://openrouter.ai/api/v1` | `meta-llama/llama-3.3-70b-instruct:free` |

When the LLM answers, the chat shows an **“AI + handbook”** badge; otherwise it shows
**“Handbook excerpt”** (the deterministic fallback). The API also returns
`"mode": "llm"` or `"mode": "extractive"`.

If you switch to OpenAI embeddings, set `EMBEDDING_PROVIDER=openai` **before** ingesting — the ingest provider must match the query-time provider.

---

## Deploy (Vercel Hobby + Supabase Cloud)

Both are free and require **no credit card**.

1. Create a Supabase Cloud project, apply
   `supabase/migrations/20261204000000_init.sql`, and seed it with the cloud
   URL/keys in `.env.local` (`npm run seed`).
2. Import the GitHub repo into Vercel, add `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `EMBEDDING_PROVIDER=local`, and
   `EMBEDDING_DIM=384`, then deploy.
3. Java is not available on Vercel, so navigation uses the TypeScript Dijkstra
   fallback (routes are identical).

Full step-by-step guide, limits, and troubleshooting:
[`docs/deploy-vercel-supabase.md`](docs/deploy-vercel-supabase.md).

---

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | — | Local/hosted Supabase API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | — | Server-only key for ingestion and queries |
| `SUPABASE_ANON_KEY` | — | Optional public key (not required by the current server-only design) |
| `AI_MODE` | `auto` | `auto`, `llm`, or `fallback` |
| `AI_API_KEY` / `OPENAI_API_KEY` | — | Enables LLM answers |
| `AI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL |
| `AI_CHAT_MODEL` | `gpt-4o-mini` | Chat model |
| `AI_EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model when `EMBEDDING_PROVIDER=openai` |
| `EMBEDDING_PROVIDER` | `local` | `local` or `openai` |
| `EMBEDDING_DIM` | `384` | Must match the `vector(384)` column |
| `JAVA_BIN` | `java` | Java executable for the Dijkstra module |
| `JAVA_TIMEOUT_MS` | `15000` | Java process timeout before TS fallback |
| `ROUTE_SPEED_MPS` | `1.25` | Walking speed used for duration estimates |

---

## API

All endpoints return `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code", "message" } }`.

### `POST /api/chat`

```json
{
  "message": "I lost my student ID card",
  "history": [],
  "location": { "lat": 24.931111, "lng": 67.118333, "label": "Silver Jubilee Gate" }
}
```

Returns an answer, citations, follow-up questions, and a `navigation` object:

```json
{
  "required": true,
  "officeSlug": "students-advisor",
  "officeName": "Students' Advisor",
  "reason": "Replacement student ID cards are applied for at the Office of the Students' Advisor...",
  "needsLocation": false,
  "online": false,
  "route": { "distanceM": 946, "durationMin": 13, "engine": "java", "...": "..." }
}
```

If the location is missing, `needsLocation` is `true` and `route` is `null`; the answer asks for the student's position.

### `POST /api/route`

```json
{
  "origin": { "lat": 24.931111, "lng": 67.118333, "label": "Silver Jubilee Gate" },
  "destinationOfficeSlug": "library"
}
```

Returns distance, duration, the node path, turn-by-turn steps, and which engine produced it (`java` or `typescript-fallback`).

### `GET /api/offices`

Returns the curated office directory.

### `GET /api/campus`

Returns offices, the campus graph, landmarks, and suggested starting points.

### `GET /api/health`

Reports environment and database status. Returns `200` when both are healthy, `503` otherwise.

---

## The Java Dijkstra module

`java/DijkstraRouter.java` is a standalone implementation of Dijkstra's algorithm. It reads a simple line protocol:

```
NODES <n>
<index> <lat> <lng> <name>
...
EDGES <m>
<from> <to> <distanceM> <bidirectional>
...
START <index>
END <index>
```

and writes a JSON result (`{"distance": ..., "path": [indices...]}`) as its last line.

Run it directly:

```bash
java java/DijkstraRouter.java
```

`lib/navigation/java.ts` builds the protocol from the campus graph, spawns Java, and validates the returned path. If Java is unavailable or returns an invalid path, `lib/navigation/dijkstra.ts` produces the same route in TypeScript.

Verify both engines agree:

```bash
npm run route:test
```

---

## Data pipeline

| File | Description |
| --- | --- |
| `data/handbook.pdf` | Official Student Handbook 2026 |
| `data/handbook.txt` | Page-marked text (`===PAGE n===`) used for chunking |
| `data/offices.json` | Curated office directory with coordinates, services, and handbook pages |
| `data/campus-graph.json` | Walking graph: 376 nodes, 412 edges, 20 offices, 20 landmarks |
| `data/source/osm_ku.xml` | OpenStreetMap extract used to build the graph |
| `supabase/migrations/20261204000000_init.sql` | pgvector schema, tables, RPCs, and RLS |
| `scripts/build-campus-graph.py` | Rebuilds the graph from OSM (`npm run graph`) |
| `scripts/ingest-handbook.ts` | Section-aware chunking + embeddings + upsert |
| `scripts/seed-campus.ts` | Seeds offices, nodes, edges, and landmarks |

The handbook is chunked **by section**, not by whole page, so a passage such as *Verification and Attestation* is not diluted by unrelated headings on the same page. Annex pages 55–61 are image-only and produce no text.

---

## Tests and checks

```bash
npm run typecheck     # TypeScript
npm run build         # production build
npm run route:test    # Java vs. TypeScript route parity
npm run test:intent   # deterministic intent/visit/online cases
```

The intent suite covers lost ID, vehicle pass, library card, semester drop, change of major, degree verification, results, misconduct reporting, attendance, library location vs. timings, financial aid, department location, lost wallet, fees, and recommendation letters.

---

## Project structure

```
app/
  page.tsx                 assistant + map shell
  directory/page.tsx       office directory
  api/chat/route.ts        grounded answer + navigation decision
  api/route/route.ts       walking route
  api/offices/route.ts     office list
  api/campus/route.ts      graph, landmarks, starting points
  api/health/route.ts      environment + database health
components/
  chat/                    chat UI, citations, navigation cards
  map/                     Leaflet map and route controls
  directory/               searchable office grid
lib/
  ai/                      intent rules + prompts + provider
  rag/                     chunking, retrieval, embeddings, answering
  navigation/              Dijkstra, Java bridge, turn-by-turn steps
  campus/                  graph/office data and repository
  supabase/                server-only clients
data/                      handbook, offices, campus graph
java/DijkstraRouter.java   standalone shortest-path module
supabase/migrations/       schema and RPCs
scripts/                   ingest, seed, graph builder, tests
```

---

## Limitations

- Office coordinates for a few administrative units are approximate within the Administration complex and are marked `"accuracy": "approximate"`.
- The handbook's annexes (pages 55–61) are images; they are not searchable.
- Without an LLM key, answers are extractive quotations rather than synthesized prose. Citations and navigation decisions still work.
- The local deterministic embedder is lexical; enabling OpenAI embeddings improves semantic recall.
- This is a guidance tool, not an official University of Karachi service. Time-sensitive details should be confirmed with the relevant office.

---

## Attribution

Policy content belongs to the **University of Karachi** (*Student Handbook 2026*, Office of the Students' Advisor). Map data © OpenStreetMap contributors, available under the Open Database License.
