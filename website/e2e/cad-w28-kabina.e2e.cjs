// Vlna 28 (LT28-11) – okno Kabina letadla na PC i mobilu: živý let myší, dotykem a klávesnicí, autopilot, pauza, přetočení a přehrání,
// údaje proti záznamu, zkopírovaný příkaz spuštěný v CLI, otevření záznamu, tmavý vzhled, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-kabina.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const S = (process.argv[2] || '/tmp/e2e-w28-kabina').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}, path = '/cad') {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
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
const P = '[data-cockpit]';
const att = (p, a) => p.getAttribute(P, `data-cockpit${a && '-' + a}`);
const mode = async (p, m, ms = 30000) => p.waitForFunction(([s, x]) => document.querySelector(s)?.getAttribute('data-cockpit-mode') === x, [P, m], { timeout: ms }).then(() => true, () => false);
const until = async (p, t, ms = 60000) => p.waitForFunction(([s, x]) => Number(document.querySelector(s)?.getAttribute('data-cockpit-t')) >= x, [P, t], { timeout: ms }).then(() => true, () => false);
/** strojový řádek přístrojů, jak ho okno právě má */
const kv = async (p) => Object.fromEntries([...(await att(p, 'kv')).matchAll(/([\w.]+)="?([^\s"]+)/g)].map((m) => [m[1], /^-?[\d.]/.test(m[2]) ? parseFloat(m[2]) : m[2]]));
const says = (p, g) => p.getAttribute(`[data-gauge="${g}"]`, 'aria-label');
const numIn = (t) => Number(t.replace(/^[^:]*:/, '').replace(/[\s\u00a0\u202f]/g, '').replace('−', '-').replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0]);
const fits = (p) => p.evaluate((s) => { const q = document.querySelector(s); const r = q.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && q.scrollWidth <= q.clientWidth + 1; }, P);
const btn = (p, t) => p.locator(`${P} button:has-text("${t}")`).first();
/** tah prstem nebo myší z prostředku plochy; `hold` ms podrží */
async function drag(p, sel, dx, dy, hold) {
  const q = await p.locator(sel).first().boundingBox();
  const [x, y] = [q.x + q.width / 2, q.y + q.height / 2];
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let i = 1; i <= 5; i++) await p.mouse.move(x + (dx * q.width * i) / 10, y + (dy * q.height * i) / 10);
  await p.waitForTimeout(hold);
  const k = await kv(p);
  await p.mouse.up();
  return k;
}
async function touch(p, sel, dx, dy, hold) {
  const c = await p.context().newCDPSession(p);
  const q = await p.locator(sel).first().boundingBox();
  const [x, y] = [q.x + q.width / 2, q.y + q.height / 2];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 5; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * q.width * i) / 10, y: y + (dy * q.height * i) / 10 }] });
  await p.waitForTimeout(hold);
  const k = await kv(p);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return k;
}
/** příkaz z okna spuštěný v CLI; vrátí řádky přístrojů */
function cli(line) {
  const root = path.join(__dirname, '../public/cad/cli');
  const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'mcad.mjs'))).map((d) => path.join(root, d)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (!dirs.length) return null;
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'kabina-'));
  fs.writeFileSync(path.join(at, 'a.mcad'), `${line}\n`);
  const r = spawnSync(process.execPath, [path.join(dirs[0], 'mcad.mjs'), 'run', path.join(at, 'a.mcad'), '--out', path.join(at, 'out')], { encoding: 'utf8', timeout: 300000, env: { ...process.env, MCAD_REPORT_URL: 'http://127.0.0.1:9/', MNCAD_REPORT_URL: 'http://127.0.0.1:9/' } });
  return (r.stdout + r.stderr).split('\n').filter((l) => l.includes('case=instruments'));
}

