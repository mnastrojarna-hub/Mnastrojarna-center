// Vlna 25, kolo 18 – posuvník stromu prvků (rollback bar, vzor ZW3D; cad/rollback.ts, manager.tsx).
//  01  PC: díl (skica, vysunutí, 2 díry) → posuvník na konci; přetažení myší za „Vysunutí 1“ → díry zašedlé (data-feature-rolled),
//      model bez děr (stav: objem, „Posuvník stromu: vrácen …“), žádný longtask > 200 ms během posunu a přepočtu
//  02  PC: úprava skici při vráceném posuvníku – nabídka prvku „Vrátit za prvek“ na Skice 1, skica otevřená klepnutím na řádek,
//      změna obdélníku, Zavřít; posuvník šipkou End na konec → vysunutí i díry dopočítané s novou skicou (objem)
//  03  PC: nový prvek při vráceném posuvníku se vloží na místo posuvníku (nad čáru); Ctrl+Z vrátí, Ctrl+Y zopakuje
//  04  PC: chybný prvek (✗) – „Vrátit sem“ postaví posuvník těsně nad něj: model platný, prvek označený ↩; Na konec = ✗ zpět
//  05  PC: export STEP z vráceného modelu = ⚠ (window.mncad.exportFile), .mncad nese polohu posuvníku a po otevření ji obnoví
//  06  telefon 390×844: panel historie, posuvník tažený prstem (dotyk CDP) → díry zašedlé, tlačítko Na konec dopočítá
// Žádná síť mimo 127.0.0.1 / localhost; hlášení na podvržený místní příjem.
// Spuštění: E2E_BASE=http://127.0.0.1:4100 node e2e/cad-w25-kolo18-rollback.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-kolo18-rollback').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4100').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const HOLE = Math.PI * 25 * 20; // Ø10, hloubka 20

