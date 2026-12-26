// Vlna 24, kolo 10, stopa s – produkční sestavení s WebGL (swiftshader), neutrální geometrie; text v aplikaci = myš:
//  VER6-U6-TEXT           `upravit "Pole 1" spacingMode=total` převede rozteč (20 → 80) – formulář pole ukáže tutéž Celkovou délku,
//                         myší zpět na Krok mezi kusy = 20 (polohy kusů beze změny)
//  VER6-SLOT-NACTENI      načtená sestava s Drážkou F9+F9: ⚠ s důvodem hned při načtení, `stav` i panel vazeb (data-mate-conflict-why)
//  VER6-VULE-MINIMUM      pohyb bez kolizí: tlačítko panelu „Na minimum“ = první dotyk t = 0,4 s (ne střed úseku), graf tamtéž
//  VER6-PRUZINA-MATERIAL  pružina 1.4310 v ocelovém dílu: ⚠ textem, formulář prvku ukáže řádek ⚠ (data-spring-material-mismatch)
//  VER6-SVAR-UHEL         formulář svaru ½V: úhel 80 odmítne pole („smí být nejvýše 75“), 75 projde; V 151 textem ✗ s mezí 150
//  VER6-RAM-VODITKA       průvodce rámu 140×110 myší: ℹ přesazení v ose X, rám bez skutečných kolizí; délka 100 = ✗ s radou Ø20
// Spuštění: E2E_BASE=http://localhost:3796 node e2e/cad-w24r10-s.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r10-s').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r10-s: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3796').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => !!window.mncad && document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const docOf = (name, features) => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features });
const first = (log, re) => (String(log).split('\n').find((l) => re.test(l)) || '').slice(0, 220);

