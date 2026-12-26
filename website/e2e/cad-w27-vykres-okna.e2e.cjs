// Vlna 27 (VM27-02 až VM27-09): výkres z modelu jen klikáním – pás výkresu, okno pohledu, kóty a značky (PC 1500×950, telefon 390×844).
//  01 promítnutý pohled (klik na pohled, klik na stranu), ISO pohled (natočení, vzhled, otočení, měřítko), přesun pohledu tažením
//  02 poloviční řez, otočení řezu, detail oknem s vlastním měřítkem, výřez pohledu
//  03 kóta: teoretická, tolerance se znaménky (−/−, prohozené meze), desetinná místa
//  04 značka svaru, stav hrany a drsnost klikem na hranu a nastavení v okně
//  05 změna modelu označí kóty na listu; kóta → model a prvek modelu → výkres
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-okna.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w27-vykres-okna').replace(/\/?$/, '/');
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

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await run(p, DIL);
  await newDrawing(p, tap);
  ok(await p.locator('[data-drawing-bar]').isVisible(), `${name}: pás výkresu je vidět`);
  /** část zkoušky: chyba v jedné nezastaví ostatní, po ní se zavře okno i nástroj */
  const part = async (id, fn) => {
    try { await fn(); } catch (e) {
      ok(false, `${name} ${id}: ${String(e).slice(0, 400)}`);
      await shot(p, `${name}-${id}-chyba`);
      if (await p.locator('[data-drawing-workspace]').count()) await close(p, tap).catch(() => {});
    }
  };
  // 01 pohledy
  await part('01', async () => {
  const n0 = (await views(p)).map((v) => v.key);
  await press(p, '[data-view-tool="project"]', tap);
  await click(p, 'front', 0.5, 0.5, tap);
  const free = !n0.includes('left') ? 1.25 : -0.25;
  await click(p, 'front', free, 0.5, tap);
  await calc(p);
  const n1 = (await views(p)).map((v) => v.key);
  ok(n1.some((k) => ['left', 'right'].includes(k)) && !(await p.locator('[data-view-tool-active]').count()), `${name}: promítnutý bokorys (${n0.join(' ')} → ${n1.join(' ')})`);
  await press(p, '[data-dw="iso"]', tap);
  await calc(p);
  ok(await win(p, 'iso'), `${name}: ISO pohled otevřel své okno`);
  await press(p, '[data-dw-volba="iso-dir"] button >> nth=2', tap);
  await press(p, '[data-dw-volba="iso-style"] [data-v="shaded"]', tap);
  await press(p, '[data-dw-act="rot+"]', tap);
  await p.locator('[data-dw-win] [data-dw-scale="view"]').selectOption('0.5');
  await calc(p);
  ok(await p.locator('[data-sheet] div > svg image').count() === 1, `${name}: ISO pohled je stínovaný`);
  ok((await texts(p)).some((t) => /1:2/.test(t)), `${name}: vlastní měřítko ISO je na listu`);
  ok(await p.locator('[data-dw-num="rot"]').inputValue() === '90', `${name}: otočení 90°`);
  await shot(p, name + '-01-iso');
  await close(p, tap);
  await click(p, 'front', 0.5, 0.35, tap);
  ok(await win(p, 'front'), `${name}: klik na pohled otevřel jeho nastavení`);
  if (!tap) {
    const a = await at(p, 'front', 0.5, 0.35);
    const v0 = (await views(p)).find((v) => v.key === 'front');
    await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 20, a[1], { steps: 4 }); await p.mouse.move(a[0] + 40, a[1], { steps: 4 }); await p.mouse.up();
    await calc(p);
    const v1 = (await views(p)).find((v) => v.key === 'front');
    ok(v1.px > v0.px + 3, `${name}: pohled posunutý tažením (${v0.px.toFixed(1)} → ${v1.px.toFixed(1)})`);
  } else {
    const v0 = (await views(p)).find((v) => v.key === 'front');
    await press(p, '[data-dw-move] [data-by="5 0"]', tap); await calc(p);
    const v1 = (await views(p)).find((v) => v.key === 'front');
    ok(v1.px > v0.px + 3, `${name}: pohled posunutý šipkou`);
  }
  await press(p, '[data-dw-move] [data-by="0"]', tap); await calc(p);
  await close(p, tap);
  });
  // 02 řez, detail oknem, výřez
  await part('02', async () => {
  await press(p, '[data-dw="half"]', tap);
  await calc(p);
  ok(await win(p, 'section') && (await texts(p)).some((t) => /A.A/.test(t)), `${name}: poloviční řez jedním klikem a jeho okno`);
  await press(p, '[data-dw-volba="sec-kind"] [data-v="full"]', tap); await calc(p);
  await press(p, '[data-dw-act="flip"]', tap); await calc(p);
  ok(/původní/.test(await p.locator('[data-dw-act="flip"]').innerText()), `${name}: řez otočený z druhé strany`);
  await close(p, tap);
  await press(p, '[data-view-tool="dwin"]', tap);
  await click(p, 'section', 0.55, 0.1, tap); await click(p, 'section', 0.95, 0.6, tap);
  await calc(p);
  ok(await p.locator('[data-dw-win^="detail:"]').isVisible().catch(() => false), `${name}: detail oknem vložen a vybrán`);
  await p.locator('[data-dw-win] [data-dw-scale="view"]').selectOption('2'); await calc(p);
  ok((await texts(p)).some((t) => /2:1/.test(t)), `${name}: detail v měřítku 2:1`);
  await shot(p, name + '-02-rez-detail');
  await close(p, tap);
  const vk = (await views(p)).map((v) => v.key).find((k) => ['top', 'left', 'right'].includes(k));
  const w0 = (await views(p)).find((v) => v.key === vk).w;
  await press(p, '[data-view-tool="crop"]', tap);
  await click(p, vk, 0.02, 0.02, tap); await click(p, vk, 0.6, 0.97, tap);
  await calc(p);
  ok((await views(p)).find((v) => v.key === vk).w < w0 * 0.8 && (await win(p, vk)), `${name}: výřez pohledu ${vk}`);
  await press(p, '[data-dw-act="crop-off"]', tap); await calc(p);
  ok(Math.abs((await views(p)).find((v) => v.key === vk).w - w0) < 0.1, `${name}: celý pohled zpět`);
  await close(p, tap);
  });
  // 03 kóta
  await part('03', async () => {
  await run(p, 'kótovat'); await calc(p);
  await clickText(p, /^50$/, tap);
  ok(await win(p, 'dim'), `${name}: klik na kótu otevřel její nastavení`);
  await press(p, '[data-dw-volba="role"] [data-v="basic"]', tap);
  await shot(p, name + '-03-teoreticka');
  await press(p, '[data-dw-volba="role"] [data-v="none"]', tap);
  await press(p, '[data-dw-volba="tol-kind"] [data-v="dev"]', tap);
  await press(p, '[data-dw-volba="tol-form"] [data-v="mm"]', tap);
  ok(/−0,05[^]*−0,1/.test((await texts(p)).join(' ')), `${name}: tolerance −0,05/−0,1 na listu`);
  await press(p, '[data-dw-sign="lower"]', tap);
  ok(await p.locator('[data-dw-tol-err]').isVisible().catch(() => false), `${name}: prohozené meze okno ohlásí`);
  await press(p, '[data-dw-act="tol-swap"]', tap);
  ok(!(await p.locator('[data-dw-tol-err]').count()) && /\+0,1/.test((await texts(p)).join(' ')), `${name}: Prohodit meze → +0,1/−0,05`);
  await press(p, '[data-dw-volba="places"] [data-v="2"]', tap);
  ok((await texts(p)).some((t) => /^50,00/.test(t)), `${name}: dvě desetinná místa`);
  await shot(p, name + '-03-tolerance');
  await close(p, tap);
  });
  // 04 značky
  await part('04', async () => {
  await press(p, '[data-ann-tool="weld"]', tap);
  await click(p, 'front', 0, 0.8, tap); await click(p, 'front', -0.12, 0.62, tap);
  ok(await win(p, 'weld'), `${name}: značka svaru vložená, okno otevřené`);
  await press(p, '[data-dw-volba="weld-kind"] [data-v="V"]', tap);
  await press(p, '[data-dw-volba="weld-kind"] [data-v="fillet"]', tap);
  await fill(p, '[data-dw-num="weld-size"]', '5');
  await press(p, '[data-dw-check="weld-allAround"]', tap);
  ok((await texts(p)).some((t) => /a5/.test(t)), `${name}: svar a5`);
  await shot(p, name + '-04-svar');
  await close(p, tap);
  await press(p, '[data-ann-tool="edge"]', tap);
  await click(p, 'front', 1, 0.2, tap); await click(p, 'front', 1.12, 0.1, tap);
  ok(await win(p, 'edge'), `${name}: stav hrany vložený`);
  await press(p, '[data-dw-volba="edge"] [data-v="+0,3"]', tap);
  ok((await texts(p)).some((t) => /\+0,3/.test(t)), `${name}: otřep +0,3 na listu`);
  await close(p, tap);
  });
  // 05 změna modelu a vazba na 3D
  await part('05', async () => {
  await run(p, 'upravit "Kvádr 1" size=100;40;50'); await calc(p);
  const rc = p.locator('[data-drawing-recompute], [data-outdated-recompute], button:has-text("Přepočítat výkres")').first();
  if (await rc.isVisible().catch(() => false)) { if (tap) await rc.tap(); else await rc.click(); await calc(p); }
  ok(await p.locator('[data-sheet-changes]').isVisible().catch(() => false) && /80 → 100|80.*→.*100/s.test(await p.locator('[data-sheet-changes]').innerText()), `${name}: změna modelu 80 → 100 je na listu označená`);
  await shot(p, name + '-05-zmena');
  await press(p, '[data-changes-done]', tap);
  ok(!(await p.locator('[data-sheet-changes]').count()), `${name}: vzato na vědomí`);
  await clickText(p, /^100$/, tap);
  await press(p, '[data-dw-act="show3d"]', tap);
  await p.waitForFunction(() => !document.querySelector('[data-drawing-workspace]'), null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  ok(/označeno v modelu/.test(await p.evaluate(() => document.body.innerText)), `${name}: kóta 100 označená v modelu`);
  await shot(p, name + '-05-model');
  ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
  if (!tap) {
    await p.getByText('Kvádr 1', { exact: true }).first().click({ button: 'right' });
    await p.getByText('Ukázat na výkrese', { exact: true }).first().click();
    await settle(p);
    await p.waitForTimeout(1200);
    ok(Number(await p.locator('[data-ann-selection]').getAttribute('data-ann-selection').catch(() => 0)) >= 1, `${name}: prvek modelu našel své kóty na výkrese`);
    await shot(p, name + '-05-zpet');
  }
  });
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [n, o, t] of [['PC', {}, false], ['telefon', PHONE, true]]) {
    if (process.env.ONLY && process.env.ONLY !== n) continue;
    try { await flow(b, n, o, t); } catch (e) { ok(false, `${n}: ${String(e).slice(0, 600)}`); for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: S + n + '-chyba.png' }).catch(() => {}); for (const c of b.contexts()) await c.close(); }
  }
  await b.close();
  console.log(fails ? `NEPROŠLO ${fails}` : 'VŠE OK');
})();
