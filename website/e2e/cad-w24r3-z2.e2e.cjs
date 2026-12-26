// Vlna 24, kolo 3, stopa z2 – výběr kliknutím ve 3D (skutečné kliky myší na místa z háčku mncadTest.screenOf):
//  QA3-U114 pokročilá vazba Dráha: vrchol a hrana komponenty kliknutím v modelu (dřív jen ze seznamu)
//  QA3-U147 pružina v sestavě: Sedlo A / B kliknutím na rovinnou plochu → příkaz s F-číslem, uložené dosedací plochy
//  QA3-U133 lineární motor: 1. bod dílu, 2. cíl (plocha) → konec motoru podél osy pohybu
//  QA3-U143 stopa bodu: Vybrat bod v modelu → komponenta a bod v jejích souřadnicích
//  QA3-U11  pružina v dílu: poloha klikem na kružnici čela, osa klikem na válcovou plochu
//  QA3-U37  plechový důlek od referenčního bodu (klik na vrchol) s odsazením
//  QA3-U44  porovnání s referencí: zarovnání 3 páry bodů model → průhledná reference
// Spuštění: E2E_BASE=http://localhost:3753 node e2e/cad-w24r3-z2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const num = (s) => Number(String(s).replace(',', '.'));
const ptOf = (t) => { const m = /\[([-\d.,]+); ([-\d.,]+); ([-\d.,]+)\]/.exec(t || ''); return m ? [num(m[1]), num(m[2]), num(m[3])] : null; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(20000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText(/Pokračovat v práci/);
  if (await c0.isVisible({ timeout: 6000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(400); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const screenOf = (comp, kind, i) => p.evaluate(([c, k, i]) => window.mncadTest.screenOf(c, k, i), [comp, kind, i]);
  /** klik myší na první viditelnou entitu (volitelně podle podmínky na bod) */
  const clickEnt = async (comp, kind, max = 40, pred = () => true) => {
    for (let i = 0; i < max; i++) {
      const h = await screenOf(comp, kind, i);
      if (h && pred(h, i)) { await p.mouse.click(h.x, h.y); await p.waitForTimeout(900); return { i, ...h }; }
    }
    return null;
  };
  const tree = p.locator('aside').first();
  const selectComp = async (name) => {
    for (let i = 0; i < 3; i++) {
      if ((await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name) return;
      await tree.getByText(name, { exact: true }).first().click(); await p.waitForTimeout(900);
    }
  };
  const flash = () => p.locator('body').innerText();

  // ═════ sestava: Deska A (ukotvená), Blok B na vazbě ZDVIH, pružina P ═════
  let log = await run(['nový díl "Deska A"', 'kvádr 60 40 10', 'nový díl "Blok B"', 'kvádr 10 10 10', 'nový díl "Pruzina"', 'pružina tlačná d 2 De 12 n 6 L0 18'].join('\n'));
  log += await run(['nová sestava "Sestava Z2"', 'vložit "Deska A" ukotvit', 'vložit "Blok B" v 20 10 30', 'vložit "Pruzina" v 45 20 10', 'sestava vazba vzdálenost "Blok B" spodní "Deska A" horní hodnota 20 název "ZDVIH"'].join('\n'));
  ok(!/^✗/m.test(log), 'sestava: Deska A, Blok B na ZDVIH 20, pružina');
  await idle(); await p.waitForTimeout(2500);
  const faces = await run('sestava plochy "Deska A"');
  const topRow = faces.split('\n').find((l) => /normála \+Z/.test(l) && /rovinná/.test(l));
  const topIdx = topRow ? Number(/F(\d+)/.exec(topRow)[1]) - 1 : -1;
  const topZ = topRow ? ptOf(topRow.replace(/.*střed /, 'střed '))?.[2] ?? num(/střed \[?[-\d.,]+; [-\d.,]+; ([-\d.,]+)/.exec(topRow)?.[1]) : NaN;
  ok(topIdx >= 0 && Number.isFinite(topZ), `horní plocha Desky A: F${topIdx + 1}, z = ${topZ}`);

  // ── QA3-U114: Dráha – vrchol Bloku B a hrana Desky A kliknutím ──
  await selectComp('Blok B');
  const kin = async (mode, group) => { const btn = p.locator(`[data-mate-mode="${mode}"]`).first(); if (!(await btn.isVisible().catch(() => false))) await p.locator(`[data-mate-group="${group}"] > button`).first().click(); await btn.click(); await p.waitForTimeout(600); };
  await kin('path', 'advanced');
  ok((await p.locator('[data-kin-click-hint]').count()) >= 1 && /kliknutím v modelu/.test(await p.locator('[data-kin-click-hint]').first().innerText()), 'U114: průvodce říká, že hrany a vrcholy jdou vybrat kliknutím');
  const v = await clickEnt('Blok B', 'vertex', 8);
  ok(!!v && (await p.locator('[data-kin-chosen="a"]').count()) === 1, `U114: klik na vrchol Bloku B vyplní 1. krok (V${v ? v.i + 1 : '?'})`);
  const e = await clickEnt('Deska A', 'edge', 12);
  ok(!!e && (await p.locator('[data-kin-chosen="b"]').count()) === 1, `U114: klik na hranu Desky A vyplní 2. krok (E${e ? e.i + 1 : '?'})`);
  await p.screenshot({ path: S + 'u114-draha.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  if (await p.locator('[data-mate-picker]').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }

  // ── QA3-U147: pružina – sedla kliknutím ──
  await selectComp('Pruzina');
  const spr = p.locator('[data-asm-spring]').first();
  await spr.waitFor({ timeout: 20000 });
  if (!(await spr.evaluate((el) => el.open))) await spr.locator('summary').click();
  await p.locator('[data-asm-pick="spring-seat-a"]').click(); await p.waitForTimeout(300);
  ok((await p.locator('[data-asm-pick="spring-seat-a"][data-asm-pick-active]').count()) === 1, 'U147: Sedlo A kliknutím – výběr běží (tlačítko aktivní)');
  { const h = await screenOf('Deska A', 'face', topIdx); if (h) { await p.mouse.click(h.x, h.y); await p.waitForTimeout(900); } }
  const seatA = await p.locator('[data-asm-spring-seat="a"]').innerText();
  ok(/^F\d+/.test(seatA), `U147: sedlo A vybráno kliknutím – ${seatA}`);
  await p.locator('[data-asm-pick="spring-seat-b"]').click(); await p.waitForTimeout(300);
  const blokFaces = await run('sestava plochy "Blok B"');
  const bTop = blokFaces.split('\n').find((l) => /normála \+Z/.test(l) && /rovinná/.test(l));
  const bTopIdx = bTop ? Number(/F(\d+)/.exec(bTop)[1]) - 1 : 0;
  // sedlo musí být kolmé na osu pružiny (Z) – spodní plocha Bloku je zakrytá, klik na horní (+Z)
  const hb = await screenOf('Blok B', 'face', bTopIdx);
  if (hb) { await p.mouse.click(hb.x, hb.y); await p.waitForTimeout(900); }
  const fb = hb;
  const seatB = await p.locator('[data-asm-spring-seat="b"]').innerText();
  ok(!!fb && /^F\d+/.test(seatB), `U147: sedlo B vybráno kliknutím – ${seatB} (horní plocha F${bTopIdx + 1})`);
  ok((await p.locator('[data-asm-spring-comp="a"]').inputValue()) === (await getDoc()).components.find((x) => x.name === 'Deska A').id, 'U147: komponenta A se nastavila podle kliknuté plochy');
  await p.locator('[data-asm-spring-apply]').click(); await idle(); await p.waitForTimeout(1200);
  const springLog = await run('sestava pružiny');
  console.log('   ' + springLog.split('\n').slice(0, 4).join(' | '));
  let d = await getDoc();
  const pc = d.components.find((x) => x.name === 'Pruzina');
  const fA = Number(/^F(\d+)/.exec(seatA)[1]) - 1;
  const fB = Number(/^F(\d+)/.exec(seatB)[1]) - 1;
  ok(pc && pc.spring && pc.spring.a.face === fA && pc.spring.b.face === fB, `U147: uložená sedla = kliknuté plochy (A F${pc?.spring?.a?.face + 1}, B F${pc?.spring?.b?.face + 1})`);
  await p.screenshot({ path: S + 'u147-sedla.png' });

  // ── QA3-U133 / U143: pohybová studie ──
  await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
  await p.locator('button', { hasText: /^Pohybová studie$/ }).first().click().catch(() => {});
  const mp = p.locator('[data-motion-panel]');
  await mp.waitFor({ timeout: 30000 });
  await mp.locator('[data-motor-new]').click(); await p.waitForTimeout(500);
  await mp.locator('[data-motor-kind="linear"]').click(); await p.waitForTimeout(500);
  const mateOpt = await mp.locator('[data-motor-mate] option').allTextContents();
  const zi = mateOpt.findIndex((o) => /ZDVIH/.test(o));
  if (zi >= 0) await mp.locator('[data-motor-mate]').selectOption({ index: zi });
  await mp.locator('[data-motor-target]').waitFor({ timeout: 60000 }).catch(() => {});
  ok((await mp.locator('[data-motor-target]').count()) === 1, 'U133: lineární motor má „Konec kliknutím na geometrii“');
  await mp.locator('[data-asm-pick="motor-from"]').click(); await p.waitForTimeout(300);
  await clickEnt('Blok B', 'vertex', 8);
  const fromTxt = await mp.locator('[data-motor-target-from]').innerText();
  const from = ptOf(fromTxt);
  ok(!!from, `U133: bod řízeného dílu vybrán – ${fromTxt}`);
  await mp.locator('[data-asm-pick="motor-to"]').click(); await p.waitForTimeout(300);
  const ht = await screenOf('Deska A', 'face', topIdx);
  if (ht) { await p.mouse.click(ht.x, ht.y); await p.waitForTimeout(1000); }
  const toVal = num(await mp.locator('[data-motor-field="to"] input').first().inputValue());
  const want = from ? 20 + (topZ - from[2]) : NaN;
  ok(Math.abs(toVal - want) < 1e-3, `U133: konec motoru = ${toVal} (čekáno 20 + (${topZ} − ${from?.[2]}) = ${want})`);
  ok((await mp.locator('[data-motor-target-result]').count()) === 1, 'U133: výsledek výběru zobrazen');
  await p.screenshot({ path: S + 'u133-motor.png' });
  await mp.locator('[data-motor-cancel]').click().catch(() => {});

  if (!(await mp.locator('[data-motion-trace]').isChecked())) await mp.locator('[data-motion-trace]').check();
  await p.waitForTimeout(400);
  await mp.locator('[data-asm-pick="trace-point"]').click(); await p.waitForTimeout(300);
  const tv = await clickEnt('Blok B', 'vertex', 8);
  d = await getDoc();
  const blok = d.components.find((x) => x.name === 'Blok B');
  const tr = d.motion?.trace;
  const local = tr?.point;
  const world = tv ? tv.p : null;
  const back = local && blok ? local.map((v, k) => v + blok.placement.position[k]) : null;
  ok(!!tr && tr.compId === blok.id && back && world && back.every((v, k) => Math.abs(v - world[k]) < 1e-3), `U143: stopa = Blok B, bod v jeho souřadnicích ${JSON.stringify(local)} (svět ${JSON.stringify(world)})`);
  await p.screenshot({ path: S + 'u143-stopa.png' });

  // ═════ QA3-U11: pružina v dílu – poloha a osa kliknutím ═════
  log = await run('nový díl "Valec"\nválec 20 30\npružina tlačná d 2 De 12 n 6 L0 20 přidat');
  await idle(); await p.waitForTimeout(1500);
  d = await getDoc();
  const sf = d.features.find((f) => f.type === 'ext' && String(f.ext).startsWith('spring.'));
  ok(!!sf, 'U11: díl s válcem a pružinou');
  await p.locator(`[data-feature-row="${sf.id}"]`).first().click(); await p.waitForTimeout(1200);
  await p.locator('[data-spring-place-ref] button').first().click(); await p.waitForTimeout(300);
  // kružnice horního čela válce: hrana s bodem z = 30
  const ce = await clickEnt(null, 'edge', 12, (h) => Math.abs(h.p[2] - 30) < 1e-3);
  await p.waitForTimeout(600);
  await p.locator('[data-spring-axis-ref] button').first().click(); await p.waitForTimeout(300);
  // plášť válce: plocha s bodem uvnitř výšky
  const cf = await clickEnt(null, 'face', 6, (h) => h.p[2] > 1 && h.p[2] < 29);
  await p.waitForTimeout(600);
  await p.screenshot({ path: S + 'u11-pruzina.png' });
  await p.getByRole('button', { name: 'OK', exact: true }).first().click().catch(async () => p.keyboard.press('Enter'));
  await idle();
  d = await getDoc();
  const sf2 = d.features.find((f) => f.id === sf.id);
  ok(!!ce && sf2.data.atRef && sf2.data.atRef.kind === 'edge', `U11: poloha odkazem na hranu čela (${JSON.stringify(sf2.data.atRef)})`);
  ok(!!cf && sf2.data.axis && sf2.data.axis.kind === 'edge' && sf2.data.axis.ref && sf2.data.axis.ref.kind === 'face', `U11: osa odkazem na válcovou plochu (${JSON.stringify(sf2.data.axis)})`);
  const st = String(await p.evaluate(() => window.mncad.status()));
  ok(!/✗/.test(st.split('\n').filter((l) => /Pružina|spring/i.test(l)).join('\n')), 'U11: pružina s polohou a osou z geometrie se postaví bez chyby');

  // ═════ QA3-U37: plechový důlek od referenčního bodu s odsazením ═════
  log = await run('nový díl "Plech Z2"\nskica XY: obdélník 200 120\nprvek sheet.base sketchId=$last t=2 r=1\nprvek sheet.dimple points=0;30 diameter=10 height=2');
  await idle(); await p.waitForTimeout(1500);
  d = await getDoc();
  const dim = d.features.find((f) => f.ext === 'sheet.dimple');
  ok(!!dim && !/^✗/m.test(log), 'U37: plech a důlek');
  await p.locator(`[data-feature-row="${dim.id}"]`).first().click(); await p.waitForTimeout(1200);
  await p.locator('[data-form-ref="atRef"] button').first().click(); await p.waitForTimeout(300);
  const pv = await clickEnt(null, 'vertex', 16, (h) => h.p[2] > 0.5);
  await p.waitForTimeout(800);
  const dx = pv ? -Math.sign(pv.p[0]) * 20 : 20;
  const dy = pv ? -Math.sign(pv.p[1]) * 15 : 15;
  const setNum = async (label, v) => { const f = p.getByLabel(label, { exact: true }).first(); await f.click(); await f.fill(String(v)); await f.press('Tab'); await p.waitForTimeout(500); };
  await setNum('Odsazení od bodu – 1. osa plochy', dx);
  await setNum('Odsazení od bodu – 2. osa plochy', dy);
  await p.screenshot({ path: S + 'u37-plech.png' });
  await p.getByRole('button', { name: 'OK', exact: true }).first().click().catch(async () => p.keyboard.press('Enter'));
  await idle();
  d = await getDoc();
  const dim2 = d.features.find((f) => f.id === dim.id);
  ok(!!pv && dim2.data.atRef && dim2.data.atRef.kind === 'vertex' && dim2.data.atDx === dx && dim2.data.atDy === dy, `U37: referenční bod = vrchol V${pv ? pv.i + 1 : '?'} ${JSON.stringify(pv?.p)}, odsazení ${dim2.data.atDx} / ${dim2.data.atDy}`);
  const st2 = String(await p.evaluate(() => window.mncad.status()));
  ok(!st2.split('\n').some((l) => /Důlek|dimple|Prolis/i.test(l) && /✗/.test(l)), 'U37: důlek od referenčního bodu se postaví bez chyby');

  // ═════ QA3-U44: porovnání – zarovnání 3 páry bodů ═════
  log = await run('nový díl "Reference Z2"\nkvádr 40 30 10');
  await idle();
  const exp = await p.evaluate(() => window.mncad.exportFile('step'));
  const stepBuf = Buffer.from(exp.base64, 'base64');
  log = await run('nový díl "Model Z2"\nkvádr 40 30 10 v 15 0 0');
  await idle(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Nástroje', exact: true }).click();
  await p.getByRole('button', { name: /Porovnat s referencí/ }).first().click();
  const dlg = p.locator('[data-compare-dialog]');
  await dlg.waitFor({ timeout: 15000 });
  await p.locator('[data-compare-file]').setInputFiles({ name: 'reference.step', mimeType: 'application/step', buffer: stepBuf });
  await p.waitForSelector('[data-compare-result]', { timeout: 240000 }); await idle();
  const extra0 = num(await p.locator('[data-compare-result]').getAttribute('data-extra'));
  ok(extra0 > 1000, `U44: bez zarovnání velký rozdíl (navíc ${extra0} mm³)`);
  await p.locator('[data-compare-align-start]').click(); await p.waitForTimeout(500);
  const modelPts = [];
  const okPt = (h) => !modelPts.some((q) => q.every((v, j) => Math.abs(v - h.p[j]) < 1e-6)) && (modelPts.length < 2 || (() => {
    const [a, b2] = modelPts; const u = a.map((v, j) => b2[j] - v); const w = a.map((v, j) => h.p[j] - v);
    const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    return Math.hypot(...cr) > 1;
  })());
  const waitTxt = (re) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-compare-dialog]')?.innerText || ''), re.source, { timeout: 20000 }).then(() => true, () => false);
  for (let k = 0; k < 3; k++) {
    let mv = null;
    for (let i = 0; i < 8 && !mv; i++) {
      const h = await screenOf(null, 'vertex', i);
      if (!h || !okPt(h)) continue;
      await p.mouse.click(h.x, h.y);
      // bod modelu se určí v jádře (asynchronně) – počkat, až průvodce chce bod reference
      if (await waitTxt(/odpovídající bod průhledné reference/)) mv = h;
    }
    if (!mv) { console.log('   model: bod nepřijat'); break; }
    modelPts.push(mv.p);
    const rp = [mv.p[0] - 15, mv.p[1], mv.p[2]];
    const sp = await p.evaluate((q) => window.mncadTest.screenOfPoint(q), rp);
    if (!sp) { console.log(`   reference ${JSON.stringify(rp)} mimo obrazovku`); break; }
    // roh na obrysu: paprsek by mohl jít těsně mimo – klik 5 px dovnitř, vrchol se uchopí (do 12 px)
    const sc = await p.evaluate((q) => window.mncadTest.screenOfPoint(q), [20, 15, 5]);
    const dl = sc ? Math.hypot(sc.x - sp.x, sc.y - sp.y) : 0;
    const cx = dl > 0 ? sp.x + ((sc.x - sp.x) / dl) * 5 : sp.x, cy = dl > 0 ? sp.y + ((sc.y - sp.y) / dl) * 5 : sp.y;
    await p.mouse.click(cx, cy);
    if (k < 2 && !(await waitTxt(new RegExp(`Bod ${k + 2}: klikněte na bod modelu`)))) { console.log('   reference: bod nepřijat'); break; }
  }
  ok(modelPts.length === 3, `U44: tři páry bodů kliknutím (model ${JSON.stringify(modelPts)})`);
  await p.waitForTimeout(1500);
  await p.waitForFunction(() => document.querySelector('[data-compare-align-points]')?.getAttribute('data-compare-align-points') === 'done', null, { timeout: 60000 }).catch(() => {});
  await idle(); await p.waitForTimeout(1500);
  const extra1 = num(await p.locator('[data-compare-result]').getAttribute('data-extra'));
  const miss1 = num(await p.locator('[data-compare-result]').getAttribute('data-missing'));
  ok(extra1 + miss1 < 1, `U44: po zarovnání 3 body je rozdíl ≈ 0 (navíc ${extra1}, chybí ${miss1} mm³)`);
  ok(/podle 3 bodů/.test(await dlg.innerText()), 'U44: zarovnání v souhrnu „podle 3 bodů (obecné natočení)“');
  await p.screenshot({ path: S + 'u44-porovnani.png' });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: výjimka ' + e.message); process.exitCode = 1; process.exit(1); });
