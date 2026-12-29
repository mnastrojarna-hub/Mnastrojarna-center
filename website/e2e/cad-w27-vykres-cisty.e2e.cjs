// Vlna 27 (kolo 2): tři výkresy z modelu jen klikáním (PC 1500×950, telefon 390×844) a na žádném listu neleží nic přes nic.
//  hřídel – poloviční řez, ISO stínovaný, uložení Ø24 h6, drsnost Ra 0,8 · držák – pomocný pohled, detail oknem, tolerance, teoretická kóta,
//  základna a poloha · svařenec – svar a5, stav hrany, ISO, řez · pás výkresu má velikost pásu modelu · nápověda u výběru formátu zmizí
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-cisty.e2e.cjs <složka>
const { chromium, S, GL, ok, PHONE, openCad, run, texts, newDrawing, press, calc, click, clickText, views, shot, fill, close, failed } = require('./lib/vykres27.cjs');

const DILY = {
  hridel: ['nový díl "Hřídel"', 'skica XZ: čára 0 0 0 10 30 10 30 8.5 31.1 8.5 31.1 12 90 12 90 9 120 9 120 0 0 0', 'rotovat 360 osa X', 'materiál 1.7225'],
  drzak: ['nový díl "Držák"', 'skica XZ: čára 0 0 80 0 80 20 50 50 0 50 0 0', 'vysunout 40', 'díra 12 skrz v 20 -20', 'materiál 1.0570'],
  svarenec: ['nový díl "Deska S"', 'kvádr 100 60 10', 'materiál 1.0038', 'nový díl "Stojina"', 'kvádr 100 10 50', 'materiál 1.0038', 'nová sestava "Svařenec"', 'vložit "Deska S" ukotvit', 'vložit "Stojina" v 0 25 10'],
};
/** kroky: každý jen kliknutí nebo klepnutí; `t` = tap na telefonu */
const KROKY = {
  hridel: (p, t) => [
    ['poloviční řez', async () => { await press(p, '[data-dw="half"]', t); }],
    ['ISO stínovaný', async () => { await press(p, '[data-dw="iso"]', t); await press(p, '[data-dw-volba="iso-style"] [data-v="shaded"]', t); }],
    ['Ø24 h6', async () => { await clickText(p, /24$/, t); await press(p, '[data-dw-volba="tol-kind"] [data-v="fit"]', t); await press(p, '[data-dw-volba="fit"] [data-v="h6"], [data-dw-volba="tol-fit"] [data-v="h6"]', t); }],
    ['drsnost Ra 0,8', async () => { await press(p, '[data-ann-tool="roughness"]', t); await click(p, 'front', 0.5, 0, t); await press(p, '[data-dw-volba="rough-mat"] [data-v="remove"]', t); await press(p, '[data-dw-volba="rough-ra"] [data-v="Ra 0,8"]', t); }],
  ],
  drzak: (p, t) => [
    // druhý klik míří přímo na nárys: program pohled postaví na volné místo sám
    ['pomocný pohled', async () => { await press(p, '[data-view-tool="aux"]', t); await click(p, 'front', 0.8125, 0.3, t); await click(p, 'front', 1.05, 0.2, t); }],
    ['detail oknem', async () => { await press(p, '[data-view-tool="dwin"]', t); await click(p, 'top', 0.1, 0.2, t); await click(p, 'top', 0.45, 0.8, t); }],
    ['50 −0,05/−0,1', async () => { await clickText(p, /^50$/, t); await press(p, '[data-dw-volba="tol-kind"] [data-v="dev"]', t); await press(p, '[data-dw-volba="tol-form"] [data-v="mm"]', t); }],
    ['teoretická kóta', async () => { await clickText(p, /^40$/, t); await press(p, '[data-dw-volba="role"] [data-v="basic"]', t); }],
    ['základna A', async () => { await press(p, '[data-ann-tool="datum"]', t); await click(p, 'front', 0.3, 1, t); if (await p.locator('[data-ann-tool="datum"][aria-pressed="true"]').count()) await click(p, 'front', 0.3, 1.25, t); }],
    ['poloha díry', async () => { await press(p, '[data-ann-tool="gdt"]', t); await click(p, 'top', 0.303, 0.394, t); await click(p, 'top', 0.5, -0.4, t); await press(p, '[data-dw-volba="gdt-sym"] [data-v="pos"]', t); await press(p, '[data-dw-act="gdt-dia"]', t); await fill(p, '[data-dw-text="gdt-d1"]', 'A'); }],
  ],
  svarenec: (p, t) => [
    ['svar a5', async () => { await press(p, '[data-ann-tool="weld"]', t); await click(p, 'left', 0.58, 0.8, t); await click(p, 'left', 1.35, 0.5, t); await press(p, '[data-dw-volba="weld-kind"] [data-v="fillet"]', t); await fill(p, '[data-dw-num="weld-size"]', '5'); }],
    ['stav hrany', async () => { await press(p, '[data-ann-tool="edge"]', t); await click(p, 'front', 1, 0.85, t); await click(p, 'front', 1.12, 0.6, t); }],
    ['ISO zleva', async () => { await press(p, '[data-dw="iso"]', t); await press(p, '[data-dw-volba="iso-dir"] button >> nth=1', t); }],
    ['řez', async () => { await press(p, '[data-dw="section"]', t); }],
  ],
};
const JE = { hridel: /0,8/, drzak: /POHLED B/, svarenec: /A.A/ };
const prekryv = (p) => p.locator('[data-drawing-overlap]').first().getAttribute('title', { timeout: 500 }).catch(() => null);

