// Vlna 24, kolo 8, stopa k9 – výchozí list Chytrých kót je ✓ bez dokótování (GUI, myší), neutrální díly:
//  1. RES-INT4-OSAZENI – deska s osazením (kvádr na kvádru, osazení uprostřed): karta Výkres → „Výkres“ myší vytvoří výchozí
//     list; panel „Kontrola kót – co chybí“ (klik myší) je ✓ n/n, poloha souměrného osazení = osa souměrnosti na listu.
//  2. RES-Z8-OBRYS – kapsa s obecným obrysem (lomená čára tvaru L) hloubky 8: výchozí list ✓, na listu „↧8“ a žádné
//     „kótujte ručně“ k obrysu.
//  3. výstupek vysunutý ze skici (osazení skicou): výchozí list ✓ s výškou výstupku 12.
//  4. RES-INT4-SEDLO – deska se sedlem a pružinou jako novým tělesem: výchozí list ✓, výška desky 60 (ne přes vinutí).
// Spuštění: E2E_BASE=http://localhost:3792 node e2e/cad-w24r8-k9.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3792').replace(/\/$/, '');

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
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  /** karta pásu „Výkres“ a tlačítko „Výkres“ – skutečné kliknutí myší na střed prvku */
  const clickAt = async (box) => { await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(120); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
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
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(2500);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await clickAt(await btn.boundingBox());
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const verdict = async (name) => {
    const inc = await dc().getAttribute('data-dim-incomplete');
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const miss = await p.locator('[data-dim-miss]').allInnerTexts();
    ok(inc === '0' && /^(\d+)\/\1$/.test(sz || '') && /^(\d+)\/\1$/.test(ps || ''), `${name}: výchozí list ✓ – velikosti ${sz}, polohy ${ps}${miss.length ? ' · chybí: ' + miss.join(' | ') : ''}`);
    return { sz, ps };
  };
  const sheetAnns = async () => { const d = await getDoc(); const s = (d.drawings || [])[0] || {}; return s.annotations || []; };
  const sheetText = () => p.evaluate(() => document.querySelector('[data-sheet] > div svg')?.textContent || '');

  // ═════════════ 1. osazení uprostřed desky: výchozí list ✓, osa souměrnosti místo kóty polohy ═════════════
  await step('osazeni', async () => {
    const log = String(await run('nový díl "Deska s osazením K9"\nkvádr 100 60 10\nkvádr 40 30 15 v 30 15 10'));
    ok(!/^✗/m.test(log), 'model desky s osazením bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('osazení (souměrné v X i Y)');
    const anns = await sheetAnns();
    const sym = anns.filter((a) => a.type === 'centerline' && typeof a.auto === 'string' && a.auto.startsWith('sym:'));
    ok(sym.length >= 2, `poloha souměrného osazení: osy souměrnosti na listu (${sym.length})`);
    await p.screenshot({ path: S + 'osazeni.png' });
    await closeDrawing();
  });

  // ═════════════ 2. kapsa s obecným obrysem (L): výchozí list ✓ s ↧8 ═════════════
  await step('obecny-obrys', async () => {
    const log = String(await run('nový díl "Deska obrys K9"\nkvádr 120 80 20\nskica XY odsazení 20: čára 20 20 70 20 70 40 50 40 50 55 20 55 uzavřít\nvysunout 8 odebrat obráceně'));
    ok(!/^✗/m.test(log), 'model kapsy s obecným obrysem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('obecný obrys (kapsa L)');
    // hloubka „↧8“ je popis s odkazem (symbol hloubky se v SVG kreslí čarami – hledá se v dokumentu listu)
    const gd = (await sheetAnns()).filter((a) => typeof a.auto === 'string' && /:gd$/.test(a.auto) && /↧8/.test(JSON.stringify(a)));
    ok(gd.length === 1, `hloubka kapsy „↧8“ na listu (${gd.length})`);
    const ws = await p.locator('[data-drawing-workspace]').innerText();
    ok(!/obecný obrys skici.*kótujte ručně/.test(ws), 'žádné „obecný obrys … kótujte ručně“');
    await p.screenshot({ path: S + 'obrys.png' });
    await closeDrawing();
  });

  // ═════════════ 3. výstupek vysunutý ze skici: výška výstupku 12 ═════════════
  await step('vystupek', async () => {
    const log = String(await run('nový díl "Deska výstupek K9"\nkvádr 120 80 10\nskica XY odsazení 10: obdélník 40 30 v 40 35\nvysunout 12'));
    ok(!/^✗/m.test(log), 'model desky s výstupkem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('výstupek ze skici');
    const dims = (await sheetAnns()).filter((a) => a.type === 'dim' && a.auto && /:hgt$/.test(String(a.auto)));
    ok(dims.length === 1, `výška výstupku je na listu jednou (${dims.length})`);
    await p.screenshot({ path: S + 'vystupek.png' });
    await closeDrawing();
  });

  // ═════════════ 4. deska se sedlem + pružina jako nové těleso: obálka bez pružiny ═════════════
  await step('sedlo', async () => {
    const log = String(await run('nový díl "Deska se sedlem K9"\nkvádr 100 100 60 v -50 -50 0\nválec 25 15 v -30 -30 60 osa -Z odebrat\npružina 22 stoupání 4 závity 5 drát 2 v -30 -30 45 nové těleso "Pružina"'));
    ok(!/^✗/m.test(log), 'model desky se sedlem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('deska se sedlem');
    const txt = await sheetText();
    ok(!/65[,.]99/.test(txt), 'celková výška není přes vinutí pružiny (žádné 65,998)');
    await p.screenshot({ path: S + 'sedlo.png' });
    await closeDrawing();
  });

  ok(errs.length === 0, 'bez chyb stránky' + (errs.length ? ' – ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
