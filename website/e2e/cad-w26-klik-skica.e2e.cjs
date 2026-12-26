// Vlna 26, stopa KLIK (AU26-13): každý nástroj skici SKUTEČNÝM KLIKÁNÍM na PC (1440×900) i na telefonu (390×844, klepnutím).
// Textem se založí jen výchozí čáry; nástroj, body, hodnoty i potvrzení se klikají. Výsledek = souřadnice v dokumentu.
//   kresleni  19 kreslicích nástrojů · upravy  ořez, prodloužení, rozdělení, odsazení, roh, přesun, kopie, otočení, měřítko,
//   zrcadlení, pole, rozložení, pomocná geometrie · vazby  13 vazeb · koty  kóta, změna hodnoty, měření
//   cisla     přesné rozměry čísly (PC u kurzoru, telefon v liště nástroje) · dil  skica → Dokončit → vysunutí → objem
//   dxf       export skici do DXF a import téhož souboru
// Spuštění: E2E_BASE=http://127.0.0.1:3377 node e2e/cad-w26-klik-skica.e2e.cjs <složka>   (ONLY=tel-vazby … jen část)
const L = require('./lib/klik.cjs');
const { S, ok, step, wants } = L.suite('cad-w26-klik-skica', process.argv[2]);

const near = (a, b, tol = 0.02) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => near(x, b[i], tol)) : typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= tol : a === b);
/** entita `e` má zadané hodnoty; úsečka a oblouk smí být i v opačném směru */
const is = (e, w) => !!e && (Object.entries(w).every(([k, v]) => near(e[k], v)) || (!!w.a && Object.entries({ ...w, a: w.b && w.type === 'line' ? w.b : w.c, [w.type === 'line' ? 'b' : 'c']: w.a }).every(([k, v]) => near(e[k], v))));
const has = (s, w) => s.entities.some((e) => is(e, w));
const len = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
const dir = (e) => Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
const line = (a, b, more = {}) => ({ type: 'line', a, b, ...more });
const circ = (cx, cy, r, more = {}) => ({ type: 'circle', cx, cy, r, ...more });

const FRAME = 'úsečka -30 -25 30 -25, úsečka -30 35 30 35'; // rám pohledu: body kreslení neleží pod lištou uchopení; kreslí se po 10 mm, ať je krok mřížky 1, 2 i 5 mm
const OK = 'OK'; // potvrzení výběru nebo konec čáry: PC Enter, telefon tlačítko lišty
const v = (n) => ({ v: String(n) }); // hodnota do dotazu

