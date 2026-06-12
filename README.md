# TokenForge

### An X-ray machine for Claude Code token waste.

[![CI](https://github.com/ingridtoulotte/tokenforge/actions/workflows/ci.yml/badge.svg)](https://github.com/ingridtoulotte/tokenforge/actions/workflows/ci.yml)
![zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![node](https://img.shields.io/badge/node-%E2%89%A518-blue)
[![license: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

Claude Code already records **exactly where every token went** — in local logs almost nobody reads.
TokenForge reads them and shows you:

- ✓ **exact token spend** — the same `usage` numbers the API billed, per model, per session
- ✓ **what caused the waste** — long-context sessions, duplicate reads, retyped instructions
- ✓ **how much is recoverable** — measured from *your* logs, never a marketing number
- ✓ **the fix for each** — paste-ready CLAUDE.md rules, session handoffs, memory-file cleanup

**100% local · zero dependencies · no API key · no telemetry · nothing leaves your machine**

```bash
git clone https://github.com/ingridtoulotte/tokenforge && cd tokenforge
node bin/tokenforge.js analyze        # or: npm i -g . && tokenforge analyze
```

10 seconds to first report — the data is already on your disk.

```mermaid
flowchart LR
    A[("~/.claude/projects/**/*.jsonl")] --> B["TokenForge<br/>(local, read-only)"]
    B --> C["exact spend report"]
    B --> D["waste signals + fixes"]
    D --> E["rules → CLAUDE.md"]
    D --> F["distill → fresh-session handoff"]
    D --> G["compress → leaner memory files"]
```

---

## What it looks like

From the reproducible demo corpus (`node benchmarks/run.js --render` — identical
numbers on every machine; run `tokenforge analyze` for *yours*):

```
┌───────────────────────────────────────────────┐
│ TOKENFORGE ─ where your Claude Code tokens go │
└───────────────────────────────────────────────┘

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

<!-- screenshots (terminal capture pending — see docs/screenshots/README.md)
![analyze dashboard](docs/screenshots/dashboard.png)
*`tokenforge analyze` — exact spend + ranked waste signals*
![session audit](docs/screenshots/audit.png)
*`tokenforge audit` — context-growth sparkline for one session*
![rules output](docs/screenshots/rules.png)
*`tokenforge rules` — retyped instructions as a paste-ready CLAUDE.md block*
-->

---

## Where the tokens actually go

The shape that surprises everyone: **almost all tokens are cache reads** — the
conversation history re-sent on every single request. Demo corpus breakdown:

```
cache reads   ███████████████████████░  95.6%   32.4M
cache writes  █░░░░░░░░░░░░░░░░░░░░░░░   3.8%    1.3M
output        ░░░░░░░░░░░░░░░░░░░░░░░░   0.5%  171.6K
uncached in   ░░░░░░░░░░░░░░░░░░░░░░░░   0.2%   67.9K
```

Caching makes re-sends ~10× cheaper — but a 300K-token context still costs real
money (and rate-limit headroom) on **every request**. That's why context habits,
not prompt wording, dominate the bill.

## Measured results

| Dataset | Sessions | Requests | Tokens analyzed | Waste flagged* | Share |
|---|--:|--:|--:|--:|--:|
| Demo corpus (synthetic, reproducible) | 12 | 288 | 33.9M | ≈13.5M | ≈40% |
| Maintainer's real logs (30 days, 2026-06) | 114 | 4,663 | 472.4M | ≈117.7M | ≈25% |

\* long-context tail + duplicate reads; formulas in [docs/methodology.md](docs/methodology.md).
Demo numbers reproduce bit-for-bit via `node benchmarks/run.js` (deterministic seed + hash, checked in CI).
No claim is made about *your* number — that's what `tokenforge analyze` is for.

## What it finds (one real month of logs)

From the maintainer's own 30 days — the kind of pattern the analyzers surface:

| Signal | Found |
|---|---|
| 🐘 Long-context tail | 36 of 114 sessions worked past 100K context → **112M** tail tokens (≈ $65 of cache reads) |
| 🔁 Duplicate reads | one HTML file read **295×** in a single session → ≈ 5.6M wasted tokens |
| ⌨️ Retyped instructions | **25** distinct instructions retyped, some across 20 sessions |
| 📦 Oversized tool results | **155** tool results over 5K tokens (whole-file reads, unfiltered command output) |

```mermaid
flowchart TD
    L["session logs"] --> P["parse + dedupe<br/>by message.id"]
    P --> S["SPEND — exact<br/>(API usage records)"]
    P --> W1["long-context tail"]
    P --> W2["duplicate file reads"]
    P --> W3["retyped instructions"]
    P --> W4["oversized tool results"]
    W1 & W2 & W3 & W4 --> R["ranked report,<br/>each with a fix"]
```

---

## Before / after: the distill workflow

One session re-sends its entire history on every request — and it grows:

```mermaid
xychart-beta
    title "Context re-sent per request (one real 60-turn session)"
    x-axis "request #" [1, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60]
    y-axis "tokens in context" 0 --> 320000
    line [13000, 38000, 67000, 98000, 126000, 158000, 187000, 219000, 248000, 278000, 306000]
```

```mermaid
flowchart LR
    subgraph B["❌ one endless session"]
        a1["task 1"] --> a2["task 2<br/>+120K dragged along"] --> a3["task 3<br/>+250K dragged along"]
    end
    subgraph A["✅ distill between tasks"]
        b1["task 1"] --> d1["distill<br/>≈300-token brief"] --> b2["task 2<br/>fresh context"] --> d2["distill"] --> b3["task 3<br/>fresh context"]
    end
```

Real example from `tokenforge distill latest`:

> brief ≈ **309 tokens** vs **308.4K** re-fed on resume · session cost so far $12.99

Same work continues. ~1000× smaller starting context.

---

## Commands

| You want to… | Run | You get |
|---|---|---|
| See exactly where tokens went | `tokenforge analyze` | exact spend + ranked waste signals |
| Find your expensive sessions | `tokenforge sessions` | sessions ranked by cost |
| Dissect one session | `tokenforge audit <id\|latest>` | context-growth sparkline, rereads, biggest results |
| Stop retyping instructions | `tokenforge rules` | paste-ready CLAUDE.md block from what you've retyped |
| Continue work without the 300K backpack | `tokenforge distill <id\|latest>` | ~300-token handoff brief for a fresh session |
| Slim a bloated memory file | `tokenforge compress <file.md>` | deduped CLAUDE.md (code blocks untouched, backup kept) |

Options: `--days N` (default 30, `0` = all time) · `--dir PATH` · `--json` · `--no-color`

```mermaid
flowchart LR
    AN["analyze"] -->|"found retyped instructions"| RU["rules → CLAUDE.md"]
    AN -->|"found long sessions"| DI["distill → fresh session"]
    AN -->|"found bloated memory"| CO["compress"]
    RU & DI & CO --> RE["re-run analyze<br/>watch the signals shrink"]
```

## How much could you save?

**Illustrative arithmetic only** — long-context-tail share at the two measured
data points above, valued at the Opus cache-read rate ($0.50/MTok). Your share
is whatever `tokenforge analyze` says it is:

| Monthly context volume | tail like real logs (25%) | tail like demo corpus (40%) |
|---|--:|--:|
| 100M tokens | 25M ≈ $12.50 | 40M ≈ $20 |
| 500M tokens | 125M ≈ $62.50 | 200M ≈ $100 |
| 2B tokens | 500M ≈ $250 | 800M ≈ $400 |

On a Pro/Max subscription you don't pay per token — the recovery shows up as
**rate-limit headroom** (fewer "approaching limit" walls) instead of dollars.

---

## Why trust TokenForge?

- ✓ **Local logs only** — reads `~/.claude/projects`, read-only
- ✓ **Zero network access** — no uploads, no API calls, no telemetry, ever
- ✓ **Zero dependencies** — the entire supply chain is this repo, auditable in one sitting
- ✓ **Exact vs estimate, always labeled** — exact figures come from the API's own `usage` records; anything char-counted carries a `≈` and *under*-counts on purpose
- ✓ **Deterministic benchmarks** — seeded synthetic corpus, same hash on every machine, verified in CI on 3 OS × 3 Node versions
- ✓ **Methodology documented** — every formula in [docs/methodology.md](docs/methodology.md)
- ✓ **No inflated claims** — no "save 80%!" banner; the number depends on your habits, so the tool measures *yours*

## Why TokenForge exists

Everyone optimizes prompts. But a prompt is typed once — your **context** is
re-sent on every request, of every turn, of every session.

Claude Code logs every one of those tokens, exactly. Almost nobody looks.

TokenForge starts with measurement. Optimization follows from what you see.

## How it compares

| Tool | What it answers |
|---|---|
| [ccusage](https://github.com/ryoppippi/ccusage) | *"What did I spend?"* — excellent cost meter for the same logs |
| Claude Code built-ins (`/context`, `/cost`, `/compact`) | *"What about this session, right now?"* |
| Prompt compressors | *"Can this prompt be shorter?"* (saves input tokens once) |
| **TokenForge** | *"**Why** did I spend it, what's recoverable, and what do I change?"* — cross-session patterns + generated fixes |

## Requirements

Node.js ≥ 18 · Windows, macOS, Linux · no install beyond the clone.

## Contributing

`node --test test/*.test.js` must pass, and `node benchmarks/run.js` must print
the same determinism hash before and after your change (unless the change is to
the analyzers — then say so and update tests). Hard rules: zero dependencies,
zero network, no unlabeled estimates. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
