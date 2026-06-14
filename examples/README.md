# Examples

- `tokenforge demo` — full dashboard on the built-in synthetic corpus, with
  zero real logs needed (the README sample; same numbers as `benchmarks/run.js`).
- `tokenforge demo --json | jq '.context'` — inspect the analyzer output shape
  before pointing it at your own logs.
- `tokenforge analyze --json | jq '.spend.cost'` — pipe the raw analyzer
  output into your own tooling.
- `tokenforge rules > rules-draft.md` — review, trim, paste into CLAUDE.md.
- `tokenforge distill latest > handoff.md` — start the next session with
  `@handoff.md` instead of resuming a 300K-token transcript.
- `tokenforge compress CLAUDE.md --in-place` — dedupe a memory file;
  original kept as `CLAUDE.original.md`.
