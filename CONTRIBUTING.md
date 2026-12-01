# Contributing to drift

Contributions are welcome, especially new passive signal adapters (for example Apple Health Shortcuts, Strava, Last.fm, or ICS calendar imports) and accessibility improvements.

## Local setup

```bash
npm install
npm run typecheck
npm test
npm run dev
```

## Guidelines

- **Design system:** Keep UI styles inside `static/project.css` using `--jm-*` semantic tokens from `ui-kit`. Maintain WCAG 2.2 AA contrast in both light and dark modes.
- **Copy:** British English, 24-hour times, Monday-to-Sunday calendar weeks, no emojis, no em dashes.
- **Privacy:** Never commit secrets or API keys. Keep LLM keys strictly server-side inside `api/`.
- **Signal adapters:** Output the provider-agnostic snapshot shape defined in `src/services/signals.ts` so adapters plug in without touching the UI or prompt layer.
- **Pull requests:** Keep changes focused and make sure `npm run typecheck`, `npm test`, and `npm run build` pass before opening a PR.
