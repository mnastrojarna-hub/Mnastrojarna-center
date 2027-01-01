// Vlna 28 (NM28-07) – okno Materiály a převody klikáním na PC i mobilu: hledání podle normy, detail, převod na normu, porovnání, filtr,
// vložení do dílu, razítka a kusovníku, tvrdost a drsnost; prázdné a odmítnuté stavy.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-material.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-material').replace(/\/?$/, '/');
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

const P = '[data-materials-panel]';
const search = async (p, q) => { await p.fill('[data-mat-search]', q); await p.waitForTimeout(350); };
const shot = (p, n) => p.screenshot({ path: `${S}${n}.png` });
const text = (p, sel) => p.locator(sel).first().innerText();

async function materials(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await run(p, 'kvádr 100 60 20');
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'materials', tap);
  await p.waitForSelector(P);
  ok(/V knihovně je \d+ materiálů/.test(await text(p, P)) && (await p.locator('[data-mat-hit]').count()) === 0, `${name}: prázdné hledání poradí, co napsat`);
  await shot(p, `${name}-prazdne`);
  // jedna ocel podle pěti norem
  for (const q of ['SUS304', '17 240', '1.4301', 'AISI 304', 'X5CrNi18-10']) {
    await search(p, q);
    const first = (await p.locator('[data-mat-hit]').count()) ? await p.locator('[data-mat-hit]').first().getAttribute('data-mat-hit') : '';
    ok(first === 'X5CrNi18-10', `${name}: „${q}“ najde X5CrNi18-10 (${first})`);
  }
  await search(p, 'qqxyz');
  ok((await attr(p, '[data-mat-count]', 'data-mat-count')) === '0' && /Nic takového/.test(await text(p, '[data-mat-count]')), `${name}: neznámé označení se přizná`);
  // detail a převod na normu
  await search(p, '11 523');
  await shot(p, `${name}-hledani`);
  await hit(p, '[data-mat-hit]', tap);
  await p.waitForSelector('[data-mat-detail]');
  const str = await text(p, '[data-mat-strength]');
  ok(/355/.test(str) && /zaručené minimum|≥|\d+–\d+/.test(str), `${name}: pevnost podle tloušťky s příznakem hodnoty`);
  await shot(p, `${name}-detail`);
  await p.locator('[data-mat-std]').selectOption('JIS');
  await p.waitForTimeout(250);
  const eq = await text(p, '[data-mat-equivalent]');
  ok(/SM490A/.test(eq) && /nejbližší odpovídající, ne totožné/.test(eq), `${name}: převod na JIS je jen nejbližší odpovídající`);
  await p.locator('[data-mat-equivalent]').scrollIntoViewIfNeeded();
  await shot(p, `${name}-prevod`);
  ok(await fits(p, P), `${name}: detail se vejde na šířku`);
  ok((await p.locator(`${P} details a[href^="http"]`).count()) > 0, `${name}: zdroje s odkazem`);
  // vložení do dílu, razítka a kusovníku
  await hit(p, `${P} button:has-text("Vložit do dílu")`, tap);
  await p.waitForTimeout(1500);
  const mat = await text(p, `${P} button:has-text("Vloženo do dílu")`).catch(() => '');
  ok(mat !== '', `${name}: vloženo do dílu`);
  await hit(p, '[data-mat-back]', tap);
  ok(/V dílu je: /.test(await text(p, '[data-mat-current]')), `${name}: okno ukáže materiál dílu (${await text(p, '[data-mat-current]')})`);
  // porovnání POM-C a POM-H
  await search(p, 'POM');
  for (const m of ['POM-C', 'POM-H']) await hit(p, `[data-mat-check="${m}"]`, tap);
  await hit(p, '[data-mat-compare-bar] button:has-text("Porovnat")', tap);
  const cmp = await text(p, '[data-mat-compare]');
  ok(/POM-C/.test(cmp) && /POM-H/.test(cmp) && /hustota/i.test(cmp), `${name}: porovnání vedle sebe`);
  await shot(p, `${name}-porovnani`);
  await hit(p, '[data-mat-compare-bar] button:has-text("Zpět")', tap);
  // filtr
  await search(p, '');
  await p.locator('[data-mat-group]').selectOption('plasty');
  await p.waitForTimeout(250);
  const all = Number(await attr(p, '[data-mat-count]', 'data-mat-count'));
  await hit(p, `${P} details summary`, tap);
  await setNum(p, P, 'nejvyšší teplota použití', 200);
  const hot = Number(await attr(p, '[data-mat-count]', 'data-mat-count'));
  ok(hot > 0 && hot < all && (await p.locator('[data-mat-hit="PEEK"]').count()) === 1 && (await p.locator('[data-mat-hit="POM-C"]').count()) === 0, `${name}: filtr podle teploty (${all} → ${hot})`);
  await shot(p, `${name}-filtr`);
  // PEEK: program druh nezná, hustotu musí vzít z knihovny
  await hit(p, '[data-mat-hit="PEEK"]', tap);
  await hit(p, `${P} button:has-text("Vložit do dílu")`, tap);
  await p.waitForTimeout(1500);
  const st = await p.evaluate(() => document.body.innerText);
  ok(/V dílu je: PEEK/.test(await text(p, '[data-mat-current]')) && (tap || /0[.,]15[78]\s*kg/.test(st)), `${name}: PEEK v dílu i s hustotou, 120 cm³ váží 0,158 kg (${(st.match(/[^\n]*0[.,]\d+\s*kg/) || [''])[0].slice(0, 120)})`);
  // tvrdost
  await hit(p, `${P} button:has-text("Tvrdost")`, tap);
  await p.waitForTimeout(200);
  const v = JSON.parse(await attr(p, '[data-hard]', 'data-hard-values'));
  ok(Math.abs(v.HV - 440) <= 6 && Math.abs(v.Rm - 1420) <= 20, `${name}: 45 HRC = ${v.HV} HV = ${v.Rm} MPa`);
  await shot(p, `${name}-tvrdost`);
  await setNum(p, P, 'Hodnota', 15);
  ok((await attr(p, '[data-hard]', 'data-hard')) === 'none' && /mimo tabulku/.test(await text(p, '[data-hard-result]')), `${name}: 15 HRC odmítne`);
  await p.locator('[data-hard-scale]').selectOption('ShoreD');
  await p.waitForTimeout(200);
  ok(/Shore se na Vickers/.test(await text(p, '[data-hard-result]')), `${name}: Shore se nepřevádí a řekne proč`);
  await p.locator('[data-hard-scale]').selectOption('HB');
  await setNum(p, P, 'Hodnota', 200);
  await p.fill(`${P} input[placeholder="42CrMo4"]`, '1.4301');
  await p.waitForTimeout(250);
  ok((await attr(p, '[data-hard]', 'data-hard')) === 'none', `${name}: nerez tabulka nepřevádí`);
  // drsnost
  await hit(p, `${P} button:has-text("Drsnost")`, tap);
  const r = await text(p, '[data-rough-result]');
  ok(/N7/.test(r) && /63 µin/.test(r) && /\d[\d,]*–\d+ µm/.test(r), `${name}: Ra 1,6 = N7 = 63 µin, Rz rozsahem`);
  await shot(p, `${name}-drsnost`);
  await p.locator('[data-rough-kind]').selectOption('tri');
  await p.waitForTimeout(200);
  ok(/3,2–6,3 µm/.test(await text(p, '[data-rough-result]')), `${name}: staré značky`);
  await p.locator('[data-rough-kind]').selectOption('process');
  await p.waitForTimeout(200);
  ok(/broušení/.test(await text(p, '[data-rough-result]')), `${name}: co dosáhne broušení`);
  ok(await fits(p, P), `${name}: drsnost se vejde na šířku`);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(800);
  const t = await run(p, 'materiál převod 11 523 na JIS');
  ok(/SM490A/.test(t) && !/^✗/m.test(t), `${name}: totéž textem`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await materials(b, 'pc', {}, false);
    await materials(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
