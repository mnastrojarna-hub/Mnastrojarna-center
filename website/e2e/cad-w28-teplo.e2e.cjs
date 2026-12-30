// Vlna 28 (SI28-03) – okno Teplo v dílu klikáním na PC i mobilu: ustálený stav, hodnota pod kurzorem, ohřev v čase, napětí, protokol.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-teplo.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-teplo').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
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
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1200); return l; };
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
/** číselné pole panelu podle popisku */
async function setNum(p, root, label, v, nth = 0) {
  const f = p.locator(`${root} label:has-text("${label}") input`).nth(nth);
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(v));
  await f.press('Enter');
  await p.waitForTimeout(250);
}
const attr = (p, sel, a) => p.getAttribute(sel, a);
/** nic v okně nepřetéká do stran */
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
/** barvy krajních stupňů mapy ve 3D okně (mimo pás ikon a okno Pevnost) */
const redPixels = (p, png) => p.evaluate(async (b64) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const k = im.width / innerWidth; const free = (X, Y) => document.elementFromPoint(X, Y)?.tagName === 'CANVAS'; // bod 3D okna, který nic nezakrývá
  const v = [...document.querySelectorAll('canvas')].map((q) => q.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const d = x.getImageData(0, 0, im.width, im.height).data; let red = 0, blue = 0;
  for (let j = Math.ceil(v.top * k); j < v.bottom * k && j < im.height; j++) for (let i = Math.ceil(v.left * k); i < v.right * k && i < im.width; i++) {
    const o = 4 * (j * im.width + i); const [r, g, b] = [d[o], d[o + 1], d[o + 2]];
    const R = r > 130 && g < 190 && b < 130 && r > g + 30, B = b > 110 && r < 70 && g < 130;
    if ((R || B) && free(i / k, j / k)) R ? red++ : blue++;
  }
  return { red, blue };
}, png.toString('base64'));


