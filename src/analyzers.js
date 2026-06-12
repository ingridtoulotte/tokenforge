import { costOf, cacheReadCost } from './pricing.js';
import { estimateTokens } from './estimate.js';

// All analyzers take parsed sessions (already date-filtered at load time) and
// a `sinceTs` cutoff applied per-request/per-event, and return plain data.
// Rendering lives in report.js; --json dumps these objects directly.

const inWindow = (ts, sinceTs) => !sinceTs || !ts || ts >= sinceTs;

// ---------------------------------------------------------------- spend ----
// EXACT: sums the usage fields the API reported for every request.
export function analyzeSpend(sessions, sinceTs = 0) {
  const totals = { in: 0, cr: 0, cc5m: 0, cc1h: 0, out: 0, requests: 0 };
  const cost = { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 };
  const byModel = new Map();
  const byProject = new Map();
  const bySession = new Map();
  let unknownModels = new Set();

  for (const s of sessions) {
    for (const r of s.requests) {
      if (!inWindow(r.ts, sinceTs)) continue;
      totals.in += r.in;
      totals.cr += r.cr;
      totals.cc5m += r.cc5m;
      totals.cc1h += r.cc1h;
      totals.out += r.out;
      totals.requests++;

      const c = costOf(r, r.model);
      if (!c.known) unknownModels.add(r.model);
      cost.uncached += c.uncached;
      cost.cacheRead += c.cacheRead;
      cost.cacheWrite += c.cacheWrite;
      cost.output += c.output;
      cost.total += c.total;

      bump(byModel, r.model, r, c.total);
      bump(byProject, s.project || '?', r, c.total);
      bump(bySession, s.sessionId, r, c.total, {
        title: s.title,
        project: s.project,
        ts: s.firstTs,
      });
    }
  }
  return {
    totals,
    cost,
    byModel: sorted(byModel),
    byProject: sorted(byProject),
    bySession: sorted(bySession).slice(0, 15),
    unknownModels: [...unknownModels],
  };
}

function bump(map, key, r, usd, extra) {
  let e = map.get(key);
  if (!e) {
    e = { key, tokens: 0, out: 0, usd: 0, requests: 0, ...(extra || {}) };
    map.set(key, e);
  }
  e.tokens += r.in + r.cr + r.cc5m + r.cc1h;
  e.out += r.out;
  e.usd += usd;
  e.requests++;
}

const sorted = (map) => [...map.values()].sort((a, b) => b.usd - a.usd);

// -------------------------------------------------------------- context ----
// Long-context tail. Context size at each request is EXACT
// (in + cache_read + cache_write). The "tail" — tokens processed while the
// conversation context sat above LINE — is exact arithmetic on those numbers;
// translating it into "recoverable" dollars is the ESTIMATE part, because it
// assumes a /clear or /compact at the line would have been possible.
export const CONTEXT_LINE = 100_000;

export function analyzeContext(sessions, sinceTs = 0) {
  const perSession = [];
  let tailTokens = 0;
  let tailUsd = 0;

  for (const s of sessions) {
    let peak = 0;
    let sTail = 0;
    let sTailUsd = 0;
    let aboveCount = 0;
    const series = [];
    for (const r of s.requests) {
      if (!inWindow(r.ts, sinceTs)) continue;
      const ctx = r.in + r.cr + r.cc5m + r.cc1h;
      series.push(ctx);
      if (ctx > peak) peak = ctx;
      if (ctx > CONTEXT_LINE) {
        const over = ctx - CONTEXT_LINE;
        sTail += over;
        // Above-the-line tokens are overwhelmingly cache reads → 0.1x rate.
        sTailUsd += cacheReadCost(over, r.model);
        aboveCount++;
      }
    }
    if (sTail > 0) {
      perSession.push({
        sessionId: s.sessionId,
        title: s.title,
        project: s.project,
        peak,
        tailTokens: sTail,
        tailUsd: sTailUsd,
        requestsAbove: aboveCount,
        series,
      });
      tailTokens += sTail;
      tailUsd += sTailUsd;
    }
  }
  perSession.sort((a, b) => b.tailTokens - a.tailTokens);
  return {
    line: CONTEXT_LINE,
    tailTokens,
    tailUsd,
    sessions: perSession.slice(0, 10),
    sessionCount: perSession.length,
  };
}

// -------------------------------------------------------------- rereads ----
// Duplicate file reads inside one session. Each re-read re-injects the file
// into context. Waste = (reads - 1) × result size. Result size is chars/4 →
// ESTIMATE (conservative lower bound: ignores the cache-write and the
// resend-on-every-later-turn multiplier).
const READ_TOOLS = new Set(['Read', 'read_file', 'ReadFile']);

