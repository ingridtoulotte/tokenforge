# Security Policy

## Model
TokenForge reads Claude Code session logs (`~/.claude/projects`) — files that
contain your code and conversations. Its security posture:

- **read-only** on the log directory
- **zero network I/O** of any kind
- **zero dependencies** — the supply chain is this repository
- writes only on explicit request (`compress`, which keeps a backup;
  `rules`/`distill` print to stdout)

## Reporting a vulnerability
Open a GitHub security advisory on this repository (preferred) or email the
maintainer. Please do not open public issues for vulnerabilities. Reports
involving log-content exfiltration paths are treated as critical.

## Scope notes
- Output of `rules` and `distill` can contain fragments of your prompts —
  review before committing them to a shared repo.
- `--json` output likewise contains file paths and prompt excerpts.
