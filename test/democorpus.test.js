import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadDemoSessions } from '../src/democorpus.js';
import { analyzeSpend, analyzeContext, analyzeRereads } from '../src/analyzers.js';

// The `tokenforge demo` corpus must be deterministic and non-trivial — it is
// the first thing a new user sees and it backs the README's sample numbers.

test('demo corpus is deterministic across runs', () => {
  const a = loadDemoSessions();
  const b = loadDemoSessions();
  assert.equal(a.length, 12);
  assert.equal(b.length, 12);
  assert.equal(analyzeSpend(a).cost.total.toFixed(4), analyzeSpend(b).cost.total.toFixed(4));
});

test('demo corpus surfaces every waste signal', () => {
  const s = loadDemoSessions();
  assert.ok(analyzeSpend(s).cost.total > 0, 'has spend');
  assert.ok(analyzeContext(s).sessionCount >= 3, 'has long-context sessions');
  assert.ok(analyzeRereads(s).offenders.length >= 1, 'has duplicate reads');
});
