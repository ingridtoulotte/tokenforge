import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionFile } from '../src/parse.js';
import {
  analyzeSpend,
  analyzeContext,
  analyzeRereads,
  analyzeRepeats,
  CONTEXT_LINE,
} from '../src/analyzers.js';
import { tmpSessionFile, assistantLine, userPromptLine, toolResultLine, usage } from './helpers.js';

const T = (m) => `2026-06-01T10:${String(m).padStart(2, '0')}:00.000Z`;

function session(records, project = 'P') {
  const s = parseSessionFile(tmpSessionFile(records));
  s.project = project;
  return s;
}

test('spend totals sum exactly across sessions and models', () => {
  const s1 = session([
    assistantLine({ msgId: 'a', ts: T(0), usage: usage({ inTok: 1000, cr: 5000, out: 100 }) }),
    assistantLine({ msgId: 'b', ts: T(1), usage: usage({ inTok: 2000, cc5m: 3000, out: 200 }) }),
  ]);
  const s2 = session(
    [assistantLine({ msgId: 'c', ts: T(2), model: 'claude-haiku-4-5-20251001', usage: usage({ inTok: 500, out: 50 }) })],
    'Q',
  );
  const r = analyzeSpend([s1, s2]);
  assert.equal(r.totals.in, 3500);
  assert.equal(r.totals.cr, 5000);
  assert.equal(r.totals.cc5m, 3000);
  assert.equal(r.totals.out, 350);
  assert.equal(r.totals.requests, 3);
  assert.equal(r.byModel.length, 2);
  assert.equal(r.byProject.length, 2);
  // exact cost: opus: (3000/1e6)*5 + (5000/1e6)*0.5 + (3000/1e6)*6.25 + (300/1e6)*25
  // haiku: (500/1e6)*1 + (50/1e6)*5
  const expected =
    (3000 / 1e6) * 5 +
    (5000 / 1e6) * 5 * 0.1 +
    (3000 / 1e6) * 5 * 1.25 +
    (300 / 1e6) * 25 +
    (500 / 1e6) * 1 +
    (50 / 1e6) * 5;
  assert.ok(Math.abs(r.cost.total - expected) < 1e-9);
});

test('long-context tail counts only tokens above the line', () => {
  const s = session([
    assistantLine({ msgId: 'a', ts: T(0), usage: usage({ cr: CONTEXT_LINE - 1, inTok: 1 }) }),
    assistantLine({ msgId: 'b', ts: T(1), usage: usage({ cr: CONTEXT_LINE + 40_000 }) }),
    assistantLine({ msgId: 'c', ts: T(2), usage: usage({ cr: CONTEXT_LINE + 60_000 }) }),
  ]);
  const r = analyzeContext([s]);
  assert.equal(r.tailTokens, 100_000);
  assert.equal(r.sessionCount, 1);
  assert.equal(r.sessions[0].requestsAbove, 2);
});

test('duplicate reads of the same file are flagged with (n-1) x size waste', () => {
  const read = (id, ts) =>
    assistantLine({
      msgId: 'm' + id,
      ts,
      usage: usage({ inTok: 1 }),
      content: [{ type: 'tool_use', id, name: 'Read', input: { file_path: 'D:\\big.py' } }],
    });
  const s = session([
    read('tu1', T(0)),
    toolResultLine({ ts: T(0), toolUseId: 'tu1', content: 'x'.repeat(8000) }), // ≈2000 tok
    read('tu2', T(1)),
    toolResultLine({ ts: T(1), toolUseId: 'tu2', content: 'x'.repeat(8000) }),
    read('tu3', T(2)),
    toolResultLine({ ts: T(2), toolUseId: 'tu3', content: 'x'.repeat(8000) }),
  ]);
  const r = analyzeRereads([s]);
  assert.equal(r.offenders.length, 1);
  assert.equal(r.offenders[0].count, 3);
  assert.equal(r.wastedTokens, 2000 * 2); // (3-1) × 8000/4
});

test('instructions repeated across >=3 sessions are detected', () => {
  const phrase = 'always answer in french and keep responses short please';
  const mk = () =>
    session([
      userPromptLine({ ts: T(0), text: phrase }),
      assistantLine({ msgId: 'm' + Math.random(), ts: T(0), usage: usage({ inTok: 1 }) }),
    ]);
  const sessions = [mk(), mk(), mk()];
  // make session ids distinct
  sessions.forEach((s, i) => (s.sessionId = 'sess-' + i));
  const r = analyzeRepeats(sessions);
  assert.equal(r.repeated.length, 1);
  assert.equal(r.repeated[0].sessions, 3);
  assert.ok(r.retypedTokens > 0);
});

test('repeats in only 2 sessions are ignored (below threshold)', () => {
  const phrase = 'always answer in french and keep responses short please';
  const mk = (i) => {
    const s = session([userPromptLine({ ts: T(0), text: phrase }), assistantLine({ msgId: 'm' + i, ts: T(0), usage: usage({ inTok: 1 }) })]);
    s.sessionId = 'sess-' + i;
    return s;
  };
  const r = analyzeRepeats([mk(1), mk(2)]);
  assert.equal(r.repeated.length, 0);
});
