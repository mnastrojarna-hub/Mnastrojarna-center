// Vlna 24, kolo 3, stopa k – výkres jako strojařský v GUI (produkční sestavení):
//  R16: nástroj „Značka středu“ (klik na oříznutý oblouk R250) a „Doplnit značky středu“ v panelu Kontrola kót (R75)
//  C2: nástroj Text vloží text do bloku nad razítkem (výchozí), „Umístit kam jsem klikl“ na výslovné přání
//  C3: částečný řez jedním klikem (polovina tloušťky, hladká hranice), skryté hrany v pohledu s řezem vypnuté,
//      volba „Skryté hrany i v pohledech s řezem“, poloviční řez jedním klikem
//  B10f: přetečení listu → tlačítko „Použít A4 1:…“ ve stavovém řádku list opraví
// Spuštění: E2E_BASE=http://localhost:3746 node e2e/cad-w24r3-k.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r3-k').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
let page0 = null;
const step = async (name, fn) => {
  if (ONLY && !ONLY.has(name)) return;
  try { await fn(); } catch (e) {
    const at = (String(e && e.stack || '').match(/cad-w24r3-k\.e2e\.cjs:(\d+)/) || [])[1];
    ok(false, `${name}: výjimka (ř. ${at}) ${String(e && e.message || e).split('\n')[0]}`);
    if (page0) await page0.screenshot({ path: S + 'chyba-' + name + '.png' }).catch(() => {});
  }
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  page0 = p;
  await p.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const run = (t) => p.evaluate((x) => window.mncad.run(x), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const sheet0 = async () => { await p.waitForTimeout(900); const d = await getDoc(); return d.drawings?.[0] ?? {}; };
  const busyDone = () => p.waitForFunction(() => !/Přepočítávám/.test(document.querySelector('[data-sheet]')?.textContent || ''), null, { timeout: 120000 }).catch(() => {});
  /** list (mm, y dolů) ↔ obrazovka; bod modelu v rovině pohledu (x, y nahoru) → px obrazovky podle data-views */
  const geom = () => p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), vb: s.getAttribute('viewBox').split(' ').map(Number), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
  const mapper = async (key) => {
    const g = await geom();
    const v = g.views.find((x) => x.key === key);
    if (!v) return null;
    return { v, g, at: (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k] };
  };
  const clickAt = async (xy) => { await p.mouse.move(xy[0], xy[1]); await p.waitForTimeout(120); await p.mouse.click(xy[0], xy[1]); await p.waitForTimeout(300); };
  const annBtn = (label) => p.locator('[data-drawing-workspace] :is([data-drawing-bar], aside) button').filter({ hasText: new RegExp('^' + label + '$') }).first();
  const openDrawing = async (script) => {
    await p.keyboard.press('Escape').catch(() => {});
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => /Rozměry v mm/.test(document.querySelector('[data-sheet]')?.textContent || ''), null, { timeout: 240000 });
    await busyDone(); await p.waitForTimeout(1500);
    return log;
  };
  const closeDrawing = async () => { await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).click().catch(() => {}); await p.waitForTimeout(800); };
  const openCheck = async () => {
    if (await p.locator('[data-dim-check]').isVisible().catch(() => false)) return;
    await p.locator('[data-drawing-workspace] button', { hasText: /^Kontrola kót – co chybí$/ }).click();
    await p.waitForTimeout(600);
  };
  const hiddenCount = () => p.evaluate(() => document.querySelectorAll('[data-sheet] > div svg [stroke-dasharray="3 1.5"]').length);

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await start(p);

  // ═════════════ R16: nástroj Značka středu – klik na oříznutý oblouk R250 (osy vypnuté) ═════════════
  await step('cmark', async () => {
    const log = await openDrawing('nový díl "Deska R250 E2E"\nskica XY\nčára 0 30 0 0 80 0 80 30\noblouk 80 30 40 33,220746 0 30\nvysunout 20\nvýkres A4 na šířku měřítko 1:1 pohledy přední,horní\nvýkres osy ne');
    // list agenta bez os: konec běhu ✗ jen za audit výkresu (R16 střed oblouku, R8 kóty) – nic jiného
    const red = (String(log).match(/^✗.*$/gm) || []).filter((l) => !/střed oblouku neurčen \(R16\)|drawing\.arc-center|dokótovan|kót/.test(l));
    ok(/^✗.*střed oblouku neurčen \(R16\)/m.test(log) && red.length === 0, `díl s obloukem R250 a list A4 textem – agent bez os dostane ✗ R16 (${red.join(' | ').slice(0, 200)})`);
    await openCheck();
    const c0 = await p.locator('[data-center-check]').getAttribute('data-center-check').catch(() => null);
    ok(c0 === '0/1', `R16: bez os střed R250 neurčen – blok Středy oblouků ${c0}`);
    ok(/chybí značka středu/.test(await p.locator('[data-center-item]').first().textContent().catch(() => '')), 'R16: položka uvádí chybějící značku středu');
    await annBtn('Značka středu').click();
    ok(/Klikněte na oblouk nebo kružnici v pohledu/.test(await p.locator('[data-tool-strip]').textContent()), 'nástroj Značka středu aktivní s nápovědou');
    const T = await mapper('top');
    await clickAt(T.at(40, 33.220746));
    await p.waitForTimeout(1200); await busyDone();
    const sh = await sheet0();
    const marks = (sh.annotations || []).filter((a) => a.type === 'centerline' && a.mark);
    ok(marks.length === 1 && Math.abs(marks[0].mark.r - 250) < 0.01 && Math.abs(marks[0].mark.c[0] - 40) < 0.01, `R16: klik na oblouk vložil značku středu svázanou s R250 (${JSON.stringify(marks[0] && marks[0].mark)})`);
    const c1 = await p.locator('[data-center-check]').getAttribute('data-center-check').catch(() => null);
    ok(c1 === '1/1', `R16: po značce je střed určen (souměrnost + značka) – ${c1}`);
    // značka se kreslí jako osa ve směru poloměru (střed mimo list)
    const center = await p.evaluate(() => document.querySelectorAll('[data-sheet] > div svg [stroke-dasharray="12 3 1.5 3"]').length);
    ok(center >= 1, `R16: na listu je čerchovaná osa značky (${center})`);
    // druhý klik na tentýž oblouk: bez duplicity
    await clickAt(T.at(40, 33.220746));
    await p.waitForTimeout(800);
    const sh2 = await sheet0();
    ok((sh2.annotations || []).filter((a) => a.type === 'centerline' && a.mark).length === 1, 'R16: druhý klik na týž oblouk značku nezdvojí');
    await p.keyboard.press('Escape');
    await p.screenshot({ path: S + 'r16-znacka.png' });
    await closeDrawing();
  });

  // ═════════════ R16: Doplnit značky středu (nesouměrný oříznutý oblouk R75) ═════════════
  await step('cadd', async () => {
    await openDrawing('nový díl "Deska R75 E2E"\nskica XY\nčára 0 28,738613 0 0 80 0 80 15,901699\noblouk 80 15,901699 30 35 0 28,738613\nvysunout 10\nvýkres A4 na šířku měřítko 1:1 pohledy přední,horní\nvýkres osy ne');
    await openCheck();
    const add = p.locator('[data-center-add]');
    ok(await add.isVisible(), `R16: tlačítko „${await add.textContent().catch(() => '')}“ v panelu Kontrola kót`);
    await add.click();
    await p.waitForTimeout(1200); await busyDone();
    const sh = await sheet0();
    const marks = (sh.annotations || []).filter((a) => a.type === 'centerline' && a.mark);
    ok(marks.length === 1 && Math.abs(marks[0].mark.r - 75) < 0.01, `R16: doplněna značka středu R75 (${marks.length})`);
    const item = await p.locator('[data-center-item]').first().textContent().catch(() => '');
    ok(!/značka středu/.test(item) && /poloha středu vodorovně/.test(item), `R16: zbývá jen poloha středu vodorovně – nic se nedoplnilo naslepo („${item}“)`);
    ok(await p.locator('[data-center-add]').count() === 0, 'R16: tlačítko Doplnit značky středu po doplnění zmizí');
    await closeDrawing();
  });

  // ═════════════ C3 + C2: částečný řez 1 klikem, skryté hrany, poloviční řez; text nad razítkem ═════════════
  await step('c3', async () => {
    await openDrawing('nový díl "Blok E2E"\nkvádr 60 40 20\ndíra 10 hloubka 12 v 30 20 20\ndíra 6 hloubka 8 v 10 20 20\nvýkres A4 na šířku měřítko 1:1 pohledy přední,horní,levý\nvýkres skryté ano');
    const h0 = await hiddenCount();
    ok(h0 > 0, `C3: se skrytými hranami jsou na listu čárkované čáry (${h0})`);
    await p.locator('[data-view-tool="bo1"]').click();
    ok(await p.locator('[data-view-tool-active]').isVisible(), 'C3: nástroj Částečný řez 1 klikem aktivní');
    const F = await mapper('front');
    await clickAt(F.at(30, 12));
    await p.waitForTimeout(1500); await busyDone(); await p.waitForTimeout(800);
    let sh = await sheet0();
    const bo = (sh.options && sh.options.brokenOut) || [];
    ok(bo.length === 1 && bo[0].view === 'front' && bo[0].spline === true && Math.abs(bo[0].depth - 20) < 0.01 && bo[0].pts.length >= 3, `C3: jeden klik = částečný řez v předním pohledu do poloviny tloušťky (hloubka ${bo[0] && bo[0].depth})`);
    const h1 = await hiddenCount();
    ok(h1 < h0 && h1 > 0, `C3: v pohledu s řezem skryté hrany zmizely, v ostatních zůstaly (${h0} → ${h1})`);
    const hs = p.locator('[data-hidden-sections]');
    ok(await hs.isVisible(), 'C3: volba „Skryté hrany i v pohledech s řezem“ je vidět');
    await hs.click();
    await p.waitForTimeout(1500); await busyDone(); await p.waitForTimeout(800);
    const h2 = await hiddenCount();
    sh = await sheet0();
    ok(sh.options && sh.options.hiddenInSections === true && h2 > h1, `C3: volba vrátí skryté hrany i do pohledu s řezem (${h1} → ${h2})`);
    const half = p.locator('[data-half-section]');
    await half.scrollIntoViewIfNeeded();
    await half.click();
    await p.waitForTimeout(1500); await busyDone();
    sh = await sheet0();
    ok(sh.options && sh.options.section && sh.options.section.kind === 'half', `C3: poloviční řez jedním klikem (${JSON.stringify(sh.options && sh.options.section)})`);
    await p.screenshot({ path: S + 'c3-rezy.png' });

    // C2: Text – klik kamkoli → blok nad razítkem; „Umístit kam jsem klikl“ → místo kliku
    const g = await geom();
    const W = g.vb[2];
    const H = g.vb[3];
    await annBtn('Text').click();
    const T = await mapper('top');
    const q = T.at(30, 20);
    await clickAt(q);
    const inp = p.locator('input[placeholder="např. Odmastit"]');
    await inp.waitFor({ timeout: 10000 });
    await inp.fill('Odmastit'); await inp.press('Enter');
    await p.waitForTimeout(1200);
    sh = await sheet0();
    const t1 = (sh.annotations || []).filter((a) => a.type === 'text').pop();
    const titleX = W - 10 - 180;
    // výchozí hlavička listu (vlna 24 kolo 3, stopa t): razítko ISO 7200 180 × 38 + technický pás 10 mm (nepředepsané
    // tolerance, drsnost, hrany) = 48 mm; bez pásu 38 mm
    const titleTop = H - 10 - 48;
    const above = (y, top) => y < top && y > top - 10;
    ok(!!t1 && Math.abs(t1.at[0] - (titleX + 1.5)) < 0.01 && (above(t1.at[1], titleTop) || above(t1.at[1], titleTop + 10)), `C2: text vložen do bloku nad razítkem (${t1 && t1.at.map((x) => x.toFixed(1)).join('; ')}; razítko x ${titleX}, horní okraj ${titleTop} s technickým pásem)`);
    await annBtn('Text').click();
    await clickAt(q);
    await inp.waitFor({ timeout: 10000 });
    await inp.fill('Zde');
    await p.locator('[data-text-here]').check();
    await inp.press('Enter');
    await p.waitForTimeout(1200);
    sh = await sheet0();
    const t2 = (sh.annotations || []).filter((a) => a.type === 'text' && a.text === 'Zde').pop();
    const qm = [(q[0] - g.l) / g.k, (q[1] - g.t) / g.k];
    ok(!!t2 && Math.hypot(t2.at[0] - qm[0], t2.at[1] - qm[1]) < 2, `C2: s volbou „Umístit kam jsem klikl“ text na místě kliku (${t2 && t2.at.map((x) => x.toFixed(1)).join('; ')} ≈ ${qm.map((x) => x.toFixed(1)).join('; ')})`);
    await p.screenshot({ path: S + 'c2-text.png' });
    await closeDrawing();
  });

  // ═════════════ B10f: přetečení listu → návrh formátu a měřítka jedním klikem ═════════════
  await step('fit', async () => {
    await openDrawing('nový díl "Deska velka E2E"\nkvádr 400 250 30\nvýkres A4 na šířku měřítko 1:1 pohledy přední,horní');
    const sug = p.locator('[data-fit-suggest]');
    await sug.first().waitFor({ timeout: 30000 });
    const labels = await sug.evaluateAll((els) => els.map((e) => e.getAttribute('data-fit-suggest')));
    ok(labels.length === 2 && /^A\d 1:1$/.test(labels[0]) && /^A4 1:\d+$/.test(labels[1]), `B10f: návrh formátu i měřítka (${labels.join(' · ')})`);
    await sug.filter({ hasText: /A4 1:/ }).first().click();
    await p.waitForTimeout(1500); await busyDone(); await p.waitForTimeout(1500);
    const sh = await sheet0();
    ok(sh.options && sh.options.sheet === 'A4' && sh.options.scale < 1, `B10f: tlačítko nastavilo A4 v menším měřítku (1:${sh.options && Math.round(1 / sh.options.scale)})`);
    ok(await p.locator('[data-fit-suggest]').count() === 0, 'B10f: po použití návrhu list nepřetéká (tlačítka zmizela)');
    await p.screenshot({ path: S + 'b10f.png' });
    await closeDrawing();
  });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
