# Launch plan

Working notes — what makes dev tools spread, applied honestly.

## The hook
One screenshot: `tokenforge analyze` output on a real heavy month. The
emotional beat is *"it knew"* — seeing your own worst session sparkline and
the file you read 295 times. That's personal, verifiable, and shareable in a
way a generic "save 80%!" banner is not (and we don't make that claim).

## Sequence
1. **Repo polish first.** README sample output reproducible via
   `benchmarks/run.js`; CI green on 3 OS × 3 Node versions; methodology doc
   linked from every number.
2. **npm publish** so the try-it loop is one command: `npx tokenforge analyze`.
   Time-to-wow must be under 10 seconds, zero config — the logs are already
   on the user's disk.
3. **Show HN**: "Show HN: I measured where my Claude Code tokens actually go"
   — lead with *your own* numbers and one surprising finding (e.g. the same
   file read 295×). HN rewards measurement + honesty, punishes hype.
4. **r/ClaudeAI + X**: screenshot thread. Personal numbers, not marketing.
5. **Follow-up content**: "What 30 days of Claude Code logs taught me about
   context habits" — the analyzers generate the article's data.

## Positioning sentences
- "ccusage tells you what you spent. TokenForge tells you why — and what to
  change."
- "It's not a prompt compressor. Your prompts aren't the problem; your
  context habits are."
- "Every number is either from the API's own usage records or labeled ≈."

## Trust levers (the actual growth strategy)
- zero deps + zero network = safe to run on a work machine, easy to audit
- determinism hash in CI = benchmark claims are checkable
- explicit non-goals + no inflated savings claims = credibility in comments,
  where dev-tool launches are won or lost

## Do not
- buy or trade stars, astroturf comments
- publish anyone's real log data
- claim a savings percentage we didn't measure
