// Úvodní obrazovka CADu (přání majitele 1. 1. 2027): motor v řezu, motor a motorka se otevřou ve 3D prohlížečce, postupový nástroj je pryč.
// Spuštění: E2E_BASE=http://127.0.0.1:8971 node e2e/cad-w28-uvodni-ukazky.e2e.cjs <složka>
const { chromium } = require('playwright');
const L = require('./lib/klik.cjs');
const { ok, step, S } = L.suite('cad-w28-uvodni-ukazky', process.argv[2]);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
(async () => {
  const b = await chromium.launch({ args: L.GL });
  for (const [k, o] of [['pc', { viewport: { width: 1366, height: 800 } }], ['tel', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const ctx = await b.newContext({ ...o, reducedMotion: 'reduce' });
    await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
    const p = await ctx.newPage();
    p.kind = k;
    const errs = []; const glb = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    p.on('request', (r) => { if (r.url().endsWith('.glb')) glb.push(r.url().split('/').pop()); });
    await p.goto(BASE + '/cad', { waitUntil: 'load', timeout: 240000 });
    await p.locator('[data-start-screen]').waitFor({ timeout: 120000 });
    const ids = await p.locator('[data-start-example]').evaluateAll((l) => l.map((e) => e.dataset.startExample));
    ok(ids.slice(0, 3).join() === 'motor-cut,motor,motorbike' && !ids.includes('tool'), `${k}: pořadí ukázek ${ids.join(', ')}`);
    ok(!/Postupový nástroj/.test(await p.evaluate(() => document.body.innerText)), `${k}: postupový nástroj na obrazovce není`);
    ok(!glb.length, `${k}: před kliknutím se žádný model nestahuje`);
    await p.locator('[data-start-example="motor-cut"]').scrollIntoViewIfNeeded();
    await p.waitForTimeout(1500);
    const pics = await p.locator('[data-start-example] img').evaluateAll((l) => l.slice(0, 3).map((e) => e.naturalWidth));
    ok(pics.every((w) => w > 0), `${k}: obrázky se načetly (${pics.join(', ')})`);
    await p.screenshot({ path: `${S}${k}-dlazdice.png` });
    for (const [id, cut] of [['motor-cut', '50'], ['motor', '0'], ['motorbike', null]]) await step(`${k}-${id}`, p, async () => {
      const card = p.locator(`[data-start-example="${id}"]`);
      await card.scrollIntoViewIfNeeded();
      await L.press(p, card);
      const d = p.locator(`[data-sample-dialog="${id}"]`);
      await d.locator('[data-cad-sample="ready"]').waitFor({ timeout: 90000 });
      if (cut !== null) ok((await d.locator('[data-sample-cut]').inputValue()) === cut, `${k} ${id}: řez začíná na ${cut} %`);
      ok((await d.locator('canvas').count()) === 1, `${k} ${id}: model se otevřel ve 3D`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${k} ${id}: nic nepřečnívá do strany`);
      await p.waitForTimeout(2500);
      await p.screenshot({ path: `${S}${k}-${id}.png` });
      if (id === 'motor') await p.keyboard.press('Escape'); else await L.press(p, d.getByRole('button', { name: 'Zavřít', exact: true }).first());
      await d.waitFor({ state: 'detached', timeout: 10000 });
      ok(await p.locator('[data-start-screen]').isVisible(), `${k} ${id}: po zavření zůstala úvodní obrazovka`);
    });
    ok(!errs.length, `${k}: bez chyb stránky (${errs[0] || ''})`);
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
