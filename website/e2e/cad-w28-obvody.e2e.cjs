// Vlna 28 (LT28-04) – okno Elektrický obvod klikáním na PC i mobilu: přívod s jističem, kondenzátor, vlastní prvek, chyba zadání, motory, zápis do protokolu.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-obvody.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-obvody').replace(/\/?$/, '/');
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

/** nastaví hodnotu řádku prvku (otevře ho, když je zavřený) */
async function setEl(p, el, label, v, tap) {
  const row = `[data-circuit-row="${el}"]`;
  if ((await attr(p, `${row} button[aria-expanded]`, 'aria-expanded')) !== 'true') await hit(p, `${row} button[aria-expanded]`, tap);
  await setNum(p, row, label, v);
}
const volt = async (p, n) => Number(new RegExp(`(?:^|,)${n}:([^,]+)`).exec((await attr(p, P, 'data-circuit-nodes')) ?? '')?.[1]);
const P = '[data-circuit-panel]';

async function circuit(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'circuit', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(600);
  // přívod 230 V: Ri 0,2 + 2×25 m 2,5 mm² Cu 70 °C (0,4125 Ω) + 26,45 Ω → K = 230·26,45/27,0625 = 224,79 V
  const k = await volt(p, 'K');
  ok(Math.abs(k - 224.8) < 0.15, `${name}: napětí na konci přívodu odpovídá ručnímu výpočtu 224,8 V (${k})`);
  const v = await p.locator('[data-circuit-verdict]').innerText();
  ok((await attr(p, P, 'data-circuit-state')) === 'ok' && /VYHOVUJE/.test(v), `${name}: přívod vyhovuje (${v.replace(/\n/g, ' ').slice(0, 140)})`);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  await p.locator('[data-circuit-verdict]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-zaver.png` });
  await setEl(p, 'W1', 'Délka vedení', 120, tap);
  await p.screenshot({ path: `${S}${name}-prvek.png` });
  const bad = await p.locator('[data-circuit-verdict]').innerText();
  ok((await attr(p, P, 'data-circuit-state')) === 'bad' && /NEVYHOVUJE/.test(bad) && /uzlu K/.test(bad), `${name}: dlouhé vedení nevyhovuje a závěr jmenuje místo (${bad.replace(/\n/g, ' ').slice(0, 160)})`);
  ok(/elektrikář/.test(await p.locator('[data-circuit-warning]').innerText()), `${name}: varování, že to není schválený návrh`);
  // nabíjení kondenzátoru: u(50 ms) = 24·(1 − e^−5) = 23,838 V
  await p.locator(`${P} select`).first().selectOption('rc');
  await p.waitForTimeout(600);
  const c = await volt(p, 'B');
  ok(Math.abs(c / (24 * (1 - Math.exp(-5))) - 1) < 0.001, `${name}: kondenzátor po 50 ms má 23,84 V (${c})`);
  ok((await p.locator('[data-circuit-chart] svg polyline, [data-circuit-chart] svg path').count()) > 0 && (await p.locator('[data-circuit-scheme] svg').count()) === 1, `${name}: schéma a graf`);
  // přidat klikáním druhý odpor B–0: dělič 24·100/200 = 12 V
  await p.locator(`${P} select[aria-label="Přidat prvek"]`).selectOption('R');
  await p.waitForTimeout(300);
  await p.locator('[data-circuit-row="R2"] input').nth(0).fill('B');
  await p.locator('[data-circuit-row="R2"] input').nth(1).fill('0');
  await p.waitForTimeout(500);
  const d = await volt(p, 'B');
  ok(Math.abs(d - 12 * (1 - Math.exp(-10))) < 0.012, `${name}: po přidání odporu je na B 12 V (${d})`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await p.locator('[data-circuit-chart]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-graf.png` });
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(1500);
  ok((await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count()) === 1, `${name}: zapsáno do protokolu`);
  // chybné zadání: uzel bez spojení se zemí
  await p.locator(`${P} select`).first().selectOption('rc');
  await hit(p, '[data-circuit-row="U1"] button[aria-label^="Odebrat"]', tap);
  await p.waitForTimeout(400);
  const err = await p.locator(`${P} [role="alert"]`).innerText();
  ok((await attr(p, P, 'data-circuit-state')) === 'error' && /zdroj/.test(err) && /Oprava/.test(err), `${name}: bez zdroje srozumitelná chyba s opravou (${err.replace(/\n/g, ' ')})`);
  await p.locator(`${P} [role="alert"]`).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-chyba.png` });
  for (const ex of ['three', 'dcmotor', 'start3']) {
    await p.locator(`${P} select`).first().selectOption(ex);
    await p.waitForTimeout(900);
    ok(!['error', null].includes(await attr(p, P, 'data-circuit-state')) && (await fits(p, P)), `${name}: ukázka ${ex} (${(await p.locator('[data-circuit-verdict]').innerText()).replace(/\n/g, ' ').slice(0, 120)})`);
    await p.locator('[data-circuit-scheme]').scrollIntoViewIfNeeded();
    await p.waitForTimeout(200);
    await p.screenshot({ path: `${S}${name}-${ex}.png` });
  }
  const t = await run(p, 'obvod U1 A 0 24 V; R1 A B 100; R2 B 0 300');
  ok(/NEPOSOUZENO/.test(t) && /18 V/.test(t) && !/^✗/m.test(t), `${name}: totéž textem (${t.slice(0, 300).replace(/\n/g, ' ')})`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await circuit(b, 'pc', {}, false);
    await circuit(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
