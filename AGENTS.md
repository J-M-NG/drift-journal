# Drift

Low-effort daily journal built with `ui-kit`.

## Project memory
Long-term memory for this project lives in `J-M-NG/obsidian-vault` at `01-Projects/drift/`.
If attached:
- **At start:** read the vault's `AGENTS.md`, `01-Projects/drift/README.md`, and the top 35 lines of `log.md`. Read `tasks.md`, `tech.md`, and `decisions.md` on demand only.
- **At end:** prepend a 3-5 bullet entry to `log.md`, update `tasks.md` / `decisions.md` only if changed, then commit and push both repositories.
If not attached and memory would help, ask whether to attach `J-M-NG/obsidian-vault`.

## UI
- Use the `jm-ui-kit` skill for UI work; never read `static/ui-kit/ui-kit.css` into context.
- Load `static/project.css` after `static/ui-kit/ui-kit.css` and use `--jm-*` semantic tokens only.
- Copy: British English, no emojis, no em dashes, 24-hour times, Monday-to-Sunday weeks.

## Agent teams
For multi-step changes across multiple files, follow `03-Resources/agent-teams.md` in the vault (fast tier explores/executes briefs, balanced tier runs QA). Keep small or tightly coupled edits inline.

## Naming
Follow the Naming section of the vault's `AGENTS.md`: branches `drift/<type>-<short-description>`, commits and pull request titles start with `drift:`.
