// Vlna 24, kolo 3b, stopa h2 – vazby sestavy: myš (průvodce vazbou v panelu sestavy) × text (window.mncad.run) na přesných
// scénářích protokolu TEXT/GUI (deska 100 × 80 × 10, čep Ø20 × 40, neutrální názvy). Pro každou vazbu: stav „ok“ a STEJNÁ
// konečná poloha čepu oběma cestami (VAZ-coincident, VAZ-symmetric, VAZ-limitAngle, VAZ-limitDistance, VAZ-universal), u Kolmo
// (VAZ-perpendicular) ok myší; uložený model mimo mez (Mez úhlu 31°): aplikace ukáže neplatný stav a Přepočítat vazby = text.
// Spuštění: E2E_BASE=http://localhost:3774 node e2e/cad-w24r3b-h2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 180000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const run = (p, t) => p.evaluate((t) => window.mncad.run(t), t);
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());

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
const asmDoc = (name, slot, pin, mates = []) => ({
  app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features: [], kind: 'assembly',
  components: [
    { id: 'zak', name: 'Základna', source: { kind: 'part', doc: plate(slot) }, placement: PL([0, 0, 0]), group: 'Díly', fixed: true },
    { id: 'cep', name: 'Čep', source: { kind: 'part', doc: PIN }, placement: pin, group: 'Díly' },
  ],
  mates: [FIX, ...mates],
});

