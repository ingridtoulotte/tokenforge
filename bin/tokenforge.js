#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { findProjects, defaultLogDir } from '../src/discover.js';
import { loadSessions, parseSessionFile } from '../src/parse.js';
import {
  analyzeSpend,
  analyzeContext,
  analyzeRereads,
  analyzeRepeats,
  analyzeBigResults,
} from '../src/analyzers.js';
import {
  renderAnalyze,
  renderSessions,
  renderAudit,
  setColor,
  fmtTok,
  fmtUsd,
  bold,
  dim,
} from '../src/report.js';
import { generateRules } from '../src/rules.js';
import { distillSession } from '../src/distill.js';
import { compressMarkdown } from '../src/mdcompress.js';
import { costOf } from '../src/pricing.js';
import { loadDemoSessions } from '../src/democorpus.js';

const VERSION = '0.1.0';

const HELP = `tokenforge ${VERSION} — find out where your Claude Code tokens actually go

usage: tokenforge <command> [options]

commands:
  analyze              full report: exact spend + waste signals (default)
  demo                 same report on a built-in synthetic corpus (no logs needed)
  sessions             most expensive sessions
  audit <id|latest>    deep-dive one session (context growth, rereads, ...)
  rules                turn retyped instructions into a CLAUDE.md block
  distill <id|latest>  small handoff brief to continue in a fresh session
  compress <file.md>   conservative dedupe/cleanup of a markdown memory file

options:
  --days <n>      window in days (default 30; 0 = all time)
  --dir <path>    Claude Code log dir (default ~/.claude/projects)
  --json          machine-readable output
  --no-color      plain text
  --in-place      (compress) overwrite file, keep <file>.original.md backup
  -h, --help      this help
  -v, --version   version

everything runs locally — no network, no API calls, nothing uploaded.`;

function parseArgs(argv) {
  const args = { _: [], days: 30, dir: defaultLogDir(), json: false, color: null, inPlace: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--days') args.days = Number(argv[++i] ?? 30);
    else if (a === '--dir') args.dir = argv[++i];
    else if (a === '--json') args.json = true;
    else if (a === '--no-color') args.color = false;
    else if (a === '--in-place') args.inPlace = true;
    else if (a === '-h' || a === '--help') args.help = true;
    else if (a === '-v' || a === '--version') args.version = true;
    else args._.push(a);
  }
  return args;
}

function load(args) {
  const projects = findProjects(args.dir);
  if (!projects.length) {
    console.error(`no Claude Code session logs found in ${args.dir}`);
    console.error('');
    console.error('  • see it work on sample data:  tokenforge demo');
    console.error('  • point at a custom log dir:    tokenforge analyze --dir <path>');
    console.error('  • is Claude Code installed?     logs live in ~/.claude/projects');
    process.exit(1);
  }
  const sinceTs = args.days > 0 ? Date.now() - args.days * 86_400_000 : 0;
  const sessions = loadSessions(projects, { sinceTs });
  return { projects, sessions, sinceTs };
}

