// Vlna 24, kolo 12, stopa k12 – INT3-SETBACK-LIST (R8, R21) v GUI myší, neutrální díly:
//  1. kvádr 60 × 40 × 20 se `zaoblit 3 setback 6`, list bez kót: panel „Kontrola kót – co chybí“ má položku
//     „setback 6 (rohové přechody R3)“ ✗ s tlačítkem „Doplnit“; „Doplnit vše“ (klik myší) → ✓ n/n, na listu popis
//     „setback 6“, položka „určeno parametrem setback“.
//  2. tentýž díl, výchozí list myší (karta Výkres → „Nový výkres“, Chytré kóty): popis zaoblení „12× R3, setback 6“,
//     položka setbacku ✓ bez dokótování; „Doplnit vše“ → ✓.
//  3. šablonování kruh → obdélník (plochy volného tvaru): panel ukáže ⚠ „plochy volného tvaru … na listu nic neurčuje“;
//     poznámka „Tvar dle 3D modelu“ ho uzavře.
// Spuštění: E2E_BASE=http://localhost:3799 node e2e/cad-w24r12-k.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3799').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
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
  const screenshot = async (name) => {
    try {
      await p.screenshot({ path: S + name + '.png', timeout: 5000 });
    } catch (e) {
      console.log(`snímek ${name} se neuložil: ${String(e.message).split('\n')[0]}`);
    }
  };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  /** skutečné kliknutí myší na střed prvku */
  const clickAt = async (box) => { await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(120); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
  const clickEl = (loc) => loc.click({ timeout: 20000 });
  const waitSheet = async () => {
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(2500);
  };
  /** list textem (model + `výkres A3` + `kótovat nic` + `výkres` = otevřít výkres) */
  const openDrawing = async (script) => {
    const log = await run(script);
    await waitSheet();
    return String(log);
  };
  /** karta pásu „Výkres“ a tlačítko „Nový výkres“ myší – výchozí list Chytrých kót */
  const openDefaultSheetByMouse = async () => {
    const tab = await p.evaluate(() => {
      const row = document.querySelector('[data-ribbon]').previousElementSibling;
      const t = [...row.querySelectorAll(':scope > button')].find((x) => x.innerText.trim() === 'Výkres');
      if (!t) return null;
      const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height };
    });
    if (!tab) throw new Error('karta Výkres v pásu nenalezena');
    await clickAt(tab); await p.waitForTimeout(400);
    const btn = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
    await btn.waitFor({ timeout: 20000 });
    await clickAt(await btn.boundingBox());
    await waitSheet();
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await clickEl(btn);
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const fillAll = async () => {
    try {
      await clickEl(p.locator('[data-dim-add-all]').first());
    } catch (e) {
      // Chytré kóty mohou dokončit přepočet a tlačítko během čekání zmizí.
      if ((await dc().getAttribute('data-dim-incomplete')) !== '0') throw e;
    }
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 90000 });
  };
  const sbRow = () => p.locator('[data-dim-item^="setback:"]').first();
  const sbMiss = () => p.locator('[data-dim-miss^="setback:"]');
  const sheetAnns = async () => { const d = await getDoc(); const s = (d.drawings || [])[(d.drawings || []).length - 1] || {}; return s.annotations || []; };
  const MODEL = 'nový díl "Kvádr se setbackem K12"\nkvádr 60 40 20\nzaoblit 3 setback 6';

  // ═════════════ 1. list bez kót: ✗ položka setbacku → „Doplnit vše“ myší → ✓ ═════════════
  await step('doplnit-vse', async () => {
    await openDrawing(`${MODEL}\nvýkres A3\nkótovat nic\nvýkres`);
    await openCheck();
    ok((await dc().getAttribute('data-dim-incomplete')) === '1', `list bez kót je neúplný (velikosti ${await dc().getAttribute('data-dim-size')})`);
    const miss = await sbMiss().allInnerTexts();
    ok(miss.length === 1 && /setback 6 \(rohové přechody R3\)/.test(miss[0]), `v „Co chybí“ je položka setbacku ✗: ${miss.join(' | ') || '(chybí)'}`);
    ok((await p.locator('[data-dim-fill^="setback:"]').count()) === 1, 'u položky setbacku je tlačítko „Doplnit“');
    ok((await sbRow().getAttribute('data-dim-status')) === 'missing', 'řádek položky setbacku ve Velikostech má stav ✗ (missing)');
    await screenshot('setback-chybi');
    await fillAll();
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `„Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    ok((await sbRow().getAttribute('data-dim-status')) === 'ok', 'položka setbacku ✓ (ok)');
    const rowTitle = await sbRow().locator('span[title]').first().getAttribute('title');
    ok(/určeno parametrem setback/.test(rowTitle ?? ''), `plochy přechodů „určeno parametrem setback“: ${rowTitle ?? '(chybí)'}`);
    const anns = await sheetAnns();
    ok(anns.some((a) => a.type === 'callout' && (a.lines || []).join(' ') === 'setback 6'), `na listu je popis „setback 6“ (${anns.filter((a) => a.type === 'callout').map((a) => (a.lines || []).join(' ')).join(' · ')})`);
    const svg = await p.locator('[data-sheet]').first().innerText().catch(() => '');
    const svgText = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent).join(' '));
    ok(/setback 6/.test(svgText + svg), 'popis „setback 6“ je vidět na listu');
    const st = String(await run('výkres stav'));
    ok(!/^✗/m.test(st) && /Kontrola kót: velikosti (\d+)\/\1/.test(st), `výkres stav bez ✗ (${(/Kontrola kót: [^\n]*/.exec(st) || [''])[0].slice(0, 120)})`);
    await screenshot('setback-doplneno');
    await closeDrawing();
  });

  // ═════════════ 2. výchozí list myší (Chytré kóty): „12× R3, setback 6“ ═════════════
  await step('chytre-koty', async () => {
    const log = String(await run(MODEL.replace('K12', 'K12 B')));
    ok(!/^✗/m.test(log), 'model kvádru se setbackem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    const anns = await sheetAnns();
    const fil = anns.find((a) => a.type === 'callout' && /R3/.test((a.lines || []).join(' ')));
    ok(!!fil && /12× R3, setback 6/.test((fil.lines || []).join(' ')), `Chytré kóty: popis zaoblení „${fil ? (fil.lines || []).join(' ') : '—'}“`);
    ok((await sbRow().getAttribute('data-dim-status')) === 'ok', 'položka setbacku ✓ bez dokótování');
    ok((await sbMiss().count()) === 0, 'v „Co chybí“ položka setbacku není');
    if ((await dc().getAttribute('data-dim-incomplete')) === '1') await fillAll();
    const sz = await dc().getAttribute('data-dim-size');
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz), `po „Doplnit vše“ velikosti ${sz} ✓`);
    await screenshot('setback-chytre');
    await closeDrawing();
  });

  // ═════════════ 3. plocha volného tvaru bez určení: ⚠ v panelu, poznámka „Tvar dle 3D modelu“ ═════════════
  await step('volny-tvar', async () => {
    await openDrawing('nový díl "Přechod K12"\nskica XY: kružnice 30\nskica XY odsazení 40: obdélník 40 30\nprvek loft sketchIds=["Skica 1","Skica 2"]\nvýkres A3\nvýkres dokótovat\nvýkres');
    await openCheck();
    const ff = await p.locator('[data-dim-freeform]').allInnerTexts();
    ok(ff.length === 1 && /plochy volného tvaru F1, F2, F3, F4… \(\d+ mm²\) na listu nic neurčuje/.test(ff[0]), `panel: ⚠ ${ff.join(' | ').slice(0, 200) || '(chybí)'}`);
    await screenshot('volny-tvar');
    const out = String(await run('výkres export pdf\nvýkres ověřit výstup'));
    ok(/PRACOVNÍ – otevřené body/.test(out) && /plochy volného tvaru/.test(out), 'výstup PRACOVNÍ s otevřeným bodem plochy volného tvaru');
    await run('výkres poznámka "Tvar dle 3D modelu"');
    await p.waitForFunction(() => !document.querySelector('[data-dim-freeform]'), null, { timeout: 30000 }).catch(() => {});
    ok((await p.locator('[data-dim-freeform]').count()) === 0, 'po poznámce „Tvar dle 3D modelu“ panel ⚠ plochy volného tvaru nemá');
    const out2 = String(await run('výkres export pdf\nvýkres ověřit výstup'));
    ok(/HOTOVO pro výrobu/.test(out2) && !/nic neurčuje/.test(out2), 'výstup HOTOVO pro výrobu');
    await screenshot('volny-tvar-poznamka');
    await closeDrawing();
  });

  ok(errs.length === 0, 'bez chyb stránky' + (errs.length ? ' – ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
