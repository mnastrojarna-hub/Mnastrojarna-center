// Vlna 28 (SI28-08) – okno Točivé stroje klikáním na PC i mobilu: všechny stroje, mez, chyba, stupně, rozměry z dílu, protokol, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-stroje.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-stroje').replace(/\/?$/, '/');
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
const P = '[data-turbo-panel]';
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(500); await p.waitForFunction((s) => { const q = document.querySelector(s)?.getAttribute('data-turbo-state'); return !!q && q !== 'busy'; }, P, { timeout: 120000 }); return p.getAttribute(P, 'data-turbo-state'); };
const verdict = (p) => p.locator('[data-turbo-verdict]').innerText();
const view = (p, sel) => p.locator(`${P} ${sel}`).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const field = (p, label) => p.locator(`${P} label:has(span:text-is("${label}")) input`).first();
const pick = (p, v) => p.locator(`${P} [data-turbo-kind]`).selectOption(v);
const set = async (p, label, v) => { const f = field(p, label); await f.scrollIntoViewIfNeeded(); await f.fill(String(v)); await f.press('Tab'); };

const PART = 'nový díl "Vrtule"\nmateriál hliník\nválec 80 60';
/** tři ploché listy na náboji; úhel 20° po celém listu, tětiva 60 mm, průměr 500 mm */
const LISTY = 'skica yz: čára -27.507 17.860 28.875 38.381 27.507 42.140 -28.875 21.619 uzavřít\nvysunout 250\npole kruhové 3 osa Z';

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'turbo', tap);
  await p.waitForSelector(P);
  const table = () => p.locator('[data-turbo-result] table').innerText();
  ok((await settled(p)) !== 'error' && /VYHOVUJE/.test(await verdict(p)) && /Tah/.test(await table()), `${name}: vrtule se spočítá hned po otevření`);
  ok((await p.locator('[data-turbo-picture] > svg').count()) === 1, `${name}: barevný obrázek listu`);
  await p.screenshot({ path: `${S}${name}-vrtule.png` });
  const thrust = async () => Number((await table()).match(/Tah\s+([\d\s]+) N/)[1].replace(/\s/g, ''));
  const before = await thrust();
  await set(p, 'Postupná rychlost', 20);
  await settled(p);
  const after = await thrust();
  ok(after > before, `${name}: při menší rychlosti je tah větší (${before} → ${after} N)`);
  await p.locator(`${P} [data-turbo-limit]`).selectOption('thrust');
  await set(p, 'Hodnota', 5000);
  ok((await settled(p)) === 'bad' && /NEVYHOVUJE/.test(await verdict(p)), `${name}: nesplněný požadavek na tah nevyhoví`);
  await p.locator(`${P} [data-turbo-limit]`).selectOption('');
  await set(p, 'Otáčky', 6000);
  ok((await settled(p)) === 'error' && /nadzvukov/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: nadzvuková špička se odmítne s důvodem`);
  await view(p, '[role=alert]');
  await p.screenshot({ path: `${S}${name}-chyba.png` });
  await set(p, 'Otáčky', 2400);
  await settled(p);

  for (const [k, t, has] of [['fan', 'Ventilátor', /Zvýšení tlaku/], ['axial', 'Osový kompresor', /[Ss]tlačení|Tlakový poměr/], ['radial', 'Odstředivý kompresor', /[Ss]tlačení|Tlakový poměr/], ['turbine', 'Osová turbína', /Výkon/], ['pump', 'Odstředivé čerpadlo', /Dopravní výška/], ['engine', 'Dvouproudový motor', /potřeba/]]) {
    await pick(p, k);
    const s = await settled(p);
    ok(['ok', 'open'].includes(s) && has.test(s === 'error' ? '' : await table()), `${name}: ${t} – ${s}`);
    await p.screenshot({ path: `${S}${name}-${k}.png` });
    await view(p, '[data-turbo-result]');
    await p.screenshot({ path: `${S}${name}-${k}-vysledek.png` });
    await view(p, '[data-turbo-kind]');
  }
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: okno při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
  await hit(p, `${P} [data-turbo-hand] summary`, tap);
  ok(/^motor stroj \[.+\]$/.test(await p.locator(`${P} [data-turbo-hand] code`).nth(0).innerText()) && /^motor \d+ N spotřeba/.test(await p.locator(`${P} [data-turbo-hand] code`).nth(1).innerText()), `${name}: motor nabídne řádek pro let`);
  await pick(p, 'axial');
  await settled(p);
  await hit(p, `${P} button:has-text("+ další stupeň")`, tap);
  await settled(p);
  await hit(p, `${P} [data-turbo-table] summary`, tap);
  ok((await p.locator(`${P} [data-turbo-table] tbody tr`).count()) === 2, `${name}: druhý stupeň je v tabulce`);
  await hit(p, `${P} label:has-text("Uložit i graf")`, tap);
  await p.waitForTimeout(600);
  await settled(p);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(3000);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);

  // rozměry z dílu: tři rovné listy 60 × 6 mm pod 20° do průměru 500 mm
  const log = String(await p.evaluate((t) => window.mcad.run(t), PART));
  if (!(await p.locator(P).count())) { await tab(p, 'Nástroje').catch(() => {}); await ribbon(p, 'turbo', tap); }
  await p.waitForSelector(P);
  await settled(p);
  await hit(p, `${P} label:has-text("Rozměry lopatek z otevřeného dílu")`, tap);
  ok((await settled(p)) === 'error' && /spolehlivě změřit/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: z holého válce se nic neodhadne ${log.length ? '' : '(díl nevznikl)'}`);
  await p.screenshot({ path: `${S}${name}-valec.png` });
  const made = String(await p.evaluate((t) => window.mcad.run(t), LISTY));
  ok((await settled(p)) !== 'error' && /počet 3/.test(await p.locator(P).innerText()), `${name}: tři listy se z dílu změří ${/^.*✗.*$/m.exec(made)?.[0] ?? ''}`);
  await view(p, '[data-turbo-verdict]');
  await p.screenshot({ path: `${S}${name}-dil.png` });
  await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
  await p.waitForTimeout(600);
  ok(!(await p.locator(P).count()), `${name}: okno se zavře`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** vlákno výpočtu mluví jazykem stránky */
async function german(b) {
  const p = await openCad(b, {}, '/de/cad');
  await p.evaluate(() => [...document.querySelectorAll('[data-pas-karty] button')].find((x) => x.innerText.trim() === 'Werkzeuge')?.click());
  await p.waitForTimeout(500);
  await ribbon(p, 'turbo', false);
  await p.waitForSelector(P);
  ok((await settled(p)) !== 'error', 'němčina: vrtule se spočítá');
  const t = await p.locator(P).innerText();
  ok(/Wellenleistung/.test(t) && !/[ěřů]/.test(t), 'němčina: okno i výsledek z vlákna jsou německy');
  await p.screenshot({ path: `${S}de.png` });
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
    await german(b);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
