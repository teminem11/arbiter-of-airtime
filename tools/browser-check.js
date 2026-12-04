import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { createDevServer } from './serve.js';

// The Chromium channel uses the managed executable, not the headless shell.
try {
  await fs.access(chromium.executablePath());
} catch (error) {
  if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  console.error('Browser smoke: Playwright-managed Chromium is missing. Run `npx playwright install chromium` with the same browser cache settings.');
  process.exit(2);
}

const server = createDevServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({channel:'chromium',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  await fs.mkdir(new URL('../test-results/',import.meta.url),{recursive:true});
  for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
    const context = await browser.newContext({viewport});
    await context.route('https://fonts.googleapis.com/**',route=>route.fulfill({body:'',contentType:'text/css'}));
    await context.route('https://fonts.gstatic.com/**',route=>route.abort());
    // CDN is deliberately excluded: this check exercises browser module loading,
    // UI and controls, not PeerJS or real WebRTC.
    await context.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({body:'',contentType:'text/javascript'}));
    const pages = [await context.newPage(),await context.newPage()];
    const errors=[];
    for (const page of pages) page.on('pageerror',e=>errors.push(String(e)));
    await pages[0].goto(base+'/original/arbiter-online-v10.html');
    await pages[1].goto(base+'/');
    for (const page of pages) {
      await page.locator('#lobbyHost').waitFor({state:'visible'});
      const footer = page.locator('footer.credit');
      for (const credit of ['Leonid V. Postnov', '© 2026 Leonid V. Postnov']) {
        const notice = footer.getByText(credit, {exact: !credit.startsWith('©')});
        assert.ok(await notice.isVisible(), `Visible attribution: ${credit}`);
      }
    }
    assert.equal(await pages[1].evaluate(()=>document.compatMode),await pages[0].evaluate(()=>document.compatMode));
    assert.deepEqual(await pages[0].screenshot(),await pages[1].screenshot(),`lobby pixels ${viewport.width}`);
    for (const page of pages) await page.locator('[data-tab="cfg"]').click();
    assert.deepEqual(await pages[0].screenshot(),await pages[1].screenshot(),`settings pixels ${viewport.width}`);
    for (const page of pages) {
      await page.locator('#bAdd').click();
      assert.equal(await page.locator('#pairs tr').count(),3);
      await page.locator('[data-del="2"]').click();
      assert.equal(await page.locator('#pairs tr').count(),2);
      await page.locator('#bApply').click();
      await page.locator('[data-tab="cfg"]').click();
      assert.equal(await page.locator('#zt').inputValue(),'5');
      await page.screenshot({path:new URL(`../test-results/${page===pages[0]?'original':'refactored'}-${viewport.width}.png`,import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
    }
    assert.deepEqual(errors,[]);
    for (const role of ['1','2']) {
      await pages[1].goto(base+`/#r=smoke&s=${role}`);
      await pages[1].reload();
      await pages[1].locator('#lobbyGuest').waitFor({state:'visible'});
      assert.ok((await pages[1].locator('#guestTitle').textContent()).includes(role));
      await pages[1].waitForTimeout(150);
    }
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`Browser passed: ${viewport.width}px, identical lobby/settings pixels, configuration controls, both guest routes.`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
