# AI Workflow Rules

## Approach

Build KU Compass incrementally using a spec-driven workflow. The context files define what to build, how to build it, and the current state of progress. Implement against these specs; do not infer or invent behavior from scratch. Each feature unit should be verifiable end to end before moving on.

## Scoping Rules

- Work on one feature unit at a time.
- Prefer small, verifiable increments over large speculative changes.
- Do not combine unrelated system boundaries in a single implementation step.
- Build in this order: schema/data → RAG → navigation/Java → UI → polish.
- When a UI change depends on an API, ship the API with a typed contract first.

## When to Split Work

Split an implementation step if it combines:

- UI changes and background/ingestion changes.
- Multiple unrelated API routes.
- Behavior not clearly defined in the context files.
- A database migration plus a large UI refactor.

If a change cannot be verified end to end quickly, the scope is too broad — split it.

## Handling Missing Requirements

- Do not invent product behavior not defined in the context files.
- If a requirement is ambiguous, resolve it in the relevant context file before implementing.
- If a requirement is missing, add it as an open question in `progress-tracker.md` before continuing.
- The handbook is the authority for policy content. Do not add policies from outside the handbook.
- Office coordinates that are not mapped in OpenStreetMap are marked as approximate in `data/offices.json` and must not be presented as survey-grade.

## Protected Files

Do not modify the following unless explicitly instructed:

- `data/handbook.pdf` — original source document.
- `data/handbook.txt` — extracted source; regenerate only from the PDF.
- `supabase/migrations/*` once applied — add a new migration instead of editing history.
- Any third-party library internals in `node_modules/`.

## Verification Checklist

Before moving to the next unit:

1. The current unit works end to end within its defined scope.
2. No invariant defined in `architecture.md` was violated.
3. `progress-tracker.md` reflects the completed work.
4. `npm run build` passes.
5. For API changes, a manual request with `curl`/`Invoke-RestMethod` succeeds.
6. For routing changes, the Java module runs and returns a path for a known pair of nodes.

## Keeping Docs in Sync

Update the relevant context file whenever implementation changes:

- System architecture or boundaries → `architecture.md`
- Storage model decisions → `architecture.md`
- Code conventions or standards → `code-standards.md`
- Feature scope → `project-overview.md`
- Visual language → `ui-context.md`
- Current state → `progress-tracker.md`

## Environment Notes

- Windows + PowerShell. Use `npm.cmd`/`npx.cmd` if PowerShell blocks `.ps1` scripts.
- Docker Desktop must be running for Supabase.
- Supabase CLI binary lives at `C:\Users\sheik\AppData\Local\supabase\supabase.exe` if not on PATH.
- Java 17+ is required for the routing module (`java -version`).
- No AI keys are required for the app to run; the deterministic fallback is the default.
