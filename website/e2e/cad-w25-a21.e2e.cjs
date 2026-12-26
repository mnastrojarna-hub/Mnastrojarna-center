// E2E vlna 25 kolo 5 (stopa a21): A21 v aplikaci – konzole Textové příkazy a window.mncad.run.
//  - deska podle zadání (80 × 50 × 10, díra Ø8 v 20; 20) → předat HOTOVO;
//  - tloušťka 12 místo zadaných 10 → NESHODA (A21), předání BLOKOVÁNO, ✗ handover.brief-mismatch;
//  - díra Ø5, kterou zadání nezná → K POTVRZENÍ „doplněno agentem“;
//  - `kóta aN odvozeno "20 − 8"` (poloha − průměr) u tloušťky 12 zdroj není – NESHODA zůstane a protokol uvede důvod;
//  - zkušební příruba (talíř Ø120 × 12, náboj, 4× Ø10 na roztečné Ø90) přes window.mncad.run → HOTOVO.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3942): E2E_BASE=http://127.0.0.1:3942 node e2e/cad-w25-a21.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3942').replace(/\/$/, '');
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
  const run = async (text) => {
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await p.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 300000 });
    await p.waitForTimeout(300);
    return (await out.textContent()) || '';
  };
  const DESKA = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."';
  // každý případ je vlastní zakázka: běžící zakázku nejdřív ukončit (druhé „zakázka začít“ na běžící zakázce je ✗ job.active)
  const job = (n) => (n === 'A' ? '' : 'zakázka konec\n') + `zakázka začít model "Deska ${n}"`;

  // 1) přesně podle zadání → HOTOVO
  let log = await run([job('A'), DESKA, 'nový díl "Deska A"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'výkres z modelu', 'výkres dokótovat', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21-hotovo.txt', log);
  ok(stateOf(log) === 'HOTOVO' && /Rozměry proti zadání: doplněno agentem 0/.test(proto(log)), `deska podle zadání: stav ${stateOf(log)}, doplněno agentem 0`);

  // 2) tloušťka 12 místo 10 → NESHODA, BLOKOVÁNO
  log = await run([job('B'), DESKA, 'nový díl "Deska B"', 'kvádr 80 50 12', 'díra 8 skrz v 20 20', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21-neshoda.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO', `tloušťka 12 ≠ 10: stav ${stateOf(log)}`);
  ok(/NESHODA \(A21\): výslovně zadaný rozměr má model jinak: rozměry tělesa: zadání 80 × 50 × 10, model 80 × 50 × 12/.test(proto(log)), 'protokol: NESHODA (A21) rozměry tělesa 10 ≠ 12');
  ok(/handover\.brief-mismatch/.test(log), '✗ handover.brief-mismatch v konzoli');
  await p.screenshot({ path: S + 'a21-neshoda.png' }).catch(() => {});

  // 3) díra Ø5 navíc → K POTVRZENÍ doplněno agentem
  log = await run([job('C'), DESKA, 'nový díl "Deska C"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'díra 5 skrz v 60 30', 'výkres z modelu', 'výkres dokótovat', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21-navic.txt', log);
  ok(stateOf(log) === 'K POTVRZENÍ' && /doplněno agentem \(není v zadání\):[^\n]*díra Ø5 v 60; 30 – zadání ji nezná/.test(proto(log)), `díra Ø5 navíc: stav ${stateOf(log)}, doplněno agentem`);

  // 4) „odvozeno 20 − 8“ není zdroj
  log = await run([job('D'), DESKA, 'nový díl "Deska D"', 'kvádr 80 50 12', 'díra 8 skrz v 20 20', 'výkres z modelu', 'výkres stav'].join('\n'));
  const id = (/\b(a\d+) 12 \(/.exec(log) || [])[1];
  if (id) {
    log = await run([`kóta ${id} odvozeno "20 − 8"`, 'předat'].join('\n'));
    fs.writeFileSync(S + 'a21-odvozeno.txt', log);
    ok(stateOf(log) !== 'HOTOVO' && /odvození neodpovídá zadání – sčítá \/ odečítá průměr s délkou nebo polohou/.test(proto(log)), `odvozeno „20 − 8“: stav ${stateOf(log)}, důvod v protokolu`);
  } else ok(false, 'kóta 12 na listu nenalezena');

  // 5) window.mncad.run: zkušební příruba s plným zadáním → HOTOVO
  const t01 = await p.evaluate(() => window.mncad.run([
    'zakázka konec', 'zakázka začít model "Priruba"',
    'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523."',
    'nový díl "Priruba"', 'válec 120 12', 'válec 60 20 v 0 0 12', 'díra 40 skrz v 0 0', 'díra 10 skrz v 45 0', 'pole kruhové 4 osa Z v 0 0 0', 'materiál ČSN 11 523', 'výkres z modelu A3', 'předat',
  ].join('\n'))).then(String);
  fs.writeFileSync(S + 'a21-t01.txt', t01);
  ok(stateOf(t01) === 'HOTOVO' && !/NESHODA \(A21\)/.test(t01), `window.mncad.run příruba: stav ${stateOf(t01)}`);

  await p.screenshot({ path: S + 'a21-console.png' }).catch(() => {});
  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
