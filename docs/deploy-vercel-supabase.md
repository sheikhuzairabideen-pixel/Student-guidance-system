# Deploy KU Compass on Vercel Hobby + Supabase Cloud

Both platforms are free and **do not require a credit card** for the plans used here.
Vercel Hobby is for personal, non-commercial projects; a university project qualifies.

```
Browser ──► Vercel (Next.js serverless)
                 │
                 ├── Supabase Cloud (Postgres + pgvector)  ← RAG + offices + campus
                 └── TypeScript Dijkstra fallback          ← Java is not available on Vercel
```

## What is already prepared in the repo

- `outputFileTracingIncludes` in `next.config.ts` so the offline fallback can read
  `data/handbook.txt` on Vercel.
- `db:link` / `db:push` npm scripts for the Supabase CLI.
- `.vercel` added to `.gitignore`.
- Cloud notes in `.env.example`.
- A `node >= 20.9` engine hint in `package.json`.

## What you must do yourself

These steps need your accounts and secrets, so they cannot be automated from the repo.

---

## Part 1 — Supabase Cloud (database)

### 1.1 Create the project

1. Sign in at <https://supabase.com> (GitHub login works, no card).
2. **New project** → choose an organisation, name (e.g. `ku-compass`), a strong
   database password, and a region near you (Singapore or Mumbai for Karachi).
3. Wait for provisioning (~2 minutes).

### 1.2 Copy the credentials

Open **Project Settings → API** (or **Data API** in newer dashboards):

| Value | Where | Use |
| --- | --- | --- |
| Project URL | `https://<project-ref>.supabase.co` | `SUPABASE_URL` |
| `service_role` key (legacy) or **secret** key (new) | API keys | `SUPABASE_SERVICE_ROLE_KEY` |
| `anon` key (legacy) or **publishable** key | API keys | `SUPABASE_ANON_KEY` (optional) |

> The service-role/secret key bypasses RLS. Keep it server-side only; never put it
> in a `NEXT_PUBLIC_*` variable or the browser.

### 1.3 Apply the schema

**Option A — SQL Editor (simplest, no CLI login)**

1. Open **SQL Editor → New query**.
2. Paste the entire contents of
   `supabase/migrations/20261204000000_init.sql`.
3. Run it.

If the extension lines fail, open **Database → Extensions**, enable `vector`
and `pg_trgm`, then run the migration again.

**Option B — Supabase CLI**

```bash
npx supabase login                 # opens the browser once
npx supabase link --project-ref <project-ref>
npx supabase db push               # applies the migration
```

`link` asks for the database password you set in 1.1.

### 1.4 Seed the cloud database

Point your local environment at the cloud project. Create/edit `.env.local`
(it is gitignored):

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role-or-secret-key>
SUPABASE_ANON_KEY=<anon-or-publishable-key>
EMBEDDING_PROVIDER=local
EMBEDDING_DIM=384
```

Then run:

```bash
npm run seed
```

Expected output: 20 offices, 376 nodes, 412 edges, 20 buildings/landmarks, 109 chunks.
The script writes through the REST API, so Docker does not need to be running.

> If you later switch `EMBEDDING_PROVIDER` to `openai`, re-run `npm run seed` with the
> same provider the app uses at query time.

### 1.5 Verify

With the cloud `.env.local` in place:

```bash
npm run dev
```

- `GET /api/health` should return `200` and `database.ok: true`.
- `GET /api/offices` should return 20 offices.
- `POST /api/chat` with `{"message":"I lost my student ID card"}` should cite p.15
  and return a navigation object.

---

## Part 2 — Vercel Hobby (app)

### 2.1 Create the account

1. Sign in at <https://vercel.com> with GitHub (Hobby, no card).
2. Install the Vercel GitHub app if prompted and grant access to the repo
   `sheikhuzairabideen-pixel/Student-guidance-system`.

### 2.2 Import the project

1. **Add New → Project** → select the repository.
2. Framework preset: **Next.js** (auto-detected).
3. Root directory: repository root.
4. Build command: `npm run build` (default).
5. Install command: `npm install` (default).
6. Do **not** set `Output Directory`; Next.js handles it.

### 2.3 Add environment variables

In **Settings → Environment Variables**, add these to **Production** (and
**Preview** if you want preview deployments to work):

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service-role/secret key |
| `SUPABASE_ANON_KEY` | anon/publishable key (optional) |
| `EMBEDDING_PROVIDER` | `local` |
| `EMBEDDING_DIM` | `384` |
| `AI_MODE` | `fallback` (or `auto` if you add a key) |
| `AI_API_KEY` | optional |
| `AI_BASE_URL` | optional, default `https://api.openai.com/v1` |
| `AI_CHAT_MODEL` | optional, default `gpt-4o-mini` |

Do **not** set `JAVA_BIN`; Vercel has no Java runtime. The app automatically uses
the TypeScript Dijkstra and the routes are identical.

### 2.4 Deploy

Click **Deploy**. The first build takes a few minutes. When it finishes, open the
`*.vercel.app` URL.

### 2.5 Verify the deployment

1. `/api/health` → `200`, `database.ok: true`.
2. Ask **“I lost my student ID card”** → office card, location prompt, then route.
3. Ask **“How can I verify my degree?”** → p.25 citation, **no map** (online process).
4. Ask **“best pizza in Karachi”** → out-of-scope reply, no invented answer.
5. Check **Deployments → Functions → Logs** if anything fails.

---

## Free-tier limits to expect

| Platform | Limit | Impact |
| --- | --- | --- |
| Vercel Hobby | ~100 GB transfer + 1M function invocations/month | plenty for a demo |
| Vercel Hobby | personal, non-commercial use | fine for a university project |
| Supabase Free | 500 MB database | you use ~5 MB |
| Supabase Free | 1 GB storage / 5 GB egress | not used / tiny |
| Supabase Free | project pauses after ~7 days of inactivity | first request is slow while it wakes; open the dashboard to unpause |
| Supabase Free | 2 active projects per org | one is enough |

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `/api/health` returns `503` | Env vars missing on Vercel, or the Supabase project is paused. |
| `database.ok: false` locally | `.env.local` still points at `127.0.0.1`; use the cloud URL. |
| `type "vector" does not exist` | Enable the `vector` extension in Database → Extensions. |
| `permission denied for schema extensions` | Run `create extension` from the dashboard SQL editor as the project owner. |
| Answers are extractive but citations work | `AI_MODE=fallback` or no AI key. This is the tested default. |
| Route card says `typescript-fallback` | Expected on Vercel; Java is not installed there. |
| Empty retrieval / no chunks | The seed step (1.4) was skipped or pointed at the wrong project. |

## Re-deploying after changes

- **Code changes:** push to `main`; Vercel redeploys automatically.
- **Env changes:** edit the variable in Vercel, then **Redeploy** (env changes are
  not picked up by a running deployment).
- **Schema changes:** apply the new migration in the SQL Editor or `npm run db:push`,
  then re-run `npm run seed` if the data shape changed.

## Security checklist

- `.env.local` is gitignored; never commit keys.
- `SUPABASE_SERVICE_ROLE_KEY` is used only in server code (`lib/supabase/*`, API routes).
- RLS is enabled on all tables with no anon policies, so the public key cannot read data.
- If a key leaks, rotate it in Supabase → Settings → API.
