# Roadmap

## v0.2
- npm publish (`npx tokenforge analyze` with no clone)
- `tokenforge watch` — Claude Code Stop-hook integration: one-line warning
  when a session crosses the long-context line
- per-day spend timeline in `analyze`
- smarter `rules` filtering (drop slash-command expansion boilerplate)

## v0.3
- opt-in quality benchmark harness: A/B the same task with/without
  optimizations using `ANTHROPIC_API_KEY`, measuring tokens *and* task
  completion — the only honest way to publish "same task, fewer tokens"
  numbers. Skipped entirely when no key is set.
- `distill --auto` — write the handoff brief into the project so a fresh
  session picks it up via CLAUDE.md import
- subagent (sidechain) cost attribution view

## v1.0
- stable JSON schema for `--json` (semver-guaranteed)
- plugin surface: custom analyzers as ESM modules
- OpenTelemetry/CSV export for team dashboards

## Non-goals
- Anything that uploads logs or phones home. Local-first is the product.
- Lossy "compression" of conversation content. We surface waste; the human
  decides what to cut.