async function list(b, name, opts, tap, dil) {
  const p = await openCad(b, opts);
  const big = await p.locator('[data-ribbon] [data-cmd] button svg').first().evaluate((e) => e.getBoundingClientRect().height);
  await run(p, DILY[dil].join('\n'));
  await newDrawing(p, tap);
  const nove = await prekryv(p);
  ok(!nove, `${name} ${dil}: nový výkres bez překryvu${nove ? ` (${nove})` : ''}`);
  if (dil === 'hridel') {
    const ic = await p.locator('[data-drawing-bar] [data-dw="section"] svg').evaluate((e) => e.getBoundingClientRect().height);
    ok(Math.abs(ic - big) < 1 && ic >= 44, `${name}: ikony pásu výkresu jsou velké jako u modelu (${ic} / ${big} px)`);
    ok(await p.locator('[data-drawing-bar] [data-ribbon-group]').count() === 4, `${name}: pás výkresu má skupiny`);
  }
  for (const [co, fn] of KROKY[dil](p, tap)) {
    try { await fn(); await calc(p); } catch (e) { ok(false, `${name} ${dil} ${co}: ${String(e).slice(0, 300)}`); await shot(p, `${name}-${dil}-${co.replace(/\W+/g, '_')}-chyba`); }
    await close(p, tap).catch(() => {});
    await calc(p);
    const h = await prekryv(p);
    ok(!h, `${name} ${dil}: ${co} bez překryvu${h ? ` (${h})` : ''}`);
    if (h) await shot(p, `${name}-${dil}-${co.replace(/\W+/g, '_')}`);
  }
  ok((await texts(p)).some((t) => JE[dil].test(t)), `${name} ${dil}: vložené prvky jsou na listu`);
  await shot(p, `${name}-${dil}-hotovo`);
  if (dil === 'drzak' && !tap) {
    // nápověda u výběru formátu po kliknutí a odjetí myší nezůstane viset
    const s = p.locator('[data-drawing-auto-format]');
    await s.scrollIntoViewIfNeeded();
    const r = await s.boundingBox();
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 5 });
    await p.waitForTimeout(900);
    ok(await p.locator('#cad-microtip').count() === 1, `${name}: najetí na výběr formátu ukáže nápovědu`);
    await s.focus();
    await p.keyboard.press('Escape');
    await p.mouse.move(r.x + 700, r.y + 300, { steps: 8 });
    await p.waitForTimeout(700);
    ok(!(await p.locator('#cad-microtip').count()), `${name}: po odjetí myší nápověda zmizí`);
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 5 });
    await s.selectOption('A4');
    await p.mouse.move(r.x + 700, r.y + 300, { steps: 8 });
    await p.waitForTimeout(900);
    ok(!(await p.locator('#cad-microtip').count()), `${name}: po výběru formátu nápověda nevisí`);
  }
  if (dil === 'drzak') {
    // pohled tažený přes jiný zůstane, kde ho uživatel nechal; Uspořádat ho postaví zpět
    const v0 = await views(p);
    await click(p, 'front', 0.6, 0.5, tap);
    for (let i = 0; i < 9; i++) await press(p, '[data-dw-move] [data-by="5 0"]', tap);
    await calc(p);
    const v1 = await views(p);
    const y = (l) => l.find((v) => v.key === 'front').px;
    ok(y(v1) > y(v0) + 30, `${name}: pohled posunutý uživatelem zůstal na místě (${y(v0).toFixed(0)} → ${y(v1).toFixed(0)})`);
    await close(p, tap);
    ok(!!(await prekryv(p)), `${name}: překryv po ručním posunu svítí`);
    await press(p, '[data-drawing-arrange]', tap);
    await calc(p);
    if (await prekryv(p)) { await press(p, '[data-dw="arrange"]', tap); await calc(p); }
    const h = await prekryv(p);
    ok(!h, `${name}: Uspořádat odstranilo překryvy${h ? ` (${h})` : ''}`);
    await shot(p, `${name}-${dil}-usporadano`);
  }
  ok(!p.errs.length, `${name} ${dil}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [n, o, t] of [['PC', {}, false], ['telefon', PHONE, true]]) for (const d of Object.keys(DILY)) {
    if ((process.env.ONLY && process.env.ONLY !== n) || (process.env.DIL && process.env.DIL !== d)) continue;
    try { await list(b, n, o, t, d); } catch (e) { ok(false, `${n} ${d}: ${String(e).slice(0, 600)}`); for (const c of b.contexts()) { for (const q of c.pages()) await q.screenshot({ path: `${S}${n}-${d}-chyba.png` }).catch(() => {}); await c.close(); } }
  }
  await b.close();
  console.log(failed() ? `NEPROŠLO ${failed()}` : 'VŠE OK');
})();
