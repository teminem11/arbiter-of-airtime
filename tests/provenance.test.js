import assert from 'node:assert/strict';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifyProvenance } from '../tools/verify-provenance.js';

const source = fileURLToPath(new URL('../', import.meta.url));
const original = 'original/arbiter-online-v10.html';
const protectedFiles = [original, 'LICENSE', 'COPYING'];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'arbiter-provenance-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'original'));
  for (const file of [...protectedFiles, 'index.html']) {
    copyFileSync(join(source, file), join(root, file));
  }
  return root;
}

test('approved source, licenses and author footer pass the provenance check', () => {
  assert.doesNotThrow(() => verifyProvenance(source));
});

for (const file of protectedFiles) {
  test(`provenance rejects deletion of ${file}`, t => {
    const root = fixture(t);
    unlinkSync(join(root, file));
    assert.throws(() => verifyProvenance(root), { message: `${file}: missing` });
  });

  test(`provenance rejects modification of ${file}`, t => {
    const root = fixture(t);
    appendFileSync(join(root, file), '\n');
    assert.throws(() => verifyProvenance(root), { message: `${file}: SHA-256 mismatch` });
  });
}

test('provenance rejects unexpected additions to original/', t => {
  const root = fixture(t);
  mkdirSync(join(root, 'original', 'other'));
  assert.throws(() => verifyProvenance(root), /original\/: unexpected entries/);
});

test('provenance rejects the author footer being commented out even when the name remains in the source', t => {
  const root = fixture(t);
  const index = join(root, 'index.html');
  const html = readFileSync(index, 'utf8');
  const footer = /<footer class="credit">[\s\S]*?<\/footer>/;
  assert.match(html, footer);
  writeFileSync(index, html.replace(footer, '<!-- $& -->'));
  assert.throws(() => verifyProvenance(root), /index\.html: author attribution footer differs from the original/);
});

test('provenance rejects removal of the creator credit without removing the copyright', t => {
  const root = fixture(t);
  const index = join(root, 'index.html');
  const html = readFileSync(index, 'utf8');
  const credit = '<b>Leonid V. Postnov</b>';
  assert.ok(html.includes(credit));
  writeFileSync(index, html.replace(credit, ''));
  assert.throws(() => verifyProvenance(root), /index\.html: author attribution footer differs from the original/);
});
