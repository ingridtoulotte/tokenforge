# Architecture

```
~/.claude/projects/**/*.jsonl          (Claude Code session logs, read-only)
        │
        ▼
src/discover.js     find project dirs + session files
src/parse.js        JSONL → normalized session records
                    · dedupe usage by message.id (last line wins)
                    · exact usage fields vs char-counted text kept separate
        │
        ▼
src/analyzers.js    pure functions: sessions → data
                    · analyzeSpend      (exact)
                    · analyzeContext    (long-context tail)
                    · analyzeRereads    (duplicate Read calls)
                    · analyzeRepeats    (retyped instructions)
                    · analyzeBigResults (oversized tool results)
src/pricing.js      price table + cost math
src/estimate.js     chars/4 heuristic (every consumer labels output ≈)
        │
        ▼
src/report.js       ANSI rendering (bars, sparklines); --json bypasses it
src/rules.js        repeats → CLAUDE.md block
src/distill.js      session → handoff brief
src/mdcompress.js   conservative markdown dedupe
        │
        ▼
bin/tokenforge.js   arg parsing + command dispatch
```

## Design rules

1. **Zero dependencies.** The tool reads private logs; its supply chain is
   this repo, full stop. Node ≥ 18 stdlib only.
2. **Analyzers are pure and deterministic.** Same input bytes → same output
   object → same benchmark hash. All I/O lives in discover/parse and bin.
3. **Exactness is a type-level habit.** Numbers from `usage` never mix with
   numbers from `estimateTokens()` without the UI labeling the result `≈`.
4. **Renderer is replaceable.** `--json` emits the analyzer objects directly;
   the ANSI layer adds nothing semantic.

## Testing

- `test/` — unit tests on synthetic JSONL written to temp dirs (node:test,
  no fixtures with real data committed).
- `benchmarks/run.js` — seeded synthetic corpus + determinism hash; doubles
  as the README demo so published sample output is reproducible by anyone.