const KRESLENI = [
  ['line', [[-20, 10], [10, 10]], (s) => has(s, line([-20, 10], [10, 10]))],
  ['centerline', [[-20, 10], [10, 10]], (s) => has(s, line([-20, 10], [10, 10], { construction: true }))],
  ['rect', [[-20, 10], [0, 20]], (s) => has(s, { type: 'rect', cx: -10, cy: 15, w: 20, h: 10 })],
  ['rectCenter', [[10, 0], [20, 10]], (s) => has(s, { type: 'rect', cx: 10, cy: 0, w: 20, h: 20 })],
  ['rect3', [[-20, 10], [0, 10], [0, 20]], (s) => has(s, { type: 'rect', cx: -10, cy: 15, w: 20, h: 10 })],
  ['circle', [[10, 0], [20, 0]], (s) => has(s, circ(10, 0, 10))],
  ['circle2', [[0, 0], [20, 0]], (s) => has(s, circ(10, 0, 10))],
  ['circle3', [[0, 0], [20, 0], [10, 10]], (s) => has(s, circ(10, 0, 10))],
  ['arc', [[0, 0], [20, 0], [10, 10]], (s) => has(s, { type: 'arc', a: [0, 0], b: [10, 10], c: [20, 0] })],
  ['arcCenter', [[10, 0], [20, 0], [10, 10]], (s) => has(s, { type: 'arc', a: [20, 0], c: [10, 10] })],
  ['ellipse', [[0, 0], [20, 0], [0, 10]], (s) => has(s, { type: 'ellipse', cx: 0, cy: 0, rx: 20, ry: 10 })],
  ['polygon', [[10, 0], [20, 0]], (s) => has(s, { type: 'polygon', cx: 10, cy: 0, r: 10, sides: 6 })],
  ['slot', [[0, 10], [20, 10], [20, 20]], (s) => has(s, { type: 'slot', cx: 10, cy: 10, length: 40, width: 20 })],
  ['slotArc', [[0, 0], [20, 0], [0, 20], [0, 30]], (s) => s.entities.filter((e) => e.type === 'arc').length === 4],
  ['point', [[10, 10]], (s) => has(s, { type: 'point', p: [10, 10] })],
  ['polyline', [[0, 0], [20, 0], [20, 20], OK], (s) => s.entities.some((e) => e.type === 'polyline' && near(e.points, [[0, 0], [20, 0], [20, 20]]))],
  ['spline', [[0, 0], [20, 10], [30, 0], OK], (s) => s.entities.some((e) => e.type === 'spline' && near(e.points, [[0, 0], [20, 10], [30, 0]]))],
  ['arcTangent', [[0, 0], [10, 10]], (s) => has(s, { type: 'arc', a: [0, 0], c: [10, 10] }), 'úsečka -30 0 0 0'],
];
const UPRAVY = [
  ['trim', [[20, 0]], (s) => has(s, line([-30, 0], [0, 0])) && s.entities.length === 4, 'úsečka -30 0 30 0, úsečka 0 -20 0 20'],
  ['extend', [[8, 0]], (s) => has(s, line([-30, 0], [30, 0])), 'úsečka -30 0 10 0, úsečka 30 -20 30 20'],
  ['split', [[10, 0]], (s) => has(s, line([-30, 0], [10, 0])) && has(s, line([10, 0], [30, 0])), 'úsečka -30 0 30 0'],
  ['offset', [[20, 0], [30, 0]], (s) => has(s, circ(0, 0, 20)) && has(s, circ(0, 0, 30)), 'kružnice 40 v 0 0'],
  ['fillet', [[0, 0], [30, 15], v(5)], (s) => has(s, line([-30, 0], [25, 0])) && has(s, { type: 'arc', a: [25, 0], c: [30, 5] }), 'úsečka -30 0 30 0, úsečka 30 0 30 30'],
  ['chamfer', [[0, 0], [30, 15], v('2*2,5')], (s) => has(s, line([25, 0], [30, 5])), 'úsečka -30 0 30 0, úsečka 30 0 30 30'],
  ['move', [[5, 0], OK, [0, 0], [20, 10]], (s) => has(s, circ(20, 10, 5)) && !has(s, circ(0, 0, 5)), 'kružnice 10 v 0 0'],
  ['copy', [[5, 0], OK, [0, 0], [20, 10]], (s) => has(s, circ(20, 10, 5)) && has(s, circ(0, 0, 5)), 'kružnice 10 v 0 0'],
  ['rotate', [[10, 0], OK, [0, 0], [20, 0], [0, 20]], (s) => has(s, line([0, 0], [0, 20])), 'úsečka 0 0 20 0'],
  ['scale', [[5, 0], OK, [0, 0], [10, 0], [20, 0]], (s) => has(s, circ(0, 0, 10)), 'kružnice 10 v 0 0'],
  ['mirror', [[20, 0], OK, [0, 10]], (s) => has(s, circ(-15, 0, 5)) && has(s, circ(15, 0, 5)), 'kružnice 10 v 15 0, úsečka 0 -20 0 20'],
  ['patternLinear', [[5, 0], OK, [0, 0], [20, 0], v(3)], (s) => has(s, circ(20, 0, 5)) && has(s, circ(40, 0, 5)), 'kružnice 10 v 0 0'],
  ['patternCircular', [[23, 0], OK, [0, 0], v(4), v(360)], (s) => has(s, circ(0, 20, 3)) && has(s, circ(-20, 0, 3)) && has(s, circ(0, -20, 3)), 'kružnice 6 v 20 0'],
  ['explode', [[10, 10], OK], (s) => !s.entities.some((e) => e.type === 'rect') && has(s, line([-20, -10], [20, -10])) && s.entities.length === 6, 'obdélník 40 20 v 0 0'],
  ['construction', [[5, 0], OK], (s) => has(s, circ(0, 0, 5, { construction: true })), 'kružnice 10 v 0 0'],
];
const E = (s, i) => s.entities[i + 2]; // první dvě entity jsou rám
const VAZBY = [
  ['horizontal', [[0, 2.94]], (s) => near(E(s, 0).a[1], E(s, 0).b[1]), 'úsečka -30 0 20 5'],
  ['vertical', [[2.5, 0]], (s) => near(E(s, 0).a[0], E(s, 0).b[0]), 'úsečka 0 -20 5 20'],
  ['parallel', [[0, 0], [-5, 12.5]], (s) => near(dir(E(s, 0)), dir(E(s, 1)), 1e-4), 'úsečka -30 0 20 0, úsečka -30 10 20 15'],
  ['perpendicular', [[-20, 0], [1.5, 15]], (s) => near(Math.cos(dir(E(s, 0)) - dir(E(s, 1))), 0, 1e-4), 'úsečka -30 0 20 0, úsečka 0 5 3 25'],
  ['coincident', [[0, 0], [5, 5]], (s) => near(E(s, 0).b, E(s, 1).a), 'úsečka -30 0 0 0, úsečka 5 5 20 20'],
  ['tangent', [[-20, 0], [0, 22]], (s) => near(Math.abs(E(s, 1).cy - E(s, 0).a[1]), E(s, 1).r), 'úsečka -30 0 30 0, kružnice 20 v 0 12'],
  ['equal', [[0, 10], [25, 5]], (s) => near(E(s, 0).r, E(s, 1).r), 'kružnice 20 v 0 0, kružnice 10 v 25 0'],
  ['concentric', [[0, 15], [3, 5]], (s) => near([E(s, 0).cx, E(s, 0).cy], [E(s, 1).cx, E(s, 1).cy]), 'kružnice 30 v 0 0, kružnice 10 v 3 0'],
  ['midpoint', [[5, 10], [-20, 0]], (s) => near(E(s, 1).p, [(E(s, 0).a[0] + E(s, 0).b[0]) / 2, (E(s, 0).a[1] + E(s, 0).b[1]) / 2]), 'úsečka -30 0 30 0, bod 5 10'],
  ['pointOnCurve', [[5, 10], [-20, 0]], (s) => { const [l, p] = [E(s, 0), E(s, 1).p]; return near(((l.b[0] - l.a[0]) * (p[1] - l.a[1]) - (l.b[1] - l.a[1]) * (p[0] - l.a[0])) / len(l), 0); }, 'úsečka -30 0 30 0, bod 5 10'],
  ['symmetric', [[-10, 0], [14, 3], [0, 15]], (s) => { const [a, b, l] = [E(s, 0).p, E(s, 1).p, E(s, 2)]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return near(((l.b[0] - l.a[0]) * (m[1] - l.a[1]) - (l.b[1] - l.a[1]) * (m[0] - l.a[0])) / len(l), 0) && near((b[0] - a[0]) * (l.b[0] - l.a[0]) + (b[1] - a[1]) * (l.b[1] - l.a[1]), 0, 0.5); }, 'bod -10 0, bod 14 3, úsečka 0 -20 0 20'],
  ['collinear', [[-15, 0], [17.5, 3.5]], (s) => { const [k, l] = [E(s, 0), E(s, 1)]; return near(((k.b[0] - k.a[0]) * (l.a[1] - k.a[1]) - (k.b[1] - k.a[1]) * (l.a[0] - k.a[0])) / len(k), 0) && near(dir(k), dir(l), 1e-4); }, 'úsečka -30 0 0 0, úsečka 5 3 30 4'],
  ['fixed', [[-15, 0]], (s) => near(E(s, 0).a, [-30, 0]), 'úsečka -30 0 0 0'],
];

