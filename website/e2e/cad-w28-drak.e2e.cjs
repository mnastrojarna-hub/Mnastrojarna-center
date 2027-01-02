// Vlna 28 (LT28-07) – okno Drak letadla klikáním na PC i mobilu: náhled, úprava částí, chyba zadání, křídlo s vlastním profilem a klapkou, stavba a zvážení, ukázkový letoun.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-drak.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-drak').replace(/\/?$/, '/');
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

async function airframe(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'airframe', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(600);
  ok((await state(p)) === 'ready' && (await p.locator('[data-airframe-preview] svg path').count()) > 20, `${name}: okno s náhledem ukázkového letounu`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  ok((await p.evaluate(() => [...document.querySelectorAll('[data-ribbon] svg path')].filter((e) => !/^(none|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(e).fill)).length)) > 10, `${name}: náhled nemění barvy ikon stránky`);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  // chybné zadání: klapka přes zlom křídla
  await openRow(p, 'ctrls:Klapka vnitřní', tap);
  await setNum(p, row('ctrls:Klapka vnitřní'), 'Konec (podíl délky)', 28.2);
  const err = await p.locator(`${P} [role="alert"]`).innerText();
  ok((await state(p)) === 'error' && /zlom/.test(err) && (await p.locator(`${P} button:has-text("Postavit a zvážit")`).isDisabled()), `${name}: klapka přes zlom křídla se odmítne srozumitelně (${err})`);
  await p.locator(`${P} [role="alert"]`).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-chyba.png` });
  // jen křídlo s vlastním profilem a klapkou
  await p.locator(`${P} select`).first().selectOption('wing');
  await p.waitForTimeout(400);
  const add = `${P} select[aria-label="Přidat část"]`;
  await p.locator(add).selectOption('foil');
  await p.locator(add).selectOption('flap');
  await p.waitForTimeout(300);
  await openRow(p, 'wing', tap);
  await p.locator(`${row('wing')} label:has-text("Profil u kořene") input`).fill('P1');
  await p.locator(`${row('wing')} label:has-text("Profil u kořene") input`).press('Enter');
  await p.waitForTimeout(300);
  await openRow(p, 'ctrls:Klapka', tap);
  await setNum(p, row('ctrls:Klapka'), 'Výchylka', 25, 0);
  ok(/profil P1/.test(await attr(p, P, 'data-airframe-line')) && /výchylka 25/.test(await attr(p, P, 'data-airframe-line')), `${name}: zadání obsahuje vlastní profil a výchylku`);
  await p.screenshot({ path: `${S}${name}-uprava.png` });
  await build(p, tap, 240000);
  const v = await p.locator('[data-airframe-verdict]').innerText().catch(() => '');
  ok((await state(p)) === 'ok' && /VYHOVUJE/.test(v), `${name}: křídlo se postavilo (${v.replace(/\n/g, ' ').slice(0, 160)})`);
  await p.locator('[data-airframe-verdict]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}${name}-kridlo.png` });
  const t = await run(p, 'stav');
  const sum = Number((/hmotnost Σ ([\d\s\u00a0.,]+) kg/.exec(t)?.[1] ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.'));
  const mass = Number(await attr(p, P, 'data-airframe-mass'));
  ok(Math.abs(sum / mass - 1) < 0.001, `${name}: hmotnost v okně ${mass.toFixed(3)} kg je stejná jako obecné vážení sestavy ${sum} kg`);
  // znovu otevřené okno převezme název otevřené sestavy, i přejmenované
  await run(p, 'název "Zkušební křídlo 7"');
  await p.locator(`${P} button[aria-label="Zavřít"], ${P} button[title="Zavřít"], button[aria-label="Zavřít"], button[title="Zavřít"]`).last().click().catch(() => {});
  await p.waitForSelector(P, { state: 'detached', timeout: 10000 }).catch(() => {});
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'airframe', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(600);
  ok(/^drak "Zkušební křídlo 7"/.test(await attr(p, P, 'data-airframe-line')), `${name}: znovu otevřené okno má název sestavy (${(await attr(p, P, 'data-airframe-line')).slice(0, 40)})`);
  if (process.env.E2E_DRAK_CELY !== '0') {
    await p.locator(`${P} select`).first().selectOption('sample');
    await p.waitForTimeout(400);
    await build(p, tap, 900000);
    const w = await p.locator('[data-airframe-verdict]').innerText().catch(() => '');
    ok((await state(p)) === 'ok' && /nezasahují/.test(w), `${name}: celý ukázkový letoun bez průniků (${w.replace(/\n/g, ' ').slice(0, 160)})`);
    ok((await p.locator('[data-airframe-table] tbody tr').count()) === 8 && (await fits(p, P)), `${name}: tabulka hmotností po celcích`);
    await p.locator('[data-airframe-table]').scrollIntoViewIfNeeded();
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${S}${name}-letoun.png` });
    await p.evaluate(() => document.querySelector('[data-airframe-panel]')?.scrollTo(0, 99999));
    await p.screenshot({ path: `${S}${name}-letoun-konec.png` });
    await p.locator('button[aria-label="Zavřít"], button[title="Zavřít"]').last().click().catch(() => {});
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${S}${name}-model.png` });
  }
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

