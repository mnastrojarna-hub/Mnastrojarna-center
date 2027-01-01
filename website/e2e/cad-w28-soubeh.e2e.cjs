// Vlna 28 (SI28-10, SI28-14) – Průvodce výpočtem klikáním na PC i mobilu: kroky, kontrola zadání, tlak z proudění zatíží díl, závěr kde a proč.
// Spuštění: E2E_BASE=http://127.0.0.1:8967 node e2e/cad-w28-soubeh.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-soubeh').replace(/\/?$/, '/');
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
const face = async (p, rule) => Number(/F(\d+)/.exec(await run(p, `měřit plocha ${rule}`))[1]) - 1;
const P = '[data-couple-panel]';
const state = (p, s) => p.waitForSelector(`${P}[data-couple-state="${s}"]`, { timeout: 420000 });
const step = async (p, s, tap) => { await hit(p, `${P} [data-couple-tab="${s}"]`, tap); await p.waitForSelector(`${P}[data-couple-step="${s}"]`); };
const mark = (p, s) => attr(p, `${P} [data-couple-tab="${s}"]`, 'data-couple-mark');
const btn = (t) => `${P} button:text-is("${t}")`;
async function hold(p, f, tap) {
  await step(p, 'hold', tap);
  await p.evaluate((n) => window.mcad.select([`F${n + 1}`]), f);
  await p.waitForTimeout(400);
  await hit(p, btn('Přidat vetknutí'), tap);
}

/** trubka s olejem pod tlakem: Lamé 23,3 MPa; potom přísnější bezpečnost = nevyhovuje a řekne kde */
async function inside(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const t = await run(p, ['nový díl "Trubka"', 'válec 20 60', 'díra 10 skrz v 0 0 60', 'materiál S355'].join('\n'));
  ok(!/^✗/m.test(t), `${name}: trubka postavena`);
  const low = await face(p, '-Z');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'couple', tap);
  await state(p, 'empty');
  await hit(p, btn('Uvnitř dílu'), tap);
  await p.waitForSelector(`${P} [data-couple-port="2"]`, { timeout: 60000 });
  await hit(p, btn('Olej VG 46'), tap);
  await setNum(p, P, 'Teplota', 40);
  await setNum(p, P, 'Průtok', 5);
  await setNum(p, P, 'Tlak za výstupem', 100);
  await hit(p, btn('Rychlý'), tap);
  ok(await mark(p, 'hold') === 'bad', `${name}: bez držení je krok Držení červený`);
  await p.screenshot({ path: `${S}${name}-proud.png` });
  await step(p, 'limits', tap);
  ok(await p.locator(btn('Spočítat a posoudit')).isDisabled() && /chybí podpora/.test(await p.locator(`${P} [data-couple-issues]`).innerText()), `${name}: bez držení nejde počítat a okno řekne proč`);
  await hold(p, low, tap);
  ok(await p.locator(`${P} [data-couple-hold]`).count() === 1, `${name}: vetknutí přidané`);
  await p.screenshot({ path: `${S}${name}-drzeni.png` });
  await step(p, 'heat', tap);
  await setNum(p, P, 'Výchozí teplota dílu', 40);
  await step(p, 'limits', tap);
  ok(await attr(p, P, 'data-couple-ready') === '1', `${name}: zadání je úplné (${await attr(p, P, 'data-couple-line')})`);
  await hit(p, btn('Spočítat a posoudit'), tap);
  await state(p, 'busy');
  await hit(p, btn('Zrušit výpočet'), tap);
  await state(p, 'empty');
  ok(true, `${name}: výpočet jde zrušit`);
  await hit(p, btn('Spočítat a posoudit'), tap);
  await state(p, 'done');
  const vm = Number(await attr(p, P, 'data-couple-vm'));
  ok(vm > 20 && vm < 30, `${name}: napětí odpovídá Lamého vzorci 23,3 MPa (${vm.toFixed(1)})`);
  ok((await p.locator('[data-couple-verdict]').innerText()).trim() === 'VYHOVUJE', `${name}: závěr vyhovuje`);
  await p.waitForTimeout(1500);
  const px = await redPixels(p, await p.screenshot({ path: `${S}${name}-vyhovuje.png` }));
  ok(px.red + px.blue > 200, `${name}: mapa napětí je v modelu (${px.red}, ${px.blue} bodů)`);
  await hit(p, btn('Tlak'), tap);
  await p.waitForTimeout(800);
  ok(/bar|Pa/.test(await p.locator('[data-couple-legend]').innerText()), `${name}: přepnutí na mapu tlaku`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await setNum(p, P, 'Žádaná bezpečnost', 40);
  await hit(p, btn('Spočítat a posoudit'), tap);
  await state(p, 'busy');
  await state(p, 'done');
  const bad = await p.locator('[data-couple-result]').innerText();
  ok(/^NEVYHOVUJE/.test(bad.trim()) && /plocha F\d/.test(bad) && /Co s tím: /.test(bad), `${name}: přísnější mez nevyhoví, řekne kde a co s tím`);
  await hit(p, `${P} [data-couple-check="stress"] button:text-is("ukázat")`, tap);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${S}${name}-nevyhovuje.png` });
  await run(p, 'kvádr 4 4 4 v 8 0 0');
  await state(p, 'stale');
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

/** sloupek v proudu: kontrola zadání hlídá rychlost a síť, výška mění vzduch, nejisté proudění = neověřeno */
async function outside(b, name, opts, tap) {
  const p = await openCad(b, opts);
  ok(!/^✗/m.test(await run(p, ['nový díl "Sloupek"', 'kvádr 10 10 60', 'materiál S235'].join('\n'))), `${name}: sloupek postaven`);
  const low = await face(p, '-Z');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'couple', tap);
  await state(p, 'empty');
  await hold(p, low, tap);
  await step(p, 'flow', tap);
  await setNum(p, P, 'Rychlost proudu', 150);
  ok(await mark(p, 'flow') === 'bad' && /rychlosti zvuku/.test(await p.locator(`${P} [data-couple-issues]`).innerText()), `${name}: moc rychlý vzduch kontrola zadání odmítne`);
  await setNum(p, P, 'Rychlost proudu', 60);
  await hit(p, `${P} label:has-text("Vzduch podle výšky letu")`, tap);
  await setNum(p, P, 'Výška letu', 3000);
  await p.waitForTimeout(300);
  const say = await p.locator(`${P} [data-couple-issues]`).innerText();
  ok(/výšce 3.?000 m/.test(say) && /0,909/.test(say) && await mark(p, 'flow') === 'warn', `${name}: vzduch ve 3000 m má hustotu 0,909 a Reynolds je nad mezí sítě`);
  await p.screenshot({ path: `${S}${name}-vyska.png` });
  await hit(p, btn('Voda'), tap);
  await setNum(p, P, 'Teplota', 20);
  await setNum(p, P, 'Rychlost proudu', 0.02);
  await step(p, 'limits', tap);
  await setNum(p, P, 'Dovolený průhyb', 0.1);
  await hit(p, btn('Spočítat a posoudit'), tap);
  await state(p, 'done');
  const text = (await p.locator('[data-couple-result]').innerText()).trim();
  ok(/^NEOVĚŘENO/.test(text) && /průhyb pod 0,001 mm/.test(text), `${name}: nejisté proudění není vydané za jisté`);
  await p.screenshot({ path: `${S}${name}-neovereno.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await inside(b, 'pc', {}, false);
    await inside(b, 'mobil', PHONE, true);
    await outside(b, 'pc-proud', {}, false);
    await outside(b, 'mobil-proud', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
