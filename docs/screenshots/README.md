# Screenshots

The README hero is [`analyze.svg`](analyze.svg) — a hand-built, version-controlled
SVG terminal card that renders crisply on GitHub at any zoom (no binary blob, no
capture step, regenerates trivially if the layout changes). It mirrors the output
of `tokenforge demo`.

## Optional: real terminal captures

If you want PNG captures (e.g. for a social-media thread), grab them in a real
terminal — ANSI color, dark theme, ~100 columns:

| File | Command to capture |
|---|---|
| `dashboard.png` | `tokenforge demo` |
| `audit.png` | `tokenforge audit latest` |
| `rules.png` | `tokenforge rules` |

Capture against the demo corpus (`tokenforge demo`) or your own logs **after
reviewing for private paths/prompt fragments** — real output can contain file
names and prompt excerpts.
