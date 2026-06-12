import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionFile } from '../src/parse.js';
import { distillSession } from '../src/distill.js';
import { tmpSessionFile, assistantLine, userPromptLine, usage } from './helpers.js';

const T = (m) => `2026-06-01T10:${String(m).padStart(2, '0')}:00.000Z`;

test('distill extracts ask, edited files and resume size', () => {
  const file = tmpSessionFile([
    userPromptLine({ ts: T(0), text: 'build me a parser for the log format' }),
    assistantLine({
      msgId: 'a',
      ts: T(1),
      usage: usage({ inTok: 100, out: 10 }),
      content: [
        { type: 'tool_use', id: 't1', name: 'Write', input: { file_path: 'D:\\proj\\parser.js' } },
      ],
    }),
    assistantLine({
      msgId: 'b',
      ts: T(2),
      usage: usage({ inTok: 50, cr: 120_000, out: 20 }),
      content: [
        { type: 'tool_use', id: 't2', name: 'Bash', input: { command: 'node parser.js', description: 'run parser' } },
      ],
    }),
  ]);
  const s = parseSessionFile(file);
  const d = distillSession(s);
  assert.ok(d.markdown.includes('build me a parser'));
  assert.ok(d.markdown.includes('parser.js'));
  assert.ok(d.markdown.includes('run parser'));
  assert.equal(d.resumeTokens, 120_050); // last request context, exact
  assert.ok(d.briefTokens < 1000);
});
