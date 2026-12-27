// Vlna 24, kolo 6, stopa sa – sestava, vazby, soukolí, rám formy, pohyb, ukázky v prohlížeči (text = myš, neutrální díly):
//  RPL-VAZ-universal / REG4-1-1   auditní vstup M_05 L8–14: ⚠ jmenuje Kardan a odchylku v uložené poloze, nová vazba bez ⚠
//  RPL-VAZ-slot                   uložená Drážka F9+F9 (M_04 L22): panel vazeb ukáže důvod konfliktu (data-mate-conflict-why)
//  REG4-1-2 / RPL-PAIR-02         dvě soukolí se stejnými názvy: první sestava bez ⚠ zastaralé kopie, Kusovník bez „kopie“
//  RPL-TG2-SOUKOLI-PRUVODCE       x1 0,3 bez „auto“ platí (díl pastorku má x 0,3)
//  RPL-SPRING-01                  pružina s materiálem 1.4310 v prázdném dílu = materiál dílu nerez
//  RPL-N-BOM-STRUKT               kusovník strukturovaně csv – sloupce Úroveň / Nadřazená pozice
//  RPL-28_ram                     rám formy 150×120 textem: ℹ šroubů jen 2 ze 4 s radou; průvodce nad rámem ukáže totéž
//                                 (data-mold-notes), sloupky Ø22 = všechny 4 šrouby (rada zmizí)
//  REG4-3-2 / VER4-b-AS-526       graf vůle: zjemněné minimum 0 mm mezi kroky v textu i jako bod grafu panelu
//  REG4-3-6                       ukázka příruba 2× textem i z nabídky Ukázky: „Příruba DN50 (2)“ / „(3)“, záložka "…" jednoznačná
// Spuštění: E2E_BASE=http://localhost:3787 node e2e/cad-w24r6-sa.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w24r6-sa').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3787').replace(/\/$/, '');
const VSTUPY = path.resolve(__dirname, '../testdata/qa4/vstupy');
const lines = (f, a, b) => fs.readFileSync(path.join(VSTUPY, f), 'utf8').split('\n').slice(a - 1, b);
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 }); await start(p);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !!(window.mncad && window.mncad.run), null, { timeout: 240000 });
  const run = async (t) => { const r = await p.evaluate((t) => window.mncad.run(t), Array.isArray(t) ? t.join('\n') : t); return typeof r === 'string' ? r : JSON.stringify(r); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); for (let i = 0; i < 3; i++) await p.keyboard.press('Escape').catch(() => {}); } };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const first = (log, re) => (log.split('\n').find((l) => re.test(l)) || '').slice(0, 220);

  // ═══ Kardan M_05 L8–14 (model z myši) ═══
  await safe('Kardan', async () => {
    const log = await run(lines('M_05.txt', 8, 14));
    await idle();
    ok(/⚠.*polohy v dokumentu vazbám neodpovídají – .*v uložených polohách nesplněno: „Kardan QA106 CEP → QA106 ZAKLADNA“ odchylka 11,447°/.test(log), `RPL-VAZ-universal: ⚠ R jmenuje Kardan a odchylku – ${first(log, /neodpovídají/)}`);
    ok(/✓ vazba Kardan „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9: ok · poloha beze změny/.test(log) && !/T_vazba_universal.*neodpovídají/.test(log), 'REG4-1-1: nová vazba Kardan v téže poloze ok, T bez ⚠');
  });

  // ═══ Drážka F9+F9 (M_04 L22) – důvod konfliktu v panelu vazeb ═══
  await safe('VAZ-slot', async () => {
    const log = await run([lines('M_04.txt', 22, 22)[0], 'sestava vazby']);
    await idle();
    ok(/vazba 2 Drážka „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce drážky jsou tatáž plocha/.test(log), `RPL-VAZ-slot: výpis vazeb s důvodem – ${first(log, /Drážka/)}`);
    const why = p.locator('[data-mate-conflict-why]').first();
    await why.waitFor({ timeout: 30000 }).catch(() => {});
    const t = await why.innerText().catch(() => '');
    await p.screenshot({ path: S + 'vaz-slot.png' });
    ok(/oba konce drážky jsou tatáž plocha/.test(t), `RPL-VAZ-slot: panel vazeb – důvod konfliktu „${t.slice(0, 120)}“`);
  });

  // ═══ dvě soukolí se stejnými názvy, x1 bez auto ═══
  await safe('PAIR', async () => {
    const made = await run(['soukolí čelní m 2 z1 20 z2 40', 'soukolí šikmé m 2 z1 20 z2 40 beta 25']);
    await idle();
    // první sestava „Soukolí m2 z20/z40“ podle seznamu záložek (před ní jsou záložky předchozích částí e2e)
    const tabs0 = await run('záložky');
    const n1 = (tabs0.match(/^\s*(\d+)\. Soukolí m2 z20\/z40 · /m) || [])[1];
    ok(!!n1, `REG4-1-2: první sestava v seznamu záložek (${first(tabs0, /Soukolí/)})`);
    const log = made + '\n' + (await run([`záložka ${n1}`, 'stav']));
    await idle();
    ok(!/asm\.stale-copy|jako kopie/.test(log) && /Soukolí m2 z20\/z40/.test(log), `REG4-1-2: dvě soukolí se stejnými názvy – bez ⚠ zastaralé kopie (${first(log, /^= |Sestava|stav/)})`);
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    await ribbonBtn('bom').click().catch(() => {});
    await p.waitForTimeout(1500);
    // okno Kusovník (Modal bez role dialog): řádky [data-bom-row], hlášky [data-bom-note="stale" | "missing"]
    await p.locator('[data-bom-row]').first().waitFor({ timeout: 15000 }).catch(() => {});
    const title = await p.getByText('Kusovník – Soukolí m2 z20/z40', { exact: true }).count();
    const rows = await p.locator('[data-bom-row]').allInnerTexts().catch(() => []);
    const stale = await p.locator('[data-bom-note="stale"]').count();
    const notes = await p.locator('[data-bom-notes]').first().innerText().catch(() => '');
    await p.screenshot({ path: S + 'pair-bom.png' });
    ok(title > 0 && rows.some((r) => r.includes('Pastorek m2 z20')) && stale === 0 && !/jako kopie|zastaral/i.test(notes), `RPL-PAIR-02: Kusovník první sestavy bez hlášky o zastaralé kopii (titulek ${title}, řádků ${rows.length}, zastaralých ${stale})`);
    await p.keyboard.press('Escape');
    const tg = await run('soukolí čelní m 2 z1 21 z2 60 b 10 x1 0,3');
    await idle();
    ok(/x₁ 0,3000/.test(tg) && /Zadané posunutí x₁ 0,3 – automatické rozdělení Σx je vypnuté/.test(tg), `RPL-TG2: x1 0,3 bez „auto“ platí – ${first(tg, /x₁/)}`);
  });

  // ═══ pružina s materiálem, strukturovaný kusovník ═══
  await safe('SPRING-BOM', async () => {
    const log = await run(['nový díl P_nerez', 'pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310']);
    await idle();
    const d = await getDoc();
    ok(d.material === 'nerez' && d.materialName === 'EN 10270-3-1.4310' && /materiál „EN 10270-3-1\.4310“ = označení do razítka/.test(log), `RPL-SPRING-01: materiál dílu ${d.material} / ${d.materialName}`);
    const bom = await run(['nový díl VA', 'kvádr 40 30 10', 'nový díl VB', 'válec 10 30', 'nová sestava SA', 'vložit "VA" ukotvit jako "Zakl"', 'vložit "VB" v 0 0 10 jako "Cep"', 'sestava podsestava "Zakl" "Cep" jako "Pod1"', 'kusovník strukturovaně csv']);
    await idle();
    ok(/Pozice;Úroveň;Nadřazená pozice;Název/.test(bom) && /\n\s*2;1;1;VA/.test(bom), `RPL-N-BOM-STRUKT: CSV s úrovní a nadřazenou pozicí – ${first(bom, /^\s*Pozice;/)}`);
  });

  // ═══ rám formy 150×120 (28_ram L1) – text i průvodce ═══
  await safe('28_ram', async () => {
    const log = await run(lines('28_ram.txt', 1, 1));
    await idle();
    ok(/ℹ.*Šroubů M12 jen 2 ze 4 \(Y -45\) – další se vedle vodicích sloupků Ø24 na délku 120 mm nevejde; všechny 4 umožní sloupky 22 nebo delší rám\./.test(log), `RPL-28_ram: text ℹ – ${first(log, /Šroub/)}`);
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    await ribbonBtn('mold').click();
    const notes = p.locator('[data-mold-notes]');
    await notes.waitFor({ timeout: 20000 }).catch(() => {});
    const t = await notes.innerText().catch(() => '');
    await p.screenshot({ path: S + 'ram-pruvodce.png' });
    ok(/Šroubů M12 jen 2 ze 4/.test(t) && /sloupky 22/.test(t), `RPL-28_ram: průvodce nad rámem – stejná rada (${t.slice(0, 120)})`);
    // Ø vodicích sloupků 22 → všechny 4 šrouby, rada „jen 2 ze 4“ zmizí
    const field = p.locator('label', { hasText: /Ø vodicích sloupků/ }).locator('input').first();
    await field.fill('22'); await field.press('Enter'); await p.waitForTimeout(800);
    const t2 = await p.locator('[data-mold-notes]').innerText().catch(() => '');
    ok(!/jen 2 ze 4/.test(t2), `RPL-28_ram: sloupky Ø22 – šrouby se vejdou (${t2.slice(0, 100) || 'bez poznámky'})`);
    await p.keyboard.press('Escape');
  });

  // ═══ graf vůle se zjemněným minimem (s4-motion) ═══
  await safe('AS-526', async () => {
    const log = await run(['nový díl "Deska"', 'kvádr 100 80 10', 'nový díl "Kolík"', 'kvádr 20 20 40', 'nová sestava "Průjezd"', 'vložit "Deska" ukotvit', 'vložit "Kolík" v 40 30 50',
      'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "POSUV"', 'sestava vazby přepočítat', 'pohyb motor lineární vazba "POSUV" 40..-160 kroky 2 kolize',
      'pohyb vůle "Deska" "Kolík" min 1', 'pohyb graf vůle']);
    await idle();
    ok(/nejmenší 0 mm mezi kroky 0 a 1/.test(log) && /40; 0 \(t = 0,5 s, zjemněno mezi kroky 0 a 1\); 10; 110/.test(log), `REG4-3-2: graf vůle v textu obsahuje minimum mezi kroky – ${first(log, /zjemněno/)}`);
    const mid = p.locator('[data-clearance-chart-mid]');
    await mid.first().waitFor({ timeout: 60000 }).catch(() => {});
    const v = await mid.first().getAttribute('data-clearance-chart-mid').catch(() => null);
    const t = await mid.first().getAttribute('data-clearance-chart-mid-t').catch(() => null);
    await p.screenshot({ path: S + 'graf-vule.png' });
    ok((await mid.count()) === 1 && Number(v) === 0 && Number(t) === 0.5, `VER4-b-AS-526: graf panelu – bod navíc ${v} mm v t = ${t} s`);
  });

  // ═══ ukázka příruba 2× (text) a z nabídky Ukázky ═══
  await safe('ukazka', async () => {
    const log = await run(['ukázka příruba', 'ukázka příruba']);
    await idle();
    ok(/✓ ukázka „Příruba DN50 \(2\)“ – nová záložka/.test(log) && /záložka „Příruba DN50“ už je otevřená – ukázka má název „Příruba DN50 \(2\)“/.test(log), `REG4-3-6: text – druhá ukázka „Příruba DN50 (2)“ (${first(log, /\(2\)/)})`);
    // přepnout na první přírubu a zpět na druhou: obě jména rozhodnou jednoznačně (žádné „otevřená 2×“)
    const sel1 = await run('záložka "Příruba DN50"');
    await idle();
    const n1 = (await getDoc()).name;
    const sel = await run('záložka "Příruba DN50 (2)"');
    await idle();
    const n2 = (await getDoc()).name;
    ok(/✓ záložka „Příruba DN50“/.test(sel1) && /✓ záložka „Příruba DN50 \(2\)“/.test(sel) && !/^✗|otevřená 2×/m.test(sel1 + '\n' + sel) && n1 === 'Příruba DN50' && n2 === 'Příruba DN50 (2)', `REG4-3-6: záložka "Příruba DN50" / "Příruba DN50 (2)" jednoznačná (${n1} → ${n2}; ${sel.replace(/\n/g, ' ⏎ ').slice(0, 160)})`);
    // UK27-06: příruba už v nabídce není (jen příkazem), stejné pravidlo názvu na ukázce z nabídky
    const zNabidky = async () => {
      await ribbonTab(/^(Data)$/);
      await ribbonBtn('ex').click();
      await p.locator('[data-cad-menu]').getByText('Čep M20 (závit, stavy, rovnice)', { exact: true }).first().click();
      await p.waitForTimeout(2500); await idle();
      return (await getDoc()).name;
    };
    const m1 = await zNabidky();
    const m2 = await zNabidky();
    const tabs = await run('záložky');
    await p.screenshot({ path: S + 'ukazka-menu.png' });
    ok(m2 === `${m1} (2)` && tabs.includes(`${m1} (2)`), `REG4-3-6: nabídka Ukázky – druhá tatáž ukázka „${m2}“`);
  });

  ok(errs.length === 0, `žádné chyby stránky (${errs.slice(0, 2).join(' | ').slice(0, 200)})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