// rotace XYZ (stupně) → matice; porovnání poloh přes polohu a obraz os X a Z (Eulerovy úhly nejsou jednoznačné)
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
  const Ra = rot(a.rotation);
  const Rb = rot(b.rotation);
  return d(a.position, b.position) <= tol && d(col(Ra, 0), col(Rb, 0)) <= tol && d(col(Ra, 2), col(Rb, 2)) <= tol;
};
const fmtPl = (pl) => pl ? `[${pl.position.map((v) => Math.round(v * 100) / 100).join('; ')}] / [${pl.rotation.map((v) => Math.round(v * 100) / 100).join('; ')}]` : '—';
const pinPl = (d) => d && d.components && (d.components.find((c) => c.name === 'Čep') || {}).placement;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 }); await start(p);
  const tree = p.locator('aside').first();
  const selected = async (name) => (await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name;
  const select = async (name) => {
    for (let i = 0; i < 4 && !(await selected(name)); i++) { await tree.getByText(name, { exact: true }).first().click(); await p.waitForTimeout(800); }
  };
  const kin = async (mode) => {
    const btn = p.locator(`[data-mate-mode="${mode}"]`).first();
    if (!(await btn.isVisible().catch(() => false))) {
      for (const g of ['advanced', 'mechanical']) {
        if (await btn.isVisible().catch(() => false)) break;
        const gb = p.locator(`[data-mate-group="${g}"] > button`).first();
        if (await gb.isVisible().catch(() => false)) { await gb.click(); await p.waitForTimeout(300); }
      }
    }
    await btn.click(); await p.waitForTimeout(500);
  };
  const picker = () => p.locator('[data-mate-picker]');
  /** výběr entity kroku `slot` (`face` = index plochy od 0) na komponentě `comp` (výběr komponenty v kroku, je-li nabídnut) */
  const pick = async (slot, comp, face) => {
    const sel = picker().locator(`[data-kin-slot="${slot}"] [data-kin-comp]`);
    if (await sel.count()) { await sel.first().selectOption({ label: comp }).catch(() => {}); await p.waitForTimeout(400); }
    const row = picker().locator(`[data-ent-list="${slot}"] [data-ent-row$=":f${face}"]`).first();
    await row.waitFor({ timeout: 60000 });
    await row.click(); await p.waitForTimeout(500);
  };
  const setNum = async (label, v) => {
    const inp = picker().getByLabel(label, { exact: true }).first();
    await inp.click(); await inp.fill(String(v)); await inp.press('Enter'); await p.waitForTimeout(300);
  };

  /** myš: dokument bez vazby, průvodce vazbou v panelu; text: stejný dokument + textový příkaz; vrátí obě polohy čepu a stavy */
  const pair = async (key, o) => {
    await run(p, JSON.stringify(asmDoc(`G ${key}`, o.slot, o.pin)));
    await p.waitForTimeout(5000);
    await select('Čep');
    await kin(o.mode);
    for (const [slot, comp, face] of o.picks) await pick(slot, comp, face);
    for (const [label, v] of o.nums || []) await setNum(label, v);
    await picker().getByRole('button', { name: 'Vytvořit vazbu' }).click();
    await p.waitForTimeout(5000);
    const gDoc = await getDoc(p);
    const gList = await run(p, 'sestava vazby');
    await p.screenshot({ path: S + `${key}-mys.png` });
    const tOut = await run(p, `${JSON.stringify(asmDoc(`T ${key}`, o.slot, o.pin))}\n${o.cmd}\nsestava vazby`);
    await p.waitForTimeout(2500);
    const tDoc = await getDoc(p);
    const txt = (x) => (typeof x === 'string' ? x : JSON.stringify(x));
    return { g: pinPl(gDoc), t: pinPl(tDoc), gMates: gDoc.mates || [], gList: txt(gList), tOut: txt(tOut) };
  };
  const check = (id, r, extra = () => true) => {
    const mates = r.gMates.filter((m) => m.type !== 'fixed');
    ok(mates.length === 1, `${id}: myš vytvořila vazbu (${mates.map((m) => m.type).join(',')})`);
    ok(/2 \(2 ok\)/.test(r.gList) && !/neodpovídají/.test(r.gList), `${id}: myš – výpis vazeb 2 (2 ok) bez ⚠ (${r.gList.slice(0, 160).replace(/\n/g, ' ⏎ ')})`);
    ok(/2 \(2 ok\)/.test(r.tOut) && !/konflikt/.test(r.tOut), `${id}: text – 2 (2 ok)`);
    ok(!!r.g && !!r.t && samePl(r.g, r.t), `${id}: stejná konečná poloha čepu – myš ${fmtPl(r.g)} · text ${fmtPl(r.t)}`);
    ok(extra(r), `${id}: poloha podle zadání (${fmtPl(r.t)})`);
  };

  // VAZ-coincident: Shodně osa čepu (F1) → horní rovina (F6)
  check('VAZ-coincident', await pair('shodne', { slot: false, pin: PL([140, 20, 30]), mode: 'coincident', picks: [['a', 'Čep', 0], ['b', 'Základna', 5]], cmd: 'sestava vazba shodně "Čep" F1 "Základna" F6' }), (r) => Math.abs(r.t.position[2] - 10) < 1e-6);
  // VAZ-symmetric: čelo F2 ↔ horní rovina F6 podle spodní F5
  check('VAZ-symmetric', await pair('symetrie', { slot: false, pin: PL([140, 20, 30]), mode: 'symmetric', picks: [['a', 'Čep', 1], ['b', 'Základna', 5], ['c', 'Základna', 4]], cmd: 'sestava vazba symetricky "Čep" F2 "Základna" F6 rovina "Základna" F5' }), (r) => Math.abs(col(rot(r.t.rotation), 2)[2] + 1) < 1e-6);
  // VAZ-limitAngle: mez ⟨10; 30⟩° z 31°
  check('VAZ-limitAngle', await pair('mez-uhlu', { slot: true, pin: PL([45.088488, 44.911512, 0.60769], [31, 0, 0]), mode: 'limitAngle', picks: [['a', 'Čep', 1], ['b', 'Základna', 2]], nums: [['Min', 10], ['Max', 30]], cmd: 'sestava vazba mez úhlu "Čep" F2 "Základna" F3 min 10 max 30' }), (r) => Math.abs(r.t.rotation[0] - 30) < 1e-4);
  // VAZ-limitDistance: mez ⟨5; 15⟩ mm z 16 mm
  check('VAZ-limitDistance', await pair('mez-vzd', { slot: true, pin: PL([50, 40, 26]), mode: 'limitDistance', picks: [['a', 'Čep', 2], ['b', 'Základna', 2]], nums: [['Min', 5], ['Max', 15]], cmd: 'sestava vazba mez vzdálenosti "Čep" F3 "Základna" F3 min 5 max 15' }), (r) => Math.abs(r.t.position[2] - 25) < 1e-6);
  // VAZ-universal: Kardan z tupého úhlu os – nula = poloha při vytvoření (čep zůstane)
  const pinU = PL([50, 40, 0], [26.030637, -66.626163, 30]);
  check('VAZ-universal', await pair('kardan', { slot: true, pin: pinU, mode: 'universal', picks: [['a', 'Čep', 0], ['b', 'Základna', 8]], cmd: 'sestava vazba kardan "Čep" F1 "Základna" F9' }), (r) => samePl(r.t, pinU, 1e-6));
  // VAZ-perpendicular: Kolmo myší (osa F1 i rovina F2 → F6)
  for (const [face, key] of [[0, 'kolmo-osa'], [1, 'kolmo-rovina']]) {
    const r = await pair(key, { slot: false, pin: PL([140, 20, 30]), mode: 'perpendicular', picks: [['a', 'Čep', face], ['b', 'Základna', 5]], cmd: `sestava vazba kolmo "Čep" F${face + 1} "Základna" F6` });
    ok(/2 \(2 ok\)/.test(r.gList) && /2 \(2 ok\)/.test(r.tOut), `VAZ-perpendicular F${face + 1}: myš i text 2 (2 ok)`);
    ok(!!r.g && Math.abs(col(rot(r.g.rotation), 2)[2]) < 1e-6, `VAZ-perpendicular F${face + 1}: myš – osa čepu ⟂ Z (${fmtPl(r.g)})`);
  }

  // uložený model z myši s polohou mimo mez (31°): aplikace ho po otevření NEPOHNE (vlna 22: otevření dokument nemění), ale
  // ukáže „Stav vazeb neplatí … Přepočítejte vazby“ (žádné zelené ok) – jako ⚠ ve výpisu textu; tlačítko Přepočítat vazby dá
  // tutéž polohu jako text „sestava vazby přepočítat“ (30°)
  const rDoc = asmDoc('R mez-uhlu', true, PL([45.088488, 44.911512, 0.60769], [31, 0, 0]), [{ id: 'm', type: 'limitAngle', a: { compId: 'cep', face: 1 }, b: { compId: 'zak', face: 2 }, min: 10, max: 30 }]);
  const tList = await run(p, `${JSON.stringify({ ...rDoc, name: 'R1 mez-uhlu' })}\nsestava vazby`);
  ok(/polohy v dokumentu vazbám neodpovídají/.test(typeof tList === 'string' ? tList : JSON.stringify(tList)), 'text: výpis uloženého modelu mimo mez hlásí ⚠ (ne „ok“)');
  const tFix = await run(p, `${JSON.stringify({ ...rDoc, name: 'R2 mez-uhlu' })}\nsestava vazby přepočítat`);
  await p.waitForTimeout(2500);
  const tOpen = pinPl(await getDoc(p));
  ok(/vazby přepočítány: „Čep“/.test(typeof tFix === 'string' ? tFix : JSON.stringify(tFix)), 'text: sestava vazby přepočítat v konzoli aplikace pohne čepem');
  await run(p, JSON.stringify(rDoc));
  await p.waitForTimeout(6000);
  const list = p.locator('[data-mates-list]').first();
  const st0 = await list.getAttribute('data-mates-state').catch(() => null);
  const staleNote = await p.locator('[data-mates-stale]').first().isVisible().catch(() => false);
  const okRows = await list.innerText().catch(() => '');
  ok(st0 !== 'ok' && staleNote, `myš: otevřený model mimo mez – seznam vazeb „${st0}“ s výzvou Přepočítejte vazby (žádné zelené ok)`);
  ok(Math.abs((pinPl(await getDoc(p)) || { rotation: [0] }).rotation[0] - 31) < 1e-4, 'myš: otevření polohu nezměnilo (31°)');
  await list.getByRole('button', { name: 'Přepočítat vazby' }).click();
  await p.waitForTimeout(4000);
  const gFix = pinPl(await getDoc(p));
  const st1 = await p.locator('[data-mates-list]').first().getAttribute('data-mates-state').catch(() => null);
  await p.screenshot({ path: S + 'mez-uhlu-prepocet.png' });
  ok(st1 === 'ok' && !(await p.locator('[data-mates-stale]').first().isVisible().catch(() => false)), `myš: po Přepočítat vazby stav ok (${st1}; před: ${okRows.slice(0, 80).replace(/\n/g, ' ⏎ ')})`);
  ok(!!gFix && !!tOpen && samePl(gFix, tOpen) && Math.abs(tOpen.rotation[0] - 30) < 1e-4, `uložený model mimo mez: tlačítko Přepočítat vazby ${fmtPl(gFix)} = text sestava vazby přepočítat ${fmtPl(tOpen)}`);

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
