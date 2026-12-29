// Vlna 26, stopa KLIK (AU26-13): plochy, plech a svařence SKUTEČNÝM KLIKÁNÍM na PC (1440×900) i na telefonu (390×844).
// Textem se založí jen výchozí skica nebo těleso; příkaz se vybere z pásu, plocha nebo hrana se klikne v modelu (telefon:
// formulář se tlačítkem „Klepat v modelu“ sbalí na proužek), čísla se zapíší do polí a potvrdí OK. Ověřuje se stav stromu
// a objem proti výpočtu; plochy se přitom zesílí na plech známé tloušťky, takže objem hlídá jejich velikost.
// Spuštění: E2E_BASE=http://127.0.0.1:3377 node e2e/cad-w26-klik-dily.e2e.cjs <složka>   (ONLY=tel-plech … jen část)
const L = require('./lib/klik.cjs');
const { S, ok, step, wants } = L.suite('cad-w26-klik-dily', process.argv[2]);

/** pořadí hrany, jejíž střed leží v bodě (souřadnice z měření, ne odhad z obrazovky) */
async function edgeAt(p, pt) {
  const n = Number((/hran (\d+)/.exec(await L.status(p)) || [])[1] || 0);
  let best = { i: -1, d: 1e9 };
  for (let i = 0; i < n; i++) {
    const e = await p.evaluate((l) => window.mcad.measure(l).then((r) => r.report && r.report.entity, () => null), 'E' + (i + 1));
    if (!e || !e.start) continue;
    const chord = e.start.map((x, k) => (x + e.end[k]) / 2);
    let mids = [chord]; // úsečka; celá kružnice má začátek = konec, hledá se podle něj
    if (e.type === 'CIRCLE' && e.arc < 359.9) {
      // střed oblouku: začátek otočený kolem osy o polovinu úhlu (smysl hrany měření neříká → oba, platí ten, který vede do konce)
      const u = e.axis.dir; const r = e.start.map((x, k) => x - e.center[k]);
      const c = [u[1] * r[2] - u[2] * r[1], u[2] * r[0] - u[0] * r[2], u[0] * r[1] - u[1] * r[0]];
      const rot = (a) => e.center.map((x, k) => x + r[k] * Math.cos(a) + c[k] * Math.sin(a));
      const arc = (e.arc * Math.PI) / 180;
      mids = [1, -1].filter((g) => Math.hypot(...rot(g * arc).map((x, k) => x - e.end[k])) < 0.01).map((g) => rot((g * arc) / 2));
    }
    for (const m of mids) { const d = Math.hypot(...m.map((x, k) => x - pt[k])); if (d < best.d) best = { i, d }; }
  }
  if (best.d > 0.5) throw new Error(`hrana se středem ${pt} v modelu není`);
  return best.i;
}
/** pořadí plochy, jejíž těžiště leží v bodě */
async function faceAt(p, pt) {
  const n = Number((/ploch (\d+)/.exec(await L.status(p)) || [])[1] || 0);
  for (let i = 0; i < n; i++) {
    const f = await p.evaluate((l) => window.mcad.measure(l).then((r) => r.report && r.report.entity, () => null), 'F' + (i + 1));
    if (f && f.center && Math.hypot(...f.center.map((x, k) => x - pt[k])) < 0.5) return i;
  }
  throw new Error(`plocha s těžištěm ${pt} v modelu není`);
}
const TOP = ['face', /normála \+Z/];
const edge = (...pt) => ['edge', pt];
const F = (label, v) => ({ label, v });
const B = (button) => ({ button });
const V = (want, tol = 0.01) => (v) => (Array.isArray(want) ? want : [want]).some((w) => Math.abs(v - w) <= tol + w * 0.002) || `objem ${v} cm³, čekáno ${want}`;
/** hotovou plochu zesílit na `t` a zkontrolovat objem (plocha sama objem nemá) */
const thick = (t, want, tol) => async (p) => { await L.ribbon(p, 'surf.thicken'); await L.field(p, 'Tloušťka', t); await L.okBtn(p); return V(want, tol)(await L.volume(p)); };

