// Vlna 24, kolo 10, stopa v (umístění textů kót = kontrola listu; patní kružnice ozubení) – GUI regrese myší na neutrálních dílech:
//  VER6-PROLIS-TEXT     plech s prolisem: panel „Kontrola kót – co chybí“ › „Doplnit vše“ (klepnutí myší) → nic nechybí, tloušťka
//                       „1,5“ hodnotou za šipkou (jog), list bez překryvů (`výkres stav` = táž kontrola listu), výstup HOTOVO.
//  VER6-DRAZKA-OSA      válec s drážkou (střed oblouku vně válce): Chytré kóty i „Doplnit vše“ → bez překryvů (osa × text „40“).
//  VER6-PATNI-KRUZNICE  kolo m3 z30 s nábojem: Chytré kóty ani „Doplnit vše“ patní Ø82,5 nekótují, „Co chybí“ ji nežádá; ruční
//                       kóta patní kružnice nástrojem Kóta (klávesa D, Ø průměr, klik na oblouk patní kružnice, umístění, Enter)
//                       není chyba: bez ✗ / ⚠, kontrola kót dál úplná, bez duplicit.
// Spuštění: E2E_BASE=http://localhost:3795 node e2e/cad-w24r10-v.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3795').replace(/\/$/, '');

const PLECH = ['nový díl "Plech P1"', 'skica XY: obdélník 100 70', 'prvek sheet.base sketchId=$last t=1,5 r=1', 'plech prolis 16 3 v 10 5', 'výkres A3 na šířku pohledy přední,horní'];
const DRAZKA = ['nový díl "Kotouč D1"', 'válec 60 40', 'skica XZ: kružnice 8 v 31 20', 'rotovat odebrat', 'výkres A3 na šířku pohledy přední,horní'];
const KOLO = ['nový díl "Kolo N1"', 'kolo čelní m 3 z 30 b 25 díra 30 pero náboj 60 20', 'kolo tabulka', 'výkres A3'];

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
  /** klepnutí myší doprostřed prvku (skutečný pohyb a klik kurzoru) */
  const mclick = async (loc) => {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const r = await loc.boundingBox();
    if (!r) throw new Error('prvek není vidět');
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await p.waitForTimeout(80);
    await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  };
  const closeDrawing = async () => {
    const x = p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first();
    if (await x.isVisible().catch(() => false)) await mclick(x).catch(() => {});
    await p.waitForTimeout(800);
  };
  const openDrawing = async (script) => {
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    return String(log);
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await mclick(btn);
    await dc().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
  };
  const fillAll = async () => {
    await mclick(p.locator('[data-dim-add-all]').first());
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(1500);
  };
  const lastDrawing = async () => { const d = await getDoc(); return (d.drawings || [])[d.drawings.length - 1] || {}; };
  const sheetTexts = () => p.evaluate(() => [...document.querySelectorAll('[data-sheet] > div svg text')].map((t) => t.textContent || ''));
  const sheetState = async () => String(await run('výkres stav'));
  /** souhrn „Překryvy na listu: N“ a řádky ⚠ překryv (souhrn 0 je úspěch) */
  const overlapsOf = (st) => {
    const sum = /Překryvy na listu: (\d+)/.exec(st);
    const lines = st.split('\n').filter((l) => /překryv/i.test(l) && !/bez překryv/i.test(l) && !/Překryvy na listu: 0\b/.test(l));
    return { n: sum ? Number(sum[1]) : -1, lines };
  };
  const linLen = (a) => (a.kind === 'horizontal' ? Math.abs(a.b[0] - a.a[0]) : a.kind === 'vertical' ? Math.abs(a.b[1] - a.a[1]) : NaN);
  /** průměry kótované na listu (kóta kružnice i délková Ø napříč osou), mm */
  const diameters = (anns) => anns.filter((a) => a.type === 'dim').flatMap((a) => a.kind === 'diameter' ? [Math.round(2 * a.r * 1000) / 1000] : (a.kind === 'horizontal' || a.kind === 'vertical') && /Ø/.test(a.prefix || '') ? [Math.round(linLen(a) * 1000) / 1000] : []);
  const complete = async () => ({ inc: await dc().getAttribute('data-dim-incomplete'), sz: await dc().getAttribute('data-dim-size'), ps: await dc().getAttribute('data-dim-pos') });
  const full = (c) => c.inc === '0' && /^(\d+)\/\1$/.test(c.sz || '') && /^(\d+)\/\1$/.test(c.ps || '');

  // ═════════════ VER6-PROLIS-TEXT: plech s prolisem – „Doplnit vše“ myší, „1,5“ za šipkou, 0 překryvů, HOTOVO ═════════════
  await step('prolis', async () => {
    await openDrawing(PLECH.join('\n'));
    await openCheck();
    await fillAll();
    const c = await complete();
    ok(full(c), `PROLIS: „Doplnit vše“ → nic nechybí (velikosti ${c.sz}, polohy ${c.ps})`);
    const anns = (await lastDrawing()).annotations || [];
    const t = anns.find((a) => a.type === 'dim' && Math.abs(linLen(a) - 1.5) < 1e-6);
    ok(!!t && Math.abs(t.jog || 0) > 3, `PROLIS: kóta tloušťky 1,5 má hodnotu za šipkou (jog ${t ? t.jog : '–'})`);
    ok((await sheetTexts()).includes('1,5'), 'PROLIS: text „1,5“ je na listu v GUI');
    const st = await sheetState();
    const ov = overlapsOf(st);
    ok(ov.n === 0 && ov.lines.length === 0, `PROLIS: list bez překryvů (${ov.n})${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 300) : ''}`);
    const ex = String(await run('výkres ověřit výstup'));
    ok(/HOTOVO/.test(ex) && !/stav výstupu PRACOVNÍ/.test(ex), `PROLIS: výstup HOTOVO (${(/(HOTOVO|PRACOVNÍ)[^\n]{0,80}/.exec(ex) || [''])[0]})`);
    await p.screenshot({ path: S + 'prolis.png' });
    await closeDrawing();
  });

  // ═════════════ VER6-DRAZKA-OSA: válec s drážkou – osa vně obrysu nepřetíná text „40“ ═════════════
  await step('drazka', async () => {
    await openDrawing(DRAZKA.join('\n'));
    const ov0 = overlapsOf(await sheetState());
    ok(ov0.n === 0 && ov0.lines.length === 0, `DRAZKA: Chytré kóty bez překryvů (osa × text se počítá) – ${ov0.n}${ov0.lines.length ? ' – ' + ov0.lines.join(' | ').slice(0, 300) : ''}`);
    await openCheck();
    await fillAll();
    const c = await complete();
    ok(full(c), `DRAZKA: „Doplnit vše“ → nic nechybí (velikosti ${c.sz}, polohy ${c.ps})`);
    const anns = (await lastDrawing()).annotations || [];
    ok(anns.some((a) => a.type === 'dim' && a.kind === 'vertical' && Math.abs(linLen(a) - 40) < 1e-6), 'DRAZKA: celková výška 40 je na listu');
    const ov = overlapsOf(await sheetState());
    ok(ov.n === 0 && ov.lines.length === 0, `DRAZKA: po „Doplnit vše“ bez překryvů – ${ov.n}${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 300) : ''}`);
    await p.screenshot({ path: S + 'drazka.png' });
    await closeDrawing();
  });

  // ═════════════ VER6-PATNI-KRUZNICE: patní Ø82,5 se nekótuje; ruční kóta myší není chyba ═════════════
  await step('patni', async () => {
    await openDrawing(KOLO.join('\n'));
    let anns = (await lastDrawing()).annotations || [];
    ok(!diameters(anns).includes(82.5) && diameters(anns).includes(96) && diameters(anns).includes(60), `PATNI: Chytré kóty Ø96 (dₐ) a Ø60 (náboj), bez patní Ø82,5 (${diameters(anns).join(', ')})`);
    await openCheck();
    ok(!/82,5/.test(await dc().innerText()), 'PATNI: „Co chybí“ patní kružnici nežádá');
    await fillAll();
    const c = await complete();
    ok(full(c), `PATNI: „Doplnit vše“ → nic nechybí (velikosti ${c.sz}, polohy ${c.ps})`);
    anns = (await lastDrawing()).annotations || [];
    ok(!diameters(anns).includes(82.5) && diameters(anns).filter((d) => d === 96).length === 1, `PATNI: po „Doplnit vše“ bez Ø82,5, Ø96 jednou (${diameters(anns).join(', ')})`);
    // lícování díry s perem (R9c – jinak ⚠ nezávislé na patní kružnici), jako v reprodukci recenzenta
    await run('výkres tolerance Ø30 H7\nvýkres tolerance 8 JS9');
    await p.waitForTimeout(1500);
    // ruční kóta patní kružnice myší: klávesa D, Ø průměr, oblouk patní kružnice mezi zuby v půdorysu
    const g = await p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
    const v = g.views.find((x) => x.key === 'top');
    const T = (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k];
    // (Esc bez nástroje by výkres zavřel – nástroj se zapíná rovnou klávesou D)
    await p.locator('[data-sheet]').first().hover({ position: { x: 20, y: 20 } }).catch(() => {});
    await p.keyboard.press('d'); await p.waitForTimeout(300);
    if (!(await p.locator('[data-circ-kind]').isVisible().catch(() => false))) await mclick(p.locator('[data-drawing-workspace] aside button', { hasText: /^Kóta$/ }).first()).catch(() => {});
    await p.waitForTimeout(200);
    ok(await p.locator('[data-circ-kind]').isVisible().catch(() => false), 'PATNI: nástroj Kóta zapnut (přepínač Kružnice Auto / Ø / R)');
    const dia = p.locator('[data-circ-kind] button', { hasText: 'Ø průměr' }).first();
    if (await dia.isVisible().catch(() => false)) await mclick(dia);
    const R = 41.25;
    let at = null; let hover = '';
    // uprostřed mezery mezi zuby (rozteč 12°, zub na 0°) je pod kurzorem hustě středů a vrcholů profilu – kandidáta
    // „Oblouk: Ø82,5“ vybere Tab (další kandidát pod kurzorem, B07a), jako by to udělal člověk
    for (const deg of [6, 18, -6, 30]) {
      const q = [R * Math.cos((deg * Math.PI) / 180), R * Math.sin((deg * Math.PI) / 180)];
      const [cx, cy] = T(q[0], q[1]);
      await p.mouse.move(cx, cy); await p.waitForTimeout(200);
      for (let i = 0; i < 40; i++) {
        hover = await p.evaluate(() => document.querySelector('[data-dim-hover]')?.textContent || '');
        if (/Oblouk: Ø82,5/.test(hover)) break;
        await p.keyboard.press('Tab'); await p.waitForTimeout(100);
      }
      if (/Oblouk: Ø82,5/.test(hover)) { at = q; break; }
    }
    ok(!!at, `PATNI: nástroj Kóta nad obloukem patní kružnice nabídne Ø82,5 („${hover.slice(0, 80)}“)`);
    if (at) {
      const [cx, cy] = T(at[0], at[1]);
      await p.mouse.click(cx, cy); await p.waitForTimeout(300);
      const [px, py] = T(at[0] * 1.45, at[1] * 1.45 + 12);
      await p.mouse.move(px, py); await p.waitForTimeout(200);
      await p.mouse.click(px, py); await p.waitForTimeout(400);
      await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      anns = (await lastDrawing()).annotations || [];
      ok(diameters(anns).includes(82.5), 'PATNI: ruční kóta Ø82,5 je na listu');
      ok((await sheetTexts()).some((s) => /Ø82,5/.test(s)), 'PATNI: text „Ø82,5“ je na listu v GUI');
      await p.screenshot({ path: S + 'patni-rucni.png' });
      const st = await sheetState();
      ok(!/^\s*[✗⚠]/m.test(st), `PATNI: ruční patní kóta – výkres stav bez ✗ / ⚠ ${(st.match(/^\s*[✗⚠][^\n]*/m) || [''])[0].slice(0, 200)}`);
      ok(/Duplicity: žádné/.test(st), 'PATNI: výkres stav – Duplicity: žádné');
      const c2 = await complete();
      ok(full(c2) && (await p.locator('[data-dim-rule="drawing.dim-duplicate"]').count()) === 0, `PATNI: kontrola kót dál úplná (velikosti ${c2.sz}, polohy ${c2.ps}), bez duplicity`);
      const ck = String(await run('výkres kontrola kót'));
      ok(!/^\s*[✗⚠]/m.test(ck) && /Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/.test(ck), `PATNI: výkres kontrola kót – úplné, bez ✗ / ⚠ ${(ck.match(/^\s*[✗⚠][^\n]*/m) || [''])[0].slice(0, 200)}`);
    }
    await closeDrawing();
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