const state = (p, s) => p.waitForSelector(`[data-heat-panel][data-heat-state="${s}"]`, { timeout: 240000 });
const face = async (p, rule) => Number(/F(\d+)/.exec(await run(p, `měřit plocha ${rule}`))[1]) - 1;
const P = '[data-heat-panel]';
const add = async (p, f, label, tap) => {
  if (f !== null) { await p.evaluate((i) => window.mcad.select([`F${i + 1}`]), f); await p.waitForTimeout(400); }
  await hit(p, `${P} button:has-text("+ ${label}")`, tap);
};
/** hodnota mapy v bodě 3D okna: myší najetí, na mobilu klepnutí; hledá se místo, kde díl opravdu je */
async function probe(p, tap) {
  const pts = await p.evaluate(() => {
    const v = [...document.querySelectorAll('canvas')].map((q) => q.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const out = [];
    for (let j = 1; j < 16; j++) for (let i = 1; i < 16; i++) { const [x, y] = [v.left + (v.width * i) / 16, v.top + (v.height * j) / 16]; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') out.push([x, y]); }
    return out.sort((a, b) => Math.hypot(a[0] - v.left - v.width / 2, a[1] - v.top - v.height / 2) - Math.hypot(b[0] - v.left - v.width / 2, b[1] - v.top - v.height / 2));
  });
  for (const [x, y] of pts.slice(0, 80)) {
    if (tap) await p.touchscreen.tap(x, y); else await p.mouse.move(x, y);
    await p.waitForTimeout(tap ? 250 : 60);
    const t = await p.evaluate(() => { const e = document.querySelector('[data-map-probe]'); return e && !e.hidden ? e.textContent : ''; });
    if (t) return t;
  }
  return '';
}

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const t = await run(p, ['nový díl "Chladič"', 'kvádr 100 40 10', 'materiál S355'].join('\n'));
  ok(!/^✗/m.test(t), `${name}: díl postaven`);
  const minX = await face(p, '-X');
  const maxX = await face(p, '+X');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'heat', tap);
  await state(p, 'empty');
  ok(await p.locator(`${P} button:has-text("Spočítat teplo")`).isDisabled() && /ohřívá nebo chladí/.test(await p.locator(P).innerText()), `${name}: prázdné okno říká, co chybí`);
  await add(p, minX, 'Daná teplota', tap);
  await add(p, maxX, 'Daná teplota', tap);
  await setNum(p, P, 'Teplota', 20, 1);
  await setNum(p, P, 'Dovolená teplota', 120);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  await hit(p, `${P} button:has-text("Spočítat teplo")`, tap);
  await state(p, 'done');
  const [hi, lo] = [Number(await attr(p, P, 'data-heat-max')), Number(await attr(p, P, 'data-heat-min'))];
  ok(Math.abs(hi - 100) < 0.01 && Math.abs(lo - 20) < 0.01, `${name}: teploty 100 a 20 °C (${hi}, ${lo})`);
  const text = await p.locator('[data-heat-result]').innerText();
  // λAΔT/L = 50 · 0,04·0,01 · 80 / 0,1 = 16 W
  ok(/VYHOVUJE/.test(text) && /přivádí 16 W/.test(text) && /izolované/.test(text), `${name}: závěr, tok 16 W a přiznaná izolace`);
  ok(/20/.test(await p.locator('[data-heat-legend]').innerText()) && /100 °C/.test(await p.locator('[data-heat-legend]').innerText()), `${name}: legenda s °C`);
  await p.waitForTimeout(1200);
  const at = await probe(p, tap);
  ok(/^\d+,\d °C$/.test(at) && parseFloat(at.replace(',', '.')) >= 20 && parseFloat(at.replace(',', '.')) <= 100, `${name}: hodnota v místě ${tap ? 'po klepnutí' : 'pod kurzorem'} (${at})`);
  const shot = await p.screenshot({ path: `${S}${name}-mapa.png` });
  const px = await redPixels(p, shot);
  ok(px.red > 200 && px.blue > 200, `${name}: obarvený model má teplou i studenou stranu (${px.red}, ${px.blue} bodů)`);
  // ohřev v čase a tepelné napětí volného dílu
  await hit(p, `${P} [data-heat-row]:nth-of-type(2) button[aria-label="Odebrat"]`, tap);
  await add(p, null, 'Proudění na ostatní plochy', tap);
  await hit(p, `${P} button:has-text("Průběh v čase")`, tap);
  await setNum(p, P, 'Čas', 5);
  await hit(p, `${P} button:has-text("Volný díl")`, tap);
  await setNum(p, P, 'Dovolená teplota', 80);
  await hit(p, `${P} button:has-text("Spočítat teplo")`, tap);
  await p.waitForSelector('[data-heat-chart] svg polyline', { timeout: 240000, state: 'attached' });
  await state(p, 'done');
  const v = await p.locator('[data-heat-verdict]').innerText();
  ok(/NEVYHOVUJE/.test(v) && /plocha F/.test(v), `${name}: nad dovolenou teplotou nevyhovuje s místem (${v.replace(/\n/g, ' ').slice(0, 110)})`);
  ok(Number(await attr(p, P, 'data-heat-vm')) > 1, `${name}: tepelné napětí ${await attr(p, P, 'data-heat-vm')} MPa`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${S}${name}-cas.png` });
  await p.locator('[data-heat-chart]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-graf.png` });
  await hit(p, `${P} button:has-text("Napětí")`, tap);
  await p.waitForTimeout(800);
  ok(/MPa/.test(await p.locator('[data-heat-legend]').innerText()), `${name}: přepnutí mapy na napětí`);
  await p.screenshot({ path: `${S}${name}-napeti.png` });
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 120000 }).catch(() => {});
  ok((await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count()) === 1, `${name}: zapsáno do protokolu`);
  await run(p, 'kvádr 10 10 10 v 20 0 10');
  await state(p, 'stale');
  ok(!(await p.locator('[data-map-probe]').count()), `${name}: po změně dílu mapa zmizí`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
