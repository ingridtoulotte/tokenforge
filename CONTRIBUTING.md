# Contributing

Thanks for helping. Ground rules:

## Hard constraints
- **Zero runtime dependencies.** PRs adding a dependency are declined; the
  tool reads private session logs and its supply chain must stay auditable
  in one sitting.
- **No network calls.** Not even opt-out telemetry.
- **No fabricated numbers.** New metrics must be classified exact vs `≈`
  estimate and documented in `docs/methodology.md` in the same PR.

## Workflow
1. `node --test test/` — must pass (Node ≥ 18).
2. `node benchmarks/run.js` — the determinism hash must be identical before
   and after your change, *unless* the change intentionally alters analyzer
   output; then say so in the PR and update tests.
3. Match the existing style (ESM, no classes where functions do, small
   modules).

## Good first issues
- additional waste analyzers (e.g. repeated Bash command output)
- macOS/Linux log-path edge cases
- locale-aware number formatting

## Reporting bugs
Include `node --version`, OS, and the output of the failing command with
`--json` if possible. **Never paste raw session-log lines** — they contain
your conversations; reproduce with synthetic data (see `test/helpers.js`).
