// Vlna 27, stopa vykres – zbytky bodů vlny 26 klikáním (PC 1500×950 i telefon 390×844), jen syntetická geometrie.
//  01 malá sestava: Výkres auto z menu → A3 (dřív A1) a pozice v řadě bez srážky v hodnocení (V26-11, ISO 6433)
//  02 Nástroje › Technické podmínky: jedna podmínka na dvou plochách (vybrané v modelu i dopsané), odkaz TP u každé (N19-19a)
//  03 Výkres auto: těsnicí plocha z podmínky dostane návrh vlastní drsnosti „Ra 1,6?“ (V26-05)
//  04 2D výkres v zakázce: Tisk SVG a PNG z panelu, export DWG a binární DXF nesou štítek původu (N19-20)
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w27-vykres').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const ASM = ['nový díl "Deska"', 'kvádr 90 200 25', 'nový díl "D2"', 'válec 8 30', 'nový díl "D3"', 'kvádr 11 15 55', 'nový díl "D4"', 'válec 14 20', 'nový díl "D5"', 'kvádr 17 21 50',
  'nová sestava "Skupina"', 'vložit "Deska" ukotvit', 'vložit "D2" v 18 66.667 25', 'vložit "D3" v 36 100 25', 'vložit "D4" v 54 100 25', 'vložit "D5" v 72 66.667 25'].join('\n');
