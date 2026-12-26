// Vlna 24, kolo 2, stopa k2 (prvky dílu a plochy) – GUI regrese:
//  QA3-B16  Tvorba › Tažení s jedinou skicou otevře formulář (dráha = skica, kruh bez skici) a těleso vznikne.
//  QA3-U10  potvrzené nové tažení (založení + úprava pole) = jeden krok Zpět.
//  QA3-U09  OK nad prvkem s chybou formulář nezavře a ukáže důvod; druhé OK ho zavře.
//  QA3-U14  Zrcadlit prvky – „Všechny dosavadní prvky“ vypíše, co zahrne a co vynechá.
//  QA3-U154 Kroucení / Měřítko konce: nápověda s referencí (počátek skici).
//  QA3-U05  Esc v nabídce ⋯ pole odkazu zavře jen nabídku, formulář zůstane.
//  QA3-U06  při výběru bodu klik na pomocný bod v historii ho přiřadí (neotevře jeho úpravu).
//  QA3-U12  tlačítka editoru skici: Zavřít (bez vysunutí) / Dokončit skicu (a vysunout).
//  QA3-B10/B19 odkaz vybraný v živém náhledu: plocha horního čela s kapsou dostane otisk původního čela (plocha 4000 mm²),
//           dno kapsy (vzniká až prvkem) se odmítne s vysvětlením.
// Spuštění: E2E_BASE=http://localhost:3713 node e2e/cad-w24r2-k2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

