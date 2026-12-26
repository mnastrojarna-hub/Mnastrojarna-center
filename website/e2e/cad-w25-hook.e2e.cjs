// Vlna 25, kolo 3, stopa hook (HL-1 zbytek): chyba jiné akce GUI než stavby prvku (import poškozeného souboru)
// → automatické hlášení s path=gui na místním podvrženém příjmu, bez názvů souborů a dílů; stejná chyba podruhé
// se jen započte (žádné nové hlášení), jiný formát = nový otisk. Nic na skutečný příjem (supabase.co / mnastrojarna.cz).
// Spuštění: E2E_BASE=http://127.0.0.1:3922 node e2e/cad-w25-hook.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-hook').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3922').replace(/\/$/, '');
const SECRET = ['Tajny', 'Zakaznik', 'Omega', '.step', '.stl', '://', '/home/', '/tmp/'];
// název souboru je v hlášení nahrazený „<name>“; samotná přípona za ním nic neprozrazuje
const clean = (body) => !SECRET.some((s) => body.replace(/<name>\.(step|stl)/g, '<name>').includes(s));
const rep = (x) => { try { return JSON.parse(x.body).p_report || {}; } catch { return {}; } };
const waitFor = async (pred, ms) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 200)); return pred(); };

(async () => {
  const badStep = S + 'Tajny-Zakaznik-Omega.step';
  fs.writeFileSync(badStep, 'ISO-10303-21;\nHEADER;\nTOHLE NENI STEP Omega\nEND-ISO-10303-21;\n');
  const badStl = S + 'Tajny-Zakaznik-Omega.stl';
  fs.writeFileSync(badStl, 'solid Omega\n facet normal x y z\n  nesmysl\nendsolid\n');

  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const greqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => { greqs.push({ at: Date.now(), body: route.request().postData() || '' }); let id = null; try { id = JSON.parse(route.request().postData()).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1500);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const imp = (x) => rep(x).code === 'gui.import-failed';
  const closeNotice = async () => { for (const n of ['OK', 'Zavřít']) { const bt = p.getByRole('button', { name: n, exact: true }).first(); if (await bt.isVisible().catch(() => false)) { await bt.click().catch(() => {}); await p.waitForTimeout(400); } } await p.keyboard.press('Escape').catch(() => {}); };
  const openBad = async (f) => { await p.locator('header input[type=file]').first().setInputFiles(f); await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(1500); };

  // 1) poškozený STEP přes Otevřít
  let t0 = Date.now();
  await openBad(badStep);
  await waitFor(() => greqs.some(imp), 60000);
  const r1 = greqs.filter(imp);
  ok(r1.length === 1 && r1[0].at - t0 < 60000, `import STEP: chyba → 1 hlášení gui.import-failed za ${r1[0] ? r1[0].at - t0 : '-'} ms`);
  if (r1[0]) {
    const r = rep(r1[0]);
    ok(/path=gui/.test(r.operation || '') && /^import step /.test(r.operation || ''), `import STEP: operace „${r.operation}“ (source=${r.source}, kind=${r.kind})`);
    ok(clean(r1[0].body), 'import STEP: tělo bez názvu souboru, dílu a cesty');
  }
  await p.screenshot({ path: S + 'hook-import-step.png' }).catch(() => {});
  await closeNotice();

  // 2) stejný soubor znovu → stejný otisk, žádné nové hlášení
  await openBad(badStep);
  await p.waitForTimeout(5000);
  ok(greqs.filter(imp).length === 1, `import STEP podruhé: jen započteno (hlášení gui.import-failed celkem ${greqs.filter(imp).length})`);
  await closeNotice();

  // 3) jiný formát (STL) → nový otisk
  t0 = Date.now();
  await openBad(badStl);
  await waitFor(() => greqs.filter(imp).length >= 2, 60000);
  const r3 = greqs.filter(imp)[1];
  ok(!!r3 && /^import stl /.test(rep(r3).operation || '') && clean(r3.body), `import STL: nové hlášení „${r3 ? rep(r3).operation : '-'}“`);
  await closeNotice();

  ok(greqs.every((x) => clean(x.body)), `všechna hlášení (${greqs.length}) bez názvů a cest${greqs.filter((x) => !clean(x.body)).map((x) => `\n   ${SECRET.filter((s) => x.body.includes(s)).join(' ')}: ${x.body.slice(0, 1500)}`).join('')}`);
  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  fs.writeFileSync(S + 'hook-reports.json', JSON.stringify(greqs.map((x) => { let id = null; try { id = JSON.parse(x.body).p_request_id; } catch {} return { at: x.at, id, ...rep(x) }; }), null, 1));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