export function analyzeRereads(sessions, sinceTs = 0) {
  const offenders = [];
  let wastedTokens = 0;

  for (const s of sessions) {
    const byPath = new Map();
    for (const t of s.toolUses) {
      if (!inWindow(t.ts, sinceTs)) continue;
      if (!READ_TOOLS.has(t.name)) continue;
      const p = t.input && (t.input.file_path || t.input.path);
      if (!p) continue;
      let e = byPath.get(p);
      if (!e) {
        e = { path: p, count: 0, chars: 0 };
        byPath.set(p, e);
      }
      e.count++;
      const chars = s.toolResultChars.get(t.id) || 0;
      if (chars > e.chars) e.chars = chars; // size of one read
    }
    for (const e of byPath.values()) {
      if (e.count < 2) continue;
      const waste = estimateTokens(e.chars) * (e.count - 1);
      wastedTokens += waste;
      offenders.push({
        sessionId: s.sessionId,
        project: s.project,
        path: e.path,
        count: e.count,
        wasteTokens: waste,
      });
    }
  }
  offenders.sort((a, b) => b.wasteTokens - a.wasteTokens);
  return { wastedTokens, offenders: offenders.slice(0, 10), total: offenders.length };
}

// -------------------------------------------------------------- repeats ----
// Instructions the human keeps retyping across sessions — prime candidates
// for CLAUDE.md rules. Token figures are ESTIMATES (chars/4).
export function analyzeRepeats(sessions, sinceTs = 0, { minSessions = 3 } = {}) {
  const phrases = new Map();

  for (const s of sessions) {
    const seenInSession = new Set();
    for (const p of s.userPrompts) {
      if (!inWindow(p.ts, sinceTs)) continue;
      for (const sentence of splitSentences(p.text)) {
        const key = normalize(sentence);
        if (!key) continue;
        let e = phrases.get(key);
        if (!e) {
          e = { text: sentence, count: 0, sessions: new Set(), tokens: 0 };
          phrases.set(key, e);
        }
        e.count++;
        e.tokens = estimateTokens(e.text);
        if (!seenInSession.has(key)) {
          e.sessions.add(s.sessionId);
          seenInSession.add(key);
        }
      }
    }
  }

  const repeated = [...phrases.values()]
    .filter((e) => e.sessions.size >= minSessions)
    .map((e) => ({
      text: e.text,
      count: e.count,
      sessions: e.sessions.size,
      retypedTokens: e.tokens * (e.count - 1),
    }))
    .sort((a, b) => b.retypedTokens - a.retypedTokens);

  const retypedTokens = repeated.reduce((n, e) => n + e.retypedTokens, 0);
  return { repeated: repeated.slice(0, 25), totalPhrases: repeated.length, retypedTokens };
}

function splitSentences(text) {
  // Drop fenced code blocks; the human did not "retype" those as instructions.
  const noCode = text.replace(/```[\s\S]*?```/g, ' ');
  return noCode
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 25 &&
        s.length <= 300 &&
        // skip pasted content: quotes, code, headings, tables, lists
        !/^[>`#|*-]/.test(s),
    );
}

function normalize(s) {
  const k = s.toLowerCase().replace(/\s+/g, ' ').replace(/[«»"'`]/g, '').trim();
  return k.length >= 25 ? k : null;
}

// ---------------------------------------------------------- big results ----
// Largest single tool results — exposure, not proven waste. ESTIMATE (chars/4).
export function analyzeBigResults(sessions, sinceTs = 0) {
  const all = [];
  for (const s of sessions) {
    for (const t of s.toolUses) {
      if (!inWindow(t.ts, sinceTs)) continue;
      const chars = s.toolResultChars.get(t.id) || 0;
      if (chars < 20_000) continue; // ~5K tokens
      all.push({
        sessionId: s.sessionId,
        project: s.project,
        tool: t.name,
        detail: toolDetail(t),
        tokens: estimateTokens(chars),
      });
    }
  }
  all.sort((a, b) => b.tokens - a.tokens);
  const totalTokens = all.reduce((n, e) => n + e.tokens, 0);
  return { top: all.slice(0, 10), count: all.length, totalTokens };
}

function toolDetail(t) {
  const i = t.input || {};
  const raw =
    i.file_path || i.path || i.pattern || i.command || i.url || i.query || '';
  const s = String(raw).replace(/\s+/g, ' ');
  return s.length > 70 ? s.slice(0, 67) + '...' : s;
}

export function hintFor(tool) {
  switch (tool) {
    case 'Read':
      return 'read a line range (offset/limit) instead of the whole file';
    case 'Bash':
    case 'PowerShell':
      return 'pipe through head/Select-Object -First N, or redirect to a file';
    case 'Grep':
      return 'use head_limit / files_with_matches instead of full content';
    case 'WebFetch':
      return 'ask a narrower extraction prompt';
    default:
      return 'trim the result before it enters context';
  }
}
