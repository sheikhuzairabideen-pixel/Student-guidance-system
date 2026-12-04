# KU Compass

## Overview

KU Compass is an AI-powered student guidance platform for the University of Karachi. It combines a Retrieval-Augmented Generation (RAG) assistant grounded in the official **Student Handbook 2026** with an interactive OpenStreetMap campus navigation system. Students can ask natural-language questions about academic policies, fees, examinations, ID cards, library services, hostels, and campus offices. When a question describes a process that requires a physical visit, the assistant explains why and automatically starts a navigation flow that routes the student from their current campus location to the correct department or office using Dijkstra's shortest-path algorithm.

The product is a public, no-login web application intended for students, prospective students, and visitors on the University of Karachi main campus.

## Goals

1. Answer handbook questions accurately and only from the official handbook, with page citations.
2. Correctly distinguish informational/online processes from processes that require a physical visit.
3. Automatically identify the responsible office and trigger navigation without the student explicitly asking for directions.
4. Compute and display a walking route on an OpenStreetMap campus map using a dedicated Java Dijkstra module.
5. Keep the whole stack runnable locally with Docker (Supabase + PostgreSQL) and a single Next.js app.

## Core User Flow

1. Student opens KU Compass and sees the assistant with example questions.
2. Student asks a question in natural language, e.g. "I lost my student card. What do I do?"
3. The server retrieves relevant handbook passages and generates a grounded answer with citations.
4. The intent layer decides whether the process requires a physical visit.
5. If a visit is required, the assistant names the office, explains why, and asks for the student's current campus location (unless already provided).
6. Student picks a landmark or clicks the map to set their current location.
7. The server calls the Java Dijkstra module with the campus graph and returns the shortest walking route.
8. The map draws the route, shows distance and walking time, and lists turn-by-turn directions beside the relevant instructions.
9. For ordinary informational questions, no map is shown.

## Features

### AI Handbook Assistant (RAG)

- Ingests the official Student Handbook 2026 (61 pages) into PostgreSQL with page and section metadata.
- Chunks by section/page with overlap and stores 384-dimension embeddings plus full-text search vectors.
- Hybrid retrieval (vector similarity + PostgreSQL full-text rank) returns the most relevant passages.
- Answers are grounded in retrieved passages and include page citations and expandable source excerpts.
- When no API key is configured, a deterministic extractive answer composer keeps the app fully usable; when an OpenAI-compatible key is configured, an LLM writes the answer and classifies intent.
- Refuses to invent policies that are not in the handbook and tells the student when the handbook does not cover the question.

### Context-Aware Navigation

- Intent analysis identifies physical processes: ID card replacement, vehicle pass, library card, semester drop/rejoin, change of major/minor, lost and found, hostel matters, recommendation letters, result disputes, etc.
- Online processes (fee payment information, verification email requests, result checking, misconduct reporting form, event permission guidance) do not trigger a map.
- The office is resolved against a curated directory of University of Karachi offices; the model may only choose known office slugs.
- If the office is ambiguous, the assistant asks a clarifying question instead of guessing.
- If the student's location is unknown, the assistant asks for it.
- Navigation can be triggered automatically or manually from the office directory.

### Campus Map and Routing

- OpenStreetMap raster tiles via Leaflet, centered on the University of Karachi main campus.
- Curated building/office markers with categories, contact details, and handbook references.
- Manual current-location entry: pick a landmark, search the directory, or click the map.
- Walking graph built from OpenStreetMap footpaths, service roads, and the KU Circular Road.
- Separate Java `DijkstraRouter` module computes the shortest path; Node bridges to it via stdin/stdout.
- Route polyline, distance, estimated walking time, and turn-by-turn directions.
- Map is only displayed when navigation is relevant.

### Office Directory

- Searchable, filterable directory of administrative offices, academic departments, and campus facilities.
- Each entry shows building, room, phone, email, hours, visit requirement, and source page.
- Direct "Navigate here" action.

## Scope

### In Scope

- University of Karachi main campus, Student Handbook 2026.
- Public single-page assistant + map experience, responsive on mobile and desktop.
- Local Supabase/PostgreSQL database in Docker with pgvector.
- Seed/ingest scripts for the handbook and campus data.
- Java Dijkstra shortest-path module.
- Optional LLM/embedding provider via environment variables (OpenAI-compatible).

### Out of Scope

- User accounts, authentication, or personal academic records.
- Live GPS tracking or turn-by-turn real-time navigation.
- Indoor maps or floor plans.
- Editing the handbook or a full CMS/admin panel.
- Multiple universities or multiple campuses.
- Urdu language interface (English only for now).
- Payments, admissions applications, or exam result lookups.

## Success Criteria

1. A student can ask "How do I replace my lost ID card?" and receive a cited answer plus an automatic prompt to navigate to the Office of the Students' Advisor.
2. A student can ask "What is the minimum attendance requirement?" and receive a cited answer with **no** map.
3. A student can set a current location, choose the Department of Computer Science, and see a route on the OSM map with distance and directions computed by the Java module.
4. Every answer citation points to a real handbook page and excerpt.
5. The app runs locally with `supabase start`, `npm run seed`, and `npm run dev`; `npm run build` passes.