/** LT28-12: celé letadlo – motory, soustavy, kabina; hmotnosti po celcích, plynulé otáčení, let z okna kabiny */
async function whole(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'airframe', tap);
  await p.waitForSelector(P);
  await p.locator(`${P} select`).first().selectOption('full');
  await p.waitForTimeout(500);
  ok((await state(p)) === 'ready' && /motory \[.+\]; soustavy; kabina/.test(await attr(p, P, 'data-airframe-line')) && (await fits(p, P)), `${name}: okno má zadání celého letadla`);
  await p.locator('[data-airframe-outfit]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-cele-zadani.png` });
  // dmychadlo, které se do gondoly nevejde, okno odmítne dřív, než se staví
  await openRow(p, 'pods:M', tap);
  await setNum(p, row('pods:M'), 'Průměr', 2.6);
  ok((await state(p)) === 'error' && /zvětši průměr gondoly/.test(await p.locator(`${P} [role="alert"]`).innerText()), `${name}: malá gondola se odmítne s potřebným průměrem`);
  await setNum(p, row('pods:M'), 'Průměr', 3.7);
  if (tap) await hit(p, `${P} label:has-text("Zkontrolovat, že díly")`, tap);
  const t0 = Date.now();
  await build(p, tap, 900000);
  const sec = Math.round((Date.now() - t0) / 1000);
  const w = await p.locator('[data-airframe-verdict]').innerText().catch(() => '');
  ok((await state(p)) === (tap ? 'warn' : 'ok') && /140 z 140/.test(w), `${name}: celé letadlo postavené za ${sec} s (${w.replace(/\n/g, ' ').slice(0, 160)})`);
  const cells = await p.locator('[data-airframe-table] tbody tr').evaluateAll((r) => r.map((e) => [...e.children].map((x) => x.textContent)));
  const kg = (t) => (/–/.test(t) ? 0 : parseFloat(t.replace(/[\s\u00a0]/g, '').replace(',', '.')) * (/t$/.test(t) ? 1000 : 1));
  const sum = cells.reduce((v, r) => v + kg(r[2]) + kg(r[3]), 0);
  ok(cells.length === 10 && Math.abs(sum / Number(await attr(p, P, 'data-airframe-mass')) - 1) < 0.001, `${name}: deset celků dá dohromady celou hmotnost ${Math.round(sum)} kg`);
  await p.locator('[data-airframe-table]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-cele-vysledek.png` });
  await p.locator('button[aria-label="Zavřít"], button[title="Zavřít"]').last().click().catch(() => {});
  await p.waitForTimeout(800);
  // otáčení: okno během tažení nesmí zamrznout
  const c = await p.locator('canvas').first().boundingBox();
  const lag = p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0; const end = last + 2500; const f = (t) => { worst = Math.max(worst, t - last); last = t; if (t < end) requestAnimationFrame(f); else r(Math.round(worst)); }; requestAnimationFrame(f); }));
  await p.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.6);
  await p.mouse.down({ button: 'right' });
  for (let i = 0; i < 40; i++) { await p.mouse.move(c.x + c.width * 0.6 - i * 3, c.y + c.height * 0.6 - i); await p.waitForTimeout(40); }
  await p.mouse.up({ button: 'right' });
  console.log(`  ${name}: nejdelší snímek při otáčení ${await lag} ms (softwarové kreslení)`);
  await p.screenshot({ path: `${S}${name}-cele-model.png` });
  await p.evaluate(() => window.mcad.run('sestava komponenta "Trup" skrýt'));
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${S}${name}-cele-uvnitr.png` });
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'cockpit', tap);
  await p.waitForSelector('[data-cockpit]');
  await hit(p, '[data-cockpit] button:text-is("Z draku")', tap);
  await p.waitForSelector('[data-cockpit-craft]', { timeout: 300000 });
  ok(/s motory z jeho zadání/.test(await p.locator('[data-cockpit-craft]').innerText()), `${name}: kabina převzala motory z letadla`);
  await hit(p, '[data-cockpit-bar] button:has-text("Letět")', tap);
  await p.waitForFunction(() => Number(document.querySelector('[data-cockpit]')?.getAttribute('data-cockpit-t')) > 2, null, { timeout: 60000 });
  const kv = await p.getAttribute('[data-cockpit]', 'data-cockpit-kv');
  ok(/eng1\.n1="[\d.]+%"/.test(kv) && /eng2\.n2="[\d.]+%"/.test(kv), `${name}: celé letadlo letí a ukazuje otáčky (${/eng1\.n1="[^"]+"/.exec(kv)?.[0]})`);
  await p.screenshot({ path: `${S}${name}-cele-let.png` });
  ok(!p.errs.length, `${name}: celé letadlo bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'pc') await airframe(b, 'pc', {}, false);
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'mobil') await airframe(b, 'mobil', PHONE, true);
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'cele') await whole(b, 'pc', {}, false);
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'mcele') await whole(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
