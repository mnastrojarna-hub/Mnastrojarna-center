// Vlna 24, kolo 4, stopa s – sestava, vazby, soukolí, pohyb v prohlížeči (myš × text, neutrální díly a názvy):
//  VAZ-slot / VER-VAZ-slot   průvodce Drážkou myší: stejný konec F9 dvakrát = věta v průvodci a žádné „Vytvořit vazbu“; dva různé
//                            konce = vazba ok a stejná poloha čepu jako text
//  AS-001                    Kolmo myší rovina čepu → horní rovina základny: čep se natočí, 2 (2 ok)
//  REG-3-1                   Kardan uložený dřívějším sestavením (fáze [0, 0], natočení Z 180): po otevření ok, bez výzvy k přepočtu
//  VER-VAZ-universal         tentýž model s ručně pootočeným vstupem (Z 30): výzva k přepočtu, tlačítko Přepočítat vazby = text;
//                            nová vazba myší na téže poloze = text (fáze z polohy při vytvoření)
//  TG2-SOUKOLI-PRUVODCE      průvodce kolem m2 z21 b10 x0,3 → „Soukolí s tímto kolem…“: pastorek sestavy má b 10 a x 0,3
//  PAIR-10                   průvodce cykloreduktorem N12, Dp80, čep 8, e2: vznikne bez chyby, formulář se znovu neotevře
//  AS-030                    Ctrl+klik dvou komponent ve stromu, Podsestava › Vytvořit z vybraných (2): Ukotvit dál ok
//  AS-035                    šroub do zahloubení Ø8 (průvrt Ø4,5) = M4, hlava na dně zahloubení; Zpět vrátí jen šroub s jeho vazbou
//  AS-442                    Dynamika: síla +10 N a −20 N na tutéž vazbu = jedna síla −10 N (Přičíst)
//  AS-496                    Anotace v liště vypnuté → Anotace ve videu zakázané s vysvětlením
//  POH-media                 pohyb export webm/png textem: soubor v protokolu téhož běhu (files[], motion.export se snímky a SHA-256,
//                            řádek F) = stažený soubor
// Spuštění: E2E_BASE=http://localhost:3805 node e2e/cad-w24r4-s.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const S = (process.argv[2] || '/tmp/e2e-w24r4-s').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3805').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

