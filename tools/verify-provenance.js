import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const original = 'original/arbiter-online-v10.html';
// Baseline: repository root commit b95a931e66c9b58f286d6031764b8daeec4dfb37.
// The fixture also matches the recorded import digest, and COPYING matches GNU's text.
const digests = {
  [original]: '44f11422db1d6ccd4c7c0f89977cf4b6b98b376d86868bb45addc863250194ce',
  LICENSE: '7616d2ab4f6c3d68b430b82b9d078a8c0cba4f5d7ef7d362be14465b3d9dcdf2',
  COPYING: '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986',
};

function readRegularFile(root, path) {
  const file = join(root, path);
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (!info) throw new Error(`${path}: missing`);
  if (!info.isFile()) throw new Error(`${path}: expected a regular file`);
  return readFileSync(file);
}

function authorFooters(html) {
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  return Array.from(markup.matchAll(/<footer class="credit">[\s\S]*?<\/footer>/g), match => match[0]);
}

export function verifyProvenance(root) {
  const directory = join(root, 'original');
  if (!lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('original/: expected a directory');
  }
  if (readdirSync(directory).some(entry => entry !== 'arbiter-online-v10.html')) {
    throw new Error('original/: unexpected entries');
  }

  const verified = new Map();
  for (const [path, expected] of Object.entries(digests)) {
    const bytes = readRegularFile(root, path);
    if (createHash('sha256').update(bytes).digest('hex') !== expected) {
      throw new Error(`${path}: SHA-256 mismatch`);
    }
    verified.set(path, bytes);
  }

  const [expectedFooter] = authorFooters(verified.get(original).toString('utf8'));
  const footers = authorFooters(readRegularFile(root, 'index.html').toString('utf8'));
  if (!expectedFooter || footers.length !== 1 || footers[0] !== expectedFooter) {
    throw new Error('index.html: author attribution footer differs from the original');
  }
}