function findSession(sessions, ref) {
  if (!ref || ref === 'latest') {
    return sessions.reduce(
      (best, s) => (!best || (s.lastTs || 0) > (best.lastTs || 0) ? s : best),
      null,
    );
  }
  if (ref.endsWith('.jsonl') && fs.existsSync(ref)) return parseSessionFile(ref);
  return sessions.find((s) => s.sessionId.startsWith(ref)) || null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return console.log(HELP);
  if (args.version) return console.log(VERSION);
  if (args.color === false || args.json) setColor(false);

  const cmd = args._[0] || 'analyze';

  if (cmd === 'compress') {
    return cmdCompress(args);
  }
  if (cmd === 'demo') {
    return cmdDemo(args);
  }

  const { projects, sessions, sinceTs } = load(args);

  switch (cmd) {
    case 'analyze': {
      const data = {
        meta: {
          sessions: sessions.length,
          projects: projects.length,
          days: args.days > 0 ? args.days : 'all time',
          logDir: args.dir,
        },
        spend: analyzeSpend(sessions, sinceTs),
        context: analyzeContext(sessions, sinceTs),
        rereads: analyzeRereads(sessions, sinceTs),
        repeats: analyzeRepeats(sessions, sinceTs),
        bigResults: analyzeBigResults(sessions, sinceTs),
      };
      if (args.json) return console.log(toJson(data));
      return console.log(renderAnalyze(data));
    }
    case 'sessions': {
      const spend = analyzeSpend(sessions, sinceTs);
      if (args.json) return console.log(toJson(spend.bySession));
      return console.log(renderSessions(spend));
    }
    case 'audit': {
      const s = findSession(sessions, args._[1]);
      if (!s) return fail(`session not found: ${args._[1] || '(none)'}`);
      const series = s.requests.map((r) => r.in + r.cr + r.cc5m + r.cc1h);
      const totals = s.requests.reduce(
        (a, r) => ({
          in: a.in + r.in,
          cr: a.cr + r.cr,
          cc5m: a.cc5m + r.cc5m,
          cc1h: a.cc1h + r.cc1h,
          out: a.out + r.out,
        }),
        { in: 0, cr: 0, cc5m: 0, cc1h: 0, out: 0 },
      );
      const cost = s.requests.reduce(
        (a, r) => {
          const c = costOf(r, r.model);
          return { total: a.total + c.total };
        },
        { total: 0 },
      );
      const detail = {
        series,
        peak: Math.max(...series, 0),
        totals,
        cost,
        rereads: analyzeRereads([s]).offenders,
        big: analyzeBigResults([s]).top,
      };
      if (args.json) return console.log(toJson({ sessionId: s.sessionId, ...detail }));
      return console.log(renderAudit(s, detail));
    }
    case 'rules': {
      const r = generateRules(sessions, sinceTs);
      if (args.json) return console.log(toJson(r));
      if (!r.markdown) {
        return console.log(
          '\nno instructions repeated across ≥3 sessions — nothing to extract.\n',
        );
      }
      console.log('');
      console.log(
        bold(` ${r.count} repeated instructions found `) +
          dim(
            `(≈ ${fmtTok(r.retypedTokens)} tokens retyped; block costs ≈ ${fmtTok(
              r.blockTokens,
            )} once in CLAUDE.md)`,
          ),
      );
      console.log('');
      console.log(r.markdown);
      console.log('');
      console.log(dim('review, edit, then paste into your CLAUDE.md.'));
      return;
    }
    case 'distill': {
      const s = findSession(sessions, args._[1]);
      if (!s) return fail(`session not found: ${args._[1] || '(none)'}`);
      const d = distillSession(s);
      if (args.json) return console.log(toJson(d));
      console.log('');
      console.log(d.markdown);
      console.log('');
      console.log(
        dim(
          `brief ≈ ${fmtTok(d.briefTokens)} tokens vs ${fmtTok(
            d.resumeTokens,
          )} re-fed on resume · session cost so far ${fmtUsd(d.sessionCost)}`,
        ),
      );
      return;
    }
    default:
      console.error(`unknown command: ${cmd}\n`);
      console.log(HELP);
      process.exit(1);
  }
}

function cmdDemo(args) {
  const sessions = loadDemoSessions();
  const data = {
    meta: {
      sessions: sessions.length,
      projects: 1,
      days: 'synthetic demo corpus',
      logDir: '(built-in, deterministic — run `analyze` for your own logs)',
    },
    spend: analyzeSpend(sessions),
    context: analyzeContext(sessions),
    rereads: analyzeRereads(sessions),
    repeats: analyzeRepeats(sessions),
    bigResults: analyzeBigResults(sessions),
  };
  if (args.json) return console.log(toJson(data));
  console.log(renderAnalyze(data));
  console.log(
    dim(
      '  this is sample data. run `tokenforge analyze` to see your own.\n',
    ),
  );
}

function cmdCompress(args) {
  const file = args._[1];
  if (!file) return fail('usage: tokenforge compress <file.md> [--in-place]');
  let src;
  try {
    src = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return fail(`cannot read ${file}: ${e.message}`);
  }
  const r = compressMarkdown(src);
  const saved = r.beforeTokens - r.afterTokens;
  if (args.inPlace) {
    const backup = file.replace(/(\.md)?$/, '.original.md');
    fs.writeFileSync(backup, src);
    fs.writeFileSync(file, r.text);
    console.log(
      `compressed in place: ≈${fmtTok(r.beforeTokens)} → ≈${fmtTok(
        r.afterTokens,
      )} tokens (−${fmtTok(saved)}) · backup at ${path.basename(backup)}`,
    );
  } else {
    const outFile = file.replace(/(\.md)?$/, '.compressed.md');
    fs.writeFileSync(outFile, r.text);
    console.log(
      `wrote ${outFile}: ≈${fmtTok(r.beforeTokens)} → ≈${fmtTok(
        r.afterTokens,
      )} tokens (−${fmtTok(saved)})`,
    );
  }
}

function toJson(o) {
  return JSON.stringify(o, (_k, v) => (v instanceof Map ? [...v] : v), 2);
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

main();
