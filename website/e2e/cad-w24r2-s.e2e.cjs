// Vlna 24, kolo oprav 2, stopa s – GUI regrese (jeden běh, neutrální geometrie):
//  B54     Ctrl+O otevře výběr souboru (nebo dialog s tlačítkem, které ho otevře)
//  U28     začátek kreslení zruší starší výběr (vazba pak nemíří na dřívější entitu)
//  B29     tečný oblouk z konce úsečky ležícího v počátku (uchopí konec, ne holý počátek) → vazba Tečně
//  U27     kruhové pole: počet včetně originálu, pak rozsah 90°
//  U33     Zobrazení → Mřížka a osy přepne mřížku skici hned prvním stiskem
//  U51     měření: střed hrany je v popisu výsledku rozlišen („◦ Střed hrany N“)
//  U43     porovnání: neplatná tolerance zůstane v poli s hláškou, Esc vrátí platnou
//  U02     formulář kola: změna z přepíše automatický název
//  QA2-06  průvodce kola nabízí polohu odkazem (bod modelu)
//  U07     soukolí z průvodce: čepy + Ukotvit + Závěs → motor jde přidat, bez kolize
//  U52     předvolba Touchpad zapne i levé otáčení
//  U54     konflikt zkratky: dotaz na přeřazení, původní příkaz zůstane bez klávesy
//  U55     uložená šablona hlavičky je v Nastavení → Výkres
//  U53     informační štítky jdou vypnout (okamžitá odezva)
//  B117    přepnutí jazyka v režimu Neukládat předá otevřené záložky nové stránce
// Spuštění: E2E_BASE=http://localhost:3714 node e2e/cad-w24r2-s.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 180000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const SETTINGS_KEY = 'mn-cad-settings-v2';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const status = () => p.evaluate(() => window.mncad.status());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 }); await start(p);

  // ═══ B54: Ctrl+O ═══
  await safe('B54', async () => {
    await run('nový díl Otevirani');
    await p.waitForTimeout(500);
    // fokus v poli názvu dokumentu (tak ho nechá nová záložka) – Ctrl+O tam dřív tiše propadl
    await p.getByLabel('Název dokumentu').first().click();
    const chooser = p.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'chooser', () => null);
    await p.keyboard.press('Control+o');
    let how = await chooser;
    if (!how) {
      const btn = p.getByRole('button', { name: 'Vybrat soubor…' });
      if (await btn.isVisible({ timeout: 1500 }).catch(() => false)) {
        const ch2 = p.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'dialog→chooser', () => null);
        await btn.click();
        how = await ch2;
      }
    }
    ok(!!how, `B54: Ctrl+O s fokusem v názvu dokumentu otevře výběr souboru (${how})`);
    await p.mouse.click(750, 500); await p.waitForTimeout(200);
    const ch3 = p.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'chooser', () => null);
    await p.keyboard.press('Control+o');
    let how3 = await ch3;
    if (!how3) { const bt = p.getByRole('button', { name: 'Vybrat soubor…' }); if (await bt.isVisible({ timeout: 1500 }).catch(() => false)) { const c4 = p.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'dialog→chooser', () => null); await bt.click(); how3 = await c4; } }
    ok(!!how3, `B54: Ctrl+O po kliknutí do okna otevře výběr souboru (${how3})`);
  });

  // ═══ skica ═══
  const canvas = () => p.locator('[data-sketch-canvas]').boundingBox();
  const hints = () => p.evaluate(() => window.mncad.hints());
  const sketch = async () => (await getDoc()).features.filter((f) => f.type === 'sketch').pop();
  const handles = () => p.locator('[data-sketch-canvas] rect[stroke="#E03930"]').count();
  const esc2 = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); };
  const viewOf = async () => {
    const bx = await canvas();
    const pts = (await hints()).map((h) => { const m = /\[(-?[\d,.]+); (-?[\d,.]+)\]$/.exec(h.title); return m ? { mm: [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))], px: [bx.x + h.x, bx.y + h.y] } : null; }).filter(Boolean);
    let best = null;
    for (const a of pts) for (const c of pts) { const d = Math.hypot(c.px[0] - a.px[0], c.px[1] - a.px[1]); if (!best || d > best.d) best = { a, c, d }; }
    if (!best || best.d < 20) throw new Error('viewOf: málo štítků');
    const scale = best.d / Math.hypot(best.c.mm[0] - best.a.mm[0], best.c.mm[1] - best.a.mm[1]);
    return { scale, ox: best.a.px[0] - best.a.mm[0] * scale, oy: best.a.px[1] + best.a.mm[1] * scale };
  };
  const at = (v, mm) => ({ x: v.ox + mm[0] * v.scale, y: v.oy - mm[1] * v.scale });
  const openSketch = async (name) => {
    await run(`nový díl ${name}`);
    await p.waitForTimeout(500);
    await p.mouse.click(750, 500);
    await p.keyboard.press('s');
    const xy = p.getByRole('button', { name: /Rovina XY/ }).first();
    if (await xy.isVisible({ timeout: 3000 }).catch(() => false)) await xy.click();
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 });
    await p.waitForTimeout(500);
  };
  const rect6040 = async () => {
    await p.keyboard.press('r'); await p.waitForTimeout(100);
    await p.evaluate(() => window.mncad.clickHint('O')); await p.waitForTimeout(150);
    await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter');
    await p.waitForTimeout(400);
    await esc2(); await p.keyboard.press('f'); await p.waitForTimeout(400);
  };

  await safe('U28', async () => {
    await openSketch('Skica U28');
    await rect6040();
    const v = await viewOf();
    const q = at(v, [15, 40]);
    await p.mouse.click(q.x, q.y); await p.waitForTimeout(250);
    const before = await handles();
    await p.keyboard.press('l'); await p.waitForTimeout(250);
    const after = await handles();
    ok(before > 0 && after === 0, `U28: výběr obdélníku (${before} úchytů) se začátkem kreslení úsečky zruší (${after})`);
    await esc2();
  });

  await safe('U33', async () => {
    const n0 = await p.locator('[data-sketch-grid]').count();
    await ribbonTab(/^(Zobrazení|View|Ansicht)$/);
    await ribbonBtn('grid').click(); await p.waitForTimeout(300);
    const n1 = await p.locator('[data-sketch-grid]').count();
    await ribbonBtn('grid').click(); await p.waitForTimeout(300);
    const n2 = await p.locator('[data-sketch-grid]').count();
    ok(n0 === 1 && n1 === 0 && n2 === 1, `U33: Mřížka a osy přepne mřížku skici hned prvním stiskem (${n0} → ${n1} → ${n2})`);
    await ribbonTab(/^(Skica|Sketch|Skizze)$/);
  });

  await safe('U27', async () => {
    const v = await viewOf();
    const q = at(v, [15, 40]);
    await p.keyboard.press('v'); await p.waitForTimeout(100);
    await p.mouse.click(q.x, q.y); await p.waitForTimeout(250);
    await p.getByRole('button', { name: 'Kruhové pole' }).first().click(); await p.waitForTimeout(250);
    const c = at(v, [30, 20]); // střed pole ve středu obdélníku (leží v okně při každém přiblížení)
    await p.mouse.click(c.x, c.y); await p.waitForTimeout(300);
    const body1 = await p.locator('body').innerText();
    ok(/Počet kusů včetně originálu/.test(body1), 'U27: dotaz „Počet kusů včetně originálu“');
    await p.keyboard.press('Control+a'); await p.keyboard.type('4'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    const body2 = await p.locator('body').innerText();
    ok(/Rozsah pole \(°\)/.test(body2), 'U27: druhý dotaz na rozsah pole ve stupních');
    await p.keyboard.press('Control+a'); await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    const ents = (await sketch()).entities.filter((e) => e.type === 'rect' || e.type === 'line');
    const rects = ents.filter((e) => e.type === 'rect').length;
    const lines = ents.filter((e) => e.type === 'line').length;
    ok(rects === 4 || lines >= 16, `U27: 4 kusy v rozsahu 90° (obdélníků ${rects}, úseček ${lines})`);
    await p.screenshot({ path: S + 'u27-pole.png' });
    await esc2();
  });
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Dokončit skicu|Hotovo/ }).first().click({ timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(500);

  await safe('B29', async () => {
    await openSketch('Skica B29');
    // úsečka z počátku vodorovně (první bod přes štítek počátku, délka/úhel z klávesnice)
    await p.keyboard.press('l'); await p.waitForTimeout(100);
    await p.evaluate(() => window.mncad.clickHint('O')); await p.waitForTimeout(150);
    await p.keyboard.type('40'); await p.keyboard.press('Tab'); await p.keyboard.type('0'); await p.keyboard.press('Enter');
    await p.waitForTimeout(400); await esc2(); await p.keyboard.press('f'); await p.waitForTimeout(400);
    const line = (await sketch()).entities.find((e) => e.type === 'line');
    ok(!!line, `B29: úsečka ${line && JSON.stringify([line.a, line.b])}`);
    const v = await viewOf();
    await p.getByRole('button', { name: 'Tečný oblouk' }).first().click(); await p.waitForTimeout(200);
    const o = at(v, [0, 0]);
    await p.mouse.move(o.x, o.y); await p.waitForTimeout(100);
    await p.mouse.click(o.x, o.y); await p.waitForTimeout(250);
    const e = at(v, [-20, 20]);
    await p.mouse.move(e.x, e.y); await p.waitForTimeout(100);
    await p.mouse.click(e.x, e.y); await p.waitForTimeout(400);
    const sk = await sketch();
    const arc = sk.entities.find((x) => x.type === 'arc');
    const tan = (sk.constraints || []).some((c) => c.type === 'tangent' && arc && c.refs.some((r) => r.e === arc.id));
    ok(!!arc && tan, `B29: tečný oblouk z konce v počátku s vazbou Tečně (oblouk ${!!arc}, vazby ${(sk.constraints || []).map((c) => c.type).join(',')})`);
    await esc2();
  });

  // U32: kalibrace podkladu měří body fotografie – bez Shift se nepřichytí ke středu úsečky skici
  await safe('U32', async () => {
    await esc2(); await p.keyboard.press('v');
    const png = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 200); g.fillStyle = '#333'; g.fillRect(50, 90, 300, 20); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
    const chooser = p.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
    await p.locator('[data-ribbon] button[aria-label^="Podklad…"]').first().click();
    const fc = await chooser;
    if (fc) await fc.setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
    await p.waitForSelector('[data-sketch-underlay-img]', { timeout: 30000 });
    const calibDist = async (shift) => {
      const v = await viewOf();
      await p.locator('[data-ul-calib]').first().click(); await p.waitForTimeout(200);
      const m = at(v, [20, 0]);
      const a = { x: m.x, y: m.y - 4 }; // 4 px nad středem úsečky skici
      const c = at(v, [20, 30]);
      if (shift) await p.keyboard.down('Shift');
      await p.mouse.move(a.x, a.y); await p.mouse.click(a.x, a.y); await p.waitForTimeout(200);
      await p.mouse.move(c.x, c.y); await p.mouse.click(c.x, c.y); await p.waitForTimeout(300);
      if (shift) await p.keyboard.up('Shift');
      const val = await p.evaluate(() => (document.activeElement && document.activeElement.value) || '');
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      if (await p.locator('[data-ul-calib]').first().evaluate((e) => e.className.includes('bg-')).catch(() => false)) await p.locator('[data-ul-calib]').first().click().catch(() => {});
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      return { val: parseFloat(String(val).replace(',', '.')), scale: v.scale };
    };
    const free = await calibDist(false);
    const snapped = await calibDist(true);
    const exp = 30 - 4 / free.scale;
    ok(Math.abs(free.val - exp) < 0.15 && free.val < 29.95, `U32: bez Shift se bod fotografie nepřichytí (vzdálenost ${free.val}, čekáno ≈ ${exp.toFixed(3)})`);
    ok(Math.abs(snapped.val - 30) < 0.02, `U32: se Shift se přichytí ke středu úsečky (${snapped.val})`);
    await p.screenshot({ path: S + 'u32-kalibrace.png' });
  });

  // U29: bod ve středu úsečky jde vybrat samostatně (přednost bodu u jeho značky)
  await safe('U29', async () => {
    await esc2();
    const v = await viewOf();
    const m = at(v, [20, 0]);
    await p.keyboard.press('b'); await p.waitForTimeout(100);
    await p.mouse.move(m.x, m.y); await p.mouse.click(m.x, m.y); await p.waitForTimeout(300);
    await esc2(); await p.keyboard.press('v');
    const n0 = (await sketch()).entities;
    const pts0 = n0.filter((e) => e.type === 'point').length;
    await p.mouse.move(m.x + 1, m.y); await p.mouse.click(m.x + 1, m.y); await p.waitForTimeout(250);
    await p.keyboard.press('Delete'); await p.waitForTimeout(300);
    const n1 = (await sketch()).entities;
    ok(pts0 >= 1 && n1.filter((e) => e.type === 'point').length === pts0 - 1 && n1.some((e) => e.type === 'line'), `U29: klik na bod ve středu úsečky vybral bod (bodů ${pts0} → ${n1.filter((e) => e.type === 'point').length}, úsečka zůstala ${n1.some((e) => e.type === 'line')})`);
    await esc2();
  });
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Dokončit skicu|Hotovo/ }).first().click({ timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(500);

  // U26: značka vazby ležící přes čáru – klik přímo na čáru vybere geometrii, ne vazbu
  await safe('U26', async () => {
    await openSketch('Skica U26');
    await p.keyboard.press('l'); await p.waitForTimeout(100);
    await p.evaluate(() => window.mncad.clickHint('O')); await p.waitForTimeout(150);
    await p.keyboard.type('40'); await p.keyboard.press('Tab'); await p.keyboard.type('0'); await p.keyboard.press('Enter');
    await p.waitForTimeout(400); await esc2(); await p.keyboard.press('f'); await p.waitForTimeout(400);
    const glyph = p.locator('[data-sketch-canvas] title', { hasText: /^Vodorovně$/ }).first().locator('xpath=..');
    const gb = await glyph.locator('rect').first().boundingBox();
    // druhá úsečka vodorovně přes značku Vodorovně první úsečky
    const gy = gb.y + gb.height / 2;
    await p.keyboard.press('l'); await p.waitForTimeout(100);
    await p.mouse.move(gb.x - 60, gy); await p.mouse.click(gb.x - 60, gy); await p.waitForTimeout(150);
    await p.mouse.move(gb.x + 80, gy); await p.mouse.click(gb.x + 80, gy); await p.waitForTimeout(250);
    await esc2();
    const sk0 = await sketch();
    const lines0 = sk0.entities.filter((e) => e.type === 'line');
    const l2 = lines0.find((e) => Math.abs(e.a[1]) > 0.01 || Math.abs(e.b[1]) > 0.01);
    const v = await viewOf();
    const yPx = at(v, [0, (l2.a[1] + l2.b[1]) / 2]).y;
    const gb2 = await glyph.locator('rect').first().boundingBox();
    const inside = yPx >= gb2.y && yPx <= gb2.y + gb2.height;
    await p.keyboard.press('v');
    await p.mouse.move(gb2.x + gb2.width / 2, yPx); await p.mouse.click(gb2.x + gb2.width / 2, yPx); await p.waitForTimeout(250);
    await p.keyboard.press('Delete'); await p.waitForTimeout(300);
    const sk1 = await sketch();
    const gone = !sk1.entities.some((e) => e.id === l2.id);
    const conKept = (sk1.constraints || []).some((c) => c.type === 'horizontal' && c.refs.some((r) => r.e !== l2.id));
    ok(inside && gone && conKept, `U26: klik na čáru pod značkou Vodorovně vybral úsečku (čára ve značce ${inside}, smazána ${gone}, vazba zůstala ${conKept})`);
    await p.screenshot({ path: S + 'u26-znacka.png' });
    await esc2();
  });
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Dokončit skicu|Hotovo/ }).first().click({ timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(500);

  // ═══ U51: měření středu hrany ═══
  await safe('U51', async () => {
    await run('nový díl Mereni');
    await run('kvádr 90 40 20');
    await idle();
    await p.mouse.click(1300, 150);
    await p.keyboard.press('m'); await p.waitForTimeout(500);
    let label = '';
    for (let i = 0; i < 12 && !/Střed hrany/.test(label); i++) {
      const pt = await p.evaluate((i) => window.mncadTest.screenOf(null, 'edge', i), i);
      if (!pt) continue;
      await p.mouse.move(pt.x, pt.y); await p.waitForTimeout(250);
      await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(900);
      label = await p.locator('body').innerText();
      if (!/Střed hrany/.test(label)) { await p.keyboard.press('Escape'); await p.keyboard.press('m'); await p.waitForTimeout(300); await p.keyboard.press('m'); await p.waitForTimeout(300); }
    }
    ok(/◦ Střed hrany \d+/.test(label), 'U51: výsledek měření říká „◦ Střed hrany N“ (ne jen „Hrana N“)');
    await p.screenshot({ path: S + 'u51-mereni.png' });
    await p.keyboard.press('Escape'); await p.keyboard.press('m'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape');
  });

  // ═══ U43: tolerance porovnání ═══
  await safe('U43', async () => {
    await ribbonTab(/^(Nástroje|Tools|Werkzeuge)$/);
    await ribbonBtn('compare').click(); await p.waitForTimeout(800);
    const tol = p.getByLabel('Tolerance (mm)').first();
    await tol.waitFor({ timeout: 8000 });
    const was = await tol.inputValue();
    await tol.fill('-0.5'); await tol.press('Enter'); await p.waitForTimeout(200);
    const err = await tol.getAttribute('data-compare-num-err');
    const kept = await tol.inputValue();
    const msgVisible = /Hodnota musí být kladná/.test(await p.locator('body').innerText());
    await tol.press('Escape'); await p.waitForTimeout(200);
    const back = await tol.inputValue();
    ok(err === '1' && kept === '-0.5' && msgVisible && back === was, `U43: −0,5 zůstane v poli s hláškou (${err}, „${kept}“), Esc vrátí ${back} (bylo ${was})`);
    await ribbonBtn('compare').click().catch(() => {}); await p.waitForTimeout(300);
  });

  // ═══ U02 + QA2-06: kolo ═══
  const W = '[data-gear-wizard]';
  const rowIn = (key) => p.locator(`${W} [data-gear-row="${key}"] input`).first();
  await safe('QA2-06', async () => {
    await run('nový díl Kolo');
    await idle();
    await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
    await ribbonBtn('gear.wizard').click();
    await p.waitForSelector(`${W}[data-gear-wizard="gallery"]`, { timeout: 15000 });
    await p.locator(`${W} [data-gear-kind="spur"]`).first().click();
    await p.waitForSelector(`${W}[data-gear-wizard="table"]`, { timeout: 15000 });
    await p.locator(W).getByText(/Umístění a výstup/i).first().click(); await p.waitForTimeout(300);
    const refRows = await p.locator(`${W} [data-gear-ref]`).count();
    ok(refRows >= 1, `QA2-06/U01: průvodce kola má řádek polohy odkazem (${refRows})`);
    await p.screenshot({ path: S + 'qa2-06-ref.png' });
    // U02: kolo z průvodce (automatický název), pak úprava z ve formuláři
    await rowIn('m').fill('2'); await rowIn('z').fill('13');
    await p.getByRole('button', { name: 'Vytvořit', exact: true }).last().click();
    await p.waitForSelector(W, { state: 'detached', timeout: 60000 }).catch(() => {});
  });
  await safe('U02', async () => {
    await idle();
    let d = await getDoc();
    const f = d.features.find((x) => x.ext === 'gear.spur');
    const nm0 = f && f.name;
    await p.locator('aside').first().getByText(nm0, { exact: true }).first().click();
    await p.waitForTimeout(600);
    const zin = p.locator('[data-gear-form] [data-gear-row="z"] input').first();
    await zin.fill('12'); await zin.press('Tab'); await p.waitForTimeout(800);
    d = await getDoc();
    const nm1 = d.features.find((x) => x.id === f.id).name;
    ok(/z13/.test(nm0) && /z12/.test(nm1), `U02: automatický název jde s daty („${nm0}“ → „${nm1}“)`);
    await p.keyboard.press('Escape');
  });

  // ═══ U07: soukolí z průvodce ═══
  await safe('U07', async () => {
    await run('nový díl Soukoli');
    await idle();
    await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
    await ribbonBtn('gear.pair').click();
    await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
    await rowIn('z1').fill('20'); await rowIn('z2').fill('50'); await rowIn('m').fill('2');
    await p.locator('[data-gear-pair-create] button').first().click();
    await p.waitForSelector(W, { state: 'detached', timeout: 60000 }).catch(() => {});
    await idle();
    const t0 = Date.now();
    let st = '';
    while (Date.now() - t0 < 150000) { st = String(await status()); if (/Vazby: 5 \(5 ok\)/.test(st)) break; await p.waitForTimeout(500); }
    ok(/Vazby: 5 \(5 ok\)/.test(st), `U07: sestava soukolí má 5 vazeb ok (ozubení, Ukotvit ×2, Závěs ×2): ${(st.match(/Vazby:[^\n·]*/) || [''])[0]}`);
    const mates = String(await run('sestava vazby'));
    const hinge = (mates.split('\n').find((l) => /Závěs/i.test(l)) || '');
    const name = (hinge.match(/„([^“]+)“/) || [])[1] || '';
    const mot = String(await run(`pohyb motor rotační ${name ? `"${name}"` : ''} rychlost 30`.trim()));
    ok(/✓ motor/.test(mot), `U07: motor na Závěs jde přidat: ${mot.split('\n')[0].slice(0, 160)}`);
    const clash = String(await run('kolize'));
    ok(/žádný průnik/i.test(clash), `U07: soukolí s čepy bez kolize: ${clash.split('\n')[0].slice(0, 160)}`);
    await p.screenshot({ path: S + 'u07-soukoli.png' });
  });

  // ═══ U52 / U53 / U54 / U55: nastavení ═══
  const settingsLS = () => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, SETTINGS_KEY);
  await safe('U52', async () => {
    await run('nový díl Nastaveni');
    await idle();
    await ribbonTab(/^(Zobrazení|View|Ansicht)$/);
    await ribbonBtn('mouse').click(); await p.waitForTimeout(300);
    await p.getByText('Touchpad – levé otáčí, pravé posouvá').first().click(); await p.waitForTimeout(400);
    const s = await settingsLS();
    ok(s.mouse === 'simple' && s.leftDrag === 'orbit', `U52: Touchpad zapne levé otáčení (mouse ${s.mouse}, leftDrag ${s.leftDrag})`);
  });
  await safe('U53', async () => {
    const chips0 = await p.locator('body').innerText();
    await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /^Zobrazení$/ }).last().click(); await p.waitForTimeout(300);
    await p.getByText('Informační štítky (rozměry, hmotnost)').first().click();
    await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(500);
    const s = await settingsLS();
    ok(s.showChips === false, `U53: štítky vypnuté v Nastavení se uloží a platí hned (showChips ${s.showChips}; předtím štítky ${/mm³|cm³/.test(chips0) ? 'byly' : 'nebyly'} vidět)`);
  });
  await safe('U54', async () => {
    await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /^Klávesové zkratky$/ }).last().click(); await p.waitForTimeout(300);
    await p.locator('[data-shortcut="feature.fillet"] button').first().click(); await p.waitForTimeout(150);
    await p.keyboard.press('h'); await p.waitForTimeout(400);
    const ask = /Klávesa H už patří příkazu/.test(await p.locator('body').innerText());
    await p.getByRole('button', { name: 'Přeřadit', exact: true }).click(); await p.waitForTimeout(300);
    const holeTxt = await p.locator('[data-shortcut="feature.hole"]').innerText();
    await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(400);
    const s = await settingsLS();
    ok(ask && /bez klávesy/.test(holeTxt) && s.shortcuts && s.shortcuts['feature.fillet'] === 'H' && s.shortcuts['feature.hole'] === '', `U54: dotaz na přeřazení, Díra bez klávesy, Zaoblení = H (${JSON.stringify({ f: s.shortcuts && s.shortcuts['feature.fillet'], h: s.shortcuts && s.shortcuts['feature.hole'] })})`);
  });
  await safe('U55', async () => {
    // šablonu uloží výkres (panel Razítko / příkaz) do dokumentu i Nastavení – okno Nastavení ji pak musí nabízet
    await run('kvádr 40 30 20'); await idle();
    await run('nový výkres'); await p.waitForTimeout(1500);
    const sv = String(await run('výkres hlavička uložit "Hlavicka E2E" výchozí firma="Firma E2E"'));
    console.log('  U55 uložení: ' + sv.split('\n')[0].slice(0, 160));
    await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /^Výkres$/ }).last().click(); await p.waitForTimeout(300);
    const txt = await p.locator('[role="dialog"]').last().innerText().catch(async () => p.locator('body').innerText());
    const hasOpt = await p.locator('option', { hasText: 'Hlavicka E2E' }).count();
    ok(hasOpt > 0 || /Hlavicka E2E/.test(txt), `U55: uložená šablona hlavičky je v Nastavení → Výkres (${hasOpt})`);
    await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(400);
    const s = await settingsLS();
    ok(Array.isArray(s.titleTemplates) && s.titleTemplates.some((t) => t.name === 'Hlavicka E2E'), 'U55: OK v Nastavení šablonu nepřepíše');
  });

  // ═══ B117: přepnutí jazyka předá záložky (poslední – stránka se znovu načte) ═══
  await safe('B117', async () => {
    await run('nový díl Predani jazyka');
    await run('kvádr 30 20 10');
    await idle();
    const tabsBefore = await p.evaluate(() => window.mncad.tabs().map((t) => t.title));
    await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /^Obecné$/ }).last().click(); await p.waitForTimeout(300);
    await Promise.all([p.waitForURL(/\/en\/cad/, { timeout: 60000 }), p.getByRole('button', { name: 'English', exact: true }).first().click()]);
    await p.waitForLoadState('networkidle', { timeout: 240000 }).catch(() => {});
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 180000 });
    await p.waitForTimeout(4000);
    const tabsAfter = await p.evaluate(() => window.mncad.tabs().map((t) => t.title));
    const kept = tabsBefore.filter((t) => tabsAfter.includes(t));
    ok(tabsAfter.includes('Predani jazyka') && kept.length >= Math.min(tabsBefore.length, 3), `B117: po přepnutí na English zůstaly záložky (${kept.length}/${tabsBefore.length}): ${tabsAfter.slice(0, 8).join(' | ')}`);
    const d = await getDoc();
    ok(d && d.features && d.features.length >= 1, `B117: aktivní dokument má historii (${d && d.features && d.features.length} prvků)`);
    await p.screenshot({ path: S + 'b117-en.png' });
  });

  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | ').slice(0, 400));
  await b.close();
})();
