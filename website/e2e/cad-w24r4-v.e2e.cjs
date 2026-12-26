// Vlna 24, kolo 4, stopa v (výkres z protokolů TEXT/GUI 4. 12.) – GUI regrese:
//  TG2-VYK-48 / VYK-ROZ-07/08  Soubor › Příruba DN50, list bez kót, panel „Co chybí“: „Doplnit“ u Ø88 kótu přidá a kontrola ji
//                              započte; „Doplnit vše“ → výška 48 (ne 46,5) na listu; opakované dokótování nepřidá duplicitu.
//  TXT-08                      tlačítko DXF: bublina „Kóty jsou objekty DIMENSION – v jiném CADu je jde upravit“.
//  VY-010                      `výkres zavřít` (window.mncad.run) zavře výkresové prostředí jako tlačítko Zavřít, list zůstane.
//  B07c / Q-U12c               nástroj Kóta: čelo + skrytá stěna slepé díry → nabídka variant (úhel, hloubka, délky hran),
//                              výchozí hloubka 12; volba „úhel“ vloží úhlovou kótu.
//  B07b                        kóta naklikaná v kruhu detailu má vazbu na detail (det); po změně měřítka detailu hodnota 4.
//  GUI-B08 / K1-7              panel listu sestavy: „připojovací rozměry 0/3“ (volné díry ukotvené základny) a co chybí.
// Spuštění: E2E_BASE=http://localhost:3802 node e2e/cad-w24r4-v.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3802').replace(/\/$/, '');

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
  const anns = async () => ((await getDoc()).drawings?.[0]?.annotations || []);
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const ws = () => p.locator('[data-drawing-workspace]');
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  const waitSheet = async () => {
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
  };
  const openDrawing = async (script) => { const log = await run(script); await waitSheet(); return String(log); };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
  };
  const sheetText = () => p.evaluate(() => [...document.querySelectorAll('[data-sheet] > div svg text')].map((t) => t.textContent).join('\n'));
  /** list (mm, y dolů) → px obrazovky; `vmap(key)` = bod pohledu (x, y nahoru) → px */
  const geo = async () => p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
  const vmap = async (key) => { const g = await geo(); const v = g.views.find((x) => x.key === key); return (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k]; };
  const smap = async () => { const g = await geo(); return (x, y) => [g.l + x * g.k, g.t + y * g.k]; };
  const focusWs = async () => { await p.locator('[data-drawing-workspace] header p').first().click().catch(() => {}); };

  // ═════════════ TG2-VYK-48 / VYK-ROZ-07/08: příruba z nabídky Soubor, „Doplnit“ Ø88, „Doplnit vše“ ═════════════
  await step('priruba', async () => {
    await p.getByRole('button', { name: 'Soubor', exact: true }).click();
    await p.getByRole('button', { name: /Příruba DN50/ }).first().click(); await p.waitForTimeout(3000);
    const log = await openDrawing('výkres A4 na výšku pohledy horní,pravý\nkótovat nic\nvýkres');
    ok(!/^✗ (?!.*kót)/m.test(log), 'příruba z nabídky Soubor, list A4 horní + pravý bez kót');
    await openCheck();
    const dc = p.locator('[data-dim-check]').first();
    const size0 = await dc.getAttribute('data-dim-size');
    // VYK-ROZ-07: „Doplnit“ u jediné položky Ø88 (náboj)
    const row88 = p.locator('[data-dim-item]', { hasText: /Ø88/ }).first();
    ok((await row88.count()) === 1 && (await row88.locator('[data-dim-add]').count()) === 1, `VYK-ROZ-07: řádek Ø88 s tlačítkem Doplnit (velikosti ${size0})`);
    const n0 = (await anns()).length;
    await row88.locator('[data-dim-add]').click(); await p.waitForTimeout(3000);
    const n1 = (await anns()).length;
    const size1 = await p.locator('[data-dim-check]').first().getAttribute('data-dim-size');
    const st88 = await p.locator('[data-dim-item]', { hasText: /Ø88/ }).first().getAttribute('data-dim-status');
    ok(n1 === n0 + 1 && st88 === 'ok' && size1 !== size0, `VYK-ROZ-07: Ø88 přidán (kót ${n0} → ${n1}, velikosti ${size0} → ${size1}, stav ${st88})`);
    ok(/Ø\s*88/.test(await sheetText()), 'VYK-ROZ-07: Ø88 na listu (SVG)');
    await p.screenshot({ path: S + 'priruba-o88.png' });
    // VYK-ROZ-08 / TG2-VYK-48: „Doplnit vše“ → výška 48, ne 46,5
    const all = p.locator('[data-dim-add-all]');
    if (await all.count()) { await all.first().click(); await p.waitForTimeout(4000); }
    const t = await sheetText();
    const n2 = (await anns()).length;
    ok(/(^|\n)48(\n|$)/.test(t) && !/46,5/.test(t), `TG2-VYK-48: na listu výška 48, žádná 46,5 (kót ${n2})`);
    const size2 = await p.locator('[data-dim-check]').first().getAttribute('data-dim-size');
    ok(!!size2 && size2.split('/')[0] === size2.split('/')[1], `VYK-ROZ-08: po „Doplnit vše“ velikosti ${size2}`);
    // opakování: nic nového (textová cesta téže funkce fillDims)
    await run('výkres dokótovat'); await p.waitForTimeout(2500);
    const n3 = (await anns()).length;
    const vals = (await anns()).filter((a) => a.type === 'dim').length;
    ok(n3 === n2, `TG2-VYK-48: opakované dokótování nepřidá duplicitu (${n2} → ${n3}, kót ${vals})`);
    await p.screenshot({ path: S + 'priruba-vse.png' });
    // TXT-08: tlačítko DXF – kóty jako objekty DIMENSION
    // popis tlačítka je v bublině (micro tip) – najet myší a přečíst #cad-microtip
    const dxfBtn = p.locator('[data-drawing-workspace] header button', { hasText: /^DXF$/ }).first();
    await dxfBtn.hover(); await p.waitForTimeout(1200);
    const dxfTip = await p.evaluate(() => document.querySelector('#cad-microtip[role="tooltip"]')?.textContent || '');
    ok(/Kóty jsou objekty DIMENSION/.test(dxfTip), `TXT-08: popis tlačítka DXF „${dxfTip.replace(/\s+/g, ' ').slice(0, 120)}“`);
    await p.mouse.move(3, 940); await p.waitForTimeout(500);
    // VY-010: výkres zavřít textem = tlačítko Zavřít
    const sheets0 = ((await getDoc()).drawings || []).length;
    const lc = String(await run('výkres zavřít'));
    await p.waitForTimeout(1500);
    ok(/výkres zavřen/.test(lc) && (await ws().count()) === 0, `VY-010: „výkres zavřít“ zavřel výkresové prostředí („${lc.split('\n')[0]}“)`);
    ok(((await getDoc()).drawings || []).length === sheets0, `VY-010: list zůstal v dokumentu (${sheets0})`);
  });

  // ═════════════ B07c / Q-U12c: dvě hrany – nabídka variant, výchozí hloubka u skryté stěny díry ═════════════
  await step('dve-hrany', async () => {
    await openDrawing('nový díl "Blok V"\nkvádr 60 40 20\ndíra 10 hloubka 12 dno ploché v 30 20\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres skryté ano\nvýkres');
    const F = await vmap('front');
    await focusWs();
    await p.keyboard.press('d'); await p.waitForTimeout(300);
    const click = async (x, y) => { const [cx, cy] = F(x, y); await p.mouse.move(cx, cy); await p.waitForTimeout(250); await p.mouse.click(cx, cy); await p.waitForTimeout(350); };
    await click(10, 20); // čelo (horní hrana v pohledu zepředu)
    ok(/Hrana vybrána/.test(await p.locator('body').innerText()), 'B07c: první hrana (čelo) vybrána');
    await click(25, 14); // skrytá stěna díry
    const menu = p.locator('[data-dim-variants]');
    const labels = await p.locator('[data-dim-variant]').allInnerTexts();
    ok((await menu.count()) === 1 && labels.some((l) => /^úhel 90°/.test(l)) && labels.some((l) => /^hloubka 12/.test(l)), `B07c: nabídka variant (${labels.join(' · ')})`);
    const pressed = await p.locator('[data-dim-variant][aria-pressed="true"]').innerText().catch(() => '');
    ok(/^hloubka 12/.test(pressed), `B07c: výchozí volba u skryté stěny díry „${pressed}“`);
    await p.screenshot({ path: S + 'dve-hrany-nabidka.png' });
    const n0 = (await anns()).length;
    await click(80, 14); // místo kóty vpravo od dílu
    const a = (await anns()).slice(-1)[0];
    ok((await anns()).length === n0 + 1 && a && a.kind === 'vertical' && Math.abs(Math.abs(a.b[1] - a.a[1]) - 12) < 1e-6, `B07c: vložena hloubka 12 (${a && a.kind}, ${a && a.a && a.b ? Math.abs(a.b[1] - a.a[1]) : '?'})`);
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    // volba „úhel“ v nabídce → úhlová kóta
    await click(10, 20);
    await click(25, 14);
    await p.locator('[data-dim-variant="angle"]').click(); await p.waitForTimeout(300);
    ok((await p.locator('[data-dim-variant="angle"]').getAttribute('aria-pressed')) === 'true', 'B07c: zvolen úhel');
    await click(18, 26);
    const a2 = (await anns()).slice(-1)[0];
    ok(a2 && a2.kind === 'angle', `B07c: po volbě „úhel“ vložena úhlová kóta (${a2 && a2.kind})`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await closeDrawing();
  });

  // ═════════════ B07b: kóta naklikaná v detailu má vazbu na model ═════════════
  await step('detail', async () => {
    const log = await openDrawing('nový díl "Čep V"\nskica XY: čára 0 0 0 20 30 20 30 17 34 17 34 20 60 20 60 0\nrotovat osa X\nvýkres A3 na šířku pohledy přední,pravý\nkótovat nic\nvýkres detail přední v 32 18 poloměr 6 měřítko 4:1\nvýkres stav\nvýkres');
    const m = /detail A \(z pohledu přední[^)]*\)[^·]*· na listu x ([\d,]+)…([\d,]+), y ([\d,]+)…([\d,]+)/.exec(log);
    ok(!!m, `detail A na listu (${m ? m.slice(1).join(' ') : '?'})`);
    const num = (s) => Number(s.replace(',', '.'));
    const x0 = num(m[1]); const yTop = 297 - num(m[4]); // list y dolů
    // body zápichu (pohled: 30 / 34, Z 20) v detailu 4:1 – roh kruhu detailu = (32 − 6, −18 − 6) v souřadnicích pohledu
    const toSheet = (x, z) => [x0 + (x - 26) * 4, yTop + (-z + 24) * 4];
    const P = await smap();
    await focusWs();
    await p.keyboard.press('d'); await p.waitForTimeout(300);
    const click = async (q) => { const [cx, cy] = P(q[0], q[1]); await p.mouse.move(cx, cy); await p.waitForTimeout(250); await p.mouse.click(cx, cy); await p.waitForTimeout(350); };
    const n0 = (await anns()).length;
    await click(toSheet(30, 20));
    await click(toSheet(34, 20));
    await click(toSheet(32, 24.5));
    const all = await anns();
    const a = all.slice(-1)[0];
    ok(all.length === n0 + 1 && a && a.view === 'sheet' && a.det && a.det.label === 'A', `B07b: kóta v detailu s vazbou na detail (${JSON.stringify(a && a.det)})`);
    ok(!!a && !!a.det && Math.abs(a.det.p1[0] - 30) < 0.05 && Math.abs(a.det.p2[0] - 34) < 0.05, 'B07b: body kóty v souřadnicích pohledu 30 / 34');
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const st = String(await run('výkres detail A měřítko 6:1\nvýkres stav'));
    await p.waitForTimeout(2000);
    ok(/\n {2}list: 4\b/.test(st) && !/detail A nemá jedinou kótu/.test(st), `B07b: po měřítku 6:1 hodnota kóty 4 a detail má kótu (${(/ {2}list: [^\n]*/.exec(st) || [''])[0].trim()})`);
    await p.screenshot({ path: S + 'detail-6-1.png' });
    await closeDrawing();
  });

  // ═════════════ GUI-B08 / K1-7: připojovací rozměry v panelu listu sestavy ═════════════
  await step('sestava', async () => {
    const log = await run('nový díl "Základna V"\nkvádr 200 100 10\ndíra 9 skrz v 20 20\ndíra 9 skrz v 180 20\ndíra 9 skrz v 20 80\ndíra 9 skrz v 180 80\ndíra 10,5 skrz v 100 50\nnový díl "Čep S"\nválec 10 30\nnová sestava "Rám V"\nvložit "Základna V" ukotvit\nvložit "Čep S" v 100 50 10');
    ok(!/^✗ /m.test(String(log)), 'sestava: základna se 4 volnými děrami + čep v díře Ø10,5');
    await openDrawing('výkres A3 na šířku pohledy přední,horní\nvýkres kusovník ano\nvýkres balónky ano\nvýkres');
    await openCheck();
    const line = await p.locator('[data-dim-asm-line]').first().innerText().catch(() => '');
    const miss = await p.locator('[data-dim-asm-missing]').first().innerText().catch(() => '');
    ok(/připojovací rozměry 0\/3 \(volné díry ukotvené komponenty Základna V\)/.test(line) && !/nezkontrolovány/.test(line), `GUI-B08: panel – „${line.slice(0, 200)}“`);
    ok(/připojovací rozměry \(0\/3: 4× Ø9 \(Základna V\), rozteč děr 160 \(X, Základna V\), rozteč děr 60 \(Y, Základna V\)\)/.test(miss) && !/10,5/.test(miss), `GUI-B08: co chybí – „${miss.replace(/\n/g, ' ').slice(0, 220)}“`);
    await p.screenshot({ path: S + 'sestava-pripojovaci.png' });
    await closeDrawing();
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
