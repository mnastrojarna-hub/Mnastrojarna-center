// Vlna 28 (LT28-01) – protokol ověřeného výsledku ve všech výpočetních oknech na PC i mobilu: stav, rozbalení, šířka, shoda s textem.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-protokol.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-protokol').replace(/\/?$/, '/');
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

const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const face = async (p, rule) => Number(/F(\d+)/.exec(await run(p, `měřit plocha ${rule}`))[1]) - 1;
const pick = async (p, f) => { await p.evaluate((i) => window.mcad.select([`F${i + 1}`]), f); await p.waitForTimeout(400); };

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const go = (P, t) => hit(p, `${P} button:has-text("${t}")`, tap);
  /** okno: [příkaz pásu, očekávané protokoly `výpočet:stav`, příprava] */
  const win = async (id, panel, want, ready) => {
    if (process.env.JEN && !process.env.JEN.split(',').includes(id)) return;
    const P = panel === 'cockpit' ? '[data-cockpit]' : `[data-${panel}-panel]`;
    await tab(p, 'Nástroje').catch(() => {});
    await ribbon(p, id, tap);
    await p.waitForSelector(P);
    await p.waitForTimeout(600);
    if (ready) await ready(P);
    await p.waitForSelector(`${P} [data-proof-calc]`, { timeout: 240000 });
    await p.waitForFunction((s) => !/busy/.test([...document.querySelector(s).attributes].map((a) => a.value).join(' ')), P, { timeout: 240000 }).catch(() => {});
    await p.waitForTimeout(400);
    const got = await p.$$eval(`${P} [data-proof-calc]`, (l) => l.map((x) => `${x.dataset.proofCalc}:${x.dataset.proofState}`));
    ok(got.join() === want, `${name} ${id}: protokol ${got.join()}${got.join() === want ? '' : ` (čekáno ${want})`}`);
    const first = `${P} [data-proof-calc] summary`;
    await hit(p, first, tap);
    const text = await p.locator(`${P} [data-proof-calc]`).first().innerText();
    ok(/^(Ověřeno|Mimo ověřený rozsah|Neověřeno)/.test(text) && ['Hodnota', 'Nejistota výpočtu', 'Odchylka proti referenci', 'Porovnáno s', 'Ověřený rozsah', 'Předpoklady'].filter((w) => text.includes(w)).length >= 5, `${name} ${id}: rozbalený protokol má všechny údaje (${text.replace(/\s+/g, ' ').slice(0, 110)})`);
    if (tap) ok((await p.locator(first).first().boundingBox()).height >= 44, `${name} ${id}: řádek jde trefit prstem`);
    ok(await fits(p, P), `${name} ${id}: okno nepřetéká do stran`);
    await p.locator(`${P} [data-proof-calc]`).first().scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${S}${name}-${id}.png` });
  };
  await win('pneu', 'pneu', 'pneu.cylinder:verified');
  await win('hydro', 'hydro', 'hydro.cylinder:verified');
  await win('flow', 'flow', 'flow.pipe:verified');
  await win('circuit', 'circuit', 'circuit:verified,circuit.protect:unverified');
  await win('system', 'system', 'system:verified');
  await win('flight', 'flight', 'flight.trim:verified');
  await win('turbo', 'turbo', 'turbo.propeller:verified');
  await win('aero', 'aero', 'aero:verified', (P) => go(P, 'Spočítat'));
  ok(!/^✗/m.test(await run(p, ['nový díl "Blok"', 'kvádr 60 30 30', 'materiál S355', 'díra 10 skrz v 30 15'].join('\n'))), `${name}: díl postaven`);
  const [x0, x1] = [await face(p, '-X'), await face(p, '+X')];
  await win('print3d', 'print', 'print.support:verified,print.mass:unverified');
  await win('strength', 'strength', 'strength.static:outside', async (P) => { await pick(p, x0); await go(P, '+ Vetknutí'); await pick(p, x1); await go(P, '+ Síla'); await go(P, 'Spočítat pevnost'); });
  await win('heat', 'heat', 'heat:verified', async (P) => { await pick(p, x0); await go(P, '+ Daná teplota'); await pick(p, x1); await go(P, '+ Daná teplota'); await go(P, 'Spočítat teplo'); });
  await win('tunnel', 'tunnel', 'tunnel:outside', async (P) => { await hit(p, `${P} button:text-is("Rychlý")`, tap); await go(P, 'Spustit tunel'); });
  await win('channel', 'channel', 'channel:outside', async (P) => { await hit(p, `${P} button:text-is("Rychlý")`, tap); await go(P, 'Spočítat proudění'); });
  // kabina zabere celou plochu i s pásem ikon, proto poslední
  await win('cockpit', 'cockpit', 'cockpit:verified', async (P) => { await hit(p, `${P} [data-cockpit-bar] button:has-text("Letět")`, tap); await p.waitForTimeout(2500); });
  const log = await run(p, 'potrubí voda průtok 50 l/min průměr 25 délka 12');
  ok(/Ztráta v potrubí: ověřeno[\s\S]*Porovnáno s: /.test(log), `${name}: textový příkaz vypíše tentýž protokol ${/ověřeno/.test(log) ? '' : log.slice(0, 900)}`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
  } finally {
    await b.close();
  }
  console.log(fails ? `CHYB: ${fails}` : 'vše v pořádku');
})().catch((e) => { console.error(e); process.exit(1); });