/** díl se skicou otevřenou kliknutím ve Správci historie */
async function openSketch(p, draw) {
  await L.run(p, `nový díl "Klik"\nskica XY: ${FRAME}${draw ? ', ' + draw : ''}`);
  const item = p.getByText('Skica 1', { exact: true }).first();
  const mgr = p.getByRole('button', { name: 'Správce historie' });
  if (p.kind === 'tel' && !(await item.isVisible())) await L.press(p, mgr);
  await L.press(p, item);
  await p.locator('[data-sketch-canvas]').waitFor();
  await p.waitForTimeout(500);
}
const sketch = async (p) => (await L.feats(p)).filter((f) => f.type === 'sketch').pop();
/** další krok: PC klávesa Enter, telefon tlačítko lišty nástroje (Pokračovat / Dokončit čáru) */
const next = async (p) => { if (p.kind === 'tel') await L.press(p, p.locator('[data-sketch-touch="next"], [data-sketch-touch="finish"]').first()); else await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
async function play(p, id, acts, draw) {
  await openSketch(p, draw);
  await L.ribbon(p, id);
  const view = await L.sketchView(p);
  for (const a of acts) {
    if (a === OK) await next(p);
    else if (a.v) { const i = p.locator('input:focus'); await i.fill(a.v); await i.press('Enter'); await p.waitForTimeout(300); }
    else await L.sk(p, view, a);
  }
  await p.waitForTimeout(250);
  return sketch(p);
}

async function flow(b, k) {
  if (!wants(k) && !['kresleni', 'upravy', 'vazby', 'koty', 'cisla', 'dil', 'dxf'].some((x) => wants(`${k}-${x}`))) return;
  const p = await L.openCad(b, k);
  const table = async (name, rows, pre = '') => {
    for (const [id, acts, test, draw] of rows)
      await step(`${k}-${name}-${id}`, p, async () => {
        const s = await play(p, pre + id, acts, draw);
        const con = pre ? (s.constraints || []).some((c) => c.type === id) : true;
        if (!ok(con && test(s), `${k}: ${pre ? 'vazba' : 'nástroj'} ${id}${con ? '' : ' (vazba se nezapsala)'}`)) { console.log('     ' + JSON.stringify(s.entities).slice(0, 700)); await p.screenshot({ path: `${S}${k}-${id}.png` }); }
      });
  };
  await table('kresleni', KRESLENI);
  await table('upravy', UPRAVY);
  await table('vazby', VAZBY, 'con-');

  await step(`${k}-koty`, p, async () => {
    let s = await play(p, 'dimension', [[0, 0], [0, 10]], 'úsečka -30 0 20 0');
    ok(s.dims?.length === 1 && s.dims[0].type === 'length' && near(s.dims[0].value, 50), `${k}: kóta délky 50 na úsečce`);
    // hodnota kóty: kontextová nabídka na popisku (PC pravé tlačítko, telefon dlouhý stisk) › Upravit hodnotu
    const lb = await p.locator('[data-sketch-canvas] text').filter({ hasText: /^50/ }).first().boundingBox();
    const [x, y] = [lb.x + lb.width / 2, lb.y + lb.height / 2];
    // po položení kóty zůstane otevřené pole s hodnotou – klepnutí do prázdna ho zavře (hodnota zůstane), pak nástroj Vybrat
    if (k === 'tel') { await L.sk(p, await L.sketchView(p), [20, 25]); await L.ribbon(p, 'select'); const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(700); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await L.ribbon(p, 'select'); await p.mouse.click(x, y, { button: 'right' }); }
    await p.waitForTimeout(300);
    const edit = p.getByText(/Upravit hodnotu/).first();
    if (await edit.isVisible()) { await L.press(p, edit); await p.waitForTimeout(200); const i = p.locator('input:focus'); await i.fill('2*32,5'); await i.press('Enter'); await p.waitForTimeout(400); }
    s = await sketch(p);
    ok(near(len(E(s, 0)), 65), `${k}: změna kóty na 2*32,5 protáhne úsečku na 65 mm (${len(E(s, 0)).toFixed(2)})`);
    await L.ribbon(p, 'measure');
    await L.sk(p, await L.sketchView(p), [-15, 0]);
    ok(/65/.test(await p.locator('[data-sketch-query-value]').first().innerText()), `${k}: Měřit ukáže délku 65`);
  });

  await step(`${k}-cisla`, p, async () => {
    // přesné rozměry bez trefování: obdélník 47,5 × 2*8 od bodu −20; −10
    await openSketch(p, '');
    await L.ribbon(p, 'rect');
    if (k === 'tel') {
      const bar = p.locator('[data-sketch-touch-bar]');
      const zadat = bar.getByRole('button', { name: 'Zadat' });
      await bar.getByLabel('X', { exact: true }).fill('-20'); await bar.getByLabel('Y', { exact: true }).fill('-10'); await L.press(p, zadat); await p.waitForTimeout(300);
      await bar.getByLabel('Šířka').fill('47,5'); await bar.getByLabel('Výška').fill('2*8'); await L.press(p, zadat);
      const bx = await bar.boundingBox();
      ok(bx && bx.x >= 0 && bx.x + bx.width <= 391, `${k}: lišta s čísly je celá na displeji`);
    } else {
      const c = await p.locator('[data-sketch-canvas]').boundingBox(); await p.mouse.move(c.x + c.width / 2 + 60, c.y + c.height / 2 - 60);
      for (const t of ['-20;-10', '47,5']) { await p.keyboard.type(t); await p.keyboard.press(t[0] === '-' ? 'Enter' : 'Tab'); await p.waitForTimeout(200); }
      await p.keyboard.type('16'); await p.keyboard.press('Enter');
    }
    await p.waitForTimeout(400);
    const r = (await sketch(p)).entities.find((e) => e.type === 'rect');
    ok(r && near(r.w, 47.5) && near(r.h, 16) && near(r.cx - r.w / 2, -20), `${k}: obdélník přesně 47,5 × 16 z čísel ${JSON.stringify(r)}`);
    const d = (await sketch(p)).dims || [];
    ok(d.some((x) => near(x.value, 47.5)) && d.some((x) => near(x.value, 16)), `${k}: zadaná čísla se zapsala jako řídicí kóty`);
  });

  await step(`${k}-dil`, p, async () => {
    // celý postup od prázdného dílu: rovina → obdélník → kružnice → Dokončit a vysunout → 10 mm → OK
    await L.run(p, 'nový díl "Klik deska"');
    await L.tab(p, 'Tvorba');
    await L.ribbon(p, 'sketch');
    await L.menuItem(p, /Rovina XY/);
    await p.locator('[data-sketch-canvas]').waitFor();
    await p.waitForTimeout(600);
    const at = async (x, y) => { const c = await p.locator('[data-sketch-canvas]').boundingBox(); await L.pressAt(p, c.x + c.width * x, c.y + c.height * y); };
    await L.ribbon(p, 'rect');
    await at(0.25, 0.35); await at(0.75, 0.65);
    const r = (await sketch(p)).entities[0];
    ok(r?.type === 'rect' && r.w > 1 && r.h > 1, `${k}: obdélník do prázdné skici (${r?.w} × ${r?.h})`);
    await L.ribbon(p, 'circle');
    const view = await L.sketchView(p);
    const R = Math.round(Math.min(r.w, r.h) / 4);
    await L.sk(p, view, [r.cx, r.cy]); await L.sk(p, view, [r.cx + R, r.cy]);
    const c = (await sketch(p)).entities.find((e) => e.type === 'circle');
    ok(!!c, `${k}: kružnice uvnitř`);
    await L.press(p, p.getByRole('button', { name: /Dokončit skicu a vysunout|^Dokončit/ }).locator('visible=true').first());
    await L.idle(p);
    let f = await L.last(p);
    if (f.type !== 'extrude') { await L.tab(p, 'Tvorba'); await L.ribbon(p, 'extrude'); f = await L.last(p); }
    ok(f.type === 'extrude', `${k}: po dokončení skici se nabídne vysunutí`);
    await L.field(p, 'Vzdálenost', 10).catch(() => L.field(p, 'Délka', 10));
    await L.okBtn(p);
    const want = ((r.w * r.h - Math.PI * c.r * c.r) * 10) / 1000;
    const got = await L.volume(p);
    ok(Math.abs(got - want) / want < 0.005, `${k}: objem desky s dírou ${got} cm³ (výpočet ${want.toFixed(3)})`);
    ok(await L.noErrors(p), `${k}: strom bez chyby`);
  });

  await step(`${k}-dxf`, p, async () => {
    await openSketch(p, 'kružnice 20 v 0 0');
    const d = await L.download(p, () => L.ribbon(p, 'dxf'));
    ok(/\.dxf$/i.test(d.name) && /CIRCLE/.test(d.bytes.toString('latin1')), `${k}: Export skici DXF stáhl ${d.name}`);
    const n = (await sketch(p)).entities.length;
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), L.ribbon(p, 'imp')]);
    await fc.setFiles({ name: 'klik.dxf', mimeType: 'application/dxf', buffer: d.bytes });
    await p.waitForTimeout(1000);
    // „Vložit do sestavy“ v pruhu dokumentu není tlačítko tohoto okna
    const go = p.locator('button:not([data-to-asm])').filter({ hasText: /^\s*(Importovat|Vložit)/ }).first();
    if (await go.isVisible()) await L.press(p, go);
    await p.waitForTimeout(600);
    const s = await sketch(p);
    ok(s.entities.length === 2 * n && s.entities.filter((e) => is(e, circ(0, 0, 10))).length === 2, `${k}: Import DXF vloží stejné čáry (${n} → ${s.entities.length})`);
  });
  ok(p.errs.length === 0, `${k}: žádná chyba stránky ${p.errs[0] || ''}`);
  await p.context().close();
}

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const k of ['pc', 'tel']) await flow(b, k);
  await b.close();
})().catch((e) => { ok(false, 'pád zkoušky: ' + String(e).slice(0, 400)); process.exit(1); });
