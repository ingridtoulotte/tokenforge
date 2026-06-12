import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionFile } from '../src/parse.js';
import { tmpSessionFile, assistantLine, userPromptLine, toolResultLine, usage } from './helpers.js';

const T0 = '2026-06-01T10:00:00.000Z';
const T1 = '2026-06-01T10:01:00.000Z';

test('dedupes streamed assistant lines by message id, keeping the last usage', () => {
  const file = tmpSessionFile([
    assistantLine({ msgId: 'msg_1', ts: T0, usage: usage({ inTok: 100, out: 10 }) }),
    assistantLine({ msgId: 'msg_1', ts: T0, usage: usage({ inTok: 100, out: 50 }) }),
    assistantLine({ msgId: 'msg_2', ts: T1, usage: usage({ inTok: 200, out: 5 }) }),
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.requests.length, 2);
  const r1 = s.requests.find((r) => r.id === 'msg_1');
  assert.equal(r1.out, 50); // last line wins, no summing
  assert.equal(r1.in, 100);
});

test('reads cache write 5m/1h breakdown from cache_creation', () => {
  const file = tmpSessionFile([
    assistantLine({ msgId: 'm', ts: T0, usage: usage({ cc5m: 300, cc1h: 700 }) }),
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.requests[0].cc5m, 300);
  assert.equal(s.requests[0].cc1h, 700);
});

test('falls back to cache_creation_input_tokens when no breakdown exists', () => {
  const file = tmpSessionFile([
    {
      type: 'assistant',
      timestamp: T0,
      message: {
        id: 'm',
        model: 'claude-sonnet-4-6',
        content: [],
        usage: { input_tokens: 1, cache_creation_input_tokens: 500, output_tokens: 1 },
      },
    },
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.requests[0].cc5m, 500);
  assert.equal(s.requests[0].cc1h, 0);
});

test('captures typed prompts but skips harness-injected wrappers and meta', () => {
  const file = tmpSessionFile([
    userPromptLine({ ts: T0, text: 'fix the login bug please' }),
    userPromptLine({ ts: T0, text: '<local-command-caveat>noise</local-command-caveat>' }),
    { type: 'user', isMeta: true, timestamp: T0, message: { role: 'user', content: 'meta' } },
    assistantLine({ msgId: 'm', ts: T0, usage: usage({ inTok: 1 }) }),
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.userPrompts.length, 1);
  assert.equal(s.userPrompts[0].text, 'fix the login bug please');
});

test('links tool results to tool uses by id', () => {
  const file = tmpSessionFile([
    assistantLine({
      msgId: 'm',
      ts: T0,
      usage: usage({ inTok: 1 }),
      content: [{ type: 'tool_use', id: 'tu_1', name: 'Read', input: { file_path: 'D:\\a.py' } }],
    }),
    toolResultLine({ ts: T1, toolUseId: 'tu_1', content: 'x'.repeat(4000) }),
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.toolUses.length, 1);
  assert.equal(s.toolResultChars.get('tu_1'), 4000);
});

test('skips synthetic models and entries without usage', () => {
  const file = tmpSessionFile([
    {
      type: 'assistant',
      timestamp: T0,
      message: { id: 'x', model: '<synthetic>', content: [], usage: { input_tokens: 9 } },
    },
    userPromptLine({ ts: T0, text: 'hello world this is a prompt' }),
  ]);
  const s = parseSessionFile(file);
  assert.equal(s.requests.length, 0);
});
