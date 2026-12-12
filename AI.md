# KU Compass — Application Building Context

Start with `README.md` for setup, architecture, and deployment details.

## Quick Reference

- App: KU Compass — AI student guidance + campus navigation for the University of Karachi.
- Source of truth for answers: `data/handbook.txt` (Student Handbook 2026).
- Source of truth for navigation: `data/offices.json` + `data/campus-graph.json`.
- Routing engine: `java/DijkstraRouter.java` (TypeScript fallback in `lib/navigation/dijkstra.ts`).
- Local DB: Supabase CLI + Docker (`supabase start`).
- Deployment: see `docs/deploy-vercel-supabase.md`.
