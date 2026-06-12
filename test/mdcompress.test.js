import test from 'node:test';
import assert from 'node:assert/strict';
import { compressMarkdown } from '../src/mdcompress.js';

test('collapses blank runs, strips comments and duplicate bullets', () => {
  const src = [
    '# Rules',
    '',
    '',
    '',
    '- always use tabs   ',
    '- always use tabs',
    '- prefer small commits',
    '<!-- internal note -->',
    '',
    'done',
    '',
  ].join('\n');
  const r = compressMarkdown(src);
  assert.ok(!r.text.includes('internal note'));
  assert.ok(!/\n{3,}/.test(r.text));
  assert.equal((r.text.match(/always use tabs/g) || []).length, 1);
  assert.ok(r.text.includes('prefer small commits'));
  assert.ok(r.afterTokens <= r.beforeTokens);
});

test('code blocks are preserved byte-for-byte', () => {
  const code = '```js\nconst x = 1;   \n\n\n\nconst y = 2;\n```';
  const src = `before\n\n\n\n${code}\n\n\n\nafter`;
  const r = compressMarkdown(src);
  assert.ok(r.text.includes(code));
});

test('compression is idempotent', () => {
  const src = '# A\n\n\n- x\n- x\n<!-- c -->\ntext\n\n\n\n';
  const once = compressMarkdown(src).text;
  const twice = compressMarkdown(once).text;
  assert.equal(once, twice);
});
