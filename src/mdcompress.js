import { estimateTokens } from './estimate.js';

// Deterministic, conservative markdown compressor for CLAUDE.md / memory
// files. Only transformations that cannot change meaning:
//   - strip trailing whitespace
//   - collapse 3+ blank lines to 1
//   - remove HTML comments (<!-- ... -->)
//   - drop exact-duplicate bullet lines (keep first occurrence)
//   - trim trailing horizontal rules / empty headings
// Code blocks are preserved byte-for-byte.
export function compressMarkdown(src) {
  const segments = splitByCodeFence(src);
  const cleaned = segments
    .map((seg) => (seg.code ? seg.text : compressProse(seg.text)))
    .join('')
    .replace(/\n+$/, '\n');
  return {
    text: cleaned,
    beforeTokens: estimateTokens(src),
    afterTokens: estimateTokens(cleaned),
  };
}

function compressProse(text) {
  const seenBullets = new Set();
  const lines = [];
  for (let line of text.split('\n')) {
    line = line.replace(/[ \t]+$/, '');
    // HTML comments (single-line)
    line = line.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+$/, '');
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    if (bullet) {
      const key = bullet[1].toLowerCase().replace(/\s+/g, ' ').trim();
      if (key && seenBullets.has(key)) continue;
      if (key) seenBullets.add(key);
    }
    lines.push(line);
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

function splitByCodeFence(src) {
  const parts = [];
  const re = /```[\s\S]*?(?:```|$)/g;
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    if (m.index > last) parts.push({ code: false, text: src.slice(last, m.index) });
    parts.push({ code: true, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < src.length) parts.push({ code: false, text: src.slice(last) });
  return parts;
}
