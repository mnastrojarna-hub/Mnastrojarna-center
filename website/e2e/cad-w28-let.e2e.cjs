// Vlna 28 (LT28-09 a 10) – okno Let letadla klikáním na PC i mobilu: vyvážení, poryv s mezí, vzlet, vlastní letadlo, chyba, záznam,
// řízení s hydraulikou, autopilotem a táhly, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-let.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-let').replace(/\/?$/, '/');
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
const P = '[data-flight-panel]';
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(500); await p.waitForFunction((s) => { const q = document.querySelector(s)?.getAttribute('data-flight-state'); return !!q && q !== 'busy'; }, P, { timeout: 120000 }); return p.getAttribute(P, 'data-flight-state'); };
const verdict = (p) => p.locator('[data-flight-verdict]').innerText();
const view = (p, sel) => p.locator(`${P} ${sel}`).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const field = (p, label) => p.locator(`${P} label:has-text("${label}") input`).first();
const example = (p, v) => p.locator(`${P} label:has-text("Začít ukázkou") select`).selectOption(v);
const result = (p) => p.locator('[data-flight-result]').innerText();

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'flight', tap);
  await p.waitForSelector(P);
  ok((await settled(p)) === 'ok' && /VYHOVUJE\s+letadlo je vyvážené/.test(await verdict(p)) && /holandský krok/.test(await result(p)) && /není podkladem k provozu/.test(await result(p)), `${name}: vyvážený let s kmity a upozorněním`);
  await p.screenshot({ path: `${S}${name}-vyvazeni.png` });
  await view(p, '[data-flight-result]');
  await p.screenshot({ path: `${S}${name}-kmity.png` });
  await field(p, 'Rychlost').fill('M 1.2');
  ok((await settled(p)) === 'error' && /nadzvukový let/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: nadzvuk odmítne`);
  await example(p, 'gust');
  ok((await settled(p)) === 'ok' && /násobek svisle:\sv\smezích/.test(await verdict(p)), `${name}: poryv zůstane v mezi (${await verdict(p)})`);
  await hit(p, `${P} summary:has-text("Mez a sledované")`, tap);
  await field(p, 'Nejvýš').fill('1.3');
  ok((await settled(p)) === 'bad' && /nejvýš smí být 1,3 g/.test(await verdict(p)), `${name}: přísnější mez nevyhoví a řekne proč`);
  await view(p, '[data-flight-chart]');
  await p.screenshot({ path: `${S}${name}-poryv.png` });

  await example(p, 'turn');
  ok((await settled(p)) === 'ok' && /poloměr 4,9/.test(await result(p)), `${name}: zatáčka 25° při 150 m/s má poloměr 4,92 km (V²/(g·tan φ))`);
  await hit(p, `${P} button:has-text("+ zásah do řízení")`, tap);
  ok((await p.locator(`${P} [data-flight-move]`).count()) === 1 && /výškovka pulz -1 ° v 1 s po 2 s/.test(await p.getAttribute(P, 'data-flight-line')), `${name}: zásah do řízení se přidá`);
  await settled(p);
  await view(p, '[data-flight-move]');
  await p.screenshot({ path: `${S}${name}-zasah.png` });

  await hit(p, `${P} button:has-text("Vzlet")`, tap);
  await field(p, 'Klapky').fill('15');
  ok((await settled(p)) === 'ok' && /vzlet: odlepení po/.test(await verdict(p)) && /zvednutí přídě/.test(await result(p)), `${name}: vzlet má délky a události`);
  await field(p, 'Délka dráhy').fill('1000');
  ok((await settled(p)) === 'bad' && /dráha 1.000 m nestačí/.test(await verdict(p)), `${name}: krátká dráha nevyhoví`);
  await p.screenshot({ path: `${S}${name}-vzlet.png` });
  await example(p, 'landing');
  ok((await settled(p)) === 'ok' && /do zastavení/.test(await verdict(p)), `${name}: přistání vyhoví`);
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: okno při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
  await view(p, '[data-flight-chart]');
  await p.screenshot({ path: `${S}${name}-pristani.png` });
  await hit(p, `${P} label:has-text("Uložit i záznam letu")`, tap);
  await hit(p, `${P} label:has-text("Uložit i graf")`, tap);
  await p.waitForTimeout(400);
  await settled(p);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(4000);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);

  if (!(await p.locator(P).count())) await ribbon(p, 'flight', tap);
  await hit(p, `${P} button:text-is("Vlastní")`, tap);
  await example(p, 'light');
  ok((await settled(p)) === 'ok' && /vlastní letadlo|1,3 t/.test(await result(p)), `${name}: vlastní malé letadlo vyhoví`);
  await view(p, '[data-flight-plane]');
  await p.screenshot({ path: `${S}${name}-vlastni.png` });
  const coef = p.locator(`${P} label:has-text("Součinitele") textarea`);
  await coef.fill((await coef.inputValue()).replace('Cma -0.9', 'Cma 0.4'));
  ok((await settled(p)) === 'bad' && /není stabilní/.test(await verdict(p)), `${name}: těžiště za neutrálním bodem ohlásí nestabilitu`);
  await coef.fill('CL0 0.3 CLx 5');
  ok((await settled(p)) === 'error' && /CLx/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: neznámý součinitel se ohlásí`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  const log = String(await p.evaluate(() => window.mcad.run('let ukázka; výška 3 km; rychlost 150 m/s; poryv boční 8 m/s délka 200 m v 2 s; čas 20 s; záznam')));
  ok(/násobek svisle/.test(log) && /Záznam letu/.test(log), `${name}: textový příkaz dá totéž a uloží záznam ${/Záznam letu/.test(log) ? '' : log.slice(-500)}`);
  if (await p.locator(P).count()) await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
  await p.waitForTimeout(600);
  ok(!(await p.locator(P).count()), `${name}: okno se zavře`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** LT28-10: řízení signálem s hydraulikou, porucha, autopilot, knipl, táhla, vlastní okruhy */
async function controls(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'flight', tap);
  await p.waitForSelector(P);
  await example(p, 'pilot');
  ok((await settled(p)) === 'ok' && /autopilot drží výšku, kurz a rychlost/.test(await verdict(p)) && /Okruh A/.test(await result(p)), `${name}: autopilot dojde na novou výšku a kurz (${(await verdict(p)).replace(/\s+/g, ' ').slice(0, 300)})`);
  await view(p, '[data-flight-rig]');
  await p.screenshot({ path: `${S}${name}-autopilot.png` });
  await view(p, '[data-flight-chart]');
  await p.screenshot({ path: `${S}${name}-autopilot-graf.png` });
  await example(p, 'hydraulics');
  ok((await settled(p)) === 'bad' && /po ztrátě tlaku \(okruh A, B, 10 s\)/.test(await verdict(p)), `${name}: ztráta obou okruhů nevyhoví a řekne proč`);
  await view(p, ':text-is("Řízení a hydraulika")');
  await p.screenshot({ path: `${S}${name}-porucha.png` });
  await p.locator(`${P} label:has-text("Ztráta tlaku") select`).selectOption('A');
  ok((await settled(p)) !== 'bad' && /okruh A ztratil tlak v 10 s, kormidlům zbývá 50 % síly/.test(await verdict(p)), `${name}: po ztrátě jednoho okruhu letí dál na poloviční sílu`);

  await example(p, 'turn');
  await hit(p, `${P} button:has-text("Signál a hydraulika")`, tap);
  await hit(p, `${P} button:has-text("+ zásah do řízení")`, tap);
  await p.locator(`${P} [data-flight-move] label:has-text("Čím") select`).selectOption('stick');
  await p.locator(`${P} [data-flight-move] label:has-text("O kolik") input`).fill('10');
  ok((await settled(p)) === 'ok' && /válce kormidel stačí/.test(await verdict(p)), `${name}: válce na pohyb kniplu stačí`);
  ok(/knipl pulz 10 % v 1 s po 2 s/.test(await p.getAttribute(P, 'data-flight-line')), `${name}: knipl se zadává v procentech`);
  await hit(p, `${P} summary:has-text("Okruhy, válce a kormidla")`, tap);
  const parts = p.locator(`${P} label:has-text("Zápis částí") textarea`);
  await parts.fill('servo výškovka plocha 5 cm²');
  ok((await settled(p)) === 'bad' && /výškovka: válce neudrží povel/.test(await verdict(p)), `${name}: malé válce výškovky neudrží povel`);
  await view(p, '[data-flight-rig]');
  await p.screenshot({ path: `${S}${name}-okruhy.png` });
  await parts.fill('okruh D 200 bar');
  ok((await settled(p)) === 'error' && /okruh A, B nebo C/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: neznámý okruh se ohlásí`);

  await example(p, 'cables');
  ok((await settled(p)) === 'ok' && /síla na řídidlech nepřesáhne/.test(await verdict(p)), `${name}: malé letadlo řízené táhly vyhoví`);
  await hit(p, `${P} summary:has-text("Mez a sledované")`, tap);
  ok(await p.locator(`${P} label:has-text("Mez: veličina") select option[value="Fe"]`).count() === 1, `${name}: sílu na kniplu jde hlídat`);
  await view(p, ':text-is("Řízení a hydraulika")');
  await p.screenshot({ path: `${S}${name}-tahla.png` });
  ok(await fits(p, P), `${name}: okno s řízením se vejde na šířku`);
  const log = String(await p.evaluate(() => window.mcad.run('let ukázka; výška 3 km; rychlost 150 m/s; řízení signál; knipl pulz 10 % v 1 s po 2 s; porucha okruh A v 5 s; čas 15 s; záznam')));
  ok(/okruh A ztratil tlak/.test(log) && /Záznam letu/.test(log), `${name}: textový příkaz dá totéž ${/okruh A/.test(log) ? '' : log.slice(-500)}`);
  ok(!p.errs.length, `${name}: řízení bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** LT28-08 → 09: letadlo z otevřeného draku, původ údajů, vlastní tah, mez platnosti, výpadek motoru */
async function craft(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'flight', tap);
  await p.waitForSelector(P);
  await hit(p, `${P} button:text-is("Z draku")`, tap);
  await p.waitForTimeout(500);
  ok((await p.getAttribute(P, 'data-flight-state')) === 'none' && /není drak/.test(await p.locator('[data-flight-craft]').innerText()), `${name}: bez draku okno řekne, co udělat`);
  await p.evaluate(() => window.mcad.run('drak ukázka'));
  await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(1500);
  if (!(await p.locator(P).count())) { await tab(p, 'Nástroje').catch(() => {}); await ribbon(p, 'flight', tap); }
  if (!(await p.locator('[data-flight-craft]').count())) await hit(p, `${P} button:text-is("Z draku")`, tap);
  await p.waitForFunction((s) => ['ok', 'warn', 'bad', 'error'].includes(document.querySelector(s)?.getAttribute('data-flight-state')), P, { timeout: 180000 });
  const first = await settled(p);
  ok(first === 'ok' && /210,\d+ t/.test(await p.locator('[data-flight-craft]').innerText()) && /holandský krok/.test(await result(p)), `${name}: nakreslený drak se zváží a vyváží (${first}, ${(await verdict(p)).replace(/\s+/g, ' ').slice(0, 200)})`);
  // okno Kolize, které stavba draku otevřela, nesmí výsledek letu zakrýt; kdo na něj přepne, záložkou se vrátí
  await p.waitForTimeout(800);
  ok(await p.locator('[data-flight-verdict]').isVisible(), `${name}: výsledek letu je vidět i s otevřeným oknem Kolize`);
  if (tap) {
    await hit(p, '.cad-list-zal:visible:has-text("Kolize")', tap);
    ok(!(await p.locator('[data-flight-verdict]').isVisible()), `${name}: záložka ukáže okno Kolize`);
    await hit(p, '.cad-list-zal:visible:has-text("Let")', tap);
    ok(await p.locator('[data-flight-verdict]').isVisible(), `${name}: záložkou se k výsledku letu dá vrátit`);
  }
  await p.screenshot({ path: `${S}${name}-drak.png` });
  const from = await result(p);
  ok(/Odkud jsou údaje/i.test(from) && /z modelu/.test(from) && /odhad/.test(from), `${name}: u údajů je původ`);
  await view(p, ':text("Odkud jsou údaje")');
  await p.screenshot({ path: `${S}${name}-drak-puvod.png` });
  await field(p, 'Tah jednoho motoru').fill('300');
  ok((await settled(p)) === 'ok' && /motor 300 kN/.test(await p.getAttribute(P, 'data-flight-line')) && /zadáno/.test(await result(p)), `${name}: zadaný tah nahradí odhad`);
  await field(p, 'Klapky').fill('20');
  ok((await settled(p)) === 'warn' && /mimo ověřený rozsah/.test(await verdict(p)), `${name}: velká výchylka je jen orientační`);
  await field(p, 'Klapky').fill('');
  await example(p, 'turn');
  ok((await settled(p)) === 'ok' && /^let drak;/.test(await p.getAttribute(P, 'data-flight-line')), `${name}: zatáčka nakresleného draku vyhoví`);
  ok(await fits(p, P), `${name}: okno s drakem se vejde na šířku`);
  const log = String(await p.evaluate(() => window.mcad.run('let drak; výška 3 km; rychlost 150 m/s; výpadek motor 1 v 2 s; čas 20 s')));
  ok(/Odkud jsou údaje o letadle/.test(log) && /kurz: na začátku 0°, na konci -/.test(log), `${name}: textový příkaz letí s drakem a po výpadku zatáčí k motoru ${/Odkud/.test(log) ? '' : log.slice(-500)}`);
  ok(!p.errs.length, `${name}: drak bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** vlákno výpočtu mluví jazykem stránky */
async function german(b) {
  const p = await openCad(b, {}, '/de/cad');
  await p.evaluate(() => [...document.querySelectorAll('[data-pas-karty] button')].find((x) => x.innerText.trim() === 'Werkzeuge')?.click());
  await p.waitForTimeout(500);
  await ribbon(p, 'flight', false);
  await p.waitForSelector(P);
  ok((await settled(p)) === 'ok', 'němčina: ukázka vyhoví');
  const t = await p.locator(P).innerText();
  ok(/getrimmt/.test(t) && !/[ěřů]/.test(t), 'němčina: výsledek z vlákna je německy');
  await p.locator(`${P} select`).first().selectOption('hydraulics');
  ok((await settled(p)) === 'bad' && /nach dem Druckverlust \(Kreis A, B/.test(await verdict(p)), 'němčina: porucha hydrauliky je německy');
  ok(!/[ěřů]/.test(await p.locator(P).innerText()), 'němčina: v okně s řízením nezůstala čeština');
  await p.screenshot({ path: `${S}de.png` });
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await controls(b, 'pc', {}, false);
    await craft(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
    await controls(b, 'mobil', PHONE, true);
    await craft(b, 'mobil', PHONE, true);
    await german(b);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