const PLANAR = 'skica XY: obdélník 40 30\nprvek surf.planar sketchId=$last';
const TUBE = 'skica XY: kružnice 20\nprvek surf.extrude sketchId=$last distance=30';
const LIDS = '\nskica XY: kružnice 20\nprvek surf.planar sketchId=$last\nskica XY odsazení 30: kružnice 20\nprvek surf.planar sketchId=$last';
const HALF = 'skica XY: oblouk -10 0 0 10 10 0; úsečka 10 0 -10 0\nprvek surf.extrude sketchId=$last distance=20';
const BOX = 'kvádr 40 30 20 v 0 0 0';
const PI = Math.PI;
// [příkaz, výchozí tvar, kroky formuláře, ověření]
const PLOCHY = [
  ['surf.extrude', 'skica XZ: úsečka 0 0 40 0', [F('Vzdálenost', '2*10')], thick(2, 1.6)],
  ['surf.revolve', 'skica XZ: úsečka 10 0 10 30', [], thick(2, [(PI * 44 * 30) / 1000, (PI * 36 * 30) / 1000])],
  ['surf.planar', 'skica XY: obdélník 40 30', [], thick('2,5', 3)],
  ['surf.sweep', 'skica XY: úsečka -5 0 5 0\nskica XZ: úsečka 0 0 0 40', [], thick(2, 0.8)],
  ['surf.loft', 'skica XY: úsečka 0 0 20 0\nskica XY odsazení 30: úsečka 0 0 20 0', [], thick(2, 1.2)],
  ['surf.helixSweep', '', [], V(0.79, 0.02)],
  ['surf.offset', PLANAR, [F('Odsazení', 5)], async (p) => { const s = await L.status(p); return (/ploch 2 /.test(s) && /Z 0…5\)/.test(s)) || 'má být původní a odsazená plocha 5 mm od sebe: ' + s.split('\n')[1]; }],
  ['surf.extend', PLANAR, [TOP, F('Délka prodloužení', 10)], thick(2, ((60 * 50 - (4 - PI) * 100) * 2) / 1000)],
  ['surf.extendEdge', PLANAR, [edge(20, 0, 0), F('Délka prodloužení', 10)], thick(2, 3)],
  ['surf.replaceFace', BOX, [TOP, F('Posun', 5)], V(30)],
  ['surf.cv', PLANAR, [TOP]],
  ['surf.trimPlane', PLANAR, [B('YZ')], thick(2, 1.2)],
  ['surf.trimSketch', PLANAR + '\nskica XY: kružnice 10', [], thick(2, (PI * 25 * 2) / 1000)],
  ['surf.split', BOX, [F('Poloha roviny', 5)], V(24)],
  ['surf.sew', TUBE + LIDS, []],
  ['surf.close', TUBE + LIDS, [], V((PI * 100 * 30) / 1000)],
  ['surf.thicken', PLANAR, [F('Tloušťka', 4)], V(4.8)],
  ['surf.helix', '', [F('Stoupání', 3)]],
  ['surf.section', BOX, [F('Odsazení', 10)]],
  ['surf.project', BOX + '\nskica XY odsazení 40: kružnice 10 v 20 15', [TOP]],
  ['surf.fill', TUBE, [edge(10, 0, 30), B(/^G0/)]],
  ['surf.patch', HALF, [edge(0, 0, 20), edge(0, 10, 20)]],
  ['surf.blend', 'skica XZ: úsečka 0 0 40 0\nprvek surf.extrude sketchId=$last distance=20\nskica XZ: úsečka 0 20 40 20\nprvek surf.extrude sketchId=$last distance=20', [edge(20, 0, 0), edge(20, 0, 20)]],
];
const SHEET = 'skica XY: obdélník 200 120\nprvek sheet.base sketchId=$last t=2 r=1';
const PLECH = [
  ['sheet.base', 'skica XY: obdélník 100 60', [F('Tloušťka plechu', '1,5')], V(9)],
  ['sheet.flange', SHEET, [edge(100, 0, 2)], (v) => v > 48.5 || `objem ${v}`],
  ['sheet.hem', SHEET, [edge(100, 0, 2)], (v) => v > 48.2 || `objem ${v}`],
  ['sheet.bend', SHEET + '\nskica XY odsazení 2: úsečka 0 -60 0 60', [], (v) => Math.abs(v - 48) < 0.5 || `objem ${v}`],
  ['sheet.cut', SHEET + '\nskica XY: kružnice 10', [], V(48 - (PI * 25 * 2) / 1000)],
  ['sheet.relief', SHEET, []],
  ['sheet.rib', SHEET + '\nskica XY odsazení 2: úsečka -40 0 40 0', [], (v) => v > 48 || `objem ${v}`],
  ['sheet.louvre', SHEET, [TOP], (v) => v > 48 && v < 49 || `objem ${v}`],
  ['sheet.dimple', SHEET, [TOP], (v) => v > 47.9 && v < 49 || `objem ${v}`],
  ['sheet.lance', SHEET, [TOP], (v) => v > 47.5 && v < 49 || `objem ${v}`],
  ['sheet.bridge', SHEET, [TOP], (v) => v > 47.5 && v < 49 || `objem ${v}`],
  ['sheet.collar', SHEET, [TOP], (v) => v > 47 && v < 49 || `objem ${v}`],
  ['sheet.cardguide', SHEET, [TOP], (v) => v > 47 && v < 49 || `objem ${v}`],
  ['sheet.bead', SHEET + '\nskica XY odsazení 2: úsečka -40 0 40 0', [], (v) => v > 47.9 || `objem ${v}`],
  ['sheet.crossbreak', SHEET, [F('Úhel zlomu', 1)]],
];
const TJOINT = 'kvádr 200 100 12 v -100 0 0\nkvádr 10 100 80 v -5 0 12 nové';
const LAP = 'kvádr 100 60 6 v 0 0 0\nkvádr 100 60 6 v 0 0 6 nové';
const TUBEBAR = 'skica XY: úsečka 0 0 500 0\nprvek weld.member sketchId=$last';
const SVARENCE = [
  ['weld.member', 'skica XY: úsečka 0 0 500 0', [F('Tloušťka stěny t', 4)], (v) => v > 260 && v < 300 || `objem ${v}`],
  ['weld.frame', '', [], (v) => v > 0 || `objem ${v}`],
  ['weld.plate', '', [F('Šířka', 100), F('Výška', '2*40'), F('Tloušťka', 10)], V(80)],
  ['weld.trim', TUBEBAR, [B('YZ'), F('Odsazení', 300)], (v) => v > 60 && v < 200 || `objem ${v}`],
  ['weld.endCap', TUBEBAR, [['face', /normála \+X/]], (v) => v > 210.5 || `objem ${v}`],
  ['weld.gusset', 'kvádr 200 100 12 v -100 0 0\nkvádr 10 100 80 v -5 0 12', [['face', [5, 50, 52]], ['face', [52.5, 50, 12]]], (v) => v > 321 || `objem ${v}`],
  ['weld.bead', TJOINT, [edge(5, 50, 12), F('Účinná tloušťka a', 5)], V([322.5, 325])],
  ['weld.groove', TJOINT, [B(/Hrana spáry/), edge(5, 50, 12)], V(320.73)], // bez 0,73 cm³ svaru uvnitř plechu (dřív počítáno dvakrát)
  ['weld.plug', LAP, [TOP]],
  ['weld.spot', LAP, [TOP, F('Rozteč e', '80/5')]],
  ['weld.symbol', TJOINT, []],
];

