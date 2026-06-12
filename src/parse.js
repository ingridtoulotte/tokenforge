import fs from 'node:fs';
import path from 'node:path';

const MAX_FILE_BYTES = 200 * 1024 * 1024; // skip pathological files

// Parse one Claude Code session log (.jsonl) into a normalized record.
// Returns null for empty/unreadable/non-session files.
//
// Exactness contract:
//   - `requests[*]` token counts come straight from the API `usage` field
//     recorded in the log → EXACT.
//   - `toolResultChars`, prompt text, assistant text → character counts only;
//     anything derived from them is an ESTIMATE.
//
// Dedup: Claude Code writes one JSONL line per assistant content block, all
// sharing the same message id and usage snapshot (output_tokens grows as the
// message streams). We keep the LAST line per message id so output counts are
// final, never summed across duplicate lines.
export function parseSessionFile(filePath) {
  let raw;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size === 0 || stat.size > MAX_FILE_BYTES) return null;
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  const session = {
    file: filePath,
    sessionId: path.basename(filePath, '.jsonl'),
    cwd: null,
    title: null,
    firstTs: null,
    lastTs: null,
    requests: [], // {id, ts, model, sidechain, in, cr, cc5m, cc1h, out}
    userPrompts: [], // {ts, text} — text the human actually typed
    toolUses: [], // {ts, id, name, input, sidechain}
    toolResultChars: new Map(), // tool_use_id → result size in chars
    assistantChars: 0,
  };

  const byMessageId = new Map();

  for (const line of raw.split('\n')) {
    if (!line) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    const ts = o.timestamp ? Date.parse(o.timestamp) : null;
    if (ts) {
      if (!session.firstTs || ts < session.firstTs) session.firstTs = ts;
      if (!session.lastTs || ts > session.lastTs) session.lastTs = ts;
    }
    if (o.cwd && !session.cwd) session.cwd = o.cwd;
    if (o.type === 'ai-title' && o.title && !session.title) session.title = o.title;

    if (o.type === 'assistant' && o.message) {
      const m = o.message;
      if (Array.isArray(m.content)) {
        for (const b of m.content) {
          if (b.type === 'text' && b.text) {
            session.assistantChars += b.text.length;
          } else if (b.type === 'tool_use') {
            session.toolUses.push({
              ts,
              id: b.id,
              name: b.name,
              input: b.input,
              sidechain: !!o.isSidechain,
            });
          }
        }
      }
      const u = m.usage;
      if (u && m.model && !m.model.startsWith('<')) {
        const key = m.id || o.requestId || o.uuid;
        const cc = u.cache_creation || null;
        byMessageId.set(key, {
          id: key,
          ts,
          model: m.model,
          sidechain: !!o.isSidechain,
          in: u.input_tokens || 0,
          cr: u.cache_read_input_tokens || 0,
          cc5m: cc
            ? cc.ephemeral_5m_input_tokens || 0
            : u.cache_creation_input_tokens || 0,
          cc1h: cc ? cc.ephemeral_1h_input_tokens || 0 : 0,
          out: u.output_tokens || 0,
        });
      }
    } else if (o.type === 'user' && o.message && !o.isMeta) {
      const c = o.message.content;
      if (typeof c === 'string') {
        addPrompt(session, ts, c);
      } else if (Array.isArray(c)) {
        for (const b of c) {
          if (b.type === 'tool_result') {
            const chars =
              typeof b.content === 'string'
                ? b.content.length
                : JSON.stringify(b.content ?? '').length;
            session.toolResultChars.set(b.tool_use_id, chars);
          } else if (b.type === 'text' && b.text) {
            addPrompt(session, ts, b.text);
          }
        }
      }
    }
  }

  session.requests = [...byMessageId.values()].sort(
    (a, b) => (a.ts || 0) - (b.ts || 0),
  );
  if (!session.requests.length && !session.userPrompts.length) return null;
  return session;
}

// Keep only text the human typed: skip harness-injected wrappers
// (<local-command-caveat>, <command-name>, <system-reminder>, ...).
function addPrompt(session, ts, text) {
  const t = text.trim();
  if (!t || t.startsWith('<')) return;
  session.userPrompts.push({ ts, text: t });
}

export function loadSessions(projects, { sinceTs = 0 } = {}) {
  const sessions = [];
  for (const p of projects) {
    for (const f of p.files) {
      const s = parseSessionFile(f);
      if (!s) continue;
      if (sinceTs && s.lastTs && s.lastTs < sinceTs) continue;
      s.project = p.project;
      sessions.push(s);
    }
  }
  sessions.sort((a, b) => (a.firstTs || 0) - (b.firstTs || 0));
  return sessions;
}
