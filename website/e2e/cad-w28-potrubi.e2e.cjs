// Vlna 28 (SI28-02) – okno Potrubí a hydraulika klikáním na PC i mobilu: ztráta, kolena, závěr, graf, válec, zápis do protokolu.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-potrubi.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-potrubi').replace(/\/?$/, '/');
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

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const P = '[data-flow-panel]';
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'flow', tap);
  await p.waitForSelector(P);
  await setNum(p, P, 'Průtok', 50);
  await setNum(p, P, 'Vnitřní průměr', 25);
  await setNum(p, P, 'Délka', 12);
  // v = Q/A = 1,698 m/s, Re ≈ 42 000, λ ≈ 0,0262 → Δp ≈ 0,18 bar
  const loss = Number(await attr(p, P, 'data-flow-loss'));
  ok(loss > 16000 && loss < 20000, `${name}: ztráta odpovídá ručnímu výpočtu 0,18 bar (${(loss / 1e5).toFixed(3)} bar)`);
  ok((await attr(p, P, 'data-flow-state')) === 'open' && /NEPOSOUZENO/.test(await p.locator('[data-flow-verdict]').innerText()), `${name}: bez zadané meze se výsledek neposuzuje`);
  await p.locator(`${P} select[aria-label^="Přidat koleno"]`).first().selectOption('elbow');
  await p.waitForTimeout(300);
  await setNum(p, P, 'Počet', 3);
  const withElbow = Number(await attr(p, P, 'data-flow-loss'));
  ok(withElbow > loss + 500, `${name}: kolena ztrátu zvýší (${(withElbow / 1e5).toFixed(3)} bar)`);
  await hit(p, `${P} summary`, tap);
  await setNum(p, P, 'Dovolená ztráta', 0.5);
  ok((await attr(p, P, 'data-flow-state')) === 'ok', `${name}: do 0,5 bar vyhovuje`);
  await p.locator('[data-flow-verdict]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-vyhovuje.png` });
  await hit(p, `${P} button:has-text("další úsek")`, tap);
  await setNum(p, P, 'Vnitřní průměr', 12, 1);
  await setNum(p, P, 'Délka', 6, 1);
  const bad = await p.locator('[data-flow-verdict]').innerText();
  ok((await attr(p, P, 'data-flow-state')) === 'bad' && /NEVYHOVUJE/.test(bad) && /úsek 2/.test(bad), `${name}: zúžení nevyhovuje a závěr jmenuje úsek (${bad.replace(/\n/g, ' ').slice(0, 120)})`);
  ok((await p.locator('[data-flow-chart] svg polyline').count()) > 0, `${name}: graf ztráty`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  await p.locator('[data-flow-chart]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-vysledek.png` });
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(1500);
  const sent = await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count();
  ok(sent === 1, `${name}: zapsáno do protokolu`);
  await setNum(p, P, 'Vnitřní průměr', 0, 1);
  ok((await attr(p, P, 'data-flow-state')) === 'error' && (await p.locator(`${P} [role="alert"]`).innerText()).length > 5, `${name}: nulový průměr dá srozumitelnou chybu, ne číslo`);
  // válec
  await hit(p, `${P} button:has-text("Hydraulický válec")`, tap);
  await setNum(p, P, 'Průměr pístu', 63);
  await setNum(p, P, 'Průměr pístnice', 36);
  await setNum(p, P, 'Potřebná síla', 45);
  const F = Number(await attr(p, P, 'data-flow-force'));
  ok(Math.abs(F / 49876 - 1) < 0.001, `${name}: válec 63/36 při 160 bar tlačí 49,9 kN (${F.toFixed(0)} N)`);
  ok((await attr(p, P, 'data-flow-state')) === 'ok', `${name}: na 45 kN stačí`);
  await p.locator('[data-flow-verdict]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-valec.png` });
  const t = await run(p, 'potrubí voda 20 průtok 50 l/min průměr 25 délka 12 koleno 3 dovoleno 0.5 bar');
  ok(/VYHOVUJE/.test(t) && !/^✗/m.test(t), `${name}: totéž textem`);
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
