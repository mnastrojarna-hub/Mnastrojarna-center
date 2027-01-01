// Vlna 28 (LT28-02) – okno Hydraulika v čase klikáním na PC i mobilu: válec, servo, akumulátor, ráz, kroky, protokol, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-hydraulika.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-hydraulika').replace(/\/?$/, '/');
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
const P = '[data-hydro-panel]';
async function setNum(p, label, v, nth = 0) {
  const f = p.locator(`${P} label:has-text("${label}") input`).nth(nth);
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(v));
  await f.press('Enter');
  await p.waitForTimeout(100);
}
const pick = (p, label, v) => p.locator(`${P} label:has-text("${label}") select`).first().selectOption(v);
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(400); await p.waitForFunction((s) => !['busy', 'empty'].includes(document.querySelector(s)?.getAttribute('data-hydro-state')), P, { timeout: 120000 }); return p.getAttribute(P, 'data-hydro-state'); };
const time = async (p) => Number(await p.getAttribute(P, 'data-hydro-time'));
const verdict = (p) => p.locator('[data-hydro-verdict]').innerText();
const view = (p, sel) => p.locator(`${P} ${sel}`).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
/** nic v okně nepřetéká do stran a okno je celé na obrazovce */
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'hydro', tap);
  await p.waitForSelector(P);
  const seg = (t) => hit(p, `${P} .cad-seg button:text-is("${t}")`, tap);
  const more = (t) => hit(p, `${P} summary:has-text("${t}")`, tap);
  const table = () => p.locator('[data-hydro-result]').innerText();
  await settled(p);
  const t1 = await time(p);
  // ručně: 31,17 cm² · 400 mm / 40 l/min = 1,87 s; při nižším tlaku dodá čerpadlo o trochu víc, rozvaděč se přestavuje 30 ms
  ok(t1 > 1.75 && t1 < 2, `${name}: válec 63/36 se vysune za ${t1} s (ručně 1,87 s)`);
  await p.screenshot({ path: `${S}${name}-valec.png` });
  await setNum(p, 'Průtok čerpadla', 20);
  await settled(p);
  const t2 = await time(p);
  ok(t2 > 1.8 * t1 && t2 < 2.15 * t1, `${name}: s polovičním čerpadlem trvá zdvih dvakrát tak dlouho (${t1} → ${t2} s)`);
  await setNum(p, 'Dovolená doba zdvihu', 1);
  ok((await settled(p)) === 'bad' && /NEVYHOVUJE/.test(await verdict(p)), `${name}: krátká dovolená doba nevyhoví`);
  await setNum(p, 'Průtok čerpadla', 40);
  await setNum(p, 'Dovolená doba zdvihu', 5);
  ok(['ok', 'warn'].includes(await settled(p)) && /VYHOVUJE/.test(await verdict(p)), `${name}: dlouhá dovolená doba vyhoví`);
  // psaní nečeká na výpočtu
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: okno při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
  ok((await p.locator('[data-hydro-chart] svg polyline, [data-hydro-chart] svg path').count()) > 4, `${name}: graf polohy, rychlosti a tlaků`);
  await view(p, '[data-hydro-verdict]');
  await p.screenshot({ path: `${S}${name}-valec-vysledek.png` });
  await hit(p, `${P} label:has-text("Uložit i graf")`, tap);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(3000);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);
  const log = String(await p.evaluate(() => window.mcad.run('hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min síla 60 kN vysunout')));
  ok(/NEVYHOVUJE: .*160 bar nestačí/.test(log), `${name}: textový příkaz v aplikaci říká, že tlak na 60 kN nestačí`);
  const old = String(await p.evaluate(() => window.mcad.run('hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400')));
  ok(/49,9 kN/.test(old) && /1,87 s/.test(old), `${name}: ustálený válec dává stejná čísla jako dřív ${/49,9 kN/.test(old) ? '' : old.slice(0, 600)}`);
  await more('Vedení a škrcení');
  await p.screenshot({ path: `${S}${name}-valec-vedeni.png` });
  await setNum(p, 'Průměr pístnice', 70);
  ok((await settled(p)) === 'error' && (await p.locator(`${P} [role=alert]`).innerText()).length > 10, `${name}: pístnici tlustší než píst odmítne`);
  await setNum(p, 'Průměr pístnice', 36);

  await seg('Servo');
  await settled(p);
  const ts = await time(p);
  // ručně: 0,214 m/s z čerpadla, posledních 14 mm exponenciálně se zesílením 15 1/s: 0,87 + 0,22 = 1,09 s
  ok(ts > 1 && ts < 1.2, `${name}: servo ujede 200 mm za ${ts} s (ručně 1,09 s)`);
  await p.screenshot({ path: `${S}${name}-servo.png` });
  await view(p, '[data-hydro-verdict]');
  await p.screenshot({ path: `${S}${name}-servo-vysledek.png` });
  await setNum(p, 'Zesílení smyčky', 400);
  ok((await settled(p)) !== 'ok' && /zesílení/.test(await verdict(p)), `${name}: přílišné zesílení neprojde`);

  await seg('Akumulátor');
  await settled(p);
  // ručně: adiabaticky 2,23 l (viz run.test.ts)
  ok(/2,23 l/.test(await table()), `${name}: akumulátor 10 l vydá 2,23 l`);
  await setNum(p, 'Potřebný objem', 4);
  ok((await settled(p)) === 'bad' && /17,9 l/.test(await verdict(p)), `${name}: pro 4 l řekne potřebnou velikost 17,9 l`);
  await p.screenshot({ path: `${S}${name}-akumulator.png` });

  await seg('Ráz');
  // ručně: ρ·a·v = 61,8 bar nad 100 bar a k tomu tlakový spád třením
  ok((await settled(p)) === 'ok' && /16\d bar/.test(await table()), `${name}: tlakový ráz vystoupí na 16x bar`);
  await setNum(p, 'Nejvyšší dovolený tlak', 130);
  ok((await settled(p)) === 'bad' && /zavírejte aspoň/.test(await verdict(p)), `${name}: poradí bezpečnou dobu zavření`);
  await view(p, '[data-hydro-verdict]');
  await p.screenshot({ path: `${S}${name}-raz.png` });

  await seg('Kroky');
  await settled(p);
  const cyc = await time(p);
  // ručně: (1,870 + 0,377 + 0,263 + 1,260) s = 3,77 s a čtyři přestavení
  ok(cyc > 3.5 && cyc < 4.1, `${name}: cyklus A+ B+ B- A- trvá ${cyc} s (ručně 3,8 s)`);
  await hit(p, `${P} button:has-text("+ další válec")`, tap);
  await hit(p, `${P} label:has-text("současně s posledním")`, tap);
  await hit(p, `${P} button:has-text("+ vysunout C")`, tap);
  ok((await p.getAttribute('[data-hydro-steps]', 'data-hydro-steps')) === 'A+ B+ B- A-&C+', `${name}: současný krok se přidá klepnutím`);
  await settled(p);
  ok((await p.locator('[data-hydro-chart] svg polyline').count()) === 3, `${name}: krokový diagram má řádek na každý válec`);
  await p.screenshot({ path: `${S}${name}-kroky.png` });
  await view(p, '[data-hydro-verdict]');
  await p.screenshot({ path: `${S}${name}-kroky-vysledek.png` });
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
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
  await ribbon(p, 'hydro', false);
  await p.waitForSelector(P);
  await settled(p);
  const t = await p.locator(P).innerText();
  ok(/Zeit ab Befehl/.test(t) && !/[ěřů]/.test(t), 'němčina: výsledek z vlákna je německy');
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