/** Válec Ø d × h kliknutím z karty Tvorba, podstava ve výšce z, přidat k tělesu */
async function cylinderAt(p, d, h, z) {
  await L.tab(p, 'Tvorba'); await L.ribbon(p, 'cylinder'); await L.peek(p, false);
  await L.field(p, 'Průměr', d); await L.field(p, 'Výška', h);
  const det = p.locator('details[data-exact-xyz]', { has: p.locator('p[data-vec-label]:text-is("Poloha podstavy")') }).first();
  if ((await det.getAttribute('open')) === null) { const s = det.locator('summary'); await s.scrollIntoViewIfNeeded(); await L.press(p, s); }
  const zi = det.getByRole('textbox', { name: 'Z', exact: true }).first();
  await zi.scrollIntoViewIfNeeded(); await zi.fill(String(z)); await zi.press('Enter');
  await L.button(p, 'Přidat'); await L.okBtn(p);
}

async function flow(b, k) {
  const parts = [['plochy', 'Plochy', PLOCHY], ['plech', 'Plech', PLECH], ['svarence', 'Svařence', SVARENCE]];
  for (const [part, tabName, rows] of parts) {
    if (![...rows.map(([id]) => id), 'vystupy'].some((id) => wants(`${k}-${part}-${id}`)) && !(part === 'plech' && (wants(`${k}-snek`) || ['hridel', 'drazkovani', 'koule'].some((x) => wants(`${k}-${x}`))))) continue;
    const p = await L.openCad(b, k); // nová karta na každou část, ať se paměť jádra nesčítá
    for (const [id, prep, acts, check] of rows)
      await step(`${k}-${part}-${id}`, p, async () => {
        const log = await L.run(p, `nový díl "Klik"${prep ? '\n' + prep : ''}`);
        if (!(await L.noErrors(p))) throw new Error('výchozí tvar: ' + (log.split('\n').find((l) => /^✗/.test(l)) || ''));
        const n0 = (await L.feats(p)).length;
        await L.tab(p, tabName);
        await L.ribbon(p, id);
        await L.pickSketches(p);
        for (const a of acts) {
          if (Array.isArray(a)) await L.pick(p, a[0], Array.isArray(a[1]) ? await (a[0] === 'edge' ? edgeAt : faceAt)(p, a[1]) : a[1]);
          else if (a.button) { await L.peek(p, false); await L.button(p, a.button); }
          else { await L.peek(p, false); await L.field(p, a.label, a.v); }
        }
        await L.okBtn(p);
        const f = (await L.feats(p))[n0];
        let good = !!f && f.ext === id && (await L.noErrors(p));
        let why = good ? '' : (await L.status(p)).split('\n').filter((l) => /✗|⚠/.test(l)).slice(0, 2).join(' / ').slice(0, 300) || `prvek ${f && (f.ext || f.type)}`;
        const warn = (await L.status(p)).split('\n').find((l) => /⚠/.test(l) && l.includes(f && f.id));
        if (good && warn) { good = false; why = warn; }
        if (good && check) { const r = await (check.constructor.name === 'AsyncFunction' ? check(p) : check(await L.volume(p))); if (r !== true) { good = false; why = String(r); } if (good && !(await L.noErrors(p))) { good = false; why = 'chyba po zesílení'; } }
        if (!ok(good, `${k}: ${tabName} › ${id} klikáním${good ? ` (objem ${await L.volume(p)} cm³)` : ': ' + why}`)) await p.screenshot({ path: `${S}${k}-${id}.png` });
      });
    await step(`${k}-${part}-vystupy`, p, async () => {
      if (part === 'plech') {
        await L.run(p, `nový díl "Klik"\n${SHEET}`);
        await L.tab(p, tabName);
        const dxf = await L.download(p, () => L.ribbon(p, 'sheet.dxf'));
        ok(/\.dxf$/i.test(dxf.name) && /LINE/.test(dxf.bytes.toString('latin1')), `${k}: Rozvin → DXF (${dxf.name}, ${dxf.bytes.length} B)`);
        const svg = await L.download(p, () => L.ribbon(p, 'sheet.svg'));
        ok(/<svg/.test(svg.bytes.toString('utf8')), `${k}: Rozvin → SVG (${svg.name})`);
        // vlna 27: díra kliknutá do základny a do šikmé příruby musí být v DXF, slepá díra výstup zastaví (dřív ji rozvin vynechal)
        await L.run(p, `nový díl "Klik"\n${SHEET}`);
        await L.tab(p, tabName); await L.ribbon(p, 'sheet.flange');
        await L.pick(p, 'edge', await edgeAt(p, [100, 0, 2])); await L.peek(p, false); await L.field(p, 'Úhel ohybu', 45); await L.field(p, 'Délka příruby', 60); await L.okBtn(p);
        const s45 = Math.SQRT1_2;
        // vnitřní líc příruby: oblouk R1 končí v [100 + s; 3 − s], těžiště líce je o 30 mm dál po sklonu
        const inner = [100 + s45 + 30 * s45, 0, 3 - s45 + 30 * s45];
        for (const [at, d] of [[[0, 0, 2], 8], [inner, 12]]) {
          await L.tab(p, 'Tvorba'); await L.ribbon(p, 'hole');
          // příruba 45° je v izometrii na telefonu přesně na hraně – člověk si díl natočí shora kostkou
          if (at === inner && k === 'tel') { await L.peek(p, true); await L.cubeTop(p); }
          await L.pick(p, 'face', await faceAt(p, at)); await L.peek(p, false);
          await L.field(p, 'Průměr', d); await L.okBtn(p);
        }
        await L.tab(p, tabName);
        const holes = await L.download(p, () => L.ribbon(p, 'sheet.dxf'));
        const radii = [...holes.bytes.toString('latin1').matchAll(/\nARC\n[\s\S]*?\n40\n([\d.]+)/g)].map((m) => +m[1]).sort((x, y) => x - y);
        ok((await L.noErrors(p)) && radii.join() === '4,4,6,6', `${k}: díry kliknuté do základny a do příruby 45° jsou v DXF (poloměry ${radii.join(', ') || 'žádné'})`);
        await L.run(p, 'díra 5 hloubka 1 v -50 0 2'); await L.tab(p, tabName);
        const got = p.waitForEvent('download', { timeout: 15000 }).catch(() => null);
        await L.ribbon(p, 'sheet.dxf');
        ok(!(await got) && /Rozvin zastaven/.test(await p.evaluate(() => document.body.innerText)), `${k}: slepá díra Rozvin → DXF zastaví s vysvětlením, soubor nevznikne`); await p.keyboard.press('Escape');
        await L.run(p, `nový díl "Klik"\n${SHEET}\ndíra 8 skrz v 0 0`); await L.tab(p, tabName);
        await L.ribbon(p, 'sheet.unfold'); await L.idle(p);
        const okb = p.getByRole('button', { name: 'OK', exact: true }).first(); if (await okb.isVisible()) await L.okBtn(p);
        ok((await L.feats(p)).some((f) => f.ext === 'sheet.unfold') && (await L.noErrors(p)), `${k}: Rozvinout klikáním`);
        // W27-P1-1: díra v pruhu ohybu zůstane v modelu (dřív ji ohyb zaplnil), slepou díru v pruhu ohyb odmítne
        const line = 'skica XY odsazení 2: úsečka 0 -60 0 60';
        const bendVol = async (hole) => { await L.run(p, `nový díl "Klik"\n${SHEET}${hole}\n${line}`); const v0 = await L.volume(p); await L.tab(p, tabName); await L.ribbon(p, 'sheet.bend'); await L.okBtn(p); return [v0, await L.volume(p)]; };
        const [h0, h1] = await bendVol('\ndíra 16 skrz v -1.5 15');
        ok((await L.noErrors(p)) && Math.abs(h0 - 47.6) < 0.02 && Math.abs(h1 - 47.64) < 0.02, `${k}: Ohyb podle čáry díru v ohybu nezaplní (${h0} → ${h1} cm³, čekáno 47,64; dřív 47,73)`);
        await L.tab(p, tabName);
        const bent = await L.download(p, () => L.ribbon(p, 'sheet.dxf'));
        ok(/\nARC\n[\s\S]*?\n40\n8\n/.test(bent.bytes.toString('latin1')), `${k}: táž díra Ø16 je i v rozvinu DXF`);
        await bendVol('\ndíra 5 hloubka 1 v -1.5 15 2');
        ok(/Ohyb zastaven/.test(await L.status(p)) || /Ohyb zastaven/.test(await p.evaluate(() => document.body.innerText)), `${k}: slepou díru v ohybu Ohyb podle čáry odmítne s vysvětlením`);
        await L.escAll(p);
        // W27-P1-2: úleva ohybu zvolená ve formuláři je v DXF rozvinu jako zářez (4 × 5 mm na obou koncích hrany x = 100)
        for (const [label, arcs] of [['Obdélník', 0], ['Oválná', 2]]) {
          await L.run(p, `nový díl "Klik"\n${SHEET}`);
          await L.tab(p, tabName); await L.ribbon(p, 'sheet.flange');
          await L.pick(p, 'edge', await edgeAt(p, [100, 0, 2])); await L.peek(p, false);
          await L.button(p, label); await L.field(p, 'Šířka úlevy', 4); await L.field(p, 'Hloubka úlevy', 5); await L.okBtn(p);
          await L.tab(p, tabName);
          const cut = (await L.download(p, () => L.ribbon(p, 'sheet.dxf'))).bytes.toString('latin1');
          const xy = [...cut.matchAll(/\nLINE\n8\nOBRYS\n10\n(\S+)\n20\n(\S+)\n30\n0\n11\n(\S+)\n21\n(\S+)/g)].flatMap((m) => [`${m[1]};${m[2]}`, `${m[3]};${m[4]}`]);
          ok((await L.noErrors(p)) && xy.includes('95;56') && xy.includes('95;-56') && cut.split('\nARC\n').length - 1 === arcs, `${k}: Úleva ohybu ${label} je v rozvinu DXF jako zářez na obou koncích`);
        }
      }
      if (part === 'svarence') {
        // W27-P2-6: svar kolem žebra opřeného o stěnu – hrana u stěny se vynechá a hlásí, svar jde jen po volném obvodu
        await L.run(p, 'nový díl "Klik"\nkvádr 200 200 10 v -100 -100 0\nkvádr 12 200 100 v -100 -100 10\nkvádr 60 12 60 v -88 -6 10 nové');
        await L.tab(p, tabName); await L.ribbon(p, 'weld.bead');
        await L.pick(p, 'edge', await edgeAt(p, [-58, -6, 10])); await L.peek(p, false);
        await L.press(p, p.getByRole('checkbox', { name: 'Kolem', exact: true }).first()); await L.okBtn(p);
        const wst = await L.status(p);
        ok((await L.noErrors(p)) && /délka 132/.test(wst) && /svar kolem vynechán na 1 z 4 hran/.test(wst), `${k}: Svar kolem žebra u stěny: ${(/délka \d+[^·]*/.exec(wst) || ['?'])[0].trim()}, vynechaná hrana se hlásí`);
        await L.run(p, `nový díl "Klik"\n${TUBEBAR}`);
        await L.tab(p, tabName);
        await L.ribbon(p, 'weld.cutList'); await p.waitForTimeout(800);
        ok(/500/.test(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"], [data-float-panel], table')].map((e) => e.innerText).join(' ') || document.body.innerText)), `${k}: Kusovník řezů ukáže délku 500`);
      }
    });
    // W27-P1-3: válec Ø20 zasahující 5 mm do závitu šneku (dřív objem 20,34 cm³ a STEP se vydal)
    if (part === 'plech') await step(`${k}-snek`, p, async () => {
      await L.run(p, 'nový díl "Klik"\nkolo šnek m 2 q 10 l 30');
      await cylinderAt(p, 20, 40, 25);
      ok((await L.noErrors(p)) && Math.abs((await L.volume(p)) - 20.786) < 0.006, `${k}: šnek + válec klikáním ${await L.volume(p)} cm³ (správně 20,786; dřív 20,341)`);
    });
    // W27-P2-4: kolo přidané na hřídel Ø = patní průměr a pak drážka (dřív neplatné těleso a větší objem)
    if (part === 'plech') await step(`${k}-hridel`, p, async () => {
      await L.run(p, 'nový díl "Klik"\nkolo čelní m 2 z 20 b 20');
      const v0 = await L.volume(p);
      await L.run(p, 'nový díl "Klik"\nválec 35 60 v 0 0 -20\nkolo čelní m 2 z 20 b 20 přidat\nskica XZ: obdélník 3 120 v 17 10');
      const v1 = await L.volume(p);
      await L.tab(p, 'Tvorba'); await L.ribbon(p, 'extrude'); await L.pickSketches(p);
      await L.field(p, 'Vzdálenost', 3); await L.button(p, 'Odebrat'); await L.okBtn(p);
      const v2 = await L.volume(p); const st = await L.status(p);
      ok((await L.noErrors(p)) && /Geometrie: platná/.test(st) && Math.abs(v1 - v0 - (PI * 17.5 ** 2 * 40) / 1000) < 0.01 && v2 < v1 - 0.2, `${k}: kolo na hřídeli Ø patní + drážka klikáním: ${v1} → ${v2} cm³, geometrie platná`);
    });
    // W27-P2-1: drážkování DIN 5480 z průvodce ozubením (dřív druh v nabídce nebyl)
    if (part === 'plech') await step(`${k}-drazkovani`, p, async () => {
      await L.run(p, 'nový díl "Klik"');
      await L.tab(p, 'Tvorba'); await L.ribbon(p, 'gear.wizard');
      await p.locator('[data-gear-wizard] [data-gear-kind="spline"]').click();
      const des = await p.locator('[data-gear-wizard] [data-gear-calc="des"]').innerText();
      await p.locator('[data-gear-create] button').first().click(); await L.idle(p);
      const f = (await L.feats(p)).filter((x) => x.ext === 'gear.spline');
      ok((await L.noErrors(p)) && f.length === 1 && /DIN 5480/.test(des + f[0].name) && (await L.volume(p)) > 0, `${k}: Průvodce ozubením → Drážkování: ${f[0] && f[0].name}, ${await L.volume(p)} cm³`);
    });
    // W27-P2-2: koule se dvěma kroužky – STEP z nabídky projde kontrolou zpětným načtením (dřív se zadržel)
    if (part === 'plech') await step(`${k}-koule`, p, async () => {
      await L.run(p, 'nový díl "Klik"\nkoule 15\ntrubka 20 14 4 v 0 0 1 osa X\ntrubka 20 14 4 v -5 0 0 osa X');
      const d = await L.download(p, async () => { await L.tab(p, 'Soubor'); await p.getByRole('button', { name: /STEP AP214 \(\.step\)/ }).first().click(); });
      ok((await L.noErrors(p)) && /SPHERICAL_SURFACE/.test(d.bytes.toString('latin1')), `${k}: koule se dvěma kroužky → STEP (${d.name})`);
    });
    ok(p.errs.length === 0, `${k}-${part}: žádná chyba stránky ${p.errs[0] || ''}`);
    await p.context().close();
  }
}

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const k of ['pc', 'tel']) await flow(b, k);
  await b.close();
})().catch((e) => { ok(false, 'pád zkoušky: ' + String(e).slice(0, 400)); process.exit(1); });