/** sestava: deska s průchozí drážkou a čep; vazba Drážka s oběma konci na TÉŽE ploše (F9 + F9) – neutrální díly */
const slotDoc = () => ({
  app: 'mnastrojarna-cad', version: 2, name: 'Drazka_spor', material: 'ocel', features: [], kind: 'assembly',
  components: [
    {
      id: 'dsk', name: 'Deska', group: 'Díly', fixed: true, placement: { position: [0, 0, 0], rotation: [0, 0, 0] },
      source: { kind: 'part', doc: { app: 'mnastrojarna-cad', version: 2, name: 'Deska', material: 'ocel', kind: 'part', features: [
        { id: 'k1', name: 'Kvádr 1', type: 'box', size: [100, 80, 10], position: [0, 0, 0], centered: false, mode: 'new' },
        { id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [{ id: 'e1', type: 'slot', cx: 50, cy: 40, length: 80, width: 20, angle: 0 }], constraints: [], dims: [] },
        { id: 'v1', name: 'Vysunutí 1', type: 'extrude', sketchId: 's1', distance: 20, symmetric: false, reverse: false, mode: 'cut', extent: { kind: 'throughAll' } },
      ] } },
    },
    {
      id: 'cep', name: 'Čep', group: 'Díly', placement: { position: [50, 40, 0], rotation: [0, 0, 0] },
      source: { kind: 'part', doc: { app: 'mnastrojarna-cad', version: 2, name: 'Čep', material: 'ocel', kind: 'part', features: [{ id: 'c1', name: 'Válec 1', type: 'cylinder', radius: 10, height: 40, position: [0, 0, 0], axis: 'Z', mode: 'new' }] } },
    },
  ],
  mates: [
    { id: 'm1', type: 'fixed', a: { compId: 'dsk', face: -1 }, b: { compId: 'dsk', face: -1 } },
    { id: 'm2', type: 'slot', a: { compId: 'cep', face: 0 }, b: { compId: 'dsk', face: 8 }, c: { compId: 'dsk', face: 8 }, value: 0 },
  ],
});

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 }); await start(p);
  await p.keyboard.press('Escape');
  const run = (t) => p.evaluate((t) => window.mncad.run(t), Array.isArray(t) ? t.join('\n') : t).then((r) => (typeof r === 'string' ? r : JSON.stringify(r)));
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(400); };
  const safe = async (name, fn) => {
    if (ONLY && !ONLY.has(name)) return;
    try { await fn(); } catch (e) {
      const at = (String(e && e.stack || '').match(/cad-w24r10-s\.e2e\.cjs:(\d+)/) || [])[1];
      ok(false, `${name}: výjimka (ř. ${at}) ${String(e && e.message || e).split('\n')[0].slice(0, 300)}`);
      await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {});
      for (let i = 0; i < 3; i++) await p.keyboard.press('Escape').catch(() => {});
    }
  };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const numField = (label) => p.locator('label', { hasText: label }).locator('input').first();
  const setNum = async (label, v) => { const f = numField(label); await f.fill(String(v)); await f.press('Enter'); await p.waitForTimeout(500); };

  // ═══ VER6-U6-TEXT: změna režimu rozteče textem = formulář ═══
  await safe('U6', async () => {
    const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [120, 30, 10], position: [0, 0, 0], centered: false, mode: 'new' };
    const HOLE = { id: 'h', name: 'Díra 1', type: 'hole', position: [10, 15, 10], axis: 'Z', flip: false, diameter: 5, depth: 0, cbDiameter: 0, cbDepth: 0 };
    const PAT = { id: 'pl', name: 'Pole 1', type: 'pattern', featureId: 'h', kind: 'linear', count: 5, spacing: 20, direction: [1, 0, 0] };
    await run(JSON.stringify(docOf('Pole S10', [BOX, HOLE, PAT])));
    await idle();
    const log = await run('upravit "Pole 1" spacingMode=total');
    await idle();
    const f = (await getDoc()).features.find((x) => x.id === 'pl');
    ok(f && f.spacingMode === 'total' && Math.abs(f.spacing - 80) < 1e-6 && /převod na celkovou délku – polohy kusů beze změny, jako formulář/.test(log), `U6: text spacingMode=total → spacing ${f && f.spacing} (${first(log, /spacingMode/)})`);
    await p.locator('[data-feature-row="pl"]').first().click(); await p.waitForTimeout(800);
    const tot = await p.getByLabel('Celková délka', { exact: true }).first().inputValue();
    ok(/^80([,.]0+)?$/.test(tot), `U6: formulář po textu – Celková délka ${tot}`);
    await p.getByRole('button', { name: 'Krok mezi kusy', exact: true }).first().click(); await p.waitForTimeout(600);
    const back = await p.getByLabel('Rozteč', { exact: true }).first().inputValue();
    await p.screenshot({ path: S + 'u6-formular.png' });
    await p.getByRole('button', { name: 'Hotovo', exact: true }).first().click().catch(() => {});
    await p.waitForTimeout(800); await idle();
    const g = (await getDoc()).features.find((x) => x.id === 'pl');
    ok(/^20([,.]0+)?$/.test(back) && g && (g.spacingMode ?? 'step') === 'step' && Math.abs(g.spacing - 20) < 1e-6, `U6: myší zpět na Krok mezi kusy → Rozteč ${back}, uloženo ${g && g.spacingMode}/${g && g.spacing}`);
    const bad = await run('upravit "Pole 1" spacingMode=cosi');
    ok(/^✗/m.test(bad) && /spacingMode je step \(krok mezi kusy\) nebo total/.test(bad), `U6: špatné slovo režimu = ✗ (${first(bad, /spacingMode/)})`);
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ═══ VER6-SLOT-NACTENI: načtená vazba v konfliktu ═══
  await safe('SLOT', async () => {
    const load = await run(JSON.stringify(slotDoc()));
    await idle();
    ok(/⚠.*vazba 2 Drážka „Čep“ F1 → „Deska“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce drážky jsou tatáž plocha/.test(load), `SLOT: načtení → ⚠ s důvodem (${first(load, /Drážka/)})`);
    const st = await run('stav');
    ok(/Vazby: 2 \(1 ok, 1 konflikt\)/.test(st) && /oba konce drážky jsou tatáž plocha/.test(st), `SLOT: stav – řádek Vazby s důvodem (${first(st, /Vazby/)})`);
    const why = p.locator('[data-mate-conflict-why]').first();
    if (!(await why.isVisible().catch(() => false))) { await run('sestava vazby'); await idle(); }
    await why.waitFor({ timeout: 30000 }).catch(() => {});
    const t = await why.innerText().catch(() => '');
    await p.screenshot({ path: S + 'slot-panel.png' });
    ok(/oba konce drážky jsou tatáž plocha/.test(t), `SLOT: panel vazeb – důvod konfliktu „${t.slice(0, 120)}“`);
  });

  // ═══ VER6-VULE-MINIMUM: Na minimum = první dotyk ═══
  await safe('VULE', async () => {
    const log = await run(['nový díl "Podložka"', 'kvádr 100 80 10', 'nový díl "Trn"', 'kvádr 20 20 40', 'nová sestava "Zdvih"', 'vložit "Podložka" ukotvit', 'vložit "Trn" v 40 30 50',
      'sestava vazba vzdálenost "Trn" spodní "Podložka" horní hodnota 40 název "POSUV"', 'sestava vazby přepočítat', 'pohyb motor lineární vazba "POSUV" 40..-160 kroky 1',
      'pohyb vůle "Podložka" "Trn" min 1', 'pohyb graf vůle']);
    await idle();
    ok(/„Podložka“ × „Trn“: min 0 \(t = 0,4 s\)/.test(log) && !/t = 1 s/.test(log), `VULE: text – minimum v t = 0,4 s (${first(log, /min 0/)})`);
    const jump = p.locator('[data-clearance-jump]').first();
    await jump.waitFor({ timeout: 60000 });
    const jt = await jump.getAttribute('data-clearance-jump-mid');
    const mid = await p.locator('[data-clearance-chart-mid]').first().getAttribute('data-clearance-chart-mid-t').catch(() => null);
    // atribut nese nezaokrouhlený čas z půlení (např. 0.40000009…), text protokolu „t = 0,4 s“; dřív střed úseku = 1
    const near = (v) => v != null && Math.abs(Number(v) - 0.4) < 1e-3;
    ok(near(jt) && near(mid), `VULE: panel – Na minimum t = ${jt} s, bod grafu t = ${mid} s (dřív střed úseku 1 s)`);
    await jump.click(); await p.waitForTimeout(1500);
    const shown = await p.locator('[data-clearance-mid]').first().getAttribute('data-clearance-mid').catch(() => null);
    await p.screenshot({ path: S + 'vule-minimum.png' });
    ok(near(shown), `VULE: klik Na minimum → zobrazená mezipoloha t = ${shown} s`);
  });

  // ═══ VER6-PRUZINA-MATERIAL: ⚠ textem i ve formuláři prvku ═══
  await safe('PRUZINA', async () => {
    const log = await run(['nový díl "Blok S10"', 'kvádr 10 10 10', 'pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310']);
    await idle();
    ok(/⚠.*pružina „Tlačná pružina 1“ je z materiálu nerez 1\.4310 \(EN 10270-3\), díl má materiál Ocel/.test(log), `PRUZINA: text ⚠ (${first(log, /pružina „/)})`);
    const f = (await getDoc()).features.find((x) => x.type === 'ext' && /^spring\./.test(x.ext));
    await p.locator(`[data-feature-row="${f.id}"]`).first().click(); await p.waitForTimeout(1000);
    const w = p.locator('[data-spring-material-mismatch]').first();
    await w.waitFor({ timeout: 15000 }).catch(() => {});
    const t = await w.innerText().catch(() => '');
    await p.screenshot({ path: S + 'pruzina-formular.png' });
    ok(/díl má materiál Ocel/.test(t) && /návrh: pružinu jako samostatný díl/.test(t), `PRUZINA: formulář prvku – ⚠ „${t.slice(0, 120)}“`);
    await p.keyboard.press('Escape').catch(() => {});
    // prázdný díl: materiál převezme, bez ⚠
    const empty = await run(['nový díl "Jen pružina S10"', 'pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310']);
    await idle();
    ok(!/material-mismatch|díl má materiál/.test(empty) && (await getDoc()).material === 'nerez', 'PRUZINA: prázdný díl materiál převezme (nerez), bez ⚠');
  });

  // ═══ VER6-SVAR-UHEL: mez pole formuláře = mez jádra ═══
  await safe('SVAR', async () => {
    const log = await run(['nový díl "Deska S10"', 'kvádr 60 40 10', 'svar tupý V 60 otupení 1 mezera 2 plocha +X']);
    await idle();
    ok(!/^✗/m.test(log), 'SVAR: díl s tupým svarem V 60');
    const bad = await run('svar tupý V 151 otupení 1 mezera 2 plocha +X');
    ok(/svar: úhel úpravy V \(rozevření α\) je větší než 0 a nejvýš 150°, ne 151/.test(bad), `SVAR: text V 151 → ✗ s mezí (${first(bad, /svar:/)})`);
    const f = (await getDoc()).features.find((x) => x.type === 'ext' && x.ext === 'weld.groove');
    await p.locator(`[data-feature-row="${f.id}"]`).first().click(); await p.waitForTimeout(1000);
    await p.locator('[data-weld-prep]').first().selectOption('HV'); await p.waitForTimeout(600);
    await setNum(/Úhel úkosu β/, 80);
    const body = await p.locator('[data-weld-form="groove"]').first().innerText();
    await p.screenshot({ path: S + 'svar-uhel-80.png' });
    ok(/Hodnota 80 je mimo rozsah – smí být nejvýše 75\./.test(body), `SVAR: pole úhlu ½V 80 → „smí být nejvýše 75“ (${first(body, /mimo rozsah/) || 'bez hlášky'})`);
    await setNum(/Úhel úkosu β/, 75);
    const body2 = await p.locator('[data-weld-form="groove"]').first().innerText();
    await p.getByRole('button', { name: 'Hotovo', exact: true }).first().click().catch(() => {});
    await p.waitForTimeout(800); await idle();
    const g = (await getDoc()).features.find((x) => x.id === f.id);
    ok(!/mimo rozsah/.test(body2) && g.data.prep === 'HV' && g.data.angle === 75, `SVAR: ½V 75 projde (uloženo ${g.data.prep} ${g.data.angle}°)`);
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ═══ VER6-RAM-VODITKA: průvodce rámu myší, kontrola sestavy bez kolizí ═══
  await safe('RAM', async () => {
    await run('nová sestava "Prazdna S10"'); await idle();
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    await ribbonBtn('mold').click();
    await numField(/Šířka X/).waitFor({ timeout: 20000 });
    const cav = p.locator('label', { hasText: /Dutina v desce A/ }).locator('input[type="checkbox"]').first();
    if (await cav.isChecked()) await cav.uncheck();
    await setNum(/Šířka X/, 140);
    await setNum(/Délka Y/, 110);
    await setNum(/Deska A \(pevná\)/, 20);
    await setNum(/Deska B \(pohyblivá\)/, 25);
    const notes = await p.locator('[data-mold-notes]').innerText().catch(() => '');
    ok(/Vodicí sloupky přesazeny proti obrácené montáži v ose X – na délku 110 mm/.test(notes) && !(await p.locator('[data-mold-issues]').count()), `RAM: průvodce 140×110 – ℹ přesazení v ose X („${notes.replace(/\n/g, ' ⏎ ').slice(0, 160)}“)`);
    // délka 100: pouzdra se nevejdou – ✗ s ověřenou radou, Vytvořit zakázané; Ø20 rada splní
    await setNum(/Délka Y/, 100);
    const iss = await p.locator('[data-mold-issues]').innerText().catch(() => '');
    const create = p.getByRole('button', { name: 'Vytvořit rám formy', exact: true }).first();
    ok(/Vodicí pouzdra Ø24 \(límec Ø40\) se do rámu 140×100 nevejdou – .*vejdou se sloupky Ø20 nebo větší rám\./.test(iss) && (await create.isDisabled()), `RAM: délka 100 → ✗ s radou, Vytvořit zakázané („${iss.slice(0, 140)}“)`);
    await p.screenshot({ path: S + 'ram-pruvodce-100.png' });
    await setNum(/Ø vodicích sloupků/, 20);
    ok(!(await p.locator('[data-mold-issues]').count()) && !(await create.isDisabled()), 'RAM: sloupky Ø20 – rada platí, lze vytvořit');
    await setNum(/Ø vodicích sloupků/, 24);
    await setNum(/Délka Y/, 110);
    await create.click(); await p.waitForTimeout(2500); await idle();
    const d = await getDoc();
    ok(d.kind === 'assembly' && d.generator && d.generator.kind === 'moldBase' && d.generator.params.width === 140 && d.generator.params.length === 110, `RAM: rám z průvodce ${d.generator && d.generator.params.width}×${d.generator && d.generator.params.length} (${(d.components || []).length} komponent)`);
    const chk = await run('kontrola sestava');
    await idle();
    await p.screenshot({ path: S + 'ram-140x110.png' });
    ok(/(skutečné 0, nevyhodnotitelné 0|real=0,undetermined=0)/.test(chk) && !/clash\.real|„Vodicí pouzdro[^“]*“ × „Vodicí pouzdro/.test(chk), `RAM: kontrola sestavy 140×110 bez skutečných kolizí (${first(chk, /kolize|clash=/)})`);
    // katalogová velikost myší: 196×196 beze změny, bez ⚠
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    await ribbonBtn('mold').click();
    await p.getByRole('button', { name: '196×196', exact: true }).first().click(); await p.waitForTimeout(500);
    ok(!(await p.locator('[data-mold-issues]').count()), 'RAM: katalog 196×196 v průvodci bez ✗');
    await p.keyboard.press('Escape').catch(() => {});
  });

  ok(errs.length === 0, `žádné chyby stránky (${errs.slice(0, 2).join(' | ').slice(0, 200)})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
