# drift

A calm, low-effort daily journal built with Preact, strict TypeScript, and [`ui-kit`](https://github.com/J-M-NG/ui-kit).

**Website:** [j-m-ng.github.io/drift-journal](https://j-m-ng.github.io/drift-journal/) · **Live Demo:** [j-m-ng.github.io/drift-journal/demo](https://j-m-ng.github.io/drift-journal/demo/)

Drift turns passive daily signals (calendar meetings, bookings, movement, sleep, listening mood) into 1 to 8 tap-first check-in prompts, paired with a Monday-to-Sunday month calendar, a private random-interval daily photo moment, semantic memory (`pgvector`), and one-click Obsidian-ready Markdown export.

## Views

- **Today:** Step through 1 to 8 configurable tap-first prompts (with `+ Custom` chip support and Focus mode) that autosave as you tap, inspect or edit today's passive signals, and capture a private daily photo moment.
- **Past days:** Browse previous entries using the Monday-to-Sunday month calendar drawer, review historical signals, and export any day as Markdown (`.md` with YAML frontmatter).
- **Ask:** Query your journal in natural language using 768-dimensional Gemini embeddings and Supabase `pgvector` cosine similarity (`match_entries`).
- **Looking back:** Generate and revisit AI-synthesised weekly reflections drawn from your recent entries and signals.

## Highlights

- **Zero-friction Demo Mode:** Try 7 realistic sample days immediately with editable mock signals and zero login required.
- **Cheap LLM + offline fallback:** `POST /api/prompts` calls Gemini Flash-Lite (`gemini-2.5-flash-lite`) when `GEMINI_API_KEY` is configured and falls back cleanly to deterministic offline prompts otherwise.
- **Semantic memory (`pgvector`):** Background embedding via `POST /api/embed` indexes entries into a 768-dimension HNSW cosine index for `/api/ask` retrieval and `/api/reflections` weekly syntheses.
- **Spotify OAuth connector:** Connect Spotify (`api/connectors/spotify/`) with HMAC-SHA256 signed state to sync recent listening mood into your daily signals.
- **Optional Supabase cloud sync:** Keep entries in browser `localStorage` by default, or connect Supabase Postgres (with Row-Level Security) and a private `drift-photos` bucket for signed-URL photo storage.
- **Installable iPhone PWA:** Works full-screen from Safari's **Add to Home Screen** with offline shell caching, native camera picker, and optional PIN lock.
- **Accessible by default:** Minimalist off-white and obsidian design language built on `ui-kit` v1.0.0 (`Newsreader` + `DM Sans`) and semantic `--jm-*` tokens, verified across 228 light and dark WCAG contrast pairs.

## Architecture

```text
Passive signals (mock in Demo Mode, Spotify OAuth + /api/signals in live mode)
        │
        ▼
  POST /api/prompts          ──► Gemini Flash-Lite (8s timeout + offline fallback)
  POST /api/embed            ──► 768-dim Gemini embeddings -> Supabase pgvector
  POST /api/ask              ──► Semantic search over past entries
  POST /api/reflections      ──► Weekly synthesis stored in Supabase
        │
        ▼
  Preact 4-view UI           ──► Autosave via storage-adapter.ts
  (Today, Past days,             ├── Demo Mode: localStorage
   Ask, Looking back)            ├── Cloud Sync: Supabase Postgres + private Storage
                                 └── Portability: Export Markdown (.md + YAML)
```

## Quick start

```bash
npm install
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server with local `/api/*` middleware |
| `npm run dev:showcase` | Preview the GitHub Pages showcase locally |
| `npm run typecheck` | Run strict TypeScript checks without emitting files |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build production app bundle into `dist/` |
| `npm run build:pages` | Build the GitHub Pages showcase (`/`) and Demo Mode (`/demo/`) |

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJ-M-NG%2Fdrift-journal)

All environment variables are optional (Demo Mode works out of the box):

- `GEMINI_API_KEY` (server-side only): enables live prompt generation, embeddings, `/api/ask`, and `/api/reflections`.
- `GEMINI_MODEL` (optional): defaults to `gemini-2.5-flash-lite`.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: enable magic-link cloud sync, `pgvector` memory, and private photo storage after running the migrations in order:
  1. [supabase/migrations/001_init.sql](supabase/migrations/001_init.sql)
  2. [supabase/migrations/002_pgvector_memory.sql](supabase/migrations/002_pgvector_memory.sql)
  3. [supabase/migrations/003_spotify_connector.sql](supabase/migrations/003_spotify_connector.sql)
- `SUPABASE_SERVICE_ROLE_KEY`: required on the server for OAuth connector token storage and `/api/signals` ingestion.
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, and `DRIFT_OAUTH_STATE_SECRET`: enable the Spotify OAuth connector.
- `DRIFT_SYNC_TOKEN` and `DRIFT_SYNC_USER_ID` (optional): authenticate automated signal pushes to `/api/signals`.

## Keyboard shortcuts (desktop)

- `[` / `]`: flip to previous or next day
- `c`: open month calendar
- `f`: toggle Focus mode

## Roadmap

- **Phase 1 (complete):** Interactive Demo Mode (7 sample days), 4-view Preact + TypeScript UI, Focus mode, configurable questions, Supabase sync, `pgvector` semantic memory, Markdown export, iPhone PWA, and GitHub Pages showcase.
- **Phase 2 (in progress):** Spotify OAuth connector (complete), live Google Calendar/Gmail and Apple Health Shortcuts adapters, plus daily random-interval Web Push pings.
- **Future (if needed):** Evaluate a Rust backend (for example an Axum server for scheduled background sync or a Tauri app for local-first Obsidian vault writes) if serverless API routes are outgrown.

## Licence

MIT: see [LICENSE](LICENSE).
