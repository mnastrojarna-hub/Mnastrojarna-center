// Vlna 28 (BD28-07) – model od zákazníka: jen STEP, klikáním na PC i mobilu, smyšlený přípravek.
//  01 STEP AP242 s tolerancemi: po otevření jsou údaje rovnou u ploch a okno „Bez výkresu“ je ukáže
//  02 STEP s barvami: okno vypíše barvy a co pokrývají; význam výběrem, převzetí k plochám, zapamatování pro zákazníka
//  03 týž zákazník podruhé: program ho pozná podle barev a nabídne jeho tabulku
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-cizi-model.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-cizi-model').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const PART = ['nový díl "Přípravek"', 'kvádr 80 50 20', 'válec 16 15 v 40 25 20', 'díra 10 skrz v 15 15 20', 'díra 10 skrz v 65 35 20', 'díra M8 skrz v 15 38 20'].join('\n');

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = async (p) => { await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(900); };
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await idle(p); return l; };
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(500); };
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
const PLATE = ['nový díl "Deska"', 'kvádr 80 50 20', 'díra 10 skrz v 15 15 20', 'díra 10 skrz v 65 35 20'].join('\n');
const FACTS = ['tolerance plocha spodní základna A dosedací Ra 1,6', 'tolerance plocha "Díra 1" H7 Ra 0,8', 'tolerance plocha pravá ±0,05', 'tolerance obecná ISO 2768-mK Ra 3,2'].join('\n');
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1; }, sel);
const state = (p) => p.evaluate(() => { const d = window.mcad.getDocument(); return { name: d.name, import: d.features.some((f) => f.type === 'import'), functional: d.functional ?? [], mbd: d.mbd ?? null, colors: Object.keys(d.faceColors ?? {}).length }; });
async function step(p, file) {
  const dl = p.waitForEvent('download', { timeout: 60000 });
  await run(p, 'export step');
  await (await dl).saveAs(file);
}
async function open(p, file) {
  const name = file.replace(/^.*\//, '').replace(/\.step$/, '');
  await p.locator('input[type=file]').first().setInputFiles(file);
  await p.waitForFunction((n) => { const d = window.mcad.getDocument(); return d.name === n && d.features.some((f) => f.type === 'import'); }, name, { timeout: 90000 });
  await idle(p);
}

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const tap = name === 'telefon';
    try {
      const p = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PLATE)), `${name}: díl vznikl`);
      // soubory „od zákazníka“: jeden s barvami, druhý s tolerancemi
      const painted = await run(p, 'barva plochy válcové #d02020\nbarva plochy horní #2030d0');
      ok(!/^✗/m.test(painted), `${name}: plochy jsou obarvené`);
      const cs = `${S}${name}-barvy.step`, cs2 = `${S}${name}-barvy-2.step`, ts = `${S}${name}-tolerance.step`;
      await step(p, cs);
      fs.copyFileSync(cs, cs2);
      ok(!/^✗/m.test(await run(p, `${PART}\n${FACTS}`)), `${name}: údaje zapsané`);
      await step(p, ts);
      // 01
      await open(p, ts);
      await p.waitForSelector('[data-mbd-panel]', { timeout: 30000 });
      await p.waitForFunction(() => (window.mcad.getDocument().functional ?? []).length > 0, null, { timeout: 60000 });
      await idle(p);
      const a = await state(p);
      const tols = a.functional.filter((m) => m.tol).map((m) => m.tol).sort();
      ok(tols.includes('H7') && tols.includes('±0,05') && a.functional.some((m) => m.label === 'A') && a.functional.some((m) => m.seat), `${name} 01: údaje ze STEP jsou u ploch (${tols.join(', ')})`);
      ok(a.mbd?.general?.tol === 'ISO 2768-mK' && a.mbd?.general?.ra === 'Ra 3,2', `${name} 01: obecná tolerance načtená`);
      await p.screenshot({ path: S + name + '-01-tolerance.png' });
      // 02
      await open(p, cs);
      if (!(await p.locator('[data-mbd-panel]').count())) { await tab(p, 'Nástroje'); await ribbon(p, 'mbd', tap); }
      await p.waitForSelector('[data-mbd-file-colors="2"]', { timeout: 60000 });
      const red = '[data-mbd-file-color="#d02020"]', blue = '[data-mbd-file-color="#2030d0"]';
      ok(/Ø10/.test(await p.locator(red).innerText()) && !(await state(p)).functional.length, `${name} 02: červená pokrývá díry Ø10, model zatím bez údajů`);
      ok(await p.locator('[data-mbd-file-take]').isDisabled(), `${name} 02: bez významu nejde převzít`);
      if (tap) ok(await fits(p, '[data-mbd-panel]'), 'telefon 02: okno se vejde na šířku');
      await p.locator('[data-mbd-file-colors]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-02-barvy.png' });
      await p.locator(`${red} [data-mbd-file-when]`).selectOption('fit:H7'); await idle(p);
      await p.locator(`${blue} [data-mbd-file-when]`).selectOption('seat'); await idle(p);
      ok((await p.locator('[data-mbd-file-known="2"]').count()) === 1, `${name} 02: obě barvy mají význam`);
      await hit(p, '[data-mbd-file-take]', tap); await idle(p);
      const c = await state(p);
      ok(c.functional.filter((m) => m.tol === 'H7').length === 2 && c.functional.filter((m) => m.seat).length === 1, `${name} 02: převzato H7 na dvě díry a dosedací plocha`);
      await p.locator('[data-mbd-customer]').fill('Vzorový zákazník');
      await hit(p, '[data-mbd-customer-save]', tap); await idle(p);
      ok(!(await p.locator('[data-mbd-msg="error"]').count()), `${name} 02: tabulka zákazníka uložená`);
      await p.screenshot({ path: S + name + '-03-prevzato.png' });
      // 03
      await open(p, cs2);
      if (!(await p.locator('[data-mbd-panel]').count())) { await tab(p, 'Nástroje'); await ribbon(p, 'mbd', tap); }
      await p.waitForSelector('[data-mbd-customer-best]', { timeout: 60000 });
      ok(/Vzorový zákazník/.test(await p.locator('[data-mbd-file-colors]').innerText()), `${name} 03: zákazník poznaný podle barev`);
      await p.screenshot({ path: S + name + '-04-poznany.png' });
      await hit(p, '[data-mbd-customer-best]', tap); await idle(p);
      await hit(p, '[data-mbd-file-take]', tap); await idle(p);
      ok((await state(p)).functional.filter((m) => m.tol === 'H7').length === 2, `${name} 03: dvě klepnutí a údaje jsou u ploch`);
      ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
      await p.context().close();
    } catch (e) {
      ok(false, `${name}: ${String(e).slice(0, 700)}`);
      for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: S + name + '-chyba.png' }).catch(() => {});
      for (const c of b.contexts()) await c.close().catch(() => {});
    }
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE V POŘÁDKU');
})();
