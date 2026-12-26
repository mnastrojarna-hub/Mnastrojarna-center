// Vlna 24, kolo 4, stopa vr2 (pravidla výkresu R8, R16, R21) – GUI regrese na neutrálních dílech:
//  OPP1-23  kolo s nábojem a perem: panel „Kontrola kót – co chybí“ › „Doplnit vše“ → nic nechybí a list bez překryvů
//           (dřív Ø díry s úchylkami a poloha čela náboje přes obrys = PRACOVNÍ).
//  OPP1-20  plech s prolisem: blok „Středy oblouků (R16)“ – tečné oblouky R1 / R2,5 tvářeného prvku nejsou „bez středu“.
//  M1-18    šikmá díra: u Ø díry bez pohledu podél osy tlačítko „Pomocný pohled“ → POHLED B na listu → „Doplnit vše“
//           doplní Ø, úhel osy a polohy (n/n); textová cesta window.mncad.run('výkres dokótovat') pohled založí sama.
// Spuštění: E2E_BASE=http://localhost:3814 node e2e/cad-w24r4-vr.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3814').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  const openDrawing = async (script) => {
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    return String(log);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const fillAll = async () => {
    await p.locator('[data-dim-add-all]').click();
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(1500);
  };
  const lastDrawing = async () => { const d = await getDoc(); return (d.drawings || [])[d.drawings.length - 1] || {}; };
  /** `výkres stav` aktivního listu (stejná kontrola překryvů jako export) */
  const sheetState = async () => String(await run('výkres stav'));

  // ═════════════ OPP1-23: kolo s nábojem – „Doplnit vše“ bez překryvů ═════════════
  await step('kolo-naboj', async () => {
    await openDrawing('nový díl "Kolo E1"\nkolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15\nvýkres A3\nkótovat nic\nvýkres');
    await openCheck();
    ok((await dc().getAttribute('data-dim-incomplete')) === '1', `kolo bez kót je neúplné (velikosti ${await dc().getAttribute('data-dim-size')}, polohy ${await dc().getAttribute('data-dim-pos')})`);
    await fillAll();
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `OPP1-23: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    const st = await sheetState();
    // souhrn „Překryvy na listu: 0 (…)“ je úspěch; vadí jen nenulový souhrn nebo řádek ⚠ překryv …
    const sum = /Překryvy na listu: (\d+)/.exec(st);
    const ov = st.split('\n').filter((l) => /překryv/i.test(l) && !/bez překryv/i.test(l) && !/Překryvy na listu: 0\b/.test(l));
    ok(!!sum && sum[1] === '0' && ov.length === 0, `OPP1-23: list kola s nábojem po „Doplnit vše“ bez překryvů (${sum ? sum[0] : 'souhrn překryvů chybí'})${ov.length ? ' – ' + ov.join(' | ').slice(0, 300) : ''}`);
    await p.screenshot({ path: S + 'kolo-naboj.png' });
    await closeDrawing();
  });

  // ═════════════ OPP1-20: prolis plechu – tečné oblouky nejsou „bez středu“ ═════════════
  await step('prolis', async () => {
    await openDrawing('nový díl "Plech E2"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=1,5 r=1\nplech prolis 12 2 v 45 -15 v 45 15\nplech lem díry 8 3 v -45 -25 dolů\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres');
    await openCheck();
    await fillAll();
    const cc = await p.locator('[data-center-check]').first().getAttribute('data-center-check').catch(() => null);
    const items = await p.locator('[data-center-item]').allInnerTexts();
    ok(cc === null || /^(\d+)\/\1$/.test(cc), `OPP1-20: Středy oblouků (R16) ${cc ?? 'bez oblouků k ověření'} – žádný tečný R2,5 / R1 „bez středu“${items.length ? ' (' + items.join(' | ').slice(0, 200) + ')' : ''}`);
    ok(!items.some((t) => /R2,5|R1 /.test(t)), 'OPP1-20: R1 / R2,5 prolisu nejsou v seznamu středů');
    await p.screenshot({ path: S + 'prolis.png' });
    await closeDrawing();
  });

  // ═════════════ M1-18: šikmá díra – „Pomocný pohled“ a „Doplnit vše“ ═════════════
  await step('sikma-dira', async () => {
    await openDrawing('nový díl "Blok E3"\nkvádr 100 60 30\ndíra 8 skrz v 50 30 30 sklon 30\nvýkres A3 na šířku pohledy přední,horní,pravý\nkótovat nic\nvýkres');
    await openCheck();
    const angRow = p.locator('[data-dim-miss]', { hasText: /úhel osy Díra 1 – 30° od osy Z/ });
    ok((await angRow.count()) === 1, 'M1-18: v „Co chybí“ je položka úhlu osy šikmé díry (30° od osy Z)');
    const auxBtn = p.locator('[data-dim-aux-fill]').first();
    ok((await auxBtn.count()) === 1, 'M1-18: u Ø šikmé díry bez pohledu podél osy je tlačítko „Pomocný pohled“ (místo „Doplnit“)');
    await auxBtn.click();
    await p.waitForFunction(() => /POHLED B/.test(document.querySelector('[data-sheet]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
    const aux = (((await lastDrawing()).options || {}).aux || []);
    ok(aux.length === 1 && aux[0].label === 'B' && Array.isArray(aux[0].dir) && Math.abs(aux[0].dir[0] + 0.5) < 1e-3 && Math.abs(aux[0].dir[2] - 0.866) < 1e-3, `M1-18: pomocný pohled B ve směru osy díry (${JSON.stringify(aux.map((a) => ({ label: a.label, dir: a.dir })))})`);
    ok((await p.locator('[data-dim-aux-fill]').count()) === 0, 'M1-18: po vložení pohledu už tlačítko „Pomocný pohled“ není (Ø jde doplnit)');
    await fillAll();
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `M1-18: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    const anns = (await lastDrawing()).annotations || [];
    ok(anns.some((a) => a.type === 'dim' && a.kind === 'angle'), `M1-18: na listu je úhlová kóta osy díry (${anns.filter((a) => a.type === 'dim').map((a) => a.kind).join(', ')})`);
    ok(anns.some((a) => a.type === 'dim' && a.view === 'aux:B'), 'M1-18: Ø díry je okótovaný v pomocném pohledu B');
    await p.screenshot({ path: S + 'sikma-dira-gui.png' });
    await closeDrawing();
  });

  // ═════════════ M1-18: textová cesta window.mncad – dokótovat založí pohled sám, klín a kužel ═════════════
  await step('dokotovat-text', async () => {
    const log = String(await run('nový díl "Blok E4"\nkvádr 100 60 30\ndíra 8 skrz v 50 30 30 sklon 30\nvýkres A3 na šířku pohledy přední,horní,pravý\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    ok(/pomocný pohled B ve směru osy šikmé díry Díra 1/.test(log), 'M1-18 (window.mncad): dokótovat založí pomocný pohled B ve směru osy díry');
    ok(/Úplnost kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/.test(log), `M1-18 (window.mncad): kontrola úplnosti n/n – ${(/Úplnost kót: [^\n]*/.exec(log) || [''])[0]}`);
    const w = String(await run('nový díl "Klín E5"\nskica XZ: čára 0 0 80 0 80 10 40 30 0 30 uzavřít\nvysunout 40\nvýkres A3 na šířku pohledy přední,horní,levý\nvýkres kontrola úplnosti\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    ok(/úhel šikmé plochy F3 – 26,57° od osy X/.test(w) && /poloha šikmé plochy F3 – X 40/.test(w), 'M1-18 (window.mncad): klín – chybí úhel šikmé plochy a její poloha');
    ok(/Úplnost kót po dokótování: velikosti 4\/4 · polohy 1\/1/.test(w), `M1-18 (window.mncad): klín po dokótování 4/4 · 1/1`);
    const c = String(await run('nový díl "Čep E6"\nskica XZ: čára 0 0 0 15 30 15 60 8 90 8 90 0 uzavřít\nrotovat osa X\nvýkres A3 na šířku pohledy přední,levý\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    // kolo 6 (R4O1-11): úhel kužele je určen průměry a polohami obou konců – dokótovat doplní polohy konců, úhel ne (byl by R18b)
    ok(/poloha konce kužele F3 – X 30/.test(c) && /poloha konce kužele F3 – X 60/.test(c) && !/\(úhel kužele F3/.test(c), 'M1-18 (window.mncad): kužel – dokótovat doplní polohy obou konců kužele (úhel určen délkami)');
    ok(/Úplnost kót po dokótování: velikosti 6\/6 · polohy 4\/4/.test(c), 'M1-18 (window.mncad): čep s kuželem po dokótování 6/6 · 4/4');
    await closeDrawing();
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
