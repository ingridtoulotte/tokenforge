// Model pricing table (USD per 1M tokens), cached 2026-06-12 from
// platform.claude.com. Costs are reported as "API-equivalent value": if you
// are on a Pro/Max subscription you do not pay per token, but the number is
// still the honest measure of how much model work your habits consume.
//
// Cache multipliers (fractions of base input price):
//   cache read          0.1x
//   cache write (5 min) 1.25x
//   cache write (1 h)   2x

export const PRICING_DATE = '2026-06-12';

export const PRICING = [
  // [model-id prefix, input $/MTok, output $/MTok]
  ['claude-fable-5', 10, 50],
  ['claude-mythos-5', 10, 50],
  ['claude-opus-4-8', 5, 25],
  ['claude-opus-4-7', 5, 25],
  ['claude-opus-4-6', 5, 25],
  ['claude-opus-4-5', 5, 25],
  ['claude-opus-4', 15, 75], // opus 4.0/4.1 legacy pricing
  ['claude-opus', 5, 25],
  ['claude-sonnet-4-6', 3, 15],
  ['claude-sonnet-4-5', 3, 15],
  ['claude-sonnet', 3, 15],
  ['claude-haiku-4-5', 1, 5],
  ['claude-haiku', 1, 5],
];

export const CACHE_READ_MULT = 0.1;
export const CACHE_WRITE_5M_MULT = 1.25;
export const CACHE_WRITE_1H_MULT = 2;

// Non-Claude models (local Ollama/LM Studio models proxied through Claude
// Code, etc.) have no API price — counting them at Claude rates would inflate
// the report, so they are priced at $0 and flagged.
const UNPRICED = { in: 0, out: 0, known: false };

export function priceFor(modelId) {
  if (!modelId) return UNPRICED;
  for (const [prefix, pin, pout] of PRICING) {
    if (modelId.startsWith(prefix)) return { in: pin, out: pout, known: true };
  }
  return UNPRICED;
}

// usage: {in, cr, cc5m, cc1h, out} token counts → cost breakdown in USD
export function costOf(usage, modelId) {
  const p = priceFor(modelId);
  const M = 1e6;
  const uncached = (usage.in / M) * p.in;
  const cacheRead = (usage.cr / M) * p.in * CACHE_READ_MULT;
  const cacheWrite =
    (usage.cc5m / M) * p.in * CACHE_WRITE_5M_MULT +
    (usage.cc1h / M) * p.in * CACHE_WRITE_1H_MULT;
  const output = (usage.out / M) * p.out;
  return {
    uncached,
    cacheRead,
    cacheWrite,
    output,
    total: uncached + cacheRead + cacheWrite + output,
    known: p.known,
  };
}

// Cost of N tokens read from cache on a given model (used for estimates).
export function cacheReadCost(tokens, modelId) {
  const p = priceFor(modelId);
  return (tokens / 1e6) * p.in * CACHE_READ_MULT;
}
