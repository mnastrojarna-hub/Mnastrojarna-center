// E2E vlna 25 kolo 6 (stopa a21c): A21 v aplikaci – konzole Textové příkazy a window.mncad.run.
//  - T05: zadání T01, model, pak změna slovy „Středový otvor zvětšit z Ø40 na Ø42 H7“, upravit, výkres přepočítat,
//    kóta aN změna → předat HOTOVO, ZMĚNA 1 (dřív NESHODA Ø40 a „Ø10: model 4×, zadání 8×“);
//  - změna zapsaná, model se starým Ø40 → NESHODA, BLOKOVÁNO (vyvracející případ se neoslabil);
//  - „4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky“ → HOTOVO bez „poloha díry – zadání ji neuvádí“;
//  - deska s tloušťkou 12 místo 10 (ver5 c01) přes window.mncad.run → BLOKOVÁNO.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3952): E2E_BASE=http://127.0.0.1:3952 node e2e/cad-w25-a21c.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21c').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3952').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 240000 });
const proto = (t) => { const i = t.lastIndexOf('PROTOKOL PŘEDÁNÍ'); return i < 0 ? '' : t.slice(i); };
const stateOf = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav ([^\n]+)/.exec(proto(t)) || [])[1] || '?';

const T01 = 'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3."';
const T01M = ['válec 120 12', 'válec 60 20 v 0 0 12', 'díra 40 skrz v 0 0', 'díra 10 skrz v 45 0', 'pole kruhové 4 osa Z v 0 0 0', 'materiál ČSN 11 523', 'výkres z modelu A3'];
const T05 = 'zadání "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny. Výchozí stav: příruba T01 (talíř Ø120 × 12, náboj Ø60, výška 32, 4× Ø10 skrz na Ø90). Materiál ocel."';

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

  // 1) T05 v konzoli: první běh – zakázka, T01, model, výkres; id kóty Ø42 po změně
  let log = await run(['zakázka začít model "Priruba A"', T01, 'nový díl "Priruba A"', ...T01M, 'předat'].join('\n'));
  ok(stateOf(log) === 'HOTOVO', `T01: stav ${stateOf(log)}`);
  log = await run([T05, 'upravit "Díra 1" diameter=42', 'výkres přepočítat', 'výkres stav'].join('\n'));
  const id = (/\b(a\d+) Ø42 skrz \(/.exec(log) || [])[1];
  ok(!!id, `kóta Ø42 po změně: ${id}`);
  log = await run([`výkres tolerance ${id} H7`, `kóta ${id} změna "Ø40→Ø42 H7, pokyn zákazníka"`, 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21c-t05.txt', log);
  // kolo 11 (a21h, záměrná změna – jako a21c-kernel T05): T05 jako DRUHÉ zadání = přepis zadání → K POTVRZENÍ „změnu zadání potvrdí zákazník“
  ok(stateOf(log) === 'K POTVRZENÍ' && /změnu zadání potvrdí zákazník/.test(proto(log)), `T05 změna z Ø40 na Ø42 (druhé zadání): stav ${stateOf(log)}`);
  ok(/ZMĚNA 1/.test(proto(log)) && !/NESHODA [1-9]/.test(proto(log)) && !/model 4×, zadání 8×/.test(proto(log)), 'T05: ZMĚNA 1, NESHODA 0, počet Ø10 se nesčítá');
  await p.screenshot({ path: S + 'a21c-t05.png' }).catch(() => {});

  // 2) změna zapsaná, model se starým Ø40 → NESHODA
  log = await run(['zakázka konec', 'zakázka začít model "Priruba B"', 'zadání "Příruba Ø120 × 12, středový otvor Ø40 skrz. Materiál ocel."', 'zadání "Změna: středový otvor zvětšit z Ø40 na Ø42. Materiál ocel."', 'nový díl "Priruba B"', 'válec 120 12', 'díra 40 skrz v 0 0', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21c-stary.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO' && /NESHODA \(A21\)[^\n]*díra Ø42 ze zadání/.test(proto(log)), `změna zapsaná, model Ø40: stav ${stateOf(log)}, NESHODA Ø42`);

  // 3) souměrně ke středu → HOTOVO
  log = await run(['zakázka konec', 'zakázka začít model "Deska S"', 'zadání "Deska 100 × 60 × 10, 4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky. Materiál ocel."', 'nový díl "Deska S"', 'kvádr 100 60 10', 'díra 8 skrz v 10 10', 'pole 2 rozteč 80 směr X 2 rozteč 40 směr Y', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21c-soumerne.txt', log);
  ok(stateOf(log) === 'HOTOVO' && /Rozměry proti zadání: doplněno agentem 0/.test(proto(log)) && !/zadání ji neuvádí/.test(proto(log)), `souměrně ke středu: stav ${stateOf(log)}, doplněno agentem 0`);

  // 4) window.mncad.run: ver5 c01 tloušťka 12 → BLOKOVÁNO
  const c01 = await p.evaluate(() => window.mncad.run([
    'zakázka konec', 'zakázka začít model "Deska C"', 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', 'nový díl "Deska C"', 'kvádr 80 50 12', 'díra 8 skrz v 20 20', 'výkres z modelu', 'předat',
  ].join('\n'))).then(String);
  fs.writeFileSync(S + 'a21c-c01.txt', c01);
  ok(stateOf(c01) === 'BLOKOVÁNO' && /10 ≠ 12/.test(proto(c01)), `window.mncad.run c01: stav ${stateOf(c01)}`);

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
