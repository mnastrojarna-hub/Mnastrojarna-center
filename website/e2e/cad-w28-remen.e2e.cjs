// Vlna 28 (RE28-04) – okno Řemenový pohon klikáním na PC i mobilu: příklad z katalogu, málo řemenů, HTD, zápis do protokolu, tentýž výsledek textem.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-remen.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-remen').replace(/\/?$/, '/');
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

async function belt(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const P = '[data-belt-panel]';
  const verdict = async () => (await p.locator('[data-belt-verdict]').innerText()).replace(/\n/g, ' ');
  const row = async (t) => (await p.locator(`[data-belt-result] tr:has-text("${t}")`).first().innerText()).replace(/\s+/g, ' ');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'belt', tap);
  await p.waitForSelector(P);
  ok((await attr(p, P, 'data-belt-state')) === 'ok', `${name}: okno se otevře s hotovým výsledkem (${(await verdict()).slice(0, 100)})`);
  // příklad z katalogu: 50 kW, 2400 na 1500, XPB 140/224, 1600 mm, c2 1,3 → 5 řemenů, síla na hřídel 5577 N
  await p.locator(`${P} label:has-text("Profil řemene") select`).selectOption('XPB');
  await setNum(p, P, 'Výkon', 50);
  await setNum(p, P, 'Otáčky hnací', 2400);
  await setNum(p, P, 'Otáčky hnané', 1500);
  await setNum(p, P, 'Řemenice hnací', 140);
  await setNum(p, P, 'Řemenice hnaná', 224);
  await p.locator(`${P} label:has-text("Zadáno") select`).selectOption('L');
  await setNum(p, P, 'Délka řemene', 1600);
  await setNum(p, P, 'Provozní součinitel', 1.3);
  ok((await attr(p, P, 'data-belt-count')) === '5' && (await attr(p, P, 'data-belt-state')) === 'ok', `${name}: příklad z katalogu dá 5 řemenů`);
  const shaft = Number((await row('Síla na hřídel v klidu')).replace(/[^\d]/g, ''));
  ok(Math.abs(shaft / 5577 - 1) < 0.005, `${name}: síla na hřídel jako v katalogu 5577 N (${shaft} N)`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await p.locator('[data-belt-verdict]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-klinove.png` });
  await setNum(p, P, 'Počet řemenů', 4);
  ok((await attr(p, P, 'data-belt-state')) === 'bad' && /chybí [\d,]+ kW – stačilo by 5 řemenů/.test(await verdict()), `${name}: 4 řemeny nestačí a závěr řekne o kolik (${(await verdict()).slice(0, 140)})`);
  await setNum(p, P, 'Počet řemenů', 0);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(1500);
  ok((await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count()) === 1, `${name}: zapsáno do protokolu`);
  await setNum(p, P, 'Délka řemene', 400);
  ok((await attr(p, P, 'data-belt-state')) === 'error' && /krátký/.test(await p.locator(`${P} [role="alert"]`).innerText()), `${name}: krátký řemen dá srozumitelnou chybu`);
  // ozubený
  await hit(p, `${P} button:has-text("Ozubený řemen")`, tap);
  await p.locator(`${P} label:has-text("Profil řemene") select`).selectOption('14M');
  await setNum(p, P, 'Výkon', 30);
  await setNum(p, P, 'Otáčky hnací', 1440);
  await setNum(p, P, 'Otáčky hnané', 685);
  await setNum(p, P, 'Zuby hnací', 38);
  await setNum(p, P, 'Zuby hnané', 80);
  await setNum(p, P, 'Délka řemene', 1778);
  await setNum(p, P, 'Provozní součinitel', 1.9);
  ok((await attr(p, P, 'data-belt-width')) === '115' && (await p.locator('text=NEOVĚŘENO').count()) > 0, `${name}: HTD 14M 115 mm, neověřené předpětí je označené`);
  await p.locator('[data-belt-verdict]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-ozubeny.png` });
  const t = await run(p, 'řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB řemenice 140/224 délka 1600 c2 1.3');
  ok(/(^|[^E])VYHOVUJE: 5 × řemen XPB/m.test(t) && !/^✗/m.test(t), `${name}: totéž textem (${t.replace(/\s+/g, ' ').slice(0, 160)})`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await belt(b, 'pc', {}, false);
    await belt(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
