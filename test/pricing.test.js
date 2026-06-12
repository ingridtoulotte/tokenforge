import test from 'node:test';
import assert from 'node:assert/strict';
import { costOf, priceFor } from '../src/pricing.js';

test('opus 4.8 cost math is exact', () => {
  // 1M uncached in, 10M cache read, 2M cache write 5m, 1M cache write 1h, 100K out
  const c = costOf({ in: 1e6, cr: 10e6, cc5m: 2e6, cc1h: 1e6, out: 1e5 }, 'claude-opus-4-8');
  assert.equal(c.uncached, 5); // 1M × $5/M
  assert.equal(c.cacheRead, 5); // 10M × $5/M × 0.1
  assert.equal(c.cacheWrite, 2e6 / 1e6 * 5 * 1.25 + 1e6 / 1e6 * 5 * 2); // 12.5 + 10
  assert.equal(c.output, 2.5); // 0.1M × $25/M
  assert.equal(c.total, 5 + 5 + 22.5 + 2.5);
});

test('model prefix matching handles date-suffixed ids', () => {
  assert.equal(priceFor('claude-haiku-4-5-20251001').in, 1);
  assert.equal(priceFor('claude-sonnet-4-6').out, 15);
  assert.equal(priceFor('claude-fable-5').in, 10);
});

test('unknown models fall back and are flagged', () => {
  const p = priceFor('mystery-model-9000');
  assert.equal(p.known, false);
});
