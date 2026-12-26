// E2E vlna 25 kolo 8 (stopa a21e): A21 v aplikaci – konzole Textové příkazy a window.mncad.run.
//  - jednotka m: zadání v m s modelem v mm stejných čísel → NESHODA, správný model → HOTOVO;
//  - EN „two 6.6 dia through holes at 15,15 and 85,15“: druhá díra Ø8 → NESHODA, obě Ø6,6 → HOTOVO;
//  - díra „R4“ v zadání: model Ø4 → NESHODA (window.mncad.run);
//  - čísla bez jednotky v zadání s cm → K POTVRZENÍ s otázkou mm / cm;
//  - `kóta aN doplní zákazník poloha` → „?“ jen u polohy („poloha?“), stav K POTVRZENÍ.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3982): E2E_BASE=http://127.0.0.1:3982 node e2e/cad-w25-a21e.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3982').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 240000 });
const proto = (t) => { const i = t.lastIndexOf('PROTOKOL PŘEDÁNÍ'); return i < 0 ? '' : t.slice(i); };
const stateOf = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav ([^\n]+)/.exec(proto(t)) || [])[1] || '?';

let b = null;
(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const real = [];
  await ctx.route('**/__mncad_report', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });

  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  const input = p.locator('#agent-input');
  const out = p.locator('[data-agent-output]');
  const run = async (text, done = /(^|\n)J job=/) => {
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await p.waitForFunction((src) => { const o = document.querySelector('[data-agent-output]'); return !!o && new RegExp(src).test(o.textContent || ''); }, done.source, { timeout: 300000 });
    await p.waitForTimeout(300);
    return (await out.textContent()) || '';
  };

  const job = (n, brief, model) => ['zakázka konec', `zakázka začít model "${n}"`, `zadání "${brief}. Materiál ocel."`, `nový díl "${n}"`, ...model, 'výkres z modelu', 'předat'].join('\n');

  // 1) jednotka m
  let log = await run(job('Deska M1', 'Deska 0,2 × 0,1 × 0,01 m', ['kvádr 0,2 0,1 0,01']));
  fs.writeFileSync(S + 'a21e-m-bad.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO' && /NESHODA [1-9]/.test(proto(log)), `zadání v m × model stejných čísel: stav ${stateOf(log)}`);
  log = await run(job('Deska M2', 'Deska 0,2 × 0,1 × 0,01 m', ['kvádr 200 100 10']));
  fs.writeFileSync(S + 'a21e-m-ok.txt', log);
  ok(stateOf(log) === 'HOTOVO' && /m → mm/.test(log), `zadání v m × správný model: stav ${stateOf(log)}, převod vypsán`);
  await p.screenshot({ path: S + 'a21e-m-ok.png' }).catch(() => {});

  // 2) EN „two 6.6 dia … at 15,15 and 85,15“
  const EN = 'Plate 100 x 60 x 8 mm, two 6.6 dia through holes at 15,15 and 85,15';
  log = await run(job('Plate A', EN, ['kvádr 100 60 8', 'díra 6,6 skrz v 15 15', 'díra 8 skrz v 85 15']));
  fs.writeFileSync(S + 'a21e-en-bad.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO' && /NESHODA [1-9]/.test(proto(log)), `EN dvě Ø6,6, model Ø8: stav ${stateOf(log)}`);
  log = await run(job('Plate B', EN, ['kvádr 100 60 8', 'díra 6,6 skrz v 15 15', 'díra 6,6 skrz v 85 15']));
  fs.writeFileSync(S + 'a21e-en-ok.txt', log);
  ok(stateOf(log) === 'HOTOVO', `EN dvě Ø6,6, správný model: stav ${stateOf(log)}`);

  // 3) díra R4 přes window.mncad.run
  const t1 = await p.evaluate(() => window.mncad.run(['zakázka konec', 'zakázka začít model "Deska R"', 'zadání "Deska 80 × 50 × 10, díra R4 skrz v 20; 20. Materiál ocel."', 'nový díl "Deska R"', 'kvádr 80 50 10', 'díra 4 skrz v 20 20', 'výkres z modelu', 'předat'].join('\n'))).then(String);
  fs.writeFileSync(S + 'a21e-r4.txt', t1);
  ok(stateOf(t1) === 'BLOKOVÁNO' && /NESHODA [1-9]/.test(proto(t1)), `window.mncad.run díra R4, model Ø4: stav ${stateOf(t1)}`);

  // 4) čísla bez jednotky v zadání s cm
  log = await run(job('Deska X', 'Deska 8 × 5 × 1 cm, díra Ø8 skrz v 20; 20', ['kvádr 80 50 10', 'díra 8 skrz v 20 20']));
  fs.writeFileSync(S + 'a21e-mix.txt', log);
  ok(stateOf(log) === 'K POTVRZENÍ' && /čísla bez jednotky v zadání s jednotkou cm/.test(proto(log)), `smíšené jednotky: stav ${stateOf(log)}, otázka mm / cm`);

  // 5) „?“ jen u polohy
  log = await run(['zakázka konec', 'zakázka začít model "Deska Q"', 'zadání "Deska 160 × 100 × 10, 2× Ø6 H7 skrz v 40; 50 a 120; 50, tolerance polohy nezadána. Materiál ocel."', 'nový díl "Deska Q"', 'kvádr 160 100 10', 'díra 6 skrz v 40 50', 'díra 6 skrz v 120 50', 'výkres z modelu', 'výkres stav'].join('\n'), /(^|\n)J job=/);
  fs.writeFileSync(S + 'a21e-q-stav.txt', log);
  const id = (/\b(a\d+) 2× Ø6/.exec(log) || /\b(a\d+) Ø6/.exec(log) || [])[1];
  ok(!!id, `id kóty Ø6 ve výpisu (${id})`);
  if (id) {
    log = await run([`výkres tolerance ${id} H7`, `kóta ${id} doplní zákazník poloha`, 'předat'].join('\n'));

    fs.writeFileSync(S + 'a21e-q.txt', log);
    // otevřené body předání: jen R23 (K POTVRZENÍ); delší popis „(poloha?)“ může na listu překrýt obrys – to se hlásí
    // jako překryv (ne tiše) a je to jediný další přípustný bod
    const open = (/otevřené body \(\d+\): ([^\n]*)/.exec(proto(log)) || [])[1] || '';
    const onlyOverlap = stateOf(log) === 'BLOKOVÁNO' && /^(?:1\) )?překryvy na listu: .*(?:; |2\) )K POTVRZENÍ \(R23\)[^;]*$/.test(open);
    ok(/tolerance polohy dodá zákazník/.test(log) && (stateOf(log) === 'K POTVRZENÍ' || onlyOverlap), `kóta ${id} doplní zákazník poloha: stav ${stateOf(log)}${onlyOverlap ? ' (jen překryv popisu)' : ''}`);
    ok(/poloha\?/.test(log) && !/Ø6\? H7/.test(log), '„?“ jen u polohy, hodnota Ø6 bez „?“');
    await p.screenshot({ path: S + 'a21e-q.png' }).catch(() => {});
  }

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
