# TokenForge

**Find out where your Claude Code tokens actually go.**

Claude Code records exact, per-request token usage in local session logs.
TokenForge reads those logs and shows you two things:

1. **Exact spend** — input, output, cache reads and cache writes, priced per
   model. Not an estimate: the same `usage` numbers the API billed.
2. **Recoverable waste** — the habits that quietly multiply your token bill,
   each with a concrete fix: sessions dragging 300K of context, the same file
   read 295 times, the instruction you've retyped in 20 sessions.

100% local. Zero dependencies. No API calls. Nothing leaves your machine.

```
npm install -g tokenforge   # or: npx tokenforge analyze
tokenforge analyze
```

> Not on npm yet? `git clone https://github.com/ingridtoulotte/tokenforge && cd tokenforge && npm i -g .`

## Sample output

From the reproducible demo corpus (`node benchmarks/run.js --render` — same
numbers on every machine; run `tokenforge analyze` to see *your* numbers):

```
┌───────────────────────────────────────────────┐
│ TOKENFORGE ─ where your Claude Code tokens go │
└───────────────────────────────────────────────┘
  12 sessions · 1 projects · synthetic demo corpus · (seed 20260612)

 SPEND (exact — from the usage records in your logs)

  cache reads        32.4M  ████████████████████████     $12.00
  cache writes        1.3M  ████████████············      $5.91
  uncached input     67.9K  █·······················      $0.25
  output            171.6K  ██████··················      $3.22
  ─────────────── ────────                           ──────────
  total              33.9M                               $21.37

 WASTE SIGNALS (≈ estimates — formulas in docs/methodology.md)

  1. Long-context tail            ≈ 13.1M tokens  (≈ $4.83 in cache reads)
     3 sessions kept working past 100.0K of context. Worst offenders:
       ▁▂▂▃▃▃▄▄▄▅▅▅▆▆▇▇████ peak 306.0K  demo-1
     fix: /clear between unrelated tasks, /compact at natural breakpoints.

  2. Duplicate file reads         ≈ 405.0K tokens
       10× D:/demo/src/core.js  ≈ 135.0K · session demo-0
     fix: the file is already in context after the first read.

  3. Instructions you keep retyping   1 phrases, ≈ 100 tokens retyped
        6× "Always answer in French and run the test suite before decl…"
     fix: run `tokenforge rules` → paste into CLAUDE.md once.
```

## Why your tokens disappear

Every Claude Code turn resends the whole conversation. Caching makes that
~10× cheaper, but a 300K-token context still costs real money on **every
single request** — and most of what it carries is stale tool output. The
biggest savings in practice don't come from clever prompt compression; they
come from four boring habits TokenForge makes visible:

| Waste | What it looks like | Fix |
|---|---|---|
| Long-context tail | one session for 5 unrelated tasks | `/clear`, `/compact`, `tokenforge distill` |
| Duplicate reads | same file `Read` dozens of times | it's already in context |
| Retyped instructions | same preference typed every session | `tokenforge rules` → CLAUDE.md |
| Oversized tool results | whole-file reads, unfiltered command output | ranged reads, `head` |

## Commands

| Command | What it does |
|---|---|
| `tokenforge analyze` | full report: exact spend + waste signals (default) |
| `tokenforge sessions` | most expensive sessions, ranked |
| `tokenforge audit <id\|latest>` | one session deep-dive: context growth sparkline, rereads, biggest results |
| `tokenforge rules` | turns instructions you've retyped in ≥3 sessions into a paste-ready CLAUDE.md block |
| `tokenforge distill <id\|latest>` | small handoff brief (~300 tokens) so you can continue in a fresh session instead of resuming a 300K one |
| `tokenforge compress <file.md>` | conservative dedupe/cleanup of CLAUDE.md-style memory files (code blocks untouched, backup kept) |

Options: `--days N` (default 30, `0` = all time), `--dir PATH`, `--json`, `--no-color`.

## What's exact and what's estimated

TokenForge never makes up a number. Two classes of figures, always labeled:

- **Exact** — token counts and costs computed from the `usage` field the API
  returned for every request (input, output, cache read, cache write 5m/1h),
  deduplicated per message, priced from the public per-model price table.
- **≈ Estimates** — sizes of tool results and prompts, which the logs store as
  text. We use chars÷4, which slightly *under*-counts. Every estimated figure
  carries a `≈`.

Costs are **API-equivalent value**: if you're on a Pro/Max subscription you
don't pay per token, but it's still the honest measure of the model work your
habits consume — and of how fast you hit rate limits. Non-Claude models routed
through Claude Code (Ollama, etc.) are shown but priced at $0.

There is no "TokenForge saves 80%" claim here, because that number depends
entirely on your habits. The tool shows you *your* number, from *your* logs,
with the formulas documented in [docs/methodology.md](docs/methodology.md).

## How it compares

- **[ccusage](https://github.com/ryoppippi/ccusage)** — excellent cost *meter*
  for the same logs. TokenForge's focus is the layer above: decomposing where
  the spend is recoverable and generating the fixes (`rules`, `distill`,
  `compress`, `audit`).
- **Claude Code built-ins** (`/context`, `/compact`, `/cost`) — per-session
  and in-the-moment. TokenForge is cross-session: it finds the *patterns*.
- **Prompt-compression tools** — rewriting prompts saves input tokens once;
  context habits save tokens on every request of every session.

## Privacy

Your session logs contain your code and conversations. TokenForge:

- reads `~/.claude/projects/**/*.jsonl` on your disk, read-only
- makes **zero** network requests (no telemetry, no uploads, no API calls)
- has zero dependencies — the entire attack surface is this repo
- writes files only when you ask it to (`compress`, and only with a backup)

## Requirements

Node.js ≥ 18. Windows, macOS, Linux.

## Contributing

`node --test test/` must pass and `node benchmarks/run.js` must print the same
determinism hash before and after your change (unless the change is to the
analyzers themselves — then update the expected behavior in tests).
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
