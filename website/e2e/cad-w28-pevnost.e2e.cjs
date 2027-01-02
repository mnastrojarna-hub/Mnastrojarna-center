// Vlna 28 (MO28-08) – okno Pevnost klikáním na PC i mobilu: podpora a síla na vybrané plochy, výpočet, barevná mapa, neplatnost po změně dílu.
// Spuštění: E2E_BASE=http://127.0.0.1:8942 website/scripts/zkouska.sh node e2e/cad-w28-pevnost.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-pevnost').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const PART = ['nový díl "Konzola"', 'kvádr 100 20 10', 'materiál S355'].join('\n');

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
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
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
const state = (p, s) => p.waitForSelector(`[data-strength-panel][data-strength-state="${s}"]`, { timeout: 180000 });
/** číslo plochy podle pravidla – stejně jako textem */
const face = async (p, rule) => Number(/F(\d+)/.exec(await run(p, `měřit plocha ${rule}`))[1]) - 1;
const add = async (p, f, label, tap) => {
  if (f !== null) { await p.evaluate((i) => window.mcad.select([`F${i + 1}`]), f); await p.waitForTimeout(400); }
  await hit(p, `[data-strength-panel] button:has-text("+ ${label}")`, tap);
};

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

/** rotující kotouč: otáčky bez podpory, potom tah lopatek na obvod */
async function rotor(b, name, opts, tap) {
  const p = await openCad(b, opts);
  ok(!/^✗/m.test(await run(p, ['nový díl "Kotouč"', 'válec 200 10', 'díra 40 skrz', 'materiál S355'].join('\n'))), `${name}: kotouč postaven`);
  const list = await run(p, 'měřit plocha vše');
  const f = list.split('\n').find((l) => /F\d+/.test(l) && /(?:d=|Ø ?)200\b/.test(l));
  if (!f) throw new Error(`obvod kotouče není ve výpisu: ${list.slice(0, 700)}`);
  const rim = Number(/F(\d+)/.exec(f)[1]) - 1;
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'strength', tap);
  await state(p, 'empty');
  await add(p, rim, 'Tah lopatek', tap);
  ok(/přidejte Otáčky/.test(await p.locator('[data-strength-panel]').innerText()), `${name}: lopatky bez otáček okno nepustí a řekne proč`);
  await add(p, null, 'Otáčky', tap);
  await p.selectOption('[data-strength-row="spin"] select', '2');
  await p.screenshot({ path: `${S}${name}-lopatky.png` });
  await hit(p, '[data-strength-panel] button:has-text("Spočítat pevnost")', tap);
  await state(p, 'done');
  // 3000 ot/min: vzorec kotouče + 12 lopatek po 0,1 kg na poloměru 100 mm po obvodě
  const w = (3000 * 2 * Math.PI) / 60;
  const want = ((7850e-12 * w * w) / 4) * (3.3 * 100 ** 2 + 0.7 * 20 ** 2) + ((2 * ((12 * 0.1 * 0.1 * w * w) / (2 * Math.PI * 100 * 10))) * 100 ** 2) / (100 ** 2 - 20 ** 2);
  const max = Number(await p.getAttribute('[data-strength-panel]', 'data-strength-max'));
  ok(max / want > 0.95 && max / want < 1.08, `${name}: otáčky a lopatky bez podpory sedí se vzorcem (${max} / ${want.toFixed(2)} MPa)`);
  await p.screenshot({ path: `${S}${name}-lopatky-vysledek.png` });
  ok(!p.errs.length, `${name}: kotouč bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const t = await run(p, PART);
  ok(!/^✗/m.test(t), `${name}: díl postaven`);
  const minX = await face(p, '-X');
  const maxX = await face(p, '+X');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'strength', tap);
  await state(p, 'empty');
  const start = await p.locator('[data-strength-panel]').innerText();
  ok(/Vyberte v modelu plochu/.test(start) && /Přidejte zatížení/.test(start), `${name}: prázdné okno říká, co udělat`);
  ok(await p.locator('[data-strength-panel] button:has-text("Spočítat pevnost")').isDisabled(), `${name}: bez zadání nejde počítat`);
  await add(p, minX, 'Vetknutí', tap);
  await add(p, maxX, 'Síla', tap);
  const rows = await p.evaluate(() => [...document.querySelectorAll('[data-strength-row]')].map((x) => `${x.getAttribute('data-strength-row')} ${x.innerText.split('\n')[0]}`));
  ok(rows.length === 2 && /^fixed Vetknutí F\d/.test(rows[0]) && /^force Síla F\d/.test(rows[1]) && rows[0] !== rows[1], `${name}: řádky podpory a síly s plochami (${rows.join(' | ')})`);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  await hit(p, '[data-strength-panel] button:has-text("Spočítat pevnost")', tap);
  await state(p, 'done');
  const max = Number(await p.getAttribute('[data-strength-panel]', 'data-strength-max'));
  const saf = Number(await p.getAttribute('[data-strength-panel]', 'data-strength-safety'));
  // 1000 N na 100 mm: M/W = 300 MPa, Re 355 → bezpečnost kolem 1,1–1,3
  ok(max > 270 && max < 380, `${name}: napětí u vetknutí odpovídá ručnímu výpočtu 300 MPa (${max})`);
  ok(saf > 0.9 && saf < 1.4, `${name}: bezpečnost (${saf})`);
  await p.waitForTimeout(1500);
  const shot = await p.screenshot({ path: `${S}${name}-vysledek.png` });
  const red = await redPixels(p, shot);
  ok(red.red > 40 && red.blue > 1500, `${name}: obarvený model je ve 3D okně vidět (červená a oranžová ${red.red}, modrá ${red.blue} bodů)`);
  ok(await p.evaluate(() => { const q = document.querySelector('[data-strength-verdict]'); const r = q.getBoundingClientRect(); const e = document.elementFromPoint(r.left + 8, (r.top + r.bottom) / 2); return !!e && (q.contains(e) || e.contains(q)); }), `${name}: bezpečnost je po výpočtu vidět bez posouvání`);
  const vm = await p.locator('[data-strength-result]').innerText();
  ok(/Barevná mapa/.test(vm) && /MPa/.test(vm) && /Největší posunutí/.test(vm), `${name}: výsledek s legendou a posunutím`);
  // AU28-15: výsledek se uloží s modelem; po změně rozměru jde z okna spočítat znovu, přečíslovaná plocha se odmítne
  const task = (st) => p.waitForSelector(`[data-calc-task="u1"][data-calc-state="${st}"]`, { timeout: 120000, state: 'attached' });
  await task('current');
  ok(/u1 .*platí pro současný model/.test(await run(p, 'výpočty')), `${name}: úloha z okna je vidět i textem`);
  await run(p, 'upravit "Kvádr 1" size.2=20');
  await task('stale');
  await hit(p, '[data-calc-task="u1"] button:has-text("Spočítat znovu")', tap);
  await task('current');
  const again = Number(/napětí ([\d,]+) MPa/.exec(await p.locator('[data-calc-task="u1"]').innerText())?.[1].replace(',', '.'));
  ok(again > 50 && again < 110, `${name}: dvojnásobná výška = asi čtvrtinové napětí (${again} MPa)`);
  await p.locator('[data-calc-task="u1"]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-ulozene.png` });
  await run(p, 'kvádr 10 10 10 v 20 0 20');
  await state(p, 'stale');
  await hit(p, '[data-calc-task="u1"] button:has-text("Spočítat znovu")', tap);
  await p.waitForSelector('[data-calc-tasks] [role="alert"]', { timeout: 120000 });
  ok(/přečíslovaly/.test(await p.locator('[data-calc-tasks] [role="alert"]').innerText()), `${name}: přečíslované plochy okno odmítne a řekne proč`);
  ok(/změnil/.test(await p.locator('[data-strength-panel]').innerText()), `${name}: po změně dílu výsledek neplatí`);
  await p.screenshot({ path: `${S}${name}-stary.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

/** LT28-19: síla jen na konec horní plochy (Jen část plochy) – okno a text musí dát totéž číslo */
async function cast(b, name, opts, tap) {
  const p = await openCad(b, opts);
  ok(!/^✗/m.test(await run(p, PART)), `${name}: díl postaven`);
  const t = await run(p, 'pevnost podpora -X síla horní část X 80 100 0 0 -1000 sonda 50 10 10');
  const want = Number(/vm\.max=([\d.]+)/.exec(t)?.[1] ?? /Mises\): ([\d,]+)/.exec(t)?.[1].replace(',', '.'));
  const [minX, top] = [await face(p, '-X'), await face(p, 'horní')];
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'strength', tap);
  await state(p, 'empty');
  await add(p, minX, 'Vetknutí', tap);
  await add(p, top, 'Síla', tap);
  const row = '[data-strength-row="force"]';
  await hit(p, `${row} [data-strength-part]`, tap);
  await p.selectOption(`${row} select[aria-label="Osa"]`, '0');
  for (const [l, v] of [['od', '80'], ['do', '100']]) { const f = p.locator(row).getByLabel(l, { exact: true }); await f.fill(v); await f.press('Enter'); }
  await p.screenshot({ path: `${S}${name}-cast.png` });
  await hit(p, '[data-strength-panel] button:has-text("Spočítat pevnost")', tap);
  await state(p, 'done');
  const max = Number(await p.getAttribute('[data-strength-panel]', 'data-strength-max'));
  // rameno 90 mm místo 50 mm celé plochy: M/W = 1000·90/(20·10²/6) = 270 MPa
  ok(max > 240 && max < 345 && Math.abs(max / want - 1) < 0.005, `${name}: síla na části plochy – okno ${max}, text ${want} MPa`);
  await p.screenshot({ path: `${S}${name}-cast-vysledek.png` });
  ok(!p.errs.length, `${name}: část plochy bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    const jen = process.env.JEN_ROTOR === '1' ? 'rotor' : process.env.JEN_CAST === '1' ? 'cast' : '';
    for (const [n, f] of [['flow', flow], ['cast', cast], ['rotor', rotor]]) {
      if (jen && jen !== n) continue;
      await f(b, 'pc', {}, false);
      await f(b, 'mobil', PHONE, true);
    }
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
