// Vlna 25, kolo 4, stopa gui (A19 / HL-1): chyba ukázaná v GUI u různých akcí (otevření odkazu, skica – import DXF,
// skica – podklad, výkres – logo razítka, 2D – import) → automatické hlášení s path=gui na místním podvrženém příjmu;
// jedno hlášení na otisk (stejná chyba podruhé se jen započte), bez názvů souborů, dílů a textu chyby.
// Nic na skutečný příjem (supabase.co / mnastrojarna.cz).
// Spuštění: E2E_BASE=http://127.0.0.1:3935 node e2e/cad-w25-gui.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-gui').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3935').replace(/\/$/, '');
const SECRET = ['Tajny', 'Zakaznik', 'Omega', 'GuiV', 'GuiD', '.dxf', '.pdf', '.png', '.dwg', 'ENTITIES', '://', '/home/', '/tmp/'];
const clean = (body) => !SECRET.some((s) => body.includes(s));
const rep = (x) => { try { return JSON.parse(x.body).p_report || {}; } catch { return {}; } };
const waitFor = async (pred, ms) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 200)); return pred(); };

let b = null;
(async () => {
  const junkDxf = Buffer.from('0\nSECTION\n2\nHEADER\n9\n$Omega\n0\nENDSEC\n0\nEOF\n');
  const junkPdf = Buffer.from('%PDF-1.4\nTOHLE NENI PDF Omega\n%%EOF\n');
  const junkPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('poskozene Omega data')]);
  const junkDwg = Buffer.concat([Buffer.from('AC1032'), Buffer.alloc(200, 0x5a)]);

  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const greqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => { greqs.push({ at: Date.now(), body: route.request().postData() || '' }); let id = null; try { id = JSON.parse(route.request().postData()).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  const ready = async () => { await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }); await p.waitForTimeout(1500); };
  const by = (op) => (x) => (rep(x).operation || '') === op + ' · path=gui';
  const check = async (label, op, code, n = 1) => {
    await waitFor(() => greqs.filter(by(op)).length >= n, 30000);
    const rs = greqs.filter(by(op));
    const r = rs[0] ? rep(rs[0]) : {};
    ok(rs.length === n && r.code === code && clean(rs[0].body), `${label}: ${rs.length} hlášení ${r.code || '-'} „${r.operation || '-'}“ (source=${r.source || '-'}, kind=${r.kind || '-'})`);
    return rs;
  };
  const afterRun = () => p.waitForTimeout(6500); // běh textu hlásí sám; GUI hlásí až po 5 s

  // 1) poškozený sdílený odkaz (otevření)
  await p.goto(BASE + '/cad#s=1d.AAAAAAAA', { waitUntil: 'networkidle', timeout: 240000 });
  await p.waitForTimeout(2500);
  ok(/nelze otevřít/.test(await p.locator('body').innerText()), 'odkaz: srozumitelné hlášení v GUI');
  await check('otevřít odkaz', 'otevřít odkaz', 'gui.open-failed');
  await p.screenshot({ path: S + 'gui-share.png' }).catch(() => {});

  // nová stránka bez odkazu
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await ready();
  await p.keyboard.press('Escape').catch(() => {});

  // 2) skica: Import DXF… s nečitelným DXF (dialog ukáže chybu)
  const openSketch = async () => {
    await p.getByRole('button', { name: 'Tvorba', exact: true }).click().catch(() => {});
    await p.getByRole('button', { name: /^Skica/ }).first().click().catch(() => {});
    await p.getByRole('button', { name: /Rovina XY/ }).click({ timeout: 4000 }).catch(() => {});
    let opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false);
    if (!opened) { await p.keyboard.press('s'); opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false); }
    await p.waitForTimeout(500);
    return opened;
  };
  ok(await openSketch(), 'skica otevřena');
  const importDxf = async () => {
    const fc = p.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null);
    await p.evaluate(() => { const b = [...document.querySelectorAll('[data-ribbon] button')].find((x) => (x.getAttribute('aria-label') || x.innerText).replace('▼', '').trim() === 'Import DXF…'); if (!b) throw new Error('tlačítko Import DXF…'); b.click(); });
    const ch = await fc;
    ok(!!ch, 'skica: Import DXF… otevřel výběr souboru');
    if (ch) await ch.setFiles({ name: 'Tajny-Zakaznik-Omega.dxf', mimeType: 'application/dxf', buffer: junkDxf });
    await p.waitForTimeout(1500);
  };
  await importDxf();
  ok(/ENTITIES/.test(await p.locator('body').innerText()), 'skica DXF: dialog ukazuje chybu čtení');
  await check('skica import DXF', 'skica import dxf', 'gui.sketch-failed');
  await p.screenshot({ path: S + 'gui-sketch-dxf.png' }).catch(() => {});
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  // 2b) stejná chyba podruhé → jen započteno
  await importDxf();
  await p.waitForTimeout(4000);
  ok(greqs.filter(by('skica import dxf')).length === 1, `skica import DXF podruhé: jen započteno (celkem ${greqs.filter(by('skica import dxf')).length})`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);

  // 3) skica: podklad z poškozeného PDF
  await p.locator('[data-sketch-underlay-file]').setInputFiles({ name: 'Tajny-Zakaznik-Omega.pdf', mimeType: 'application/pdf', buffer: junkPdf });
  await check('skica podklad', 'skica podklad', 'gui.sketch-failed');
  await p.screenshot({ path: S + 'gui-sketch-underlay.png' }).catch(() => {});
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');

  // 4) výkres: logo razítka z poškozeného PNG
  await p.evaluate(() => window.mncad.run('nový díl GuiV\nkvádr 40 30 10\nvýkres'));
  await p.waitForSelector('[data-title-panel]', { timeout: 120000 });
  await afterRun();
  await p.locator('[data-title-logo-input]').setInputFiles({ name: 'Tajny-Zakaznik-Omega.png', mimeType: 'image/png', buffer: junkPng });
  await check('výkres logo', 'výkres logo', 'gui.drawing-error');
  await p.screenshot({ path: S + 'gui-drawing-logo.png' }).catch(() => {});

  // 5) 2D: otevření poškozeného DWG
  await p.evaluate(() => window.mncad.run('2d nový GuiD'));
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await afterRun();
  await p.locator('[data-draft-file]').setInputFiles({ name: 'Tajny-Zakaznik-Omega.dwg', mimeType: 'application/octet-stream', buffer: junkDwg });
  await check('2d import', '2d import', 'gui.import-failed');
  await p.screenshot({ path: S + 'gui-draft-import.png' }).catch(() => {});

  // 6) textový běh se stejnou chybou NEhlásí přes path=gui (hlásí běh sám) – žádné gui hlášení navíc
  const before = greqs.length;
  await p.evaluate(() => window.mncad.run('nový díl GuiX\nkvádr 10 10 10')).catch(() => {});
  await p.waitForTimeout(3000);
  ok(greqs.slice(before).every((x) => !/path=gui/.test(rep(x).operation || '')), 'textový běh: žádné hlášení path=gui');

  const ops = new Set(greqs.map((x) => rep(x).operation).filter((o) => /path=gui/.test(o || '')));
  ok(ops.size >= 5, `alespoň 5 různých akcí GUI nahlášeno (${ops.size}: ${[...ops].join(' | ')})`);
  ok(greqs.every((x) => clean(x.body)), `všechna hlášení (${greqs.length}) bez názvů, cest a textu chyby`);
  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  fs.writeFileSync(S + 'gui-reports.json', JSON.stringify(greqs.map((x) => { let id = null; try { id = JSON.parse(x.body).p_request_id; } catch {} return { at: x.at, id, ...rep(x) }; }), null, 1));
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => b && b.close().catch(() => {}));
