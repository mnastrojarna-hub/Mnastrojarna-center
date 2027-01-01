// Vlna 28 (LT28-03, PN28-05) – okno Pneumatika klikáním na PC i mobilu: válec, změna zadání, 5/3, návrh, nádoba, kroky, protokol, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-pneumatika.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-pneumatika').replace(/\/?$/, '/');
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
const P = '[data-pneu-panel]';
async function setNum(p, label, v, nth = 0) {
  const f = p.locator(`${P} label:has-text("${label}") input`).nth(nth);
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(v));
  await f.press('Enter');
  await p.waitForTimeout(100);
}
const pick = (p, label, v) => p.locator(`${P} label:has-text("${label}") select`).first().selectOption(v);
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(400); await p.waitForFunction((s) => !['busy', 'empty'].includes(document.querySelector(s)?.getAttribute('data-pneu-state')), P, { timeout: 60000 }); return p.getAttribute(P, 'data-pneu-state'); };
const time = async (p) => Number(await p.getAttribute(P, 'data-pneu-time'));
const verdict = (p) => p.locator('[data-pneu-verdict]').innerText();
const view = (p, sel) => p.locator(`${P} ${sel}`).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
/** nic v okně nepřetéká do stran a okno je celé na obrazovce */
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'pneu', tap);
  await p.waitForSelector(P);
  const seg = (t) => hit(p, `${P} .cad-seg button:text-is("${t}")`, tap);
  const more = (t) => hit(p, `${P} summary:has-text("${t}")`, tap);
  await settled(p);
  const t1 = await time(p);
  ok(t1 > 0.1 && t1 < 2, `${name}: válec se spočítá hned po otevření (${t1} s)`);
  await p.screenshot({ path: `${S}${name}-valec.png` });
  // ručně: ustálená rychlost při škrcení C 0,5 je 0,5·10⁻⁸·1,185·288·293/16,5 cm² = 0,30 m/s, 200 mm tedy nejméně 0,66 s; k tomu rozjezd a tlumení
  await more('Hadice, škrcení');
  await setNum(p, 'Škrcení při vysouvání', 0.5);
  await setNum(p, 'Škrcení při zasouvání', 0.5);
  await settled(p);
  const t2 = await time(p);
  ok(t2 > 0.66 && t2 < 1.1 && t2 > 1.3 * t1, `${name}: poloviční škrcení zdvih zpomalí (${t1} → ${t2} s)`);
  await setNum(p, 'Dovolená doba zdvihu', 0.1);
  ok((await settled(p)) === 'bad' && /NEVYHOVUJE/.test(await verdict(p)), `${name}: krátká dovolená doba nevyhoví`);
  await setNum(p, 'Dovolená doba zdvihu', 5);
  await settled(p);
  ok(/VYHOVUJE: |VYHOVUJE\n/.test(await verdict(p)), `${name}: dlouhá dovolená doba vyhoví`);
  // psaní neváží na výpočtu
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: okno při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
  ok((await p.locator('[data-pneu-chart] svg polyline, [data-pneu-chart] svg path').count()) > 4, `${name}: graf polohy, rychlosti a tlaků`);
  await view(p, '[data-pneu-verdict]');
  await p.screenshot({ path: `${S}${name}-valec-vysledek.png` });
  await hit(p, `${P} label:has-text("Uložit i graf")`, tap);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(2500);
  const log = String(await p.evaluate(() => window.mcad.run('pneumatika válec 32/12 zdvih 100 tlak 4 rozvodič C 5 síla 400')));
  ok(/NEVYHOVUJE: vysunutí: válec zůstal stát na 0 mm/.test(log), `${name}: textový příkaz v aplikaci říká, proč válec stojí`);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);
  // 5/3 zastaví v poloze
  await pick(p, 'Typ rozvodiče', 'closed');
  await setNum(p, 'Zastavit v poloze', 100);
  await settled(p);
  ok(/po povelu v 100 mm válec zastavil na 1\d\d/.test(await verdict(p)), `${name}: 5/3 řekne, kde válec zastaví`);
  // chybné zadání
  await setNum(p, 'Průměr pístnice', 60);
  ok((await settled(p)) === 'error' && /pístnice musí být tenčí/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: pístnici tlustší než píst odmítne`);
  await setNum(p, 'Průměr pístnice', 20);

  await seg('Návrh');
  await settled(p);
  const plan = await p.locator('[data-pneu-result]').innerText();
  ok(/ISO 15552, ⌀50\/20/.test(plan) && /Rozvodič 5\/2/.test(plan) && /Spotřeba/.test(plan), `${name}: návrh najde ⌀50/20 a rozvodič`);
  await p.screenshot({ path: `${S}${name}-navrh.png` });
  await view(p, '[data-pneu-verdict]');
  await p.screenshot({ path: `${S}${name}-navrh-vysledek.png` });

  await seg('Nádoba');
  await settled(p);
  const tk = await time(p);
  // ručně: 10 l na 5 bar tryskou ⌀2 (C 0,5) – kritické plnění V·Δp/(C·ρ₀·R·T₀·p₁) ≈ 14,3 s při stálé teplotě, adiabaticky 10,2 s
  ok(tk > 10 && tk < 16, `${name}: nádoba 10 l se plní ${tk} s`);
  await p.screenshot({ path: `${S}${name}-nadoba.png` });
  await seg('Vyprázdnění');
  await settled(p);
  ok(/Vyprázdnění|Čas/.test(await p.locator('[data-pneu-result]').innerText()) && (await time(p)) > 5, `${name}: vyprázdnění`);

  await seg('Kroky');
  await settled(p);
  const cyc = await time(p);
  ok(cyc > 0.5, `${name}: cyklus A+ B+ B- A- trvá ${cyc} s`);
  await hit(p, `${P} button:has-text("+ další válec")`, tap);
  await hit(p, `${P} label:has-text("současně s posledním")`, tap);
  await hit(p, `${P} button:has-text("+ vysunout C")`, tap);
  ok((await p.getAttribute('[data-pneu-steps]', 'data-pneu-steps')) === 'A+ B+ B- A-&C+', `${name}: současný krok se přidá klepnutím`);
  await settled(p);
  ok((await p.locator('[data-pneu-chart] svg polyline').count()) === 3, `${name}: krokový diagram má řádek na každý válec`);
  await p.screenshot({ path: `${S}${name}-kroky.png` });
  await view(p, '[data-pneu-verdict]');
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
  await ribbon(p, 'pneu', false);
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
