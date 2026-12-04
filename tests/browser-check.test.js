import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const runner = fileURLToPath(new URL('../tools/browser-check.js', import.meta.url));

test('browser smoke reports missing managed Chromium as a prerequisite failure', () => {
  const cache = mkdtempSync(join(tmpdir(), 'arbiter-empty-browser-cache-'));
  try {
    const result = spawnSync(process.execPath, [runner], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: cache },
      encoding: 'utf8',
      timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.match(result.stderr, /Playwright-managed Chromium is missing/);
    assert.match(result.stderr, /npx playwright install chromium/);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});
