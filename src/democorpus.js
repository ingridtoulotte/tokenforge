import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadSessions } from './parse.js';

// Deterministic synthetic Claude Code session logs. Seeded PRNG → identical
// bytes on every machine. Powers two things that must agree to the token:
//   - `tokenforge demo`        (instant dashboard with zero real logs)
//   - `node benchmarks/run.js` (reproducible README numbers + CI hash)
// Keep this the single source of the corpus so the two never drift.

// ---- seeded PRNG (mulberry32) ----
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED = 20260612;
const BASE_TS = Date.UTC(2026, 4, 20, 9, 0, 0); // fixed date → deterministic
const iso = (ms) => new Date(ms).toISOString();

export function genCorpus(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  const projDir = path.join(dir, 'demo-project');
  fs.mkdirSync(projDir, { recursive: true });
  const rand = rng(SEED);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const models = ['claude-opus-4-8', 'claude-opus-4-8', 'claude-sonnet-4-6'];
  const repeatedInstruction =
    'Always answer in French and run the test suite before declaring anything done.';

  for (let si = 0; si < 12; si++) {
    const lines = [];
    const model = pick(models);
    const long = si < 3; // 3 long-context sessions
    const turns = long ? 60 : 12;
    let ctx = 9000 + Math.floor(rand() * 4000);
    const t0 = BASE_TS + si * 86_400_000;

    lines.push({
      type: 'user',
      timestamp: iso(t0),
      sessionId: `demo-${si}`,
      message: {
        role: 'user',
        content:
          si % 2 === 0
            ? `${repeatedInstruction} Then refactor module ${si}.`
            : `Build feature ${si} end to end.`,
      },
    });

    for (let t = 0; t < turns; t++) {
      const ts = iso(t0 + t * 60_000);
      const grow = 1500 + Math.floor(rand() * 6000);
      const out = 150 + Math.floor(rand() * 900);
      const usage = {
        input_tokens: 50 + Math.floor(rand() * 400),
        cache_read_input_tokens: ctx,
        cache_creation_input_tokens: grow,
        cache_creation: {
          ephemeral_5m_input_tokens: grow,
          ephemeral_1h_input_tokens: 0,
        },
        output_tokens: out,
      };
      const content = [];
      // duplicate reads of the same big file in long sessions
      if (long && t % 6 === 0) {
        const id = `tu_${si}_${t}`;
        content.push({
          type: 'tool_use',
          id,
          name: 'Read',
          input: { file_path: 'D:/demo/src/core.js' },
        });
        lines.push({
          type: 'assistant',
          timestamp: ts,
          sessionId: `demo-${si}`,
          message: { id: `msg_${si}_${t}`, model, role: 'assistant', content, usage },
        });
        lines.push({
          type: 'user',
          timestamp: ts,
          sessionId: `demo-${si}`,
          message: {
            role: 'user',
            content: [
              { type: 'tool_result', tool_use_id: id, content: 'x'.repeat(60_000) },
            ],
          },
        });
      } else {
        content.push({ type: 'text', text: 'working on it.' });
        lines.push({
          type: 'assistant',
          timestamp: ts,
          sessionId: `demo-${si}`,
          message: { id: `msg_${si}_${t}`, model, role: 'assistant', content, usage },
        });
      }
      ctx += grow + out;
    }
    fs.writeFileSync(
      path.join(projDir, `demo-${si}.jsonl`),
      lines.map((l) => JSON.stringify(l)).join('\n') + '\n',
    );
  }
  return [{ project: 'demo-project', dir: projDir, files: fs.readdirSync(projDir).map((f) => path.join(projDir, f)) }];
}

// Generate the corpus into a temp dir and return parsed sessions, ready to
// hand to the analyzers (used by `tokenforge demo`).
export function loadDemoSessions() {
  const dir = path.join(os.tmpdir(), 'tokenforge-demo-corpus');
  return loadSessions(genCorpus(dir));
}