const PL = (position, rotation = [0, 0, 0]) => ({ position, rotation });
const plate = (slot) => ({
  app: 'mnastrojarna-cad', version: 2, name: 'Základna', material: 'ocel', kind: 'part',
  features: [
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [100, 80, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    ...(slot ? [
      { id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [{ id: 'e1', type: 'slot', cx: 50, cy: 40, length: 80, width: 20, angle: 0 }], constraints: [], dims: [] },
      { id: 'x1', name: 'Vysunutí 1', type: 'extrude', sketchId: 's1', distance: 20, symmetric: false, reverse: false, mode: 'cut', extent: { kind: 'throughAll' } },
    ] : []),
  ],
});
const PIN = { app: 'mnastrojarna-cad', version: 2, name: 'Čep', material: 'ocel', kind: 'part', features: [{ id: 'c1', name: 'Válec 1', type: 'cylinder', radius: 10, height: 40, position: [0, 0, 0], axis: 'Z', mode: 'new' }] };
const FIX = { id: 'fx', type: 'fixed', a: { compId: 'zak', face: -1 }, b: { compId: 'zak', face: -1 } };
const UJ = (phase) => ({ id: 'uj', type: 'universal', a: { compId: 'cep', face: 0 }, b: { compId: 'zak', face: 8 }, value: 0, phase });
const asmDoc = (name, slot, pin, mates = [], extra = []) => ({
  app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features: [], kind: 'assembly',
  components: [
    { id: 'zak', name: 'Základna', source: { kind: 'part', doc: plate(slot) }, placement: PL([0, 0, 0]), group: 'Díly', fixed: true },
    { id: 'cep', name: 'Čep', source: { kind: 'part', doc: PIN }, placement: pin, group: 'Díly' },
    ...extra,
  ],
  mates: [FIX, ...mates],
});
const rot = ([rx, ry, rz]) => {
  const [a, b, c] = [rx, ry, rz].map((v) => (v * Math.PI) / 180);
  const X = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  const Y = [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
  const Z = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
  const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  return mul(mul(X, Y), Z);
};
const col = (M, j) => M.map((r) => r[j]);
const samePl = (a, b, tol = 1e-4) => {
  const d = (u, v) => Math.max(...u.map((x, i) => Math.abs(x - v[i])));
  return d(a.position, b.position) <= tol && d(col(rot(a.rotation), 0), col(rot(b.rotation), 0)) <= tol && d(col(rot(a.rotation), 2), col(rot(b.rotation), 2)) <= tol;
};
const fmtPl = (pl) => pl ? `[${pl.position.map((v) => Math.round(v * 100) / 100).join('; ')}] / [${pl.rotation.map((v) => Math.round(v * 100) / 100).join('; ')}]` : '—';
const pinPl = (d) => d && d.components && (d.components.find((c) => c.name === 'Čep') || {}).placement;
const num = (s) => Number(String(s).replace(/\s/g, '').replace(',', '.').replace('−', '-'));

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 }); await start(p);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !!(window.mncad && window.mncad.run), null, { timeout: 240000 });
  const run = async (t, o) => { const r = await p.evaluate(([t, o]) => window.mncad.run(t, o), [t, o]); return typeof r === 'string' ? r : JSON.stringify(r); };
  const runJson = async (t) => JSON.parse(await run(t, { protocol: 'json' }));
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); for (let i = 0; i < 3; i++) await p.keyboard.press('Escape').catch(() => {}); } };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const tree = p.locator('aside').first();
  const selected = async (name) => (await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name;
  const select = async (name) => { for (let i = 0; i < 4 && !(await selected(name)); i++) { await tree.getByText(name, { exact: true }).first().click(); await p.waitForTimeout(800); } };
  const kin = async (mode) => {
    const btn = p.locator(`[data-mate-mode="${mode}"]`).first();
    for (const g of ['advanced', 'mechanical']) {
      if (await btn.isVisible().catch(() => false)) break;
      const gb = p.locator(`[data-mate-group="${g}"] > button`).first();
      if (await gb.isVisible().catch(() => false)) { await gb.click(); await p.waitForTimeout(300); }
    }
    await btn.click(); await p.waitForTimeout(500);
  };
  const picker = () => p.locator('[data-mate-picker]');
  const pick = async (slot, comp, face) => {
    const sel = picker().locator(`[data-kin-slot="${slot}"] [data-kin-comp]`);
    if (await sel.count()) { await sel.first().selectOption({ label: comp }).catch(() => {}); await p.waitForTimeout(400); }
    const row = picker().locator(`[data-ent-list="${slot}"] [data-ent-row$=":f${face}"]`).first();
    await row.waitFor({ timeout: 60000 });
    await row.click(); await p.waitForTimeout(500);
  };
  const openDoc = async (doc, wait = 5000) => { await run(JSON.stringify(doc)); await p.waitForTimeout(wait); await idle(); };

  // ═══ VAZ-slot / VER-VAZ-slot: Drážka myší ═══
  await safe('VAZ-slot', async () => {
    await openDoc(asmDoc('G drazka', true, PL([50, 40, 0])));
    await select('Čep');
    await kin('slot');
    await pick('a', 'Čep', 0); await pick('b', 'Základna', 8);
    // druhý konec: seznam kroku c – válcové plochy základny (konce drážky)
    const sel = picker().locator('[data-kin-slot="c"] [data-kin-comp]');
    if (await sel.count()) { await sel.first().selectOption({ label: 'Základna' }).catch(() => {}); await p.waitForTimeout(400); }
    const rows = picker().locator('[data-ent-list="c"] [data-ent-row]');
    await rows.first().waitFor({ timeout: 60000 });
    let other = -1;
    for (let i = 0; i < (await rows.count()); i++) {
      const id = (await rows.nth(i).getAttribute('data-ent-row')) || '';
      const f = Number((id.match(/:f(\d+)$/) || [])[1]);
      if (Number.isFinite(f) && f !== 8 && /válc/i.test(await rows.nth(i).innerText())) { other = f; break; }
    }
    await pick('c', 'Základna', 8);
    const bad = picker().locator('[data-kin-bad]');
    const badTxt = (await bad.isVisible().catch(() => false)) ? await bad.innerText() : '';
    const btn = await picker().locator('[data-mate-confirm]').count();
    await p.screenshot({ path: S + 'vaz-slot-stejny-konec.png' });
    ok(/oba konce drážky jsou tatáž plocha/.test(badTxt) && btn === 0, `VAZ-slot myš: F9 dvakrát – průvodce řekne důvod a vazbu nenabídne (${badTxt.slice(0, 120)}; tlačítek ${btn})`);
    await picker().locator('[data-mate-cancel]').click(); await p.waitForTimeout(600);
    ok(((await getDoc()).mates || []).filter((m) => m.type === 'slot').length === 0, 'VAZ-slot myš: vadná vazba se neuložila');
    ok(other >= 0, `VAZ-slot: druhý konec drážky v seznamu = F${other + 1}`);
    // dva různé konce: vazba ok a poloha = text
    await select('Čep');
    await kin('slot');
    await pick('a', 'Čep', 0); await pick('b', 'Základna', 8); await pick('c', 'Základna', other);
    await picker().getByRole('button', { name: 'Vytvořit vazbu' }).click();
    await p.waitForTimeout(5000);
    const g = await getDoc();
    const gList = await run('sestava vazby');
    const t = await run(`${JSON.stringify(asmDoc('T drazka', true, PL([50, 40, 0])))}\nsestava vazba drážka "Čep" F1 "Základna" F9 F${other + 1}\nsestava vazby`);
    await p.waitForTimeout(2000);
    const tDoc = await getDoc();
    ok((g.mates || []).some((m) => m.type === 'slot') && /2 \(2 ok\)/.test(gList) && /2 \(2 ok\)/.test(t), `VAZ-slot: dva různé konce – myš i text 2 (2 ok) (${gList.slice(0, 120).replace(/\n/g, ' ⏎ ')})`);
    ok(!!pinPl(g) && !!pinPl(tDoc) && samePl(pinPl(g), pinPl(tDoc)), `VAZ-slot: stejná poloha čepu – myš ${fmtPl(pinPl(g))} · text ${fmtPl(pinPl(tDoc))}`);
  });

  // ═══ AS-001: Kolmo myší rovina–rovina ═══
  await safe('AS-001', async () => {
    await openDoc(asmDoc('G kolmo', false, PL([140, 20, 30])));
    await select('Čep');
    await kin('perpendicular');
    await pick('a', 'Čep', 1); await pick('b', 'Základna', 5);
    await picker().getByRole('button', { name: 'Vytvořit vazbu' }).click();
    await p.waitForTimeout(5000);
    const g = await getDoc();
    const list = await run('sestava vazby');
    const ax = pinPl(g) && col(rot(pinPl(g).rotation), 2);
    ok(/2 \(2 ok\)/.test(list) && !/konflikt/.test(list), `AS-001: Kolmo myší (horní čelo čepu → horní rovina) 2 (2 ok), bez konfliktu`);
    ok(!!ax && Math.abs(ax[2]) < 1e-6, `AS-001: čep se natočil – normála čela ⟂ normále základny (${fmtPl(pinPl(g))})`);
  });

  // ═══ REG-3-1 / VER-VAZ-universal: uložené Kardany v aplikaci ═══
  await safe('REG-3-1', async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 180]);
    await openDoc(asmDoc('R kardan osy', true, pin, [UJ([0, 0])]), 6000);
    const list = p.locator('[data-mates-list]').first();
    const st = await list.getAttribute('data-mates-state').catch(() => null);
    const stale = await p.locator('[data-mates-stale]').first().isVisible().catch(() => false);
    ok(st === 'ok' && !stale, `REG-3-1: Kardan staršího modelu (fáze [0, 0], Z 180) po otevření ok bez výzvy k přepočtu (${st}, výzva ${stale})`);
    await list.getByRole('button', { name: 'Přepočítat vazby' }).click().catch(() => {});
    await p.waitForTimeout(3000);
    ok(samePl(pinPl(await getDoc()), pin, 1e-6), 'REG-3-1: Přepočítat vazby čepem nepohne');
  });
  await safe('VER-VAZ-universal', async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 30]);
    const rDoc = asmDoc('R kardan pevny', true, pin, [UJ([0, 0])]);
    const tFix = await run(`${JSON.stringify({ ...rDoc, name: 'R1 kardan pevny' })}\nsestava vazby přepočítat\nsestava vazby`);
    await p.waitForTimeout(2500);
    const tPl = pinPl(await getDoc());
    ok(/vazby přepočítány: „Čep“/.test(tFix) && /2 \(2 ok\)/.test(tFix), 'VER-VAZ-universal text: ručně pootočený vstup – přepočet pohne čepem, pak 2 (2 ok)');
    await openDoc(rDoc, 6000);
    const list = p.locator('[data-mates-list]').first();
    const st0 = await list.getAttribute('data-mates-state').catch(() => null);
    const stale = await p.locator('[data-mates-stale]').first().isVisible().catch(() => false);
    ok(st0 !== 'ok' && stale, `VER-VAZ-universal myš: otevřený model ukáže výzvu Přepočítejte vazby (${st0}), žádné zelené ok`);
    await list.getByRole('button', { name: 'Přepočítat vazby' }).click();
    await p.waitForTimeout(4000);
    const gPl = pinPl(await getDoc());
    const st1 = await p.locator('[data-mates-list]').first().getAttribute('data-mates-state').catch(() => null);
    await p.screenshot({ path: S + 'kardan-prepocet.png' });
    ok(st1 === 'ok' && !!gPl && !!tPl && samePl(gPl, tPl), `VER-VAZ-universal: tlačítko Přepočítat vazby ${fmtPl(gPl)} = text ${fmtPl(tPl)} (stav ${st1})`);
    // nová vazba myší na téže poloze = text (fáze z polohy při vytvoření)
    await openDoc(asmDoc('G kardan', true, pin));
    await select('Čep');
    await kin('universal');
    await pick('a', 'Čep', 0); await pick('b', 'Základna', 8);
    await picker().getByRole('button', { name: 'Vytvořit vazbu' }).click();
    await p.waitForTimeout(5000);
    const gNew = await getDoc();
    const gList = await run('sestava vazby');
    const t = await run(`${JSON.stringify(asmDoc('T kardan', true, pin))}\nsestava vazba kardan "Čep" F1 "Základna" F9\nsestava vazby`);
    await p.waitForTimeout(2000);
    const tNew = await getDoc();
    ok(/2 \(2 ok\)/.test(gList) && !/neodpovídají/.test(gList) && /2 \(2 ok\)/.test(t), 'VER-VAZ-universal: nová vazba myší i textem 2 (2 ok) bez výzvy');
    ok(samePl(pinPl(gNew), pin, 1e-5) && samePl(pinPl(tNew), pin, 1e-5), `VER-VAZ-universal: myš ${fmtPl(pinPl(gNew))} = text ${fmtPl(pinPl(tNew))} = výchozí poloha`);
  });

  // ═══ TG2-SOUKOLI-PRUVODCE: Soukolí s tímto kolem ═══
  const W = '[data-gear-wizard]';
  const rowIn = (key) => p.locator(`${W} [data-gear-row="${key}"] input`).first();
  const openGroups = async () => {
    for (let i = 0; i < 12; i++) {
      const g = p.locator(`${W} [data-gear-group] > button[aria-expanded="false"]`).first();
      if (!(await g.count())) break;
      await g.click(); await p.waitForTimeout(150);
    }
  };
  const gearOf = (d, z) => {
    for (const c of d.components || []) for (const f of (c.source && c.source.doc && c.source.doc.features) || []) if (f.type === 'ext' && /^gear\./.test(f.ext || '') && f.data && f.data.z === z) return f.data;
    return null;
  };
  await safe('TG2', async () => {
    await run('nový díl "Kolo T"');
    await idle();
    await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
    await ribbonBtn('gear.wizard').click();
    await p.waitForSelector(`${W}[data-gear-wizard="gallery"]`, { timeout: 15000 });
    await p.locator(`${W} [data-gear-kind="spur"]`).first().click();
    await p.waitForSelector(`${W}[data-gear-wizard="table"]`, { timeout: 15000 });
    await openGroups();
    for (const [k, v] of [['m', '2'], ['z', '21'], ['b', '10'], ['x', '0,3']]) { await rowIn(k).fill(v); await rowIn(k).press('Tab'); await p.waitForTimeout(150); }
    await p.locator(`${W} [data-gear-pair-open]`).click();
    await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
    await openGroups();
    const seen = {};
    for (const k of ['m', 'z1', 'b', 'b1', 'x1']) seen[k] = num(await rowIn(k).inputValue().catch(() => 'NaN'));
    const auto = await p.locator(`${W} [data-gear-row="xAuto"] input`).first().isChecked().catch(() => null);
    ok(seen.m === 2 && seen.z1 === 21 && seen.b === 10 && seen.b1 === 10 && seen.x1 === 0.3 && auto === false, `TG2: formulář soukolí převzal kolo – ${JSON.stringify(seen)}, rozdělit automaticky ${auto}`);
    await rowIn('z2').fill('60'); await rowIn('z2').press('Tab'); await p.waitForTimeout(300);
    await p.screenshot({ path: S + 'tg2-soukoli.png' });
    await p.locator('[data-gear-pair-create] button').first().click();
    await p.waitForSelector(W, { state: 'detached', timeout: 120000 }).catch(() => {});
    await idle();
    const d = await getDoc();
    const pin = gearOf(d, 21);
    const wheel = gearOf(d, 60);
    ok(d.kind === 'assembly' && !!pin && pin.b === 10 && Math.abs(pin.x - 0.3) < 1e-9, `TG2: pastorek sestavy z21 má šířku 10 a posunutí 0,3 (${pin && JSON.stringify({ b: pin.b, x: pin.x })})`);
    ok(!!wheel && wheel.b === 10, `TG2: kolo z60 šířka 10 (${wheel && wheel.b})`);
  });

  // ═══ PAIR-10: cykloreduktor N12 z průvodce ═══
  await safe('PAIR-10', async () => {
    await run('nový díl "Reduktor T"');
    await idle();
    await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
    await ribbonBtn('gear.pair').click();
    await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
    await p.locator(`${W} [data-gear-pair-kind]`).selectOption('cyclodisc');
    await p.waitForTimeout(400);
    await openGroups();
    for (const [k, v] of [['N', '12'], ['pinCircle', '80'], ['pinD', '8'], ['e', '2']]) { await rowIn(k).fill(v); await rowIn(k).press('Tab'); await p.waitForTimeout(150); }
    await p.locator('[data-gear-pair-create] button').first().click();
    await p.waitForSelector(W, { state: 'detached', timeout: 120000 }).catch(() => {});
    const still = await p.locator(W).count();
    const err = still ? await p.locator('[data-gear-error]').innerText().catch(() => '') : '';
    await idle();
    const d = await getDoc();
    ok(!still, `PAIR-10: cykloreduktor N12 vznikl, formulář se znovu neotevřel (${err.slice(0, 160)})`);
    const comps = (d.components || []).map((c) => c.name);
    const chk = await run('kontrola sestava');
    ok(d.kind === 'assembly' && comps.length === 2 && !/drsnost/.test(chk) && !/^✗/m.test(chk), `PAIR-10: sestava ${JSON.stringify(comps)} bez hlášky drsnosti (${chk.split('\n')[0].slice(0, 120)})`);
  });

  // ═══ AS-030: podsestava z vybraných – Ukotvit dál najde základnu ═══
  await safe('AS-030', async () => {
    const extra = [{ id: 'kr', name: 'Kryt', source: { kind: 'part', doc: { ...PIN, name: 'Kryt' } }, placement: PL([20, 20, 10]), group: 'Díly' }];
    await openDoc(asmDoc('G podsestava', false, PL([50, 40, 10]), [{ id: 'k1', type: 'coincident', a: { compId: 'cep', face: 1 }, b: { compId: 'zak', face: 5 } }, { id: 'k2', type: 'coincident', a: { compId: 'kr', face: 1 }, b: { compId: 'zak', face: 5 } }], extra));
    const l0 = await run('sestava vazby přepočítat\nsestava vazby');
    await idle();
    await tree.getByText('Základna', { exact: true }).first().click(); await p.waitForTimeout(500);
    await tree.getByText('Čep', { exact: true }).first().click({ modifiers: ['Control'] }); await p.waitForTimeout(500);
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    await ribbonBtn('sub').click(); await p.waitForTimeout(400);
    const item = p.getByText(/^Vytvořit z vybraných \(2\)$/).first();
    const has = await item.isVisible().catch(() => false);
    if (has) await item.click();
    await p.waitForTimeout(4000);
    await idle();
    const d = await getDoc();
    const l1 = await run('sestava vazby');
    await p.screenshot({ path: S + 'as030-podsestava.png' });
    ok(has && (d.components || []).some((c) => c.source && c.source.kind === 'asm'), `AS-030: Vytvořit z vybraných (2) založí podsestavu (${(d.components || []).map((c) => c.name).join(', ')})`);
    ok(/: 3 \(3 ok\)/.test(l0) && !/neodpovídají/.test(l0), `AS-030: před seskupením 3 (3 ok) bez výzvy (${l0.split('\n').slice(0, 2).join(' ⏎ ').slice(0, 160)})`);
    ok(/Ukotvit/.test(l1) && !/chybí/.test(l1) && !/neodpovídají/.test(l1) && /: (\d+) \(\1 ok\)/.test(l1), `AS-030: vazby po seskupení – Ukotvit ok, nic nechybí (${l1.split('\n').slice(0, 4).join(' ⏎ ').slice(0, 220)}; před: ${l0.split('\n')[0].slice(0, 60)})`);
  });

  // ═══ AS-035: šroub do zahloubení, Zpět ═══
  await safe('AS-035', async () => {
    const setup = await run(['nový díl "Deska Z"', 'kvádr 60 40 10', 'díra 4,5 skrz v 20 20 zahloubení 8 4', 'díra 6 skrz v 45 20', 'nový díl "Kolík Z"', 'válec 6 30', 'nová sestava "Šroub Z"', 'vložit "Deska Z" ukotvit', 'vložit "Kolík Z" v 45 20 0', 'sestava vazba souosost "Kolík Z" válcová "Deska Z" Ø6'].join('\n'));
    ok(!/^✗/m.test(setup), 'AS-035: deska se zahloubením Ø8 nad průvrtem Ø4,5 a kolík s vazbou');
    await idle();
    const bolt = await run('sestava šroub "Deska Z" Ø8');
    await idle();
    const d1 = await getDoc();
    ok(/✓ šroub „Šroub M4×\d+“ .*do díry F\d+ komponenty „Deska Z“ .*vazba Souosost: ok · poloha \[20; 20; 6\]/.test(bolt), `AS-035: klik na zahloubení Ø8 → M4, hlava na dně zahloubení Z6 (${(bolt.match(/^.*šroub[^\n]*/m) || [''])[0].slice(0, 200)})`);
    const h = await p.evaluate(() => window.mncad.history());
    await p.evaluate(() => window.mncad.undo(1));
    await idle();
    const d2 = await getDoc();
    const names = (d2.components || []).map((c) => c.name);
    const mates2 = (d2.mates || []).map((m) => m.name || m.type);
    ok((d1.components || []).length === 3 && names.length === 2 && !names.some((n) => /Šroub/.test(n)) && (d2.mates || []).length === (d1.mates || []).length - 1 && (d2.mates || []).some((m) => m.type === 'concentric'), `AS-035: Zpět vrátí jen vložení šroubu (šroub + jeho Souosost), vazba kolíku zůstane – ${JSON.stringify(names)} · ${JSON.stringify(mates2)} (historie ${JSON.stringify(h)})`);
  });

  // ═══ POH-media + AS-496 + AS-442 ═══
  const mp = p.locator('[data-motion-panel]');
  const openMotion = async () => {
    if (await mp.count()) return;
    await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
    await p.locator('button', { hasText: /^Pohybová studie$/ }).first().click().catch(() => {});
    await mp.waitFor({ timeout: 30000 }).catch(() => {});
  };
  await safe('POH-media', async () => {
    let log = await run(['nový díl "Deska M"', 'kvádr 100 50 10', 'nový díl "Posuvka M"', 'kvádr 100 50 10'].join('\n'));
    log += await run(['nová sestava "Studie M"', 'vložit "Deska M" ukotvit', 'vložit "Posuvka M" v 0 0 40', 'sestava vazba vzdálenost "Posuvka M" spodní "Deska M" horní hodnota 30 název "ZDVIH"', 'sestava vazba rovnoběžně "Posuvka M" +X "Deska M" +X', 'sestava vazba rovnoběžně "Posuvka M" +Y "Deska M" +Y', 'pohyb motor lineární vazba "ZDVIH" 30..10 kroky 20 čas 2', 'pohyb spustit'].join('\n'));
    ok(!/^✗/m.test(log), 'POH-media: studie 2 s / 20 kroků');
    await p.waitForFunction(() => document.querySelector('[data-motion-player]')?.getAttribute('data-player-state') === 'ok', null, { timeout: 90000 }).catch(() => {});
    const media = async (kind, protocol) => {
      const dl = p.waitForEvent('download', { timeout: 240000 }).catch(() => null);
      const out = await run(`pohyb export ${kind} délka 0,3 fps 4`, { protocol });
      const f = await dl;
      const file = f ? path.join(S, `pohyb-${kind}${path.extname(f.suggestedFilename())}`) : null;
      if (f) await f.saveAs(file);
      const buf = file ? fs.readFileSync(file) : Buffer.alloc(0);
      return { out, name: f ? f.suggestedFilename() : '', bytes: buf.length, sha: crypto.createHash('sha256').update(buf).digest('hex') };
    };
    const w = await media('webm', 'json');
    const j = JSON.parse(w.out);
    const fe = (j.files || []).find((x) => x.name === w.name);
    const me = (j.entries || []).find((e) => e.code === 'motion.export');
    ok(!!w.name && !!fe && fe.bytes === w.bytes && fe.sha256 === w.sha, `POH-media webm: files[] běhu = stažený soubor (${w.name}, ${w.bytes} B, SHA-256 ${w.sha.slice(0, 12)}… · ${JSON.stringify(fe)})`);
    ok(!!me && me.level === 'ok' && me.data && me.data.frames === 2 && me.data.sha256 === w.sha && me.data.bytes === w.bytes, `POH-media webm: záznam motion.export – 2 snímky, velikost a SHA-256 souboru (${JSON.stringify(me && me.data)})`);
    const pn = await media('png', 'short');
    const fLine = (pn.out.split('\n').find((l) => l.startsWith('F ') && l.includes(pn.name)) || '');
    ok(!!pn.name && fLine.includes(`${pn.bytes}B`), `POH-media png: řádek F stručného protokolu = stažený soubor (${fLine.slice(0, 160)} · ${pn.bytes} B)`);
    const m = await p.evaluate(() => window.mncad.motion().then((x) => x.lastExport || null));
    ok(!!m && m.file === pn.name && m.sha256 === pn.sha, 'POH-media: window.mncad.motion().lastExport = poslední soubor');
  });
  await safe('AS-496', async () => {
    await openMotion();
    const player = p.locator('[data-motion-player]');
    await player.waitFor({ timeout: 30000 });
    await p.locator('[data-player-video-settings]').click();
    await p.locator('[data-video-settings]').waitFor({ timeout: 5000 });
    await p.locator('[data-player-annot]').uncheck();
    await p.waitForTimeout(200);
    ok((await p.locator('[data-video-annot]').isDisabled()) && (await p.locator('[data-video-annot-off]').count()) === 1, 'AS-496: Anotace v liště vypnuté → Anotace ve videu zakázané s vysvětlením');
    await p.locator('[data-player-annot]').check();
    await p.waitForTimeout(200);
    ok(!(await p.locator('[data-video-annot]').isDisabled()), 'AS-496: po zapnutí v liště jde Anotace ve videu zvolit');
    await p.keyboard.press('Escape');
  });
  await safe('AS-442', async () => {
    const log = await run(['nový díl "Deska D"', 'kvádr 60 40 10', 'nový díl "Blok D"', 'kvádr 10 10 10', 'nová sestava "Síly D"', 'vložit "Deska D" ukotvit', 'vložit "Blok D" v 20 10 20', 'sestava vazba mez vzdálenosti "Blok D" spodní "Deska D" horní min 5 max 15 název "MEZ"', 'pohyb dynamika čas 0,2'].join('\n'));
    ok(!/^✗/m.test(log), `AS-442: sestava s mezí vzdálenosti a dynamikou (${(log.match(/^✗.*$/m) || [''])[0].slice(0, 160)})`);
    await idle();
    await openMotion();
    const dyn = p.locator('[data-motion-dyn]');
    await dyn.waitFor({ timeout: 30000 });
    const mSel = dyn.getByLabel('Vazba síly');
    const opts = await mSel.locator('option').allTextContents();
    const mezOpt = opts.find((o) => /MEZ/.test(o));
    if (mezOpt) await mSel.selectOption({ label: mezOpt });
    await dyn.getByLabel('Druh zatížení').selectOption('force');
    const val = dyn.getByLabel('Hodnota zatížení');
    const add = dyn.locator('[data-motion-load-add]');
    await val.fill('10'); await val.press('Tab'); await p.waitForTimeout(200);
    await add.click(); await p.waitForTimeout(500);
    await val.fill('-20'); await val.press('Tab'); await p.waitForTimeout(200);
    const label = (await add.innerText()).trim();
    await add.click(); await p.waitForTimeout(800);
    const rows = await dyn.locator('[data-motion-loads] li').allInnerTexts();
    const d = await getDoc();
    const loads = (d.motion && d.motion.dyn && d.motion.dyn.loads) || [];
    await p.screenshot({ path: S + 'as442-sily.png' });
    ok(!!mezOpt && label === 'Přičíst' && rows.length === 1 && /[−-]10 N/.test(rows[0] || ''), `AS-442: +10 N a −20 N na tutéž vazbu = jedna síla −10 N (${JSON.stringify(rows)}, tlačítko „${label}“)`);
    ok(loads.length === 1 && loads[0].value === -10 && loads[0].kind === 'force', `AS-442: studie nese výslednici −10 N (${JSON.stringify(loads)})`);
  });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