/** LT28-12: okno řídí otevřený nakreslený drak, motory umí z oběhu a ukazují otáčky */
async function craft(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'cockpit', tap);
  await p.waitForSelector(P);
  await hit(p, `${P} button:text-is("Z draku")`, tap);
  await p.waitForTimeout(500);
  ok(/není drak/.test(await p.locator(`${P} [role=alert]`).first().innerText()), `${name}: bez draku okno řekne, co udělat`);
  await p.evaluate(() => window.mcad.run('drak ukázka'));
  await p.waitForFunction(() => /draku, 200,\d+ t/.test(document.querySelector('[data-cockpit-craft]')?.textContent ?? ''), null, { timeout: 180000 });
  ok(true, `${name}: drak se zvážil`);
  await hit(p, `${P} [data-cockpit-cycle] label`, tap);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${S}${name}-drak-start.png` });
  await hit(p, `${P} [data-cockpit-bar] button:has-text("Letět")`, tap);
  ok(await mode(p, 'live') && (await until(p, 1.5)), `${name}: nakreslený drak letí`);
  const k = await kv(p);
  ok(Math.abs(k.alt - 3000) < 5 && Math.abs(k.roll) < 0.3, `${name}: drak je vyvážený (${k.alt} m, náklon ${k.roll}°)`);
  ok(parseFloat(k['eng1.n1']) > 20 && parseFloat(k['eng1.n2']) > 40 && /N1/.test(await says(p, 'engines')), `${name}: otáčky motoru N1 ${k['eng1.n1']}, N2 ${k['eng1.n2']}`);
  const m = await (tap ? touch : drag)(p, '[data-cockpit-stick]', 0.5, 0, 1500);
  ok(m.roll > 0.5, `${name}: knipl drak nakloní (${m.roll}°)`);
  await p.screenshot({ path: `${S}${name}-drak-let.png` });
  ok(await fits(p), `${name}: okno s drakem nepřetéká`);
  ok(!p.errs.length, `${name}: drak bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'cockpit', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${S}${name}-start.png` });
  await hit(p, `${P} [data-cockpit-bar] button:has-text("Letět")`, tap);
  ok(await mode(p, 'live') && (await until(p, 1.5)), `${name}: let se rozběhl`);
  const k0 = await kv(p);
  ok(Math.abs(k0.alt - 3000) < 5 && Math.abs(k0.roll) < 0.2 && k0['eng1.rpm'] === '?' && k0.warn === 'none', `${name}: vyvážený let na začátku (${k0.alt} m, náklon ${k0.roll}°)`);
  ok(/otáčky bez údaje/.test(await says(p, 'engines')), `${name}: otáčky bez údaje`);
  const move = tap ? touch : drag;
  const k1 = await move(p, '[data-cockpit-stick]', 0.5, 0, 1500);
  ok(k1.roll > 2, `${name}: knipl vpravo nakloní vpravo (${k1.roll}°)`);
  const k2 = await move(p, '[data-cockpit-stick]', 0, 0.2, 1500);
  ok(k2.pitch > k0.pitch + 1, `${name}: knipl dolů zvedne příď (${k0.pitch} → ${k2.pitch}°)`);
  await p.screenshot({ path: `${S}${name}-let.png` });
  ok(await fits(p), `${name}: nic nepřetéká do stran`);
  if (!tap) {
    await p.locator(P).focus();
    await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(1200);
    const k3 = await kv(p); await p.keyboard.up('ArrowLeft');
    ok(k3.roll < k1.roll + 30 && k3.aileron > 1, `${name}: šipka vlevo vychýlí křidélka (${k3.aileron}°)`);
    for (let i = 0; i < 6; i++) await p.keyboard.press('w');
    await p.waitForTimeout(900);
    ok((await kv(p)).throttle > k0.throttle + 15, `${name}: klávesa W přidá plyn`);
    await p.locator('[data-cockpit-pilot] input').first().fill('3000+150');
    await p.locator('[data-cockpit-ap-set]').nth(0).click();
  } else await hit(p, '[data-cockpit-ap]', true);
  await p.waitForTimeout(1200);
  const k4 = await kv(p);
  ok(k4.autopilot === 'on' && (tap || k4['ap.alt'] === 3150), `${name}: autopilot zapnutý (${k4['ap.alt']} m)`);
  await p.waitForTimeout(9000);
  const k5 = await kv(p);
  ok(Math.abs(k5.roll) < 30 && Math.abs(k5.vs) < 12, `${name}: autopilot letadlo srovnal (náklon ${k5.roll}°, ${k5.vs} m/s)`);
  const rate = Number(await att(p, 'rate'));
  ok(rate > 0.95 || (await p.locator('[data-cockpit-slow]').isVisible()), `${name}: běží ${rate}× skutečného času${rate > 0.95 ? '' : ' a okno to říká'}`);
  await hit(p, `${P} button:has-text("Pozastavit")`, tap);
  ok(await mode(p, 'paused'), `${name}: pauza`);
  const last = Number(await att(p, 'last'));
  const seek = async (t) => { await p.locator('[data-cockpit-seek]').evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); }, t); await p.waitForTimeout(500); };
  let bad = [];
  for (const t of [0, last * 0.3, last * 0.55, last * 0.8, last]) {
    await seek(Math.round(t * 20) / 20);
    const k = await kv(p);
    const pairs = [['speed', k.ias * 3.6, 0.51], ['altitude', k.alt, 0.51], ['vario', k.vs, 0.06], ['heading', k.hdg % 359.5, 0.51], ['fuel', k.fuel, 0.51], ['alpha', k.alpha, 0.06]];
    for (const [g, v, e] of pairs) { const q = numIn(await says(p, g)); if (Math.abs(q - v) > e) bad.push(`${g} ${q} ≠ ${v} (${k.t} s)`); }
  }
  ok(!bad.length, `${name}: přístroje sedí se záznamem v pěti časech ${bad.join('; ')}`);
  await p.screenshot({ path: `${S}${name}-zaznam.png` });
  await seek(0);
  await hit(p, `${P} button:has-text("Přehrát záznam")`, tap);
  await p.waitForTimeout(1500);
  const t1 = Number(await att(p, 't'));
  ok(t1 > 0.8 && t1 < 3, `${name}: přehrávání běží (${t1} s)`);
  await hit(p, `${P} button:has-text("Zastavit přehrávání")`, tap);
  const line = await p.locator('[data-cockpit-line]').inputValue();
  await seek(last);
  const end = await att(p, 'kv');
  const got = cli(`${line}; odečet ${Number(last.toFixed(2))} s`);
  if (got) ok(got.length === 1 && got[0].includes(end), `${name}: příkaz v CLI dá do posledního znaku tytéž přístroje (${line.length} znaků)${got[0]?.includes(end) ? '' : `\n${end}\n${got[0]}`}`);
  else console.log('CLI není sestavené, porovnání přeskočeno');
  const [dl] = await Promise.all([p.waitForEvent('download'), hit(p, `${P} button:has-text("Uložit záznam")`, tap)]);
  const file = `${S}${name}.json`;
  await dl.saveAs(file);
  ok(JSON.parse(fs.readFileSync(file, 'utf8')).format === 'mcad-flight', `${name}: záznam uložen`);
  await hit(p, `${P} button:has-text("Pokračovat v letu")`, tap);
  ok(await mode(p, 'live') && (await until(p, last + 1)), `${name}: let pokračuje`);
  await hit(p, `${P} button:has-text("Pozastavit")`, tap);
  await p.locator('[data-cockpit-open]').setInputFiles(file);
  ok(await mode(p, 'file') && (await p.locator('[data-cockpit-line]').count()) === 0, `${name}: uložený záznam jde otevřít`);
  await p.locator('[data-cockpit-open]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await p.waitForTimeout(400);
  ok(/není záznam letu/.test(await p.locator('[data-cockpit-note]').innerText()), `${name}: cizí soubor odmítne`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** vzlet z dráhy, výstrahy, tmavý vzhled a letecké jednotky z celého příkazu */
async function runway(b, name, opts) {
  const p = await openCad(b, { ...opts, colorScheme: 'dark' });
  await p.evaluate(() => { document.documentElement.dataset.mcadTheme = 'dark'; });
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'cockpit', !!opts.hasTouch);
  await p.waitForSelector(P);
  await btn(p, 'Příkaz').click();
  await p.locator(`${P} textarea`).first().fill('kabina ukázka; výška 200 m; rychlost 90 m/s; klapky 30°; palivo 0.5 t; řízení signál; porucha okruh A v 1 s; mez nz nejvýš 1.1; knipl 100 % v 2 s po 4 s; volant -40 % v 3 s po 2 s; knipl -60 % v 8 s; jednotky letecké; qnh 1020 hPa');
  await hit(p, `${P} [data-cockpit-bar] button:has-text("Letět")`, !!opts.hasTouch);
  await mode(p, 'live');
  const seen = new Set();
  for (let i = 0; i < 60 && !(seen.has('pressure.A') && seen.has('stall')); i++) { for (const w of await p.locator('[data-warn]').evaluateAll((e) => e.map((x) => x.dataset.warn))) seen.add(w); await p.waitForTimeout(150); }
  await p.screenshot({ path: `${S}${name}-vystrahy.png` });
  ok(seen.has('pressure.A') && seen.has('bound.nz') && seen.has('stall') && seen.has('fuel.low'), `${name}: výstrahy tlak, mez, přetažení, palivo (${[...seen].join(', ')})`);
  ok(/kt/.test(await says(p, 'speed')) && /ft/.test(await says(p, 'altitude')), `${name}: letecké jednotky z příkazu`);
  const done = await p.waitForFunction((s) => document.querySelector(s).getAttribute('data-cockpit-mode') === 'ended', P, { timeout: 120000 }).then(() => true, () => false);
  ok(done && /narazilo do země/.test(await p.locator('[data-cockpit-end]').innerText()), `${name}: náraz let ukončí a okno to řekne`);
  await p.screenshot({ path: `${S}${name}-konec.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
