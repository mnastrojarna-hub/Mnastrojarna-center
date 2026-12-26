// Vlna 24, kolo 7, stopa z8 (RES6-VD2-KAPSA) – R8 vyžaduje velikosti kapes a průchozích výřezů, GUI regrese na neutrální desce:
//  1. kapsa obdélník 50 × 30 shora, list bez kót (`kótovat nic`): panel „Kontrola kót – co chybí“ je ✗ s položkami
//     „délka Vysunutí 1 – X 50“ a „šířka Vysunutí 1 – Y 30“ (velikost) i polohami a dnem; „Doplnit vše“ (= dokótovat) → n/n.
//  2. kóta MYŠÍ (nástroj Kóta, klik na hranu kapsy): délka 50 zmizí z „Co chybí“, poloha X 20 zůstane; „Doplnit vše“ → n/n
//     a délku podruhé nekótuje.
//  3. textová cesta window.mncad (stejné jádro jako CLI / HTTP): drážka – „šířka drážky“ ✗ → dokótovat ✓; obecný obrys –
//     „délka obrysu“ ✗ → dokótovat ✓; průchozí výřez bez položky dna; návod (schema-pro-ai.md) popisuje položky kapes.
// Spuštění: E2E_BASE=http://localhost:3789 node e2e/cad-w24r7-z8.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3789').replace(/\/$/, '');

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
  const openDrawing = async (script) => {
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    return String(log);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const missTexts = () => p.locator('[data-dim-miss]').allInnerTexts();
  const missKind = async (re) => {
    const rows = p.locator('[data-dim-miss]', { hasText: re });
    return (await rows.count()) ? rows.first().getAttribute('data-dim-miss-kind') : null;
  };
  const fillAll = async () => {
    await p.locator('[data-dim-add-all]').click();
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(1500);
  };
  const complete = async (name) => {
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `${name}: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    return { sz, ps };
  };
  const lastDrawing = async () => { const d = await getDoc(); return (d.drawings || [])[d.drawings.length - 1] || {}; };
  const full = (log) => /Úplnost kót(?: po dokótování)?: velikosti (\d+)\/\1 · polohy (\d+)\/\2/.test(log);
  const fullTxt = (log) => ((/Úplnost kót[^\n]*/g.exec(log) || [''])[0]);
  /** bod modelu (x, y) v pohledu shora → px obrazovky (umístění pohledů dává atribut data-views listu) */
  const topMap = async () => {
    const g = await p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
    const v = g.views.find((x) => x.key === 'top');
    return (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k];
  };

  const POCKET = (name) => `nový díl "${name}"\nkvádr 120 80 20\nskica XY odsazení 20: obdélník 50 30 v 45 35\nvysunout 8 odebrat obráceně\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres`;

  // ═════════════ 1. kapsa obdélník: holý list ✗ s délkou / šířkou → Doplnit vše → ✓ ═════════════
  await step('kapsa-doplnit-vse', async () => {
    await openDrawing(POCKET('Deska Z8a'));
    await openCheck();
    ok((await dc().getAttribute('data-dim-incomplete')) === '1', `holý list: kontrola kót ✗ (velikosti ${await dc().getAttribute('data-dim-size')}, polohy ${await dc().getAttribute('data-dim-pos')})`);
    ok((await missKind(/délka Vysunutí 1 – X 50/)) === 'size', 'v „Co chybí“ je VELIKOST „délka Vysunutí 1 – X 50“');
    ok((await missKind(/šířka Vysunutí 1 – Y 30/)) === 'size', 'v „Co chybí“ je VELIKOST „šířka Vysunutí 1 – Y 30“');
    ok((await missKind(/poloha Vysunutí 1 – X 20/)) === 'pos' && (await missKind(/poloha Vysunutí 1 – Y 20/)) === 'pos', 'v „Co chybí“ jsou polohy kapsy X 20 a Y 20');
    ok((await missKind(/dno Vysunutí 1 – hloubka 8/)) === 'pos', 'v „Co chybí“ je dno kapsy s hloubkou 8');
    const before = (await missTexts()).length;
    await p.screenshot({ path: S + 'kapsa-holy.png' });
    await fillAll();
    const r = await complete('kapsa obdélník');
    ok(r.sz === '5/5' && r.ps === '3/3', `kapsa obdélník: velikosti 5/5 (3 celkové + délka + šířka), polohy 3/3 (X, Y, dno) – je ${r.sz}, ${r.ps}`);
    const dims = ((await lastDrawing()).annotations || []).filter((a) => a.type === 'dim');
    ok(dims.length === before, `„Doplnit vše“ přidalo právě chybějící kóty (${dims.length} kót na ${before} položek)`);
    await p.screenshot({ path: S + 'kapsa-doplneno.png' });
    await closeDrawing();
  });

  // ═════════════ 2. kóta myší přes délku kapsy: splní délku, ne polohu ═════════════
  await step('kapsa-mys', async () => {
    await openDrawing(POCKET('Deska Z8b'));
    const T = await topMap();
    // fokus na list (Esc bez nástroje by výkres zavřel); klávesa D = nástroj Kóta
    await p.locator('[data-drawing-workspace] header p').first().click().catch(() => {});
    await p.keyboard.press('d'); await p.waitForTimeout(300);
    ok(/Kóta/.test((await p.locator('[data-active-tool]').textContent().catch(() => '')) || ''), 'klávesa D zapne nástroj Kóta');
    // horní hrana kapsy (Y 50, X 20…70) – klik na hranu = kóta její délky, druhý klik umístí kótu nad kapsu
    const [ex, ey] = T(45, 50);
    await p.mouse.move(ex, ey); await p.waitForTimeout(250);
    const hover = await p.evaluate(() => document.querySelector('[data-dim-hover]')?.textContent || '');
    ok(/Hrana: délka 50/.test(hover), `nad hranou kapsy: „${hover}“`);
    await p.mouse.click(ex, ey); await p.waitForTimeout(300);
    const [px, py] = T(45, 60);
    await p.mouse.move(px, py); await p.waitForTimeout(200);
    await p.mouse.click(px, py); await p.waitForTimeout(400);
    // Enter potvrdí pole u kóty; Esc pak jen vypne nástroj Kóta (výkres zůstane otevřený)
    await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
    ok((await p.locator('[data-drawing-workspace]').count()) === 1, 'výkres zůstal otevřený');
    const man = ((await lastDrawing()).annotations || []).filter((a) => a.type === 'dim');
    ok(man.length === 1, `kóta myší je na listu (${man.length})`);
    await openCheck();
    await p.waitForFunction(() => ![...document.querySelectorAll('[data-dim-miss]')].some((e) => /délka Vysunutí 1 – X 50/.test(e.textContent || '')), null, { timeout: 30000 }).catch(() => {});
    const rows = await missTexts();
    ok(!rows.some((t) => /délka Vysunutí 1 – X 50/.test(t)), 'kóta myší přes délku kapsy splní „délka Vysunutí 1 – X 50“');
    ok(rows.some((t) => /poloha Vysunutí 1 – X 20/.test(t)), 'kóta myší přes délku kapsy NESPLNÍ polohu „poloha Vysunutí 1 – X 20“');
    ok(rows.some((t) => /šířka Vysunutí 1 – Y 30/.test(t)), 'šířka kapsy dál chybí');
    await p.screenshot({ path: S + 'kapsa-mys.png' });
    await fillAll();
    await complete('kapsa + kóta myší');
    const dims = ((await lastDrawing()).annotations || []).filter((a) => a.type === 'dim');
    const len50 = dims.filter((a) => a.view === 'top' && a.kind === 'horizontal' && a.a && a.b && Math.abs(Math.abs(a.b[0] - a.a[0]) - 50) < 1e-3);
    ok(len50.length === 1, `délka 50 je na listu jednou (ruční kóta, „Doplnit vše“ ji neopakuje) – ${len50.length}×`);
    await closeDrawing();
  });

  // ═════════════ 3. textová cesta (window.mncad) ═════════════
  await step('text-drazka-obrys-vyrez', async () => {
    const SL = 'nový díl "Deska Z8c"\nkvádr 120 80 20\nskica XY odsazení 20: drážka 40 10 v 50 40\nvysunout 6 odebrat obráceně\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\n';
    const s0 = String(await run(SL + 'výkres kontrola úplnosti'));
    ok(/šířka drážky Vysunutí 1 – 10/.test(s0) && /délka drážky Vysunutí 1 – 40/.test(s0) && !full(s0), `drážka: holý list ✗ se „šířka drážky … – 10“ – ${fullTxt(s0)}`);
    ok(!/2× R5/.test(s0), 'drážka: koncové oblouky nejsou zvlášť „2× R5“ (R je šířka drážky)');
    const s1 = String(await run(SL + 'výkres dokótovat\nvýkres kontrola úplnosti'));
    ok(full(s1), `drážka: dokótovat → ${fullTxt(s1)}`);
    const s2 = String(await run(SL + 'výkres kóta poloměr pohled horní střed 35 40\nvýkres kontrola úplnosti'));
    ok(!/chybí[^\n]*šířka drážky/.test(s2) && !/\d+\. šířka drážky/.test(s2) && /poloha Vysunutí 1 – Y 35/.test(s2), 'drážka: R5 koncového oblouku splní šířku drážky, poloha Y dál chybí');

    const PL = 'nový díl "Deska Z8d"\nkvádr 120 80 20\nskica XY odsazení 20: čára 20 20 70 20 70 40 50 40 50 55 20 55 uzavřít\nvysunout 8 odebrat obráceně\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\n';
    const p0 = String(await run(PL + 'výkres kontrola úplnosti'));
    ok(/délka obrysu Vysunutí 1 – X 50/.test(p0) && /šířka obrysu Vysunutí 1 – Y 35/.test(p0) && !full(p0), `obecný obrys: holý list ✗ s „délka obrysu … – X 50“ – ${fullTxt(p0)}`);
    const p1 = String(await run(PL + 'výkres dokótovat\nvýkres kontrola úplnosti'));
    ok(full(p1), `obecný obrys: dokótovat → ${fullTxt(p1)}`);

    const TH = 'nový díl "Deska Z8e"\nkvádr 120 80 20\nskica XY odsazení 20: obdélník 50 30 v 45 35\nvysunout skrz odebrat obráceně\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\n';
    const t0 = String(await run(TH + 'výkres kontrola úplnosti'));
    ok(/délka Vysunutí 1 – X 50/.test(t0) && !/\(dno /.test(t0) && !full(t0), 'průchozí výřez: ✗ s délkou, bez položky dna');
    const t1 = String(await run(TH + 'výkres dokótovat\nvýkres kontrola úplnosti'));
    ok(full(t1), `průchozí výřez: dokótovat → ${fullTxt(t1)}`);
    await closeDrawing();
  });

  await step('navod', async () => {
    const md = await p.evaluate(() => fetch('/cad/schema-pro-ai.md').then((r) => r.text()));
    const g = md.replace(/\s+/g, ' ');
    ok(/Kapsy a průchozí výřezy \(kolo 7, RES6-VD2-KAPSA\)/.test(g) && /`šířka drážky Vysunutí 1 – 10`/.test(g), 'návod: položky velikosti kapes a výřezů (R8)');
  });

  ok(errs.length === 0, `žádné chyby stránky${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
