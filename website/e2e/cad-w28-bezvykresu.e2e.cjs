// Vlna 28 – okno „Bez výkresu“ klikáním (PC 1500×950 i telefon 390×844), smyšlený přípravek.
//  01 Nástroje › Bez výkresu: návrhy jsou jen návrhy, model bez údajů; klepnutí na plochu a význam jedním klepnutím
//  02 návrh se potvrdí a jiný odmítne; legenda s počty ploch, klepnutí na řádek vybere plochy v modelu
//  03 tabulka: nový význam, firemní tabulka; 04 změna modelu: barvy zůstanou na správných plochách
//  05 výkres: po změně tolerance pruh, list se sám nezmění, tlačítko ho aktualizuje; 06 STEP s barvami a legendou
//  07 kontrola bez výkresu: co chybí, klepnutí označí plochy, obecná tolerance jedním klepnutím, soubor pro dílnu
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-bezvykresu.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-bezvykresu').replace(/\/?$/, '/');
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
const doc = (p) => p.evaluate(() => { const d = window.mcad.getDocument(); return { functional: d.functional ?? [], mbd: d.mbd ?? null, features: d.features.map((f) => ({ id: f.id, name: f.name })) }; });
const legend = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-mbd-legend-row]')].map((x) => [x.getAttribute('data-mbd-legend-row'), Number(x.getAttribute('data-mbd-legend-count'))])));
const at3d = (p, q) => p.evaluate((v) => window.mcadTest.screenOfPoint(v), q);
/** barva bodu 3D okna z obrázku stránky */
async function pixel(p, q) {
  const s = await at3d(p, q);
  const png = await p.screenshot({ clip: { x: Math.round(s.x) - 1, y: Math.round(s.y) - 1, width: 3, height: 3 }, scale: 'css' });
  return p.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 3; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3); }, png.toString('base64'));
}
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1; }, sel);
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1500);
};
/** výkres otevře běh sám (se zpožděním), jinak tlačítko pásu */
const openSheet = async (p, tap) => {
  if (await p.waitForSelector('[data-drawing-workspace]', { timeout: 10000 }).catch(() => null)) return;
  await tab(p, 'Výkres');
  await hit(p, '[data-ribbon] [data-tip-id="drw"] button', tap);
};

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
    const tap = name === 'telefon';
    try {
      const p = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl vznikl`);
      await run(p, 'pohled iso');
      // 01
      await tab(p, 'Nástroje');
      await ribbon(p, 'mbd', tap);
      await p.waitForSelector('[data-mbd-panel][data-mbd-state="off"]', { timeout: 30000 });
      ok((await p.locator('[data-mbd-proposal]').count()) === 4 && !(await doc(p)).functional.length, `${name} 01: čtyři návrhy, v modelu zatím žádný údaj`);
      if (tap) ok(await fits(p, '[data-mbd-panel]'), 'telefon 01: okno se vejde na šířku');
      await p.screenshot({ path: S + name + '-01-navrhy.png' });
      const pt = await at3d(p, [75, 8, 20]);
      const clear = await p.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, pt);
      ok(clear === 'CANVAS', `${name} 01: horní plocha dílu není oknem zakrytá (${clear})`);
      if (tap) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y);
      await p.waitForSelector('[data-mbd-quick="dosedací"]');
      const face = await p.locator('[data-mbd-face]').getAttribute('data-mbd-face');
      await p.screenshot({ path: S + name + '-02-plocha.png' });
      await p.waitForTimeout(800);
      ok(!(await p.getByText('Celé těleso', { exact: false }).filter({ visible: true }).count()), `${name} 01: rychlá nabídka plochy okno nezakrývá`);
      const h = await p.locator('[data-mbd-quick="dosedací"]').boundingBox();
      if (tap) ok(h.height >= 40, `telefon 01: tlačítko významu je vysoké ${Math.round(h.height)} px`);
      await hit(p, '[data-mbd-quick="dosedací"]', tap);
      await p.waitForSelector('[data-mbd-panel][data-mbd-state="on"]');
      await idle(p);
      const d1 = await doc(p);
      ok(d1.functional.length === 1 && d1.functional[0].seat && `F${d1.functional[0].face.index + 1}` === face, `${name} 01: ${face} je dosedací plocha a barvy se zapnuly`);
      ok(!(await p.locator('[data-mbd-face] span[aria-hidden]').first().evaluate((x) => x.style.background)).includes('repeating'), `${name} 01: u plochy je vidět její barva`);
      // 02
      const nav = await p.locator('[data-mbd-proposal]').count();
      ok(nav === 3, `${name} 02: návrh jiné dosedací plochy zmizel, zbývá ${nav}`);
      await hit(p, '[data-mbd-confirm="1"]', tap); await idle(p);
      await hit(p, '[data-mbd-confirm="1"]', tap); await idle(p);
      await hit(p, '[data-mbd-dismiss="1"]', tap); await idle(p);
      const d2 = await doc(p);
      ok(d2.functional.filter((m) => m.tol === 'H7').length === 2 && !d2.functional.some((m) => m.tol === 'h6') && !(await p.locator('[data-mbd-proposal]').count()), `${name} 02: dvě díry H7 potvrzené, čep odmítnutý`);
      const l2 = await legend(p);
      ok(l2['fit:H7'] === 2 && l2.seat === 1 && l2.thread === 1 && l2.general === 7, `${name} 02: legenda ${JSON.stringify(l2)}`);
      await hit(p, '[data-mbd-legend-row="fit:H7"]', tap);
      ok((await p.evaluate(() => window.mcad.selection?.().length ?? -1)) === 2, `${name} 02: řádek legendy vybral dvě plochy`);
      await p.locator('[data-mbd-legend]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-03-legenda.png' });
      // chyba srozumitelně v okně
      await p.locator('[data-mbd-own]').fill('g6');
      await hit(p, '[data-mbd-own-add]', tap);
      await p.waitForSelector('[data-mbd-msg="error"]');
      ok(/je díra/.test(await p.locator('[data-mbd-msg]').innerText()), `${name} 02: uložení čepu na díru okno odmítne a vysvětlí`);
      // 07 kontrola bez výkresu (BD28-08)
      const open = async () => Number(await p.locator('[data-mbd-check]').getAttribute('data-mbd-check'));
      ok((await open()) === 1 && (await p.locator('[data-mbd-finding="undecided:general"][data-mbd-stop="1"]').count()) === 1 && (await p.locator('[data-mbd-step]').isDisabled()), `${name} 07: kontrola zná jedinou chybějící věc – obecnou toleranci (${await open()}), soubor pro dílnu čeká`);
      await hit(p, '[data-mbd-finding="undecided:general"] button', tap);
      ok((await p.evaluate(() => window.mcad.selection?.().length ?? 0)) > 3, `${name} 07: klepnutí na nález označilo plochy bez údaje`);
      await p.locator('[data-mbd-check]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-07-kontrola.png' });
      if (tap) ok(await fits(p, '[data-mbd-panel]'), 'telefon 07: okno se vejde na šířku');
      await hit(p, '[data-mbd-general-default]', tap); await idle(p);
      ok((await open()) === 0 && (await doc(p)).mbd.general?.tol === 'ISO 2768-mK', `${name} 07: po zadání obecné tolerance nic nechybí`);
      const dl7 = p.waitForEvent('download', { timeout: 60000 });
      await hit(p, '[data-mbd-step]', tap);
      const f7 = S + name + '-dilna.step';
      await (await dl7).saveAs(f7); await idle(p);
      ok(/COLOUR_RGB/.test(fs.readFileSync(f7, 'utf8')) && (await p.locator('[data-mbd-msg="ok"]').count()) === 1, `${name} 07: soubor pro dílnu se stáhl z okna`);
      await p.locator('[data-mbd-check]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-08-hotovo.png' });
      // 05t: popisky ve 3D po skupinách
      ok(!(await p.locator('[data-mbd-tags]').count()), name + ' 05t: dokud se nezapnou, popisky nejsou');
      await hit(p, '[data-mbd-tag-group="holes"]', tap);
      await p.waitForSelector('[data-mbd-tag="holes"]', { timeout: 60000 });
      const holeTags = await p.locator('[data-mbd-tag="holes"]').allInnerTexts();
      ok(holeTags.some((t) => /H7/.test(t)) && !(await p.locator('[data-mbd-tag="seats"]').count()), name + ' 05t: jen díry ' + JSON.stringify(holeTags));
      await hit(p, '[data-mbd-tag-group="seats"]', tap);
      await hit(p, '[data-mbd-tag-group="part"]', tap);
      await p.waitForSelector('[data-mbd-tag="seats"]', { timeout: 20000 });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: S + name + '-09-popisky.png' });
      const seen = await p.evaluate(() => [...document.querySelectorAll('[data-mbd-tag]')].map((e) => { const r = e.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((k) => { const t = document.elementFromPoint(r.x + r.width * k, r.y + r.height / 2); return !!t && e.contains(t); }); }));
      ok(seen.every(Boolean), name + ' 05t: popisky nic nezakrývá ' + JSON.stringify(seen));
      const boxes = await p.evaluate(() => [...document.querySelectorAll('[data-mbd-tag]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.scrollWidth - e.clientWidth]; }));
      ok(boxes.every((a, i) => a[4] <= 0 && boxes.every((b, j) => i === j || a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])), name + ' 05t: popisky se nepřekrývají a text se vejde');
      const onFace = await p.evaluate(() => { const e = document.querySelector('[data-mbd-tag="seats"]'); const [x, y] = e.dataset.mbdTagAt.split(',').map(Number); const r = e.closest('[data-mbd-tags]').getBoundingClientRect(); const f = window.mcadTest.screenOf(null, 'face', 2); return f ? Math.hypot(f.x - x - r.left, f.y - y - r.top) : null; });
      ok(onFace !== null && onFace < 4, name + ' 05t: popisek dosedací plochy ukazuje na viditelné místo plochy (' + onFace + ' px)');
      for (const g of ['holes', 'seats', 'part']) await hit(p, '[data-mbd-tag-group="' + g + '"]', tap);
      ok(!(await p.locator('[data-mbd-tag]').count()), name + ' 05t: vypnuté skupiny popisky schovají');
      await hit(p, '[data-mbd-legend-row="fit:H7"]', tap); // výběr jinam, ať další krok čte barvy ploch, ne zvýraznění
      // 03
      await hit(p, '[data-mbd-table] summary', tap);
      await p.locator('[data-mbd-row-when]').fill('Ra 1,6');
      await hit(p, '[data-mbd-row-add]', tap); await idle(p);
      ok((await p.locator('[data-mbd-row="ra:1.6"]').count()) === 1, `${name} 03: nový význam je v tabulce`);
      await p.locator('[data-mbd-table]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-04-tabulka.png' });
      await hit(p, '[data-mbd-firm-save]', tap); await idle(p);
      ok(/firemní/.test(await p.locator('[data-mbd-msg="ok"]').innerText()), `${name} 03: tabulka uložená jako firemní`);
      // 04
      await run(p, 'upravit "Kvádr 1" size=90;50;20\nupravit "Díra 2" position=70;30;20');
      await p.waitForSelector('[data-mbd-panel][data-mbd-state="on"]');
      const l4 = await legend(p);
      ok(l4['fit:H7'] === 2 && l4.seat === 1, `${name} 04: po změně modelu legenda ${JSON.stringify(l4)}`);
      const t4 = await pixel(p, [85, 8, 20]);
      const side = await pixel(p, [45, 0, 10]);
      ok(t4[0] - t4[2] > 60 && t4[1] - t4[2] > 60 && Math.max(...side) - Math.min(...side) < 25, `${name} 04: horní plocha je dál žlutá (${t4}), bok obecný šedý (${side})`);
      // 06 STEP
      const dl = p.waitForEvent('download', { timeout: 60000 });
      const out = await run(p, 'export step');
      const file = S + name + '.step';
      await (await dl).saveAs(file);
      const step = fs.readFileSync(file, 'utf8');
      ok(/COLOUR_RGB\('H7'/.test(step) && /MCAD colour legend/.test(step) && !/^✗/m.test(out), `${name} 06: STEP nese pojmenované barvy a legendu`);
      // 05
      await run(p, 'výkres auto');
      await openSheet(p, tap);
      await settle(p);
      ok(!(await p.locator('[data-tol-strip]').count()), `${name} 05: nový list je bez upozornění`);
      const before = await p.evaluate(() => JSON.stringify(window.mcad.getDocument().drawings[0].annotations));
      await run(p, 'tolerance plocha "Díra 1" H8\ntolerance plocha "Díra 2" H8');
      await openSheet(p, tap);
      await settle(p);
      await p.waitForSelector('[data-tol-strip]');
      ok((await p.evaluate(() => JSON.stringify(window.mcad.getDocument().drawings[0].annotations))) === before, `${name} 05: list se po změně tolerance sám nezměnil, jen upozorní`);
      if (tap) ok(await fits(p, '[data-tol-strip]'), 'telefon 05: pruh se vejde na šířku');
      await p.screenshot({ path: S + name + '-05-pruh.png' });
      await hit(p, '[data-tol-strip-update]', tap);
      await p.waitForSelector('[data-link-dialog="ready"] [data-link-row]', { timeout: 60000 });
      await hit(p, 'button:has([data-link-apply])', tap);
      await p.waitForSelector('[data-link-done]', { timeout: 60000 });
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('[data-tol-strip]'), null, { timeout: 60000 });
      await settle(p);
      const svg = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent).join(' '));
      ok(/H8/.test(svg) && !/H7/.test(svg), `${name} 05: po klepnutí je na listu H8`);
      await p.screenshot({ path: S + name + '-06-list.png' });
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
