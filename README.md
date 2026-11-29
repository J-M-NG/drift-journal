# drift

A calm, low-effort daily journal built with [`ui-kit`](https://github.com/J-M-NG/ui-kit).

Drift turns passive daily signals (calendar meetings, bookings, movement, sleep, listening mood) into 1 to 8 tap-first check-in prompts, paired with a Monday-to-Sunday month calendar, a private random-interval daily photo moment, and one-click Obsidian-ready Markdown export.

## Highlights

- **Zero-friction Demo Mode:** Try 4 realistic sample days immediately with editable mock signals and zero login required.
- **Tap-first Focus Mode:** Step through 1 to 8 configurable prompts (with `+ Custom` chip support) that autosave as you tap, then view your finished diary sheet.
- **Cheap LLM + offline fallback:** `POST /api/prompts` calls Gemini Flash-Lite (`gemini-2.5-flash-lite`) when `GEMINI_API_KEY` is configured and falls back cleanly to deterministic prompts otherwise.
- **Optional Supabase cloud sync:** Keep entries in browser `localStorage` by default, or connect Supabase Postgres (with Row-Level Security) and a private `drift-photos` bucket for signed-URL photo storage.
- **Installable iPhone PWA:** Works full-screen from Safari's **Add to Home Screen** with offline shell caching and native camera picker.
- **Accessible by default:** Monochrome grey/black/white design language built on `ui-kit` semantic `--jm-*` tokens, verified across 186 light and dark contrast pairs.

## Architecture

```text
Passive signals (Google, Spotify, Health: mock in Phase 1, live adapters in Phase 2)
        │
        ▼
  POST /api/prompts  ──► Gemini Flash-Lite (with 8s timeout + deterministic offline fallback)
        │
        ▼
  Today / Focus Mode UI  ──► Autosave via storage-adapter.ts
                                ├── Demo Mode: localStorage
                                ├── Cloud Sync: Supabase Postgres + private Storage bucket
                                └── Portability: Export Markdown (.md with YAML frontmatter)
```

## Quick start

```bash
npm install
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server with local `/api/prompts` middleware |
| `npm run typecheck` | Run TypeScript type checks without emitting files |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build production bundle into `dist/` |

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJ-M-NG%2Fdrift-journal)

All environment variables are optional (Demo Mode works out of the box):

- `GEMINI_API_KEY` (server-side only): enables live prompt generation with Gemini Flash-Lite.
- `GEMINI_MODEL` (optional): defaults to `gemini-2.5-flash-lite`.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: enable magic-link cloud sync after running [supabase/migrations/001_init.sql](supabase/migrations/001_init.sql).

## Keyboard shortcuts (desktop)

- `[` / `]`: flip to previous or next day
- `c`: open month calendar
- `f`: toggle Focus mode

## Roadmap

- Phase 1 (current): Demo Mode, Focus mode, configurable questions, Supabase sync, Markdown export, iPhone PWA.
- Phase 2: Live Google Calendar/Gmail, Spotify, and Apple Health Shortcuts adapters, plus daily random-interval Web Push pings.
- Future (if needed): Evaluate a Rust backend (for example an Axum server for scheduled background sync or a Tauri app for local-first Obsidian vault writes) if serverless API routes are outgrown.

## Licence

MIT: see [LICENSE](LICENSE).
