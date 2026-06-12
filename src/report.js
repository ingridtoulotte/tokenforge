// ANSI report rendering. No deps; degrades to plain text when not a TTY or
// when NO_COLOR / --no-color is set.

let colorOn = process.stdout.isTTY && !process.env.NO_COLOR;
export function setColor(on) {
  colorOn = on;
}

const esc = (code) => (s) => (colorOn ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const bold = esc('1');
export const dim = esc('2');
export const cyan = esc('36');
export const green = esc('32');
export const yellow = esc('33');
export const red = esc('31');
export const magenta = esc('35');

export function fmtTok(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(Math.round(n));
}

export function fmtUsd(n) {
  const v = n.toFixed(2);
  return '$' + v.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function bar(value, max, width = 24) {
  if (max <= 0) return '';
  const filled = Math.round((value / max) * width);
  return '█'.repeat(Math.max(filled, value > 0 ? 1 : 0)).padEnd(width, '·');
}

const SPARK = '▁▂▃▄▅▆▇█';
export function sparkline(series, width = 40) {
  if (!series.length) return '';
  const step = Math.max(1, Math.ceil(series.length / width));
  const pts = [];
  for (let i = 0; i < series.length; i += step) {
    pts.push(Math.max(...series.slice(i, i + step)));
  }
  const max = Math.max(...pts, 1);
  return pts.map((v) => SPARK[Math.min(7, Math.floor((v / max) * 8))]).join('');
}

export function shortId(id) {
  return String(id).slice(0, 8);
}

export function sessionLabel(e) {
  const t = e.title ? e.title.slice(0, 44) : shortId(e.sessionId || e.key);
  return t;
}

// ----------------------------------------------------------------------- //

export function renderAnalyze(data, opts = {}) {
  const { spend, context, rereads, repeats, bigResults, meta } = data;
  const L = [];
  const head = ` TOKENFORGE ─ where your Claude Code tokens go `;
  L.push('');
  L.push(bold(cyan('┌' + '─'.repeat(head.length) + '┐')));
  L.push(bold(cyan('│')) + bold(head) + bold(cyan('│')));
  L.push(bold(cyan('└' + '─'.repeat(head.length) + '┘')));
  const windowText =
    typeof meta.days === 'number' ? `last ${meta.days} days` : meta.days;
  L.push(
    dim(
      `  ${meta.sessions} sessions · ${meta.projects} projects · ${windowText} · ${meta.logDir}`,
    ),
  );

  // ----- spend (exact) -----
  const t = spend.totals;
  const ctxTotal = t.in + t.cr + t.cc5m + t.cc1h;
  L.push('');
  L.push(bold(' SPEND ') + dim('(exact — from the usage records in your logs)'));
  L.push('');
  const rows = [
    ['cache reads', t.cr, spend.cost.cacheRead],
    ['cache writes', t.cc5m + t.cc1h, spend.cost.cacheWrite],
    ['uncached input', t.in, spend.cost.uncached],
    ['output', t.out, spend.cost.output],
  ];
  const maxUsd = Math.max(...rows.map((r) => r[2]), 0.01);
  for (const [label, tok, usd] of rows) {
    L.push(
      `  ${label.padEnd(15)} ${fmtTok(tok).padStart(8)}  ${cyan(
        bar(usd, maxUsd),
      )} ${fmtUsd(usd).padStart(10)}`,
    );
  }
  L.push(
    `  ${'─'.repeat(15)} ${'─'.repeat(8)}  ${' '.repeat(24)} ${'─'.repeat(10)}`,
  );
  L.push(
    `  ${bold('total'.padEnd(15))} ${bold(
      fmtTok(ctxTotal + t.out).padStart(8),
    )}  ${' '.repeat(24)} ${bold(fmtUsd(spend.cost.total).padStart(10))}`,
  );
  L.push(
    dim(
      `  ${t.requests} API requests · costs are API-equivalent value (see docs/methodology.md)`,
    ),
  );

  if (spend.byModel.length) {
    L.push('');
    L.push(bold('  by model'));
    const priced = spend.byModel.filter((e) => !spend.unknownModels.includes(e.key));
    const unpriced = spend.byModel.filter((e) => spend.unknownModels.includes(e.key));
    const m = Math.max(...priced.map((e) => e.usd), 0.01);
    for (const e of priced.slice(0, 6)) {
      L.push(
        `    ${modelName(e.key)} ${green(bar(e.usd, m, 18))} ${fmtUsd(
          e.usd,
        ).padStart(10)}  ${dim(fmtTok(e.tokens) + ' tok')}`,
      );
    }
    for (const e of unpriced.slice(0, 3)) {
      L.push(
        `    ${modelName(e.key)} ${dim('not priced (local/unknown model)')}  ${dim(
          fmtTok(e.tokens) + ' tok',
        )}`,
      );
    }
  }
  if (spend.byProject.length > 1) {
    L.push('');
    L.push(bold('  by project (top 5)'));
    const m = Math.max(...spend.byProject.map((e) => e.usd), 0.01);
    for (const e of spend.byProject.slice(0, 5)) {
      L.push(
        `    ${e.key.slice(0, 24).padEnd(24)} ${green(bar(e.usd, m, 14))} ${fmtUsd(
          e.usd,
        ).padStart(10)}`,
      );
    }
  }

  // ----- waste signals (estimates) -----
  L.push('');
  L.push(
    bold(' WASTE SIGNALS ') +
      dim('(≈ estimates — formulas in docs/methodology.md)'),
  );
  L.push('');

  // 1. long-context tail
  L.push(
    bold(
      `  1. Long-context tail            ≈ ${fmtTok(context.tailTokens)} tokens  (≈ ${fmtUsd(
        context.tailUsd,
      )} in cache reads)`,
    ),
  );
  if (context.sessionCount) {
    L.push(
      `     ${context.sessionCount} sessions kept working past ${fmtTok(
        context.line,
      )} of context. Worst offenders:`,
    );
    for (const s of context.sessions.slice(0, 3)) {
      L.push(
        `       ${yellow(sparkline(s.series, 24))} peak ${fmtTok(s.peak).padStart(
          6,
        )}  ${dim(sessionLabel(s))}`,
      );
    }
    L.push(
      dim(
        `     fix: /clear between unrelated tasks, /compact at natural breakpoints,`,
      ),
    );
    L.push(dim(`     and start fresh sessions with \`tokenforge distill\` handoffs.`));
  } else {
    L.push(green('     none — your sessions stay lean. 👍'));
  }

  // 2. duplicate reads
  L.push('');
  L.push(
    bold(`  2. Duplicate file reads         ≈ ${fmtTok(rereads.wastedTokens)} tokens`),
  );
  if (rereads.offenders.length) {
    for (const o of rereads.offenders.slice(0, 3)) {
      L.push(
        `       ${String(o.count).padStart(2)}× ${trimPath(o.path)}  ${dim(
          '≈ ' + fmtTok(o.wasteTokens) + ' · session ' + shortId(o.sessionId),
        )}`,
      );
    }
    L.push(dim('     fix: the file is already in context after the first read.'));
  } else {
    L.push(green('     none detected.'));
  }

  // 3. repeated instructions
  L.push('');
  L.push(
    bold(
      `  3. Instructions you keep retyping   ${repeats.totalPhrases} phrases, ≈ ${fmtTok(
        repeats.retypedTokens,
      )} tokens retyped`,
    ),
  );
  if (repeats.repeated.length) {
    for (const r of repeats.repeated.slice(0, 3)) {
      L.push(
        `       ${String(r.count).padStart(2)}× ${dim('"')}${r.text.slice(0, 58)}${
          r.text.length > 58 ? '…' : ''
        }${dim('"')}`,
      );
    }
    L.push(dim('     fix: run `tokenforge rules` → paste into CLAUDE.md once.'));
  } else {
    L.push(green('     none — your CLAUDE.md is doing its job.'));
  }

  // 4. oversized tool results
  L.push('');
  L.push(
    bold(
      `  4. Oversized tool results       ${bigResults.count} results > 5K tokens (≈ ${fmtTok(
        bigResults.totalTokens,
      )} total)`,
    ),
  );
  for (const b of bigResults.top.slice(0, 3)) {
    L.push(
      `       ${fmtTok(b.tokens).padStart(6)}  ${b.tool.padEnd(10)} ${dim(
        b.detail,
      )}`,
    );
  }

  L.push('');
  L.push(dim('  exact = API-reported usage · ≈ = chars/4 estimate (conservative)'));
  L.push(dim('  nothing left this machine — tokenforge reads local logs only.'));
  L.push('');
  return L.join('\n');
}

function modelName(id) {
  const s = id.replace('claude-', '');
  return (s.length > 18 ? s.slice(0, 17) + '…' : s).padEnd(18);
}

function trimPath(p) {
  const s = String(p);
  return s.length > 52 ? '…' + s.slice(-51) : s;
}

export function renderSessions(spend) {
  const L = [];
  L.push('');
  L.push(bold(' most expensive sessions '));
  L.push('');
  const m = Math.max(...spend.bySession.map((e) => e.usd), 0.01);
  for (const e of spend.bySession) {
    L.push(
      `  ${shortId(e.key)}  ${cyan(bar(e.usd, m, 16))} ${fmtUsd(e.usd).padStart(
        9,
      )}  ${fmtTok(e.tokens).padStart(8)}  ${dim(sessionLabel(e))}`,
    );
  }
  L.push('');
  return L.join('\n');
}

export function renderAudit(s, detail) {
  const L = [];
  L.push('');
  L.push(bold(` session ${s.sessionId} `) + dim(s.title || ''));
  L.push(dim(`  ${s.project || ''} · ${s.requests.length} requests`));
  L.push('');
  L.push('  context growth per request:');
  L.push('    ' + yellow(sparkline(detail.series, 56)));
  L.push(
    `    peak ${fmtTok(detail.peak)} · final ${fmtTok(
      detail.series.at(-1) || 0,
    )} · ${bold(fmtUsd(detail.cost.total))} total`,
  );
  L.push('');
  L.push(
    `  cache reads ${fmtTok(detail.totals.cr)} · cache writes ${fmtTok(
      detail.totals.cc5m + detail.totals.cc1h,
    )} · uncached ${fmtTok(detail.totals.in)} · output ${fmtTok(detail.totals.out)}`,
  );
  if (detail.rereads.length) {
    L.push('');
    L.push('  duplicate reads:');
    for (const o of detail.rereads.slice(0, 5)) {
      L.push(`    ${o.count}× ${trimPath(o.path)} ${dim('≈ ' + fmtTok(o.wasteTokens))}`);
    }
  }
  if (detail.big.length) {
    L.push('');
    L.push('  largest tool results:');
    for (const b of detail.big.slice(0, 5)) {
      L.push(`    ${fmtTok(b.tokens).padStart(6)}  ${b.tool.padEnd(10)} ${dim(b.detail)}`);
    }
  }
  L.push('');
  return L.join('\n');
}
