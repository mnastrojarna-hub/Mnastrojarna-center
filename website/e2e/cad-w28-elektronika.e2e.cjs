// Vlna 28 (LT28-05) – elektronika v okně Elektrický obvod klikáním na PC i mobilu: ukázky, vlastní prvek, frekvenční charakteristika, program, chyba, totéž textem; okno v angličtině a němčině.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-elektronika.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-elektronika').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, { lang, ...opts } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(`${BASE}${lang ? `/${lang}` : ''}/cad`, { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro|Loading the OpenCascade|OpenCascade-Kern wird geladen/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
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

const pickExample = async (p, ex) => { await p.locator(`${P} select`).first().selectOption(ex); await p.waitForTimeout(1500); };
const shot = async (p, sel, file) => { await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); await p.waitForTimeout(250); await p.screenshot({ path: `${S}${file}.png` }); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

async function electronics(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'circuit', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(600);
  for (const ex of ['rectifier', 'amp', 'invert', 'osc', 'pid', 'program']) {
    await pickExample(p, ex);
    ok(!['error', null].includes(await attr(p, P, 'data-circuit-state')) && (await fits(p, P)), `${name}: ukázka ${ex} se spočítá a vejde (${(await p.locator('[data-circuit-verdict]').innerText()).replace(/\n/g, ' ').slice(0, 110)})`);
    if (ex === 'rectifier') ok(near(await volt(p, 'K'), 5.2, 0.05) && /Zenerovo/.test(await p.locator('[data-circuit-part="D2"]').innerText()), `${name}: stabilizátor drží 5,2 V (${await volt(p, 'K')})`);
    if (ex === 'invert') ok(near(await volt(p, 'Y'), -5, 0.001), `${name}: invertující zesilovač −10 × 0,5 V (${await volt(p, 'Y')})`);
    if (ex === 'amp') ok(/mezní kmitočet/.test(await p.locator('[data-circuit-bode]').allInnerTexts().then((x) => x.join(' '))), `${name}: frekvenční charakteristika (${(await p.locator('[data-circuit-bode]').allInnerTexts()).join(' ')})`);
    if (ex === 'pid') ok(near(await volt(p, 'Y'), 3, 0.005), `${name}: regulátor drží žádané 3 V (${await volt(p, 'Y')})`);
    if (ex === 'program') ok(/S1 .*S2 .*S1/.test(await p.locator('[data-circuit-states]').innerText()), `${name}: program střídá stavy`);
    await shot(p, '[data-circuit-scheme]', `${name}-${ex}-schema`);
    await shot(p, (await p.locator('[data-circuit-part], [data-circuit-logic]').count()) ? '[data-circuit-part], [data-circuit-logic]' : '[data-circuit-chart]', `${name}-${ex}-vysledek`);
  }
  // klikáním: k usměrňovači místo Zenerovy diody LED s odporem v sérii z ručního výpočtu
  await pickExample(p, 'invert');
  for (const el of ['R1', 'R2', 'OZ1']) await hit(p, `[data-circuit-row="${el}"] button[aria-label^="Odebrat"]`, tap);
  await setEl(p, 'U1', 'Napětí', 12, tap);
  await p.locator(`${P} select[aria-label="Přidat prvek"]`).selectOption('R');
  await p.waitForTimeout(200);
  for (const [k, v] of [[0, 'X'], [1, 'B']]) await p.locator('[data-circuit-row="R1"] input').nth(k).fill(v);
  await setNum(p, '[data-circuit-row="R1"]', 'Odpor', 500);
  await p.locator(`${P} select[aria-label="Přidat prvek"]`).selectOption('LED');
  await p.waitForTimeout(500);
  // (12 − 2) V / 500 Ω = 20 mA, přesně zadaný bod LED
  const led = await p.locator('[data-circuit-part="LED1"]').innerText();
  ok(near(await volt(p, 'B'), 2, 0.001) && /20 mA/.test(led), `${name}: LED přidaná klikáním svítí 20 mA (${led})`);
  await p.locator('[data-circuit-row="LED1"]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-led.png` });
  // vlastní zápis a chyba: hradlo s jedním uzlem
  await p.locator(`${P} select[aria-label="Přidat prvek"]`).selectOption('raw');
  await p.waitForTimeout(300);
  await p.locator(`${P} label:has-text("Zápis jako v příkazu") input`).fill('H9 B nand');
  await p.waitForTimeout(600);
  const err = await p.locator(`${P} [role="alert"]`).innerText();
  ok(/H9/.test(err) && /Oprava/.test(err), `${name}: chyba zápisu řekne místo a opravu (${err.replace(/\n/g, ' ')})`);
  await p.locator(`${P} [role="alert"]`).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-chyba.png` });
  const t = await run(p, 'obvod U1 P 0 12 V; R1 P B 100k; R2 P C 1k; Q1 C B 0 npn beta 100');
  ok(/aktivní oblast/.test(t) && !/^✗/m.test(t), `${name}: tranzistor textem (${t.slice(0, 200).replace(/\n/g, ' ')})`);
  const u = await run(p, 'obvod U1 P 0 5 V; R1 P C 1k; R2 P D 1k; R3 D B 10k; R4 C A 10k; Q1 C B 0 npn; Q2 D A 0 npn');
  ok(/není stabilní/.test(u) && !/Napětí uzlů/.test(u), `${name}: nestabilní obvod se odmítne bez čísla (${u.slice(0, 200).replace(/\n/g, ' ')})`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** okno v cizím jazyce: nic českého, ukázky počítají, text se vejde */
async function foreign(b, lang, opts, name, tap) {
  const p = await openCad(b, { ...opts, lang });
  await tab(p, lang === 'en' ? 'Tools' : 'Werkzeuge');
  await ribbon(p, 'circuit', tap);
  await p.waitForSelector(P);
  for (const ex of ['feed', 'start3', 'rectifier', 'amp', 'program']) {
    await pickExample(p, ex);
    await hit(p, '[data-circuit-row] button[aria-expanded]', tap);
    const txt = await p.locator(P).evaluate((e) => e.innerText + ' ' + [...e.querySelectorAll('option, optgroup')].map((o) => o.label || o.textContent).join(' '));
    const cz = txt.match(/\S*[ěřůĚŘŮ]\S*/g);
    ok(!cz && (await fits(p, P)) && !['error', null].includes(await attr(p, P, 'data-circuit-state')), `${name}: ${ex} přeložené a vejde se${cz ? ` – česky: ${cz.slice(0, 8).join(' ')}` : ''}`);
    await p.locator(P).evaluate((e) => { e.scrollTop = 0; });
    await p.screenshot({ path: `${S}${name}-${ex}-a.png` });
    await shot(p, '[data-circuit-verdict]', `${name}-${ex}-b`);
    await shot(p, '[data-circuit-table="els"]', `${name}-${ex}-c`);
  }
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await electronics(b, 'pc', {}, false);
    await electronics(b, 'mobil', PHONE, true);
    await foreign(b, 'en', {}, 'en-pc', false);
    await foreign(b, 'de', PHONE, 'de-mobil', true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
