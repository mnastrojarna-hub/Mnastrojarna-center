// Vlna 27 (RZ27-01 až 07) – rozviny klikáním: PC 1500×950 i telefon 390×844, syntetická geometrie.
//  01 Plech › Stáčený tvar: obrázky tvarů, rozměry (čárka i vzorec), živý náhled, přesnost, chyba srozumitelně
//  02 velké okno: tvar a rozvin vedle sebe (telefon pod sebou), posuvník stočit / rozvinout, DXF, SVG, PDF, výkres
//  03 koule = přibližně s odchylkou v mm; váza podle průměrů: přidání a smazání řádku; tvar větší než tabule = rada
//  04 Plech › Rozvin plochy: klik na plochu modelu, válec přesně, koule s mapou natažení
// Spuštění: E2E_BASE=http://127.0.0.1:3291 website/scripts/zkouska.sh node e2e/cad-w27-rozvin.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w27-rozvin').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3291').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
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
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-ribbon]').previousElementSibling; [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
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
/** číselné pole podle popisku ve formuláři tvaru */
const field = async (p, label, v) => { const i = p.locator('[data-shape-form] label', { hasText: new RegExp('^\\s*' + label, 'i') }).locator('input').first(); await i.scrollIntoViewIfNeeded(); await i.fill(v); await i.press('Enter'); await p.waitForTimeout(700); };
const shapeData = (p) => p.evaluate(() => window.mncad.getDocument().features.filter((f) => f.ext === 'sheet.shape').pop()?.data);
const text = (p, sel) => p.locator(sel).first().innerText();
const inView = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }, sel);
const download = async (p, sel, tap) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), hit(p, sel, tap)]); const f = S + d.suggestedFilename(); await d.saveAs(f); return f; };
const drag = (p, v) => p.evaluate((x) => { const r = document.querySelector('[data-shape-window] [data-bend-slider]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, x); r.dispatchEvent(new Event('input', { bubbles: true })); }, String(v));

async function wizard(p, w, tap) {
  await run(p, `nový díl "Plech ${w}"`);
  await tab(p, 'Plech');
  await ribbon(p, 'sheet.shape', tap);
  await p.waitForSelector('[data-shape-form]');
  ok((await p.locator('[data-shape-form] [data-shape]').count()) === 11, `${w}: 11 tvarů s obrázkem`);
  ok(await inView(p, '[data-shape-form]'), `${w}: formulář se vejde na šířku`);
  await hit(p, '[data-shape="kuzel"]', tap);
  await field(p, 'Průměr dole', '412,5');
  await field(p, 'Výška', '2*150');
  const d = await shapeData(p);
  ok(d.shape === 'kuzel' && d.d1 === 412.5 && Number(d.h) === 300, `${w}: čárka i vzorec v poli (${d.d1}, ${d.h})`);
  ok((await p.getAttribute('[data-shape-exact]', 'data-shape-exact')) === '1' && /přesný/.test(await text(p, '[data-shape-exact]')), `${w}: kužel je přesný`);
  await p.screenshot({ path: `${S}01-${w}-pruvodce.png` });
  await field(p, 'Výška', '-5');
  ok(Number((await shapeData(p)).h) === 300, `${w}: záporná výška se nezapíše`);
  await field(p, 'Výška', '300');

  await hit(p, '[data-shape-open]', tap);
  await p.waitForSelector('[data-shape-window] [data-pattern-view="ready"]');
  const boxes = await p.evaluate(() => ['[data-bend-view]', '[data-pattern-view]'].map((s) => { const r = document.querySelector('[data-shape-window] ' + s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }));
  if (tap) ok(boxes[1][1] >= boxes[0][3] - 2, `${w}: tvar a rozvin pod sebou (${boxes.join(' | ')})`);
  else ok(boxes[1][0] >= boxes[0][2] - 2, `${w}: tvar a rozvin vedle sebe (${boxes.join(' | ')})`);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${S}02-${w}-okno.png` });
  await drag(p, 0.45);
  await p.waitForTimeout(300);
  ok((await p.getAttribute('[data-shape-window] [data-bend-view]', 'data-bend-f')) === '0.450', `${w}: posuvník stočí plech na 45 %`);
  await p.screenshot({ path: `${S}03-${w}-posuvnik.png` });
  await hit(p, '[data-shape-window] [data-bend-play]', tap);
  await p.waitForFunction(() => ['0.000', '1.000'].includes(document.querySelector('[data-shape-window] [data-bend-view]').getAttribute('data-bend-f')), null, { timeout: 15000 });
  ok(true, `${w}: tlačítko plech plynule dostočí`);
  const dxf = fs.readFileSync(await download(p, '[data-out="dxf"]', tap), 'latin1');
  ok(/OBRYS/.test(dxf) && /STACENI/.test(dxf), `${w}: DXF má vrstvy OBRYS a STACENI`);
  const pdf = fs.readFileSync(await download(p, '[data-out="pdf"]', tap));
  ok(pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 5000, `${w}: PDF 1:1 (${pdf.length} B)`);
  const svg = fs.readFileSync(await download(p, '[data-out="svg"]', tap), 'utf8');
  ok(/width="\d+(\.\d+)?mm"/.test(svg), `${w}: SVG v mm`);
  await p.waitForSelector('[data-shape-out="ok"]');
  await p.keyboard.press('Escape');
  await p.waitForSelector('[data-shape-window]', { state: 'detached' });
  ok((await p.locator('[data-shape-form]').count()) === 1, `${w}: Esc zavře jen okno, formulář zůstane`);
}
async function rounded(p, w, tap) {
  await hit(p, '[data-shape="koule"]', tap);
  await p.waitForFunction(() => document.querySelector('[data-shape-exact]')?.getAttribute('data-shape-exact') === '0');
  ok(/přibližný.*nejvýš o [\d,]+ mm/s.test(await text(p, '[data-shape-exact]')), `${w}: koule je přibližná s odchylkou v mm`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${S}04-${w}-koule.png` });
  await hit(p, '[data-shape="vaza"]', tap);
  await p.waitForSelector('[data-shape-table]');
  const n = await p.locator('[data-shape-row]').count();
  await hit(p, '[data-row-add="1"]', tap);
  ok((await p.locator('[data-shape-row]').count()) === n + 1, `${w}: přidaný řádek průměrů`);
  await hit(p, '[data-row-del="2"]', tap);
  ok((await p.locator('[data-shape-row]').count()) === n, `${w}: smazaný řádek průměrů`);
  await p.screenshot({ path: `${S}05-${w}-vaza.png` });
  await hit(p, '[data-shape="valec"]', tap);
  await field(p, 'Průměr', '1200');
  await p.waitForSelector('[data-shape-warning]');
  ok(/nevejde/.test(await text(p, '[data-shape-warning]')), `${w}: tvar větší než tabule = upozornění s radou`);
  await hit(p, '[data-shape="odbocka"]', tap);
  await field(p, 'Průměr odbočky', '400');
  await p.waitForSelector('[data-shape-error]');
  ok((await text(p, '[data-shape-error]')).length > 20, `${w}: nesmyslné zadání = česká hláška (${(await text(p, '[data-shape-error]')).slice(0, 90)})`);
  await field(p, 'Průměr odbočky', '150');
  await p.waitForSelector('[data-shape-exact]');
  await hit(p, '[data-shape-open]', tap);
  await p.waitForSelector('[data-shape-window] [data-pattern-view="ready"]');
  await hit(p, '[data-shape-window] [data-out="drawing"]', tap);
  await p.waitForFunction(() => window.mncad.getDocument().kind === 'draft', null, { timeout: 60000 });
  ok((await p.evaluate(() => window.mncad.getDocument().draft.entities.filter((e) => e.layer === 'OBRYS').length)) >= 3, `${w}: 2D výkres rozvinu v nové záložce`);
}
async function face(p, w, tap) {
  await run(p, `nový díl "Plocha ${w}"\nválec 80 120`);
  await tab(p, 'Plech');
  await ribbon(p, 'sheet.unrollFace', tap);
  await p.waitForSelector('[data-face-panel="empty"]');
  // klik do modelu: střed plátna leží na plášti válce; panel na telefonu zakrývá spodek
  const box = await p.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return [c.left, c.top, c.width, c.height]; });
  let hitOk = false;
  for (const [fx, fy] of [[0.5, 0.55], [0.5, 0.5], [0.5, 0.45], [0.5, 0.3], [0.45, 0.25], [0.5, 0.2]]) {
    const [x, y] = [box[0] + box[2] * fx, box[1] + box[3] * fy];
    if (await p.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== 'CANVAS', [x, y])) continue;
    if (tap) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    await p.waitForTimeout(700);
    await p.waitForFunction(() => document.querySelector('[data-face-panel]').getAttribute('data-face-panel') !== 'busy', null, { timeout: 30000 });
    if ((await p.locator('[data-face-panel="done"]').count()) && /válec/.test(await text(p, '[data-face-panel]'))) { hitOk = true; break; }
  }
  ok(hitOk, `${w}: klik na plášť válce v modelu ho rozvine`);
  if (hitOk) ok(/251,3 × 120/.test(await text(p, '[data-face-panel]')) && (await p.getAttribute('[data-face-exact]', 'data-face-exact')) === '1', `${w}: plášť Ø80 × 120 = 251,3 × 120 přesně`);
  await p.screenshot({ path: `${S}06-${w}-plocha.png` });
  if (hitOk) {
    await hit(p, '[data-face-open]', tap);
    ok(/OBRYS/.test(fs.readFileSync(await download(p, '[data-shape-window] [data-out="dxf"]', tap), 'latin1')), `${w}: DXF rozvinu plochy`);
    await hit(p, '[data-shape-window-close]', tap);
  }
  await hit(p, 'button[aria-label="Zavřít"]:visible', tap);
}

(async () => {
  const b = await chromium.launch({ args: GL });
  const which = process.env.ONLY ? process.env.ONLY.split('|') : ['pc', 'telefon'];
  for (const [w, o] of [['pc', {}], ['telefon', PHONE]]) {
    if (!which.includes(w)) continue;
    const p = await openCad(b, o);
    for (const step of [wizard, rounded, face]) {
      try {
        await step(p, w, w === 'telefon');
      } catch (e) {
        ok(false, `${w} ${step.name}: ${String(e).slice(0, 400)}`);
        await p.screenshot({ path: `${S}chyba-${w}-${step.name}.png` }).catch(() => {});
        await p.keyboard.press('Escape').catch(() => {});
      }
    }
    ok(!p.errs.length, `${w}: žádná chyba v konzoli ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `CHYB ${fails}` : 'hotovo');
})();
