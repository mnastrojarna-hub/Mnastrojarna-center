// Vlna 28 (LT28-06) – okno Soustava v čase klikáním na PC i mobilu: schéma, úprava prvku, ukázky, hmota z dílu, chyba, protokol, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-soustava.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-soustava').replace(/\/?$/, '/');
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
const P = '[data-system-panel]';
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(500); await p.waitForFunction((s) => { const q = document.querySelector(s)?.getAttribute('data-system-state'); return !!q && q !== 'busy'; }, P, { timeout: 120000 }); return p.getAttribute(P, 'data-system-state'); };
const verdict = (p) => p.locator('[data-system-verdict]').innerText();
const view = (p, sel) => p.locator(`${P} ${sel}`).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const row = (n) => `${P} [data-system-row="${n}"]`;
const write = async (p, n, t) => { const f = p.locator(`${row(n)} textarea`); await f.scrollIntoViewIfNeeded(); await f.fill(t); };
const field = (p, label) => p.locator(`${P} label:has-text("${label}") input`).first();
const example = (p, v) => p.locator(`${P} label:has-text("Začít ukázkou") select`).selectOption(v);

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'system', tap);
  await p.waitForSelector(P);
  const table = () => p.locator('[data-system-result] table').innerText();
  // ručně: 20 N / 200 N/m = 100 mm, přejezd e^(−π·0,2/√0,96) = 52,7 % → nejvíc 153 mm
  ok((await settled(p)) === 'ok' && /VYHOVUJE/.test(await verdict(p)) && /153 mm/.test(await table()), `${name}: hmota s pružinou vyhoví a vystoupí na 153 mm`);
  ok((await p.locator(`${P} [data-system-scheme] [data-block]`).count()) === 4, `${name}: schéma má čtyři prvky`);
  await p.screenshot({ path: `${S}${name}-hmota.png` });
  // klepnutí do schématu otevře prvek; dvojnásobná tuhost = poloviční výchylka 50 mm (ve 3 s ještě 0,1 mm dokmitává)
  await hit(p, `${P} [data-system-scheme] [data-block="K"] text`, tap);
  await write(p, 'K', 'pružina M 400 N/m');
  ok((await settled(p)) === 'bad' && /NEVYHOVUJE/.test(await verdict(p)) && /50,1 mm/.test(await table()), `${name}: s dvojnásobnou tuhostí se ustálí na 50 mm a nevyhoví`);
  await p.screenshot({ path: `${S}${name}-prvek.png` });
  await write(p, 'K', 'pružina M 400 kg');
  ok((await settled(p)) === 'error' && /tuhost.*kg/.test(await p.locator(`${P} [role=alert]`).innerText()) && /border-brand/.test(await p.locator(row('K')).getAttribute('class')), `${name}: špatná jednotka se ohlásí a řádek zčervená`);
  await view(p, '[role=alert]');
  await p.screenshot({ path: `${S}${name}-chyba.png` });
  await write(p, 'K', 'pružina M 200 N/m');
  await field(p, 'Nejpozději do').fill('0.5 s');
  ok((await settled(p)) === 'bad' && /dovoleno je 500 ms/.test(await verdict(p)), `${name}: krátká doba nevyhoví a řekne proč`);
  await p.locator(`${P} select[aria-label="Přidat prvek"]`).selectOption('spring');
  ok(await p.locator(row('K2')).count(), `${name}: nový prvek dostane volné jméno`);
  await hit(p, `${row('K2')} button[aria-label^="Odebrat"]`, tap);

  await example(p, 'drive');
  ok((await settled(p)) === 'ok' && /1\s500 ot\/min/.test(await table()), `${name}: motor s regulátorem drží 1500 ot/min`);
  ok((await p.locator('[data-system-chart] svg polyline, [data-system-chart] svg path').count()) > 2, `${name}: grafy otáček, proudu a napětí`);
  await p.screenshot({ path: `${S}${name}-motor.png` });
  await view(p, '[data-system-result]');
  await p.screenshot({ path: `${S}${name}-motor-vysledek.png` });
  await example(p, 'servo');
  // ručně: 200 mm při 0,214 m/s a dojezd exponenciálou se zesílením kolem 7 1/s; nejdřív za 0,93 s
  ok((await settled(p)) === 'ok' && /300 mm/.test(await table()), `${name}: hydraulické servo dojede na 300 mm`);
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: okno při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
  await view(p, '[data-system-result]');
  await p.screenshot({ path: `${S}${name}-servo.png` });
  for (const k of ['table', 'relay']) {
    await example(p, k);
    ok((await settled(p)) === 'ok', `${name}: ukázka ${k} vyhoví`);
  }
  await hit(p, `${P} label:has-text("Uložit i graf")`, tap);
  await p.waitForTimeout(600);
  await settled(p);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(3000);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);

  // hmotnost z otevřeného dílu: ocel 7,85 g/cm³, ⌀40 × 100 mm = 0,98646 kg
  const log = String(await p.evaluate(() => window.mcad.run('nový díl "Píst"\nmateriál ocel\nválec 40 100\nsoustava M = hmota díl "Píst"; F = síla M 10 N; čas 1 s')));
  ok(/0\.98646 kg/.test(log), `${name}: textový příkaz vezme hmotnost z dílu ${/0\.98646/.test(log) ? '' : log.slice(-700)}`);
  if (!(await p.locator(P).count())) await ribbon(p, 'system', tap);
  await p.waitForSelector(P);
  await settled(p);
  await hit(p, `${row('M')} button[aria-expanded]`, tap);
  await write(p, 'M', 'hmota díl "Píst"');
  await settled(p);
  ok(/0\.98646 kg/.test(await p.locator(P).innerText()), `${name}: okno vezme hmotnost z otevřeného dílu`);
  await view(p, '[data-system-verdict]');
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
  await ribbon(p, 'system', false);
  await p.waitForSelector(P);
  ok((await settled(p)) === 'ok', 'němčina: ukázka vyhoví');
  const t = await p.locator(P).innerText();
  ok(/Energie: zugeführt/.test(t) && !/[ěřů]/.test(t), 'němčina: výsledek z vlákna je německy');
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
