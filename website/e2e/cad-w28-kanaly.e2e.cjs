// Vlna 28 (SI28-05) – okno Proudění v dílu klikáním na PC i mobilu: otvory, vstup / výstup / zátka, odmítnutí, zrušení, ztráta, proudnice, řez.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-kanaly.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-kanaly').replace(/\/?$/, '/');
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
/** barvy krajních stupňů mapy ve 3D okně (mimo pás ikon a okno Tunel) */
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


const P = '[data-channel-panel]';
const state = (p, s) => p.waitForSelector(`${P}[data-channel-state="${s}"]`, { timeout: 300000 });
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
  const t = await run(p, ['nový díl "Blok"', 'kvádr 60 40 30', 'díra 10 skrz směr 1 0 0 v 0 20 15', 'díra 8 hloubka 15 dno ploché v 30 20 30', 'díra 5 hloubka 6 dno ploché v 50 32 30'].join('\n'));
  ok(!/^✗/m.test(t), `${name}: díl postaven`);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'channel', tap);
  await state(p, 'empty');
  const open = await p.$$eval(`${P} [data-opening]`, (l) => l.map((x) => [x.dataset.opening, x.dataset.role, x.innerText.match(/⌀[\d,]+/)?.[0]]));
  ok(open.length === 4 && open.map((o) => o[2]).join() === '⌀10,⌀5,⌀8,⌀10', `${name}: okno našlo otvory ${JSON.stringify(open)}`);
  await p.screenshot({ path: `${S}${name}-otvory.png` });
  const role = (id, r) => hit(p, `${P} [data-opening="${id}"] button:text-is("${r}")`, tap);
  await hit(p, `${P} button:text-is("Olej")`, tap);
  await role(1, 'Výstup');
  await role(3, 'Vstup');
  await setNum(p, P, 'Průtok', 6);
  await hit(p, `${P} button:text-is("Rychlý")`, tap);
  // slepá díra jako výstup: srozumitelné odmítnutí
  await hit(p, `${P} button:has-text("Spočítat proudění")`, tap);
  await state(p, 'error');
  ok(/otvor 2 není s ostatními propojený/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: nepropojený otvor okno odmítne a řekne který`);
  await role(2, 'Zátka');
  await hit(p, `${P} button:has-text("Spočítat proudění")`, tap);
  await p.waitForFunction((s) => Number(document.querySelector(s)?.getAttribute('data-channel-progress')) > 0.02, '[data-channel-progress]', { timeout: 120000 });
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: při výpočtu stránka reaguje (nejdelší prodleva ${lag} ms)`);
  await hit(p, `${P} button:has-text("Zrušit výpočet")`, tap);
  await state(p, 'empty');
  ok(!(await p.locator('[data-channel-result]').count()), `${name}: výpočet jde zrušit`);
  await hit(p, `${P} button:has-text("Spočítat proudění")`, tap);
  await state(p, 'done');
  const [dp, err, ms, lines] = await Promise.all(['dp', 'err', 'ms', 'streams'].map(async (k) => Number(await attr(p, P, `data-channel-${k}`))));
  console.log(`   ${name}: ztráta ${dp.toFixed(0)} Pa ± ${(100 * err).toFixed(1)} %, ${(ms / 1000).toFixed(1)} s, proudnic ${lines}`);
  ok(dp > 3000 && dp < 5000 && err < 0.2, `${name}: ztráta v rozumných mezích`);
  const text = await p.locator('[data-channel-result]').innerText();
  ok(/rozdělení průtoku: výstup 1 (49|50|51) %, výstup 4 (49|50|51) %/.test(text), `${name}: souměrné T dělí průtok napůl`);
  ok(/zazátkované otvory: 2/.test(text) && /Meze výpočtu/.test(text), `${name}: zátka a meze jsou vidět`);
  ok(lines > (tap ? 12 : 25), `${name}: proudnice vycházejí ze vstupu`);
  await p.waitForTimeout(2500);
  const px = await redPixels(p, await p.screenshot({ path: `${S}${name}-tlak.png` }));
  ok(px.red + px.blue > 200, `${name}: tlak a proudnice jsou v obraze (${px.red}, ${px.blue} bodů)`);
  const v1 = await probe(p, tap);
  ok(/(Pa|kPa|bar)$/.test(v1), `${name}: tlak v místě ${tap ? 'po klepnutí' : 'pod kurzorem'} (${v1})`);
  if (await attr(p, P, 'data-channel-moving')) await hit(p, `${P} label:has-text("Pohyb po proudnicích")`, tap);
  await hit(p, `${P} button:text-is("na Y")`, tap);
  await hit(p, `${P} label:has-text("Tlak na stěnách")`, tap);
  await p.waitForTimeout(1500);
  const v2 = await probe(p, tap);
  ok(/m\/s$/.test(v2), `${name}: na řezu je rychlost (${v2})`);
  await p.screenshot({ path: `${S}${name}-rez.png` });
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await run(p, 'kvádr 10 10 10 v 0 0 30');
  await state(p, 'stale');
  ok(!(await p.locator('[data-map-probe]:not([hidden])').count()), `${name}: po změně dílu mapa zmizí`);
  await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
  await p.waitForTimeout(800);
  ok(!(await p.locator(P).count()), `${name}: okno se zavře`);
  await p.screenshot({ path: `${S}${name}-zavreno.png` });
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