const sk = (id, name, plane, entities) => ({ id, name, type: 'sketch', plane: { kind: 'base', name: plane, offset: 0 }, entities });
const docOf = (features) => ({ app: 'mnastrojarna-cad', version: 2, name: 'K2 test', material: 'ocel', features });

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
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 60000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const load = async (features) => { await p.keyboard.press('Escape').catch(() => {}); const log = await run(JSON.stringify(docOf(features))); await p.waitForTimeout(1500); await idle(); const n = (await getDoc()).features.length; if (n !== features.length) console.log('load?', n, String(log).slice(0, 200)); };
  const body = () => p.locator('body').innerText();
  const tree = (name) => p.locator('aside').first().getByText(name, { exact: true }).first();
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const formOpen = async () => okBtn().isVisible().catch(() => false);
  const undo = () => p.keyboard.press('Control+z');

  // ── B16 + U10: Tažení s jedinou skicou ──
  await load([sk('d', 'Dráha', 'XZ', [{ id: 'm', type: 'line', a: [0, 0], b: [0, 60] }])]);
  await p.getByRole('button', { name: /^Tažení/ }).first().click();
  await p.waitForTimeout(1500); await idle();
  let d = await getDoc();
  const sw = d.features.find((f) => f.type === 'sweep');
  ok(!!sw && sw.pathId === 'd' && sw.circleRadius === 5, `B16: tažení založeno s dráhou a kruhem bez skici (${JSON.stringify(sw && { pathId: sw.pathId, circleRadius: sw.circleRadius })})`);
  ok(await formOpen(), 'B16: formulář tažení je otevřený');
  ok(!/potřebuje dvě skici/.test(await body()), 'B16: žádná hláška „potřebuje dvě skici“');
  await p.screenshot({ path: S + 'b16-form.png' });
  // úprava pole ve formuláři (druhý krok historie), pak OK
  const rIn = p.locator('input').filter({ hasNot: p.locator('[type=checkbox]') });
  const numInputs = await rIn.evaluateAll((els) => els.map((e, i) => ({ i, v: e.value })).filter((x) => x.v === '10' || x.v === '5'));
  if (numInputs.length) {
    const inp = rIn.nth(numInputs[0].i);
    await inp.fill(String(Number(numInputs[0].v) + 2)); await inp.press('Tab'); await p.waitForTimeout(900);
  }
  d = await getDoc();
  const r1 = d.features.find((f) => f.type === 'sweep')?.circleRadius;
  ok(r1 !== 5, `U10: pole kruhu změněno (${r1}) – druhý krok`);
  await okBtn().click(); await p.waitForTimeout(800); await idle();
  ok(!(await formOpen()), 'B16: OK zavře formulář (bez chyby)');
  await p.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await undo(); await p.waitForTimeout(800);
  d = await getDoc();
  ok(!d.features.some((f) => f.type === 'sweep'), `U10: jedno Zpět vrátí stav před příkazem (prvků: ${d.features.map((f) => f.type).join(',')})`);

  // ── U09: OK nad prvkem s chybou ──
  await load([sk('s', 'Skica 1', 'XY', [{ id: 'r', type: 'rect', cx: 0, cy: 0, w: 10, h: 10, r: 0, angle: 0 }]), { id: 'x', name: 'Vysunutí 1', type: 'extrude', sketchId: 's', distance: 10, symmetric: false, reverse: false, mode: 'new', thin: { side: 'in', t1: 6 } }]);
  await tree('Vysunutí 1').click(); await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(800);
  ok(await formOpen(), 'U09: formulář vysunutí otevřen');
  await okBtn().click(); await p.waitForTimeout(600);
  ok(await formOpen(), 'U09: první OK nad chybou formulář nechá otevřený');
  ok(/Prvek má chybu/.test(await body()), 'U09: hláška s důvodem chyby');
  ok(/dutina by zanikla/.test(await body()), 'U153: důvod – tenká stěna dovnitř nad mez');
  await p.screenshot({ path: S + 'u09-ok-chyba.png' });
  // U154: nápovědy kroucení / měřítka
  const det = p.getByText(/Začátek, směr, tenká stěna/).first();
  if (!/v počátku skici \(0; 0\)/.test(await body()) && (await det.isVisible().catch(() => false))) { await det.click().catch(() => {}); await p.waitForTimeout(300); }
  const txt = await body();
  ok(/v počátku skici \(0; 0\)/.test(txt) && /vztaženo k počátku skici/.test(txt), 'U154: nápověda kroucení a měřítka konce uvádí počátek skici');
  await okBtn().click(); await p.waitForTimeout(600);
  ok(!(await formOpen()), 'U09: druhé OK formulář zavře (uložení s chybou)');

  // ── U14: náhled „Všechny dosavadní prvky“ ──
  await load([
    sk('s', 'Skica 1', 'XY', [{ id: 'r', type: 'rect', cx: 0, cy: 0, w: 20, h: 20, r: 0, angle: 0 }]),
    { id: 'x', name: 'Základ', type: 'extrude', sketchId: 's', distance: 10, symmetric: false, reverse: false, mode: 'new' },
    { id: 'c', name: 'Čep', type: 'cylinder', radius: 2, height: 5, position: [5, 0, 10], axis: 'Z', mode: 'add' },
    { id: 'm', name: 'Zrcadlit prvky 1', type: 'ext', ext: 'adv.mirrorFeatures', data: { all: true, plane: 'YZ', offset: 0 } },
  ]);
  await tree('Zrcadlit prvky 1').click(); await p.waitForTimeout(1500); await idle();
  const pv = await p.locator('[data-mirror-all-preview]').innerText().catch(() => '');
  ok(/Zahrne: Čep/.test(pv) && /Vynechá prvky zakládající těleso: Základ/.test(pv), `U14: náhled volby Všechny (${pv.slice(0, 160)})`);
  await p.getByRole('button', { name: /^Storno/ }).first().click().catch(() => {}); await p.waitForTimeout(500);

  // ── U05 + U06: Šroubovice, pole „Střed začátku odkazem“ ──
  await load([
    { id: 'pt', name: 'Bod 1', type: 'datumPoint', ref: { kind: 'xyz', p: [3, 4, 5] } },
    { id: 'h', name: 'Šroubovice 1', type: 'ext', ext: 'surf.helix', data: { radius: 10, pitch: 5, turns: 2, position: [0, 0, 0], axis: { kind: 'axis', axis: 'Z' }, lefthand: false } },
  ]);
  await tree('Šroubovice 1').click(); await p.waitForTimeout(1200); await idle();
  ok(await formOpen(), 'U05: formulář šroubovice otevřen');
  const more = p.getByTitle('Další způsoby zadání (pravé tlačítko)').first();
  await more.click(); await p.waitForTimeout(400);
  const menuVisible = await p.getByText('Střed hrany', { exact: true }).first().isVisible().catch(() => false);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  const menuGone = !(await p.getByText('Střed hrany', { exact: true }).first().isVisible().catch(() => false));
  ok(menuVisible && menuGone, `U05: Esc zavřel nabídku (otevřená ${menuVisible}, zavřená ${menuGone})`);
  ok(await formOpen(), 'U05: po Esc v nabídce formulář zůstal otevřený');
  // U06
  await p.getByRole('button', { name: /^Vyberte (bod|vrchol)/ }).first().click(); await p.waitForTimeout(400);
  await tree('Bod 1').click(); await p.waitForTimeout(1200); await idle();
  d = await getDoc();
  const hx = d.features.find((f) => f.id === 'h');
  ok(JSON.stringify(hx.data.positionRef) === JSON.stringify({ kind: 'datumPoint', featureId: 'pt' }), `U06: klik na pomocný bod v historii ho přiřadil (${JSON.stringify(hx.data.positionRef)})`);
  ok(await formOpen() && /Šroubovice/.test(await p.locator('form, [data-feature-form], aside').last().innerText().catch(() => 'Šroubovice')), 'U06: úprava šroubovice zůstala otevřená (neotevřela se úprava bodu)');
  await okBtn().click(); await p.waitForTimeout(600);

  // ── B10 / B19: odkaz vybraný v živém náhledu ──
  await load([
    { id: 'q', name: 'Kvádr 1', type: 'box', size: [80, 50, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'k', name: 'Kapsa', type: 'cylinder', radius: 8, height: 5, position: [40, 25, 5], axis: 'Z', mode: 'cut' },
  ]);
  await tree('Kapsa').click(); await p.waitForTimeout(1500); await idle();
  await p.evaluate(() => window.mncad.hints(true)); await p.waitForTimeout(600);
  const hs = (await p.evaluate(() => window.mncad.hints())).filter((h) => h.kind === 'face');
  let topSig = null; let rejected = false;
  for (const h of hs) {
    const before = JSON.stringify((await getDoc()).features.find((f) => f.id === 'k').positionRef ?? null);
    await p.getByRole('button', { name: /^Vyberte (bod|vrchol)|^Plocha|^Vrchol|^Hrana|^F\d/ }).first().click().catch(() => {});
    await p.waitForTimeout(250);
    await p.evaluate((id) => window.mncad.clickHint(id), h.id); await p.waitForTimeout(900);
    const ref = (await getDoc()).features.find((f) => f.id === 'k').positionRef;
    if (/vznikla až upravovaným prvkem/.test(await body())) rejected = rejected || JSON.stringify(ref ?? null) === before;
    if (ref && ref.kind === 'face' && ref.sig && Math.abs(ref.sig.c[2] - 10) < 1e-6) topSig = ref.sig;
    await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(150);
    if (!(await formOpen())) { await tree('Kapsa').click(); await p.waitForTimeout(1200); await idle(); }
  }
  await p.evaluate(() => window.mncad.hints(false));
  ok(!!topSig && Math.abs(topSig.s - 4000) < 0.5, `B19: horní čelo vybrané v náhledu s kapsou nese otisk původního čela (plocha ${topSig && topSig.s.toFixed(2)} mm², čekáno 4000)`);
  ok(rejected, 'B10/B19: plocha, která vzniká až upravovaným prvkem (kapsa), se odmítne s vysvětlením a odkaz se nezmění');

  // ── U12: tlačítka editoru skici ──
  await load([sk('s', 'Skica 1', 'XY', [{ id: 'r', type: 'rect', cx: 0, cy: 0, w: 10, h: 10, r: 0, angle: 0 }])]);
  await tree('Skica 1').click(); await p.waitForTimeout(1200);
  const close = p.locator('[data-sketch-close]');
  const fin = p.locator('[data-sketch-finish]');
  ok((await close.getAttribute('title').catch(() => '')) === 'Skica se uloží, editor se zavře – bez vysunutí.', 'U12: Zavřít má vysvětlení „bez vysunutí“');
  const ft = (await fin.innerText().catch(() => '')).trim();
  ok(/^Dokončit skicu( a vysunout)?$/.test(ft), `U12: Dokončit skicu ukazuje, zda vysune (${ft})`);
  await p.screenshot({ path: S + 'u12-skica.png' });
  await close.click().catch(() => {});

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
