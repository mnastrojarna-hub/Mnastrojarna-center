// Vlna 28 (LT28-14) – okno Drak letadla: podrobný motor z otevřené sestavy vybraný v gondole, stavba, hmotnost a znovuotevření okna; PC i mobil.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-motor-v-letadle.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-motor-v-letadle').replace(/\/?$/, '/');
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

const P = '[data-airframe-panel]';
const row = (id) => `[data-airframe-row="${id}"]`;
async function openRow(p, id, tap) {
  if ((await attr(p, `${row(id)} button[aria-expanded]`, 'aria-expanded')) !== 'true') await hit(p, `${row(id)} button[aria-expanded]`, tap);
}
const state = (p) => attr(p, P, 'data-airframe-state');
async function build(p, tap, ms) {
  await hit(p, `${P} button:has-text("Postavit a zvážit")`, tap);
  await p.waitForFunction((s) => !['busy', 'old', 'ready'].includes(document.querySelector(s)?.getAttribute('data-airframe-state')), P, { timeout: ms });
  await p.waitForTimeout(1500);
}

const ENGINE = ['nový díl "Gondola motoru"', 'materiál hliník', 'skica XZ: čára 100 560 150 640; čára 150 640 700 700; čára 700 700 1400 690; čára 1400 690 2700 500; čára 2700 500 2700 480; čára 2700 480 1400 660; čára 1400 660 700 660; čára 700 660 100 560', 'rotovat osa X',
  'nový díl "Hřídel"', 'materiál ocel', 'válec 60 2200 v 300 0 0 osa X', 'nová sestava "Můj motor"', 'vložit "Gondola motoru" v 0 0 0 ukotvit', 'vložit "Hřídel" v 0 0 0'].join('\n');
const PLANE = 'drak "Střední letoun"; trup délka 24 m průměr 2,6 m stěna 3; křídlo v 9 m 0,8 m -0,8 m hloubka 3,6 m profil 2412 nastavení 2 stěna 4; úsek 10 m hloubka 1,6 m šíp 12 vzepětí 5; gondola "M" v 7,6 m 4 m -1,7 m průměr 1,4 m délka 2,6 m motor 900 kg; bez kolizí';

async function engine(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await run(p, ENGINE);
  await run(p, PLANE);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'airframe', tap);
  await p.waitForSelector(P);
  await openRow(p, 'pods:M', tap);
  const box = `${row('pods:M')} [data-airframe-engine]`;
  const names = await p.locator(`${box} option`).allInnerTexts();
  ok(names.length === 2 && /Můj motor/.test(names[1]), `${name}: nabídka motorů jsou otevřené sestavy bez letadla (${names.join(' | ')})`);
  await p.selectOption(`${box} select`, 'Můj motor');
  await p.waitForTimeout(500);
  ok(/sestava "Můj motor"/.test(await attr(p, P, 'data-airframe-line')) && (await p.locator(`${row('pods:M')} label`).count()) === 4, `${name}: rozměry motoru se nezadávají, zbyla poloha a výběr`);
  await p.locator(box).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-vyber.png` });
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await build(p, tap, 240000);
  const t = await p.locator('[data-airframe-result]').innerText().catch(() => '');
  ok(/podrobná sestava „Můj motor“: 2 kus/.test(t) && (await state(p)) !== 'error', `${name}: letadlo stojí s motorem ze sestavy (${await state(p)}: ${t.slice(0, 160)})`);
  const d = await run(p, 'stav');
  ok(/Můj motor/.test(d), `${name}: podsestavy motoru jsou v letadle`);
  await p.locator('[data-airframe-result]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-letadlo.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: GL, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  for (const [n, o, t] of [['pc', {}, false], ['mobil', PHONE, true]]) await engine(b, n, o, t).catch((e) => ok(false, `${n}: ${String(e).slice(0, 400)}`));
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'vše v pořádku');
})();
