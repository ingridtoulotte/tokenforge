#!/usr/bin/env node
// Reproducible benchmark / demo harness.
//
// Generates a DETERMINISTIC synthetic corpus of Claude Code session logs
// (seeded PRNG — same bytes on every machine), runs every analyzer over it,
// and prints the measured results. Nothing here is hand-written: every number
// in the README's sample output is reproduced by running this script.
//
//   node benchmarks/run.js            measured table + determinism hash
//   node benchmarks/run.js --render   full `analyze` dashboard for the corpus
//
// This is NOT a claim about your savings — run `tokenforge analyze` on your
// own logs for that. It exists so the analyzer math is verifiable end-to-end.

import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadSessions } from '../src/parse.js';
import { genCorpus } from '../src/democorpus.js';
import {
  analyzeSpend,
  analyzeContext,
  analyzeRereads,
  analyzeRepeats,
  analyzeBigResults,
} from '../src/analyzers.js';
import { renderAnalyze, setColor, fmtTok, fmtUsd } from '../src/report.js';

// The synthetic corpus generator lives in src/democorpus.js so this benchmark
// and `tokenforge demo` produce identical numbers from one source.

// ---- run ----
const render = process.argv.includes('--render');
if (process.argv.includes('--no-color') || !process.stdout.isTTY) setColor(false);

const corpusDir = path.join(os.tmpdir(), 'tokenforge-bench-corpus');
const projects = genCorpus(corpusDir);
const sessions = loadSessions(projects);

const data = {
  meta: { sessions: sessions.length, projects: 1, days: 'synthetic demo corpus', logDir: '(seed 20260612)' },
  spend: analyzeSpend(sessions),
  context: analyzeContext(sessions),
  rereads: analyzeRereads(sessions),
  repeats: analyzeRepeats(sessions, 0, { minSessions: 3 }),
  bigResults: analyzeBigResults(sessions),
};

if (render) {
  console.log(renderAnalyze(data));
} else {
  const t = data.spend.totals;
  console.log('tokenforge benchmark — deterministic synthetic corpus');
  console.log('');
  console.log(`  sessions analyzed        ${sessions.length}`);
  console.log(`  api requests             ${t.requests}`);
  console.log(`  context tokens (exact)   ${fmtTok(t.in + t.cr + t.cc5m + t.cc1h)}`);
  console.log(`  output tokens (exact)    ${fmtTok(t.out)}`);
  console.log(`  api-equivalent cost      ${fmtUsd(data.spend.cost.total)}`);
  console.log(`  long-context tail        ${fmtTok(data.context.tailTokens)} (≈ ${fmtUsd(data.context.tailUsd)})`);
  console.log(`  duplicate-read waste     ${fmtTok(data.rereads.wastedTokens)} (estimate)`);
  console.log(`  repeated instructions    ${data.repeats.totalPhrases}`);
  console.log('');
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(data, (_k, v) => (v instanceof Map ? [...v] : v)))
    .digest('hex')
    .slice(0, 16);
  console.log(`  determinism hash         ${hash}`);
  console.log('  (same hash on every machine — the analyzers are deterministic)');
}
