import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let counter = 0;

export function tmpSessionFile(records) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenforge-test-'));
  const file = path.join(dir, `session-${counter++}.jsonl`);
  fs.writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return file;
}

export function assistantLine({
  msgId,
  ts,
  model = 'claude-opus-4-8',
  usage,
  content = [{ type: 'text', text: 'ok' }],
  sidechain = false,
}) {
  return {
    type: 'assistant',
    isSidechain: sidechain,
    timestamp: ts,
    sessionId: 'test-session',
    cwd: 'D:\\proj',
    message: {
      id: msgId,
      model,
      role: 'assistant',
      content,
      usage,
    },
  };
}

export function userPromptLine({ ts, text }) {
  return {
    type: 'user',
    timestamp: ts,
    sessionId: 'test-session',
    message: { role: 'user', content: text },
  };
}

export function toolResultLine({ ts, toolUseId, content }) {
  return {
    type: 'user',
    timestamp: ts,
    sessionId: 'test-session',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: toolUseId, content }],
    },
  };
}

export function usage({ inTok = 0, cr = 0, cc5m = 0, cc1h = 0, out = 0 }) {
  return {
    input_tokens: inTok,
    cache_read_input_tokens: cr,
    cache_creation_input_tokens: cc5m + cc1h,
    cache_creation: {
      ephemeral_5m_input_tokens: cc5m,
      ephemeral_1h_input_tokens: cc1h,
    },
    output_tokens: out,
  };
}
