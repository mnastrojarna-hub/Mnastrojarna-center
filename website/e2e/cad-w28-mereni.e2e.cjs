// Vlna 28 (BD28-10) – měření dílu bez výkresu: jen klikáním, PC i mobil.
//  01 znaky k měření · 02 prázdný protokol · 03 zápis hodnot a vyhodnocení · 04 barva ve 3D · 05 nesmysl a oprava · 06 druhý kus · 07 PDF a CSV
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-mereni.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-mereni').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PART = ['nový díl "Deska"', 'kvádr 80 50 20', 'díra 10 skrz v 15 15 20', 'díra 10 skrz v 65 35 20', 'díra závit M6 hloubka 12 v 40 25 20', 'tolerance plocha "Díra 1" H7', 'tolerance plocha "Díra 2" H7', 'tolerance plocha horní Ra 1,6', 'tolerance obecná ISO 2768-mK Ra 3,2'].join('\n');

async function openCad(b, opts, url) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(url || BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  if (!url) {
    const cont = p.getByText(/Pokračovat v práci/).first();
    if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  }
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.keyboard.press('Escape').catch(() => {});
  return { ctx, p };
}
const run = (p, text) => p.evaluate(async (t) => { const r = await window.mcad.run(t); return typeof r === 'string' ? r : JSON.stringify(r); }, text);
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(500); };
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
const files = async (p, n, act) => {
  const got = [];
  const on = (d) => got.push(d);
  p.on('download', on);
  await act();
  for (let i = 0; i < 120 && got.length < n; i++) await p.waitForTimeout(500);
  p.off('download', on);
  return got;
};

/** kolik bodů obrazovky má barvu výsledku; proužky v okně měření jsou o řád menší než plocha dílu */
const paint = async (p) => {
  const png = (await p.screenshot()).toString('base64');
  return p.evaluate(async (d) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const a = x.getImageData(0, 0, c.width, c.height).data; let green = 0, red = 0;
    for (let i = 0; i < a.length; i += 4) {
      const [R, G, B] = [a[i], a[i + 1], a[i + 2]];
      if (G > 60 && G > R * 1.12 && G > B * 1.12) green++;
      if (R > 90 && R > G * 2.6 && R > B * 2.6) red++;
    }
    return { green, red };
  }, png);
};

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
      if (process.env.ONLY && process.env.ONLY !== name) continue;
      const tap = !!opts.isMobile;
      const { ctx, p } = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl s tolerancemi vznikl`);
      await p.waitForTimeout(1500);
      await tab(p, 'Nástroje');
      await ribbon(p, 'mbd', tap);
      const sec = p.locator('[data-mbd-measure]');
      await sec.waitFor();
      await hit(p, '[data-mbd-measure] > summary', tap);
      const rows = p.locator('[data-mbd-char]');
      ok((await rows.count()) === 4, `${name} 01: čtyři znaky k měření (${(await rows.allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' | ')})`);
      const blank = await files(p, 1, () => hit(p, '[data-mbd-measure-pdf]', tap));
      ok(blank.length === 1 && /mereni\.pdf$/.test(blank[0].suggestedFilename()), `${name} 02: prázdný protokol k vyplnění`);
      const before = await paint(p);
      const row = (t, n = 0) => p.locator('[data-mbd-char]').filter({ hasText: t }).nth(n);
      const type = async (l, v) => { const i = l.locator('[data-mbd-measure-value]'); await i.scrollIntoViewIfNeeded(); await i.fill(v); await i.press('Enter'); await p.waitForFunction(() => !document.querySelector('[data-mbd-measure-value]')?.readOnly); await p.waitForTimeout(400); };
      const st = (l) => l.getAttribute('data-mbd-char-state');
      await type(row('Ø10 H7', 0), '10+0,008');
      await type(row('Ø10 H7', 1), '10,02');
      await type(row('Ra 1,6'), '1,2');
      ok((await st(row('Ø10 H7', 0))) === 'ok' && (await st(row('Ø10 H7', 1))) === 'bad' && (await st(row('Ra 1,6'))) === 'ok', `${name} 03: hodnoty se hned vyhodnotí`);
      await hit(p, '[data-mbd-go="ok"]', tap);
      await p.waitForTimeout(500);
      ok(/Nevyhovuje/.test(await p.locator('[data-mbd-measure-result]').innerText()), `${name} 03: výsledek kusu je nevyhovuje`);
      await p.waitForTimeout(1500);
      const after = await paint(p);
      ok(after.green > before.green + 15000, `${name} 04: horní plocha ve 3D zezelenala (${before.green} → ${after.green})`);
      await p.screenshot({ path: `${S}${name}-01-mereni.png` });
      // nesmysl zůstane rozepsaný a okno řekne proč
      await type(row('Ra 1,6'), 'abc');
      ok((await row('Ra 1,6').locator('[data-mbd-measure-value]').inputValue()) === 'abc' && (await st(row('Ra 1,6'))) === 'ok', `${name} 05: nesmyslná hodnota se nezapíše`);
      await type(row('Ra 1,6'), '1,2');
      await type(row('Ø10 H7', 1), '10,01');
      ok((await sec.getAttribute('data-mbd-measure')) === 'ok', `${name} 05: po opravě hodnoty kus vyhovuje`);
      // druhý kus začíná prázdný
      await p.locator('[data-mbd-measure-piece]').selectOption({ value: '1' });
      await p.waitForTimeout(300);
      ok((await p.locator('[data-mbd-char-state="open"]').count()) === 4, `${name} 06: nový kus začíná prázdný`);
      const pdf = await files(p, 1, () => hit(p, '[data-mbd-measure-pdf]', tap));
      if (pdf[0]) await pdf[0].saveAs(`${S}${name}-protokol.pdf`);
      const csv = await files(p, 1, () => hit(p, '[data-mbd-measure-csv]', tap));
      if (csv[0]) await csv[0].saveAs(`${S}${name}-protokol.csv`);
      ok(pdf.length === 1 && csv.length === 1 && /10,008/.test(fs.readFileSync(`${S}${name}-protokol.csv`, 'utf8')), `${name} 07: protokol PDF a tabulka CSV s hodnotami`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: okno se vejde na šířku`);
      ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `CHYB: ${fails}` : 'VŠE V POŘÁDKU');
})();
