# Examples

- `node ../benchmarks/run.js --render` — full dashboard on the synthetic
  demo corpus (the README sample).
- `tokenforge analyze --json | jq '.spend.cost'` — pipe the raw analyzer
  output into your own tooling.
- `tokenforge rules > rules-draft.md` — review, trim, paste into CLAUDE.md.
- `tokenforge distill latest > handoff.md` — start the next session with
  `@handoff.md` instead of resuming a 300K-token transcript.
- `tokenforge compress CLAUDE.md --in-place` — dedupe a memory file;
  original kept as `CLAUDE.original.md`.
