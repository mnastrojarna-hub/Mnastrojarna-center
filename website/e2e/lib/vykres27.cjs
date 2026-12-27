// Společné kroky e2e výkresu z modelu (vlna 27): otevření CADu, nový výkres, klik do pohledu, na text listu a do okna nastavení.
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w27-vykres').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  // ukládání jako stažení (bez systémového okna)
  await ctx.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mncad.run(x), t)); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1000); return l; };
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
async function newDrawing(p, tap) {
  await p.evaluate(() => { const row = document.querySelector('[data-ribbon]').previousElementSibling; [...row.querySelectorAll('button')].find((x) => /^Výkres$/.test(x.innerText.trim())).click(); });
  await p.waitForTimeout(400);
  const btn = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
  if (tap) await btn.tap(); else await btn.click();
  await settle(p);
}

const DIL = ['nový díl "Držák"', 'kvádr 80 40 50', 'díra 12 skrz v 20 20', 'materiál 1.0570'].join('\n');
const press = async (p, sel, tap) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(350); };
/** přepočet listu po změně nastavení */
const calc = async (p) => { await p.waitForTimeout(500); await p.waitForFunction(() => !/Přepočítávám/.test(document.querySelector('[data-drawing-status]')?.innerText ?? ''), null, { timeout: 90000 }); await p.waitForTimeout(500); };
/** poloha bodu pohledu na obrazovce; fx, fy = podíl šířky a výšky pohledu (mimo 0–1 = vedle) */
const at = (p, key, fx, fy) => p.evaluate(([k, x, y]) => {
  const el = document.querySelector('[data-sheet]');
  const v = JSON.parse(el.dataset.views).find((q) => q.key === k);
  if (!v) return null;
  const svg = el.querySelector('div > svg');
  const r = svg.getBoundingClientRect();
  const z = r.width / svg.viewBox.baseVal.width;
  return [r.left + (v.px + v.w * v.s * x) * z, r.top + (v.py + v.h * v.s * y) * z];
}, [key, fx, fy]);
const pt = async (p, q, tap) => { if (tap) await p.touchscreen.tap(q[0], q[1]); else { await p.mouse.move(q[0], q[1]); await p.mouse.click(q[0], q[1]); } await p.waitForTimeout(350); };
const click = async (p, key, fx, fy, tap) => pt(p, await at(p, key, fx, fy), tap);
/** klik na text listu (kóta, značka) */
const clickText = async (p, re, tap) => {
  const q = await p.evaluate((s) => { const r = new RegExp(s); const t = [...document.querySelectorAll('[data-sheet] div > svg text')].find((x) => r.test(x.textContent.trim())); if (!t) return null; const b = t.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, re.source);
  if (!q) throw new Error('na listu není text ' + re);
  await pt(p, q, tap);
};
const views = (p) => p.evaluate(() => JSON.parse(document.querySelector('[data-sheet]').dataset.views));
const shot = (p, n) => p.screenshot({ path: S + n + '.png' });
const win = (p, id) => p.locator(`[data-dw-win="${id}"]`).isVisible().catch(() => false);
const fill = async (p, sel, v) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.fill(v); await l.press('Enter'); await l.blur(); await p.waitForTimeout(400); };
const close = async (p, tap) => { const l = p.locator('[data-dw-win]').first(); if (await l.isVisible().catch(() => false)) await (tap ? p.locator('.cad-panel .cad-okno-hlava button') : p.locator('.cad-dw-okno .cad-okno-hlava button')).last().click(); await p.waitForTimeout(300); };

module.exports = { chromium, S, BASE, GL, ok, PHONE, openCad, run, settle, texts, newDrawing, DIL, press, calc, at, pt, click, clickText, views, shot, win, fill, close, failed: () => fails };
