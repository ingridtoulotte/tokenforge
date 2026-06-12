# Methodology

Every number TokenForge prints is either **exact** (straight from the API
usage records in your logs) or an **estimate** (marked `≈` in the UI). This
file defines each metric precisely so the results are auditable.

## Data source

Claude Code writes one JSONL file per session under
`~/.claude/projects/<project>/<session-id>.jsonl`. Each assistant API response
is logged with the `usage` object the API returned:

```json
{
  "input_tokens": 4241,
  "cache_read_input_tokens": 13927,
  "cache_creation_input_tokens": 4172,
  "cache_creation": { "ephemeral_5m_input_tokens": 4172, "ephemeral_1h_input_tokens": 0 },
  "output_tokens": 87
}
```

These are the same numbers the API bills. TokenForge does not call any
tokenizer or model.

### Deduplication

Claude Code writes one JSONL line per assistant content block; all lines of
one response share a `message.id` and carry a usage snapshot in which
`output_tokens` grows as the message streams. TokenForge keeps **the last
line per message id** — usage is never summed across duplicate lines.
Subagent (sidechain) requests are included; they cost tokens too.

## Exact metrics

### Spend

For each deduplicated request, cost in USD:

```
cost = input_tokens            / 1e6 × P_in
     + cache_read_input_tokens / 1e6 × P_in × 0.1
     + cache_write_5m_tokens   / 1e6 × P_in × 1.25
     + cache_write_1h_tokens   / 1e6 × P_in × 2
     + output_tokens           / 1e6 × P_out
```

`P_in` / `P_out` come from the per-model price table in `src/pricing.js`
(cached from platform.claude.com on the date noted there). Models whose id
doesn't match any Claude prefix (local models proxied through Claude Code)
are priced at $0 and listed separately as "not priced".

**API-equivalent value:** subscription (Pro/Max) users don't pay per token.
The dollar figure is still the honest measure of model work consumed, and it
predicts rate-limit pressure. It is labeled as API-equivalent everywhere.

### Long-context tail (token count exact, "recoverable" interpretation estimated)

Context size at request *t* is exact:
`ctx_t = input + cache_read + cache_write`.

The tail is `Σ max(0, ctx_t − 100K)` over all requests — the tokens processed
*because* the conversation was carrying more than 100K of history. The token
count is exact arithmetic; calling it *recoverable* assumes a `/clear` or
`/compact` around the 100K line was feasible, which is a judgment call —
hence it is listed under estimates. Its dollar value is priced at the
cache-read rate (0.1 × P_in), since above-the-line tokens are overwhelmingly
cache reads; this slightly *under*-prices it (some of the tail is re-written
to cache after edits).

Why 100K: Claude Code auto-compacts near the context limit, so the tail you
control is the band between "natural task boundary" and "forced compaction".
100K is conservative; most tasks fit comfortably below it.

## Estimated metrics (`≈`)

Tool results and prompts are stored as text, not token counts. TokenForge
estimates `tokens ≈ ceil(chars / 4)`, which under-counts for Claude
tokenizers on typical mixed text/code (≈3.5–4.2 chars/token) — estimates are
deliberately conservative.

### Duplicate file reads

Within one session, `Read` calls are grouped by `file_path`. A file read
*n* > 1 times wastes `(n − 1) × size` tokens, where `size` is the largest
observed result for that path. This is a **lower bound**: it ignores that
each duplicate also gets re-sent as context on every subsequent turn.

### Retyped instructions

Human-typed prompts (harness-injected wrappers like `<command-name>` and
`<system-reminder>` are excluded) are split into sentences (25–300 chars,
ignoring code fences and lines starting with `> # | * -` to skip pasted
content). A sentence whose normalized form appears in ≥ 3 distinct sessions
is "retyped"; waste = `(occurrences − 1) × ≈tokens`. The `rules` command
turns these into a CLAUDE.md block — review it before committing; the
detector can pick up boilerplate from slash-command expansions.

### Oversized tool results

Tool results above ~5K tokens (20K chars) are listed as *exposure*, not
proven waste — sometimes you need the whole file. The fix hints (ranged
reads, `head`) apply when you don't.

## What TokenForge does not do

- It does not measure output-quality impact. Claims like "same task, 80%
  fewer tokens" require A/B harnesses with model calls; that is on the
  roadmap as an opt-in benchmark, and absent until then.
- It does not estimate "what the model would have done" counterfactuals
  beyond the documented arithmetic above.
- It does not read message *content* beyond what the metrics need, and it
  never transmits anything.