async function german(b) {
  const p = await openCad(b, PHONE, '/de/cad');
  await tab(p, 'Werkzeuge').catch(() => {});
  await ribbon(p, 'cockpit', true);
  await p.waitForSelector(P);
  await btn(p, 'Auf der Piste').click();
  await hit(p, `${P} [data-cockpit-bar] button:has-text("Fliegen")`, true);
  await mode(p, 'live');
  await p.locator('[data-cockpit-lever="throttle"] input').evaluate((e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '1'); e.dispatchEvent(new Event('input', { bubbles: true })); });
  await hit(p, '[data-cockpit-brake]', true);
  await p.waitForTimeout(6000);
  const k = await kv(p);
  ok(k.ias > 3 && k['eng1.power'] > 50, `de: rozjezd po dráze (${k.ias} m/s, tah ${k['eng1.power']} %)`);
  await p.screenshot({ path: `${S}de-mobil.png` });
  const t = await p.locator(P).innerText();
  ok(!/[ěřů]/.test(t) && /Bremsen/.test(t) && (await fits(p)), `de: okno je celé německy a vejde se ${(t.match(/.*[ěřů].*/g) ?? []).join(' | ')}`);
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: GL });
  const only = (process.env.ONLY ?? 'pc mobil drak mdrak runway mrunway de').split(' ');
  if (only.includes('pc')) await flow(b, 'pc', {}, false);
  if (only.includes('mobil')) await flow(b, 'mobil', PHONE, true);
  if (only.includes('drak')) await craft(b, 'pc', {}, false);
  if (only.includes('mdrak')) await craft(b, 'mobil', PHONE, true);
  if (only.includes('runway')) await runway(b, 'pc-tmavy', {});
  if (only.includes('mrunway')) await runway(b, 'mobil-tmavy', PHONE);
  if (only.includes('de')) await german(b);
  await b.close();
  console.log(fails ? `NEPROŠLO: ${fails}` : 'VŠE PROŠLO');
})().catch((e) => { console.error(e); process.exit(1); });