const PART = ['nový díl "Příruba"', 'kvádr 90 60 25', 'díra 20 skrz v 45 30', 'materiál 1.2842'].join('\n');
const DRAFT = ['zakázka začít "Kryt"', '2d nový "Kryt" mm', '2d obdélník 0,0 80,50', '2d kružnice 20,25 6', '2d rozvržení nové Vyroba A3'].join('\n');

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
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbonAny(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (!(await p.locator(sel).count())) {
    const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
    const o = p.locator(`[data-variants-open="${key}"]`).first();
    await o.scrollIntoViewIfNeeded();
    if (tap) await o.tap(); else await o.click();
    const v = p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first();
    await v.scrollIntoViewIfNeeded();
    if (tap) await v.tap(); else await v.click();
    return;
  }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
/** klepnutí na prvek panelu listu (na telefonu se nejdřív otevře spodní list) */
async function press(p, sel, tap) {
  if (tap && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
const done = (p) => p.waitForFunction(() => { const b = document.querySelector('[data-drawing-auto]'); return b && !b.disabled; }, null, { timeout: 180000 }).then(() => settle(p));
const score = (p) => p.locator('[data-w26-score]').getAttribute('data-w26-score').then(Number);

const hit = async (p, sel, tap) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(300); };
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-ribbon]').previousElementSibling; [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
/** soubor uložený po kliknutí */
async function saved(p, click) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), click()]);
  return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
}
const STAMP = /origin=(native|undetermined) job=Z\S+ journal=[0-9a-f]{8}/;

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
    const tap = name === 'telefon';
    try {
      const p = await openCad(b, opts);
      // 01
      ok(!/^✗/m.test(await run(p, ASM)), `${name}: sestava vznikla`);
      await newDrawing(p, tap);
      await press(p, '[data-drawing-auto]', tap);
      await done(p);
      const o = await p.evaluate(() => { const d = window.mncad.getDocument(); return d.drawings[d.drawings.length - 1].options; });
      ok(o.sheet === 'A3' && (await texts(p)).includes('1:2'), `${name} 01: Výkres auto malé sestavy → ${o.sheet}`);
      const s1 = await score(p);
      const panel = await p.locator('[data-w26-auto]').innerText();
      ok(s1 >= 90 && !/nejsou v řadě|překryv/.test(panel), `${name} 01: pozice v řadě, hodnocení ${s1}`);
      const pos = (await texts(p)).filter((x) => /^[1-5]$/.test(x));
      ok(['1', '2', '3', '4', '5'].every((n) => pos.includes(n)), `${name} 01: všechny pozice na listu`);
      await p.screenshot({ path: S + name + '-01.png' });
      // 02
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl vznikl`);
      await tab(p, 'Nástroje');
      await run(p, 'vybrat F5 F2');
      await ribbonAny(p, 'techCond', tap);
      await p.waitForSelector('[data-tech-panel]');
      const pre = await p.locator('[data-tech-field="face"]').inputValue();
      ok(/^(5, 2|2, 5)$/.test(pre), `${name} 02: obě vybrané plochy předvyplněné („${pre}“)`);
      await run(p, 'vybrat F3'); // jako prosté klepnutí na další plochu (telefon Ctrl nemá)
      const add = await p.locator('[data-tech-field="face"]').inputValue();
      ok(add === pre + ', 3', `${name} 02: další vybraná plocha se přidá („${add}“)`);
      await p.locator('[data-tech-field="face"]').fill('5, 2, 3');
      await p.locator('[data-tech-field="text"]').fill('Těsnicí plocha bez rysek');
      if (tap) ok(await p.evaluate(() => { const r = document.querySelector('[data-tech-panel]').getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1; }), 'telefon 02: formulář se vejde na šířku');
      await p.screenshot({ path: S + name + '-02.png' });
      await hit(p, '[data-tech-save]', tap);
      await p.waitForSelector('[data-tech-item="1"]');
      const faces = await p.evaluate(() => { const m = window.mncad.getDocument().functional.find((x) => x.kind === 'condition'); return [m.face?.index, ...(m.also ?? []).map((x) => x.face?.index)]; });
      ok(faces.join() === '4,1,2', `${name} 02: podmínka drží tři plochy (${faces.map((x) => 'F' + (x + 1)).join(', ')})`);
      await hit(p, '[data-tech-edit="1"]', tap);
      ok((await p.locator('[data-tech-field="face"]').inputValue()) === '5, 2, 3', `${name} 02: úprava ukáže všechny plochy`);
      await p.locator('[data-tech-field="face"]').fill('5, 3+');
      ok(await p.locator('[data-tech-face-error]').isVisible() && await p.locator('[data-tech-save]').isDisabled(), `${name} 02: chybný vzorec v čísle plochy hlásí chybu`);
      await p.locator('[data-tech-field="face"]').fill('5, 2+1'); // vzorec jako v každém číselném poli
      await hit(p, '[data-tech-save]', tap);
      await p.waitForFunction(() => window.mncad.getDocument().functional.find((x) => x.kind === 'condition').also?.length === 1, null, { timeout: 15000 });
      // 03
      await newDrawing(p, tap);
      await press(p, '[data-drawing-auto]', tap);
      await done(p);
      const t = await texts(p);
      ok(t.filter((x) => x === 'TP 1').length === 2 && t.some((x) => /^plochy s odkazem TP 1 \(2×\)/.test(x)), `${name} 02: odkaz TP 1 u obou ploch a jeden řádek tabulky`);
      ok(t.includes('Ra 1,6?'), `${name} 03: těsnicí plocha má návrh vlastní drsnosti`);
      await p.screenshot({ path: S + name + '-03.png' });
      // 04
      ok(!/^✗/m.test(await run(p, DRAFT)), `${name}: 2D výkres v zakázce vznikl`);
      await p.waitForSelector('[data-draft-workspace]', { timeout: 60000 });
      const out = async () => { await p.locator('[data-draft-tab="output"]').click(); await p.waitForTimeout(400); };
      await out();
      const plot = p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Tisk / PDF' }).first();
      await plot.scrollIntoViewIfNeeded();
      if (tap) await plot.tap(); else await plot.click();
      await p.waitForSelector('[data-plot-panel]');
      for (const f of ['svg', 'png']) {
        await p.locator('[data-plot="format"]').first().selectOption(f);
        await p.waitForTimeout(400);
        const x = await saved(p, () => hit(p, '[data-plot-go]', tap));
        const body = x.data.toString('latin1');
        ok(x.name.endsWith('.' + f) && STAMP.test(body) && (f === 'png' ? body.startsWith('\x89PNG') && body.slice(37, 41) === 'tEXt' : body.includes('id="mncad-origin"')), `${name} 04: Tisk ${f.toUpperCase()} z panelu nese štítek (${x.name}: ${(STAMP.exec(body) || ['nic'])[0]})`);
      }
      await out();
      const io = p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Uložit jako…' }).first();
      const menu = async (label) => { await io.scrollIntoViewIfNeeded(); if (tap) await io.tap(); else await io.click(); await p.waitForTimeout(300); const m = p.getByText(label, { exact: true }).last(); if (tap) await m.tap(); else await m.click(); };
      const bin = await saved(p, () => menu('DXF binární (R2018)'));
      ok(bin.data.toString('latin1').startsWith('AutoCAD Binary DXF') && STAMP.test(bin.data.toString('latin1')), `${name} 04: binární DXF nese štítek (${bin.name})`);
      await menu('Možnosti exportu…');
      await hit(p, '[data-io-fmt="dwg"]', tap);
      const dwg = await saved(p, () => hit(p, '[data-io-export-go]', tap));
      ok(/\.dwg$/.test(dwg.name) && STAMP.test(dwg.data.toString('utf16le') + dwg.data.subarray(1).toString('utf16le') + dwg.data.toString('latin1')), `${name} 04: DWG nese štítek (${dwg.name})`);
      fs.writeFileSync(S + name + '-vystup.dwg', dwg.data);
      await p.screenshot({ path: S + name + '-04.png' });
      ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await p.context().close();
    } catch (e) { ok(false, `${name}: ${String(e).slice(0, 400)}`); for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
  }
  await b.close();
  console.log(fails ? `\nCHYBY: ${fails}` : '\nVšechny kontroly prošly');
})();