async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, ...opts });
  ctx.blocked = [];
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), async (r) => { ctx.blocked.push(r.request().url()); await r.abort(); });
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = async (p) => { await p.waitForTimeout(150); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(250); };
async function step(name, fn) {
  try { await fn(); } catch (e) { ok(false, `${name}: ${String(e && e.stack || e).slice(0, 500)}`); }
}
const MODEL = ['nový díl Deska', 'skica XY: obdélník 100 60', 'vysunout 20', 'díra 10 skrz v 20 0', 'díra 10 skrz v -20 0'].join('\n');
const run = (p, t) => p.evaluate((x) => window.mncad.run(x), t);
const volume = async (p) => { const t = await run(p, 'stav'); const m = /objem ([\d\s ,.]+) cm³/.exec(t); return m ? parseFloat(m[1].replace(/[\s ]/g, '').replace(',', '.')) * 1000 : NaN; };
const rolledRows = (p) => p.$$eval('[data-feature-row]', (rs) => rs.map((r) => `${r.getAttribute('data-feature-name')}:${r.hasAttribute('data-feature-rolled') ? 'R' : '-'}`).join(' '));
const barAt = (p) => p.$eval('[data-rollbar]', (e) => Number(e.getAttribute('data-rollbar'))).catch(() => -1);
/** svislá souřadnice mezi řádkem i-1 a i (i = počet prvků nad posuvníkem) */
const gapY = (p, i) => p.$$eval('[data-feature-row]', (rs, k) => {
  const r = rs.map((x) => x.getBoundingClientRect());
  if (k <= 0) return r[0].top + 2;
  if (k >= r.length) return r[r.length - 1].bottom + 4;
  return (r[k - 1].bottom + r[k].top) / 2;
}, i);
async function startLongtasks(p) {
  await p.evaluate(() => { window.__lt = []; try { const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); po.observe({ type: 'longtask' }); window.__ltpo = po; } catch {} });
}
const longtasks = (p) => p.evaluate(() => { window.__ltpo?.disconnect(); return window.__lt || []; });

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    const ctx = await ctxOf(b);
    const p = await openCad(ctx);
    await run(p, MODEL);
    await idle(p);
    const vFull = await volume(p);

    await step('01-drag', async () => {
      ok(await barAt(p) === 4, `01: posuvník na konci (data-rollbar=${await barAt(p)})`);
      ok(Math.abs(vFull - (100 * 60 * 20 - 2 * HOLE)) < 15, `01: plný model 120000 − 2 díry (${vFull})`);
      await p.screenshot({ path: S + '01a-pc-end.png' });
      const bar = await p.$('[data-rollbar]');
      const bb = await bar.boundingBox();
      await startLongtasks(p);
      await p.mouse.move(bb.x + 30, bb.y + bb.height / 2);
      await p.mouse.down();
      const y = await gapY(p, 2);
      await p.mouse.move(bb.x + 30, (bb.y + y) / 2, { steps: 4 });
      await p.mouse.move(bb.x + 30, y, { steps: 4 });
      ok(await p.$eval('[data-rollbar]', (e) => e.hasAttribute('data-rollbar-dragging')), '01: během tažení náhled polohy (data-rollbar-dragging)');
      await p.mouse.up();
      await idle(p);
      const lt = await longtasks(p);
      ok(await barAt(p) === 2, `01: posuvník za „Vysunutí 1“ (data-rollbar=${await barAt(p)})`);
      const rows = await rolledRows(p);
      ok(rows === 'Skica 1:- Vysunutí 1:- Díra 1:R Díra 2:R', `01: díry zašedlé, nesmazané (${rows})`);
      ok(await p.$$eval('[data-feature-rolled-badge]', (x) => x.length) === 2, '01: vrácené prvky mají značku ↩');
      const t = await run(p, 'stav');
      ok(/Posuvník stromu: vrácen za prvek „Vysunutí 1“ \(2 z 4/.test(t), `01: stav hlásí posuvník (${(t.match(/Posuvník[^\n]*/) || [''])[0]})`);
      const v = await volume(p);
      ok(Math.abs(v - 120000) < 15, `01: model v čase posuvníku = deska bez děr (${v})`);
      ok(await p.locator('[data-rollbar-note]').isVisible(), '01: nad stromem upozornění s tlačítkem Na konec');
      ok(Math.max(0, ...lt) <= 200, `01: žádný longtask > 200 ms při posunu (${JSON.stringify(lt)})`);
      await p.screenshot({ path: S + '01b-pc-rolled.png' });
    });

    await step('02-sketch-edit', async () => {
      // nabídka prvku: Vrátit za prvek na Skice 1
      await p.locator('[data-feature-row][data-feature-name="Skica 1"]').click({ button: 'right' });
      await p.getByText('Vrátit za prvek (posuvník pod prvek)').click();
      await idle(p);
      ok(await barAt(p) === 1, `02: posuvník za Skicou 1 (${await barAt(p)})`);
      ok((await rolledRows(p)) === 'Skica 1:- Vysunutí 1:R Díra 1:R Díra 2:R', `02: vysunutí i díry vrácené (${await rolledRows(p)})`);
      // skicu otevřít klepnutím na řádek (skicář), změnit obdélník, zavřít
      await p.locator('[data-feature-row][data-feature-name="Skica 1"]').click();
      await p.locator('[data-sketch-close]').waitFor({ timeout: 15000 });
      await p.screenshot({ path: S + '02a-pc-sketch-rolled.png' });
      const r = await run(p, 'entita e1 w=140');
      ok(/✓/.test(r), `02: obdélník změněn ve skice při vráceném posuvníku (${r.split('\n')[0]})`);
      await p.locator('[data-sketch-close]').click();
      await idle(p);
      ok(await barAt(p) === 1, '02: úprava skici posuvníkem nepohnula');
      // posuvník klávesnicí na konec → dopočet s novou skicou
      await p.locator('[data-rollbar]').focus();
      await p.keyboard.press('End');
      await idle(p);
      ok(await barAt(p) === 4, `02: End = posuvník na konci (${await barAt(p)})`);
      const v = await volume(p);
      ok(Math.abs(v - (140 * 60 * 20 - 2 * HOLE)) < 15, `02: vysunutí i díry dopočítané s novou skicou 140 × 60 (${v})`);
      ok((await rolledRows(p)).indexOf(':R') < 0, '02: nic zašedlého');
      await p.screenshot({ path: S + '02b-pc-end-recomputed.png' });
    });

    await step('03-insert-undo', async () => {
      await p.locator('[data-feature-row][data-feature-name="Vysunutí 1"]').click({ button: 'right' });
      await p.getByText('Vrátit za prvek (posuvník pod prvek)').click();
      await idle(p);
      await run(p, 'díra 6 skrz v 0 20');
      await idle(p);
      const rows = await rolledRows(p);
      ok(rows === 'Skica 1:- Vysunutí 1:- Díra 3:- Díra 1:R Díra 2:R', `03: nová díra na místě posuvníku nad čarou (${rows})`);
      ok(await barAt(p) === 3, `03: posuvník pod novou dírou (${await barAt(p)})`);
      await p.screenshot({ path: S + '03-pc-inserted.png' });
      await p.locator('body').click({ position: { x: 700, y: 450 } }).catch(() => {});
      await p.keyboard.press('Escape');
      await p.keyboard.press('Control+z');
      await idle(p);
      ok((await rolledRows(p)) === 'Skica 1:- Vysunutí 1:- Díra 1:R Díra 2:R', `03: Ctrl+Z odebere díru, posuvník zůstane (${await rolledRows(p)})`);
      await p.keyboard.press('Control+z');
      await idle(p);
      ok(await barAt(p) === 4, `03: druhé Ctrl+Z vrátí posuvník na konec (${await barAt(p)})`);
      await p.keyboard.press('Control+y');
      await idle(p);
      ok(await barAt(p) === 2, `03: Ctrl+Y posuvník znovu vrátí (${await barAt(p)})`);
      await p.locator('[data-rollbar-end]').click();
      await idle(p);
      ok(await barAt(p) === 4, '03: tlačítko Na konec');
    });

    await step('04-error', async () => {
      await run(p, 'zaoblit 40 hrany svislé');
      await idle(p);
      ok(await p.$eval('[data-feature-row][data-feature-name="Zaoblení 1"]', (e) => e.getAttribute('data-feature-state')) === 'error', '04: zaoblení R40 je ✗');
      await p.locator('[data-feature-row][data-feature-name="Zaoblení 1"]').click({ button: 'right' });
      await p.getByText('Vrátit sem (posuvník nad prvek)').click();
      await idle(p);
      ok(await barAt(p) === 4, `04: posuvník těsně nad chybným prvkem (${await barAt(p)})`);
      const st = await p.$eval('[data-feature-row][data-feature-name="Zaoblení 1"]', (e) => `${e.getAttribute('data-feature-state')}:${e.hasAttribute('data-feature-rolled')}`);
      ok(st === 'off:true', `04: chybný prvek vrácený a označený (${st})`);
      const t = await run(p, 'stav');
      ok(!/^✗/m.test(t) && /Geometrie: platná/.test(t), '04: model nad posuvníkem platný, bez ✗');
      await p.screenshot({ path: S + '04-pc-error-above.png' });
    });

    await step('05-export-save', async () => {
      const step1 = await p.evaluate(() => window.mncad.exportFile('step'));
      ok(/posuvníkem stromu/.test(step1.warning || ''), `05: export STEP z vráceného modelu = ⚠ (${(step1.warning || '').slice(0, 140)})`);
      const m = await p.evaluate(() => window.mncad.exportFile('mncad'));
      const json = Buffer.from(m.base64, 'base64').toString('utf8');
      const d = JSON.parse(json);
      const flags = (d.doc ?? d).features.map((f) => (f.rolled ? 1 : 0)).join('');
      ok(flags === '00001', `05: .mncad nese polohu posuvníku (${flags})`);
      await run(p, 'strom na konec\nsmazat poslední');
      await idle(p);
      ok(await barAt(p) === 4, '05: posuvník na konci, chybné zaoblení smazáno');
      await p.evaluate((j) => window.mncad.setDocument(j), json);
      await idle(p);
      ok(await barAt(p) === 4 && /Zaoblení 1:R/.test(await rolledRows(p)), `05: otevřený .mncad obnoví posuvník (${await rolledRows(p)})`);
      ok(p.errs.length === 0 && ctx.blocked.length === 0, `PC: bez chyb stránky a vnějších požadavků (${p.errs.join('|')} ${ctx.blocked.join(',')})`);
    });
    await ctx.close();

    await step('06-phone', async () => {
      const c2 = await ctxOf(b, PHONE);
      const q = await openCad(c2);
      await run(q, MODEL);
      await idle(q);
      const panelBtn = q.getByRole('button', { name: 'Správce historie' });
      if (!(await q.locator('[data-rollbar]').isVisible().catch(() => false))) await panelBtn.click();
      await q.locator('[data-rollbar]').waitFor({ state: 'visible' });
      await q.screenshot({ path: S + '06a-phone-end.png' });
      const bb = await (await q.$('[data-rollbar]')).boundingBox();
      const y = await gapY(q, 2);
      const cdp = await c2.newCDPSession(q);
      const x = bb.x + 10;
      await startLongtasks(q);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: bb.y + bb.height / 2 }] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: bb.y + bb.height / 2 + ((y - bb.y - bb.height / 2) * i) / 6 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await idle(q);
      const lt = await longtasks(q);
      ok(await barAt(q) === 2, `06: posuvník tažený prstem za „Vysunutí 1“ (${await barAt(q)})`);
      ok((await rolledRows(q)) === 'Skica 1:- Vysunutí 1:- Díra 1:R Díra 2:R', `06: díry zašedlé (${await rolledRows(q)})`);
      ok(Math.abs((await volume(q)) - 120000) < 15, '06: model bez děr');
      ok(Math.max(0, ...lt) <= 200, `06: žádný longtask > 200 ms při posunu na telefonu (${JSON.stringify(lt)})`);
      await q.screenshot({ path: S + '06b-phone-rolled.png' });
      await q.locator('[data-rollbar-end]').tap();
      await idle(q);
      ok(await barAt(q) === 4 && Math.abs((await volume(q)) - (100 * 60 * 20 - 2 * HOLE)) < 15, '06: Na konec dopočítá díry');
      ok(q.errs.length === 0 && c2.blocked.length === 0, `06: bez chyb stránky a vnějších požadavků (${q.errs.join('|')} ${c2.blocked.join(',')})`);
      await c2.close();
    });
  } finally {
    await b.close();
  }
  console.log(fails ? `HOTOVO s chybami: ${fails}` : 'HOTOVO: vše ok');
})();
