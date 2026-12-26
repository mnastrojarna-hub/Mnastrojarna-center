// Vlna 25 kolo 9 (A21, stopa a21f – nálezy V8-3 / V8-4 / V8-5 ověření kola 8) v prohlížeči (konzole agenta a window.mncad.run):
//  - změna „tloušťka bude 12“: model 10 → NESHODA (BLOKOVÁNO), model 12 → HOTOVO;
//  - tolerance ze zadání H7 × výkres H8 → NESHODA; materiál EN AW-6082 × S235JR → NESHODA;
//  - zahloubení Ø15 hloubky 9 (model 9) → HOTOVO; „deska … celková výška 45“ → HOTOVO; „1 200 × 300 × 20“ → HOTOVO;
//  - „Plate 4 x 2 x 1/2 in“ (model 12,7) → HOTOVO; „25 mm od levé hrany a 15 mm od spodní hrany“ → HOTOVO / NESHODA;
//  - kapsa „uprostřed“ → HOTOVO; DE „bei 10/10“ → HOTOVO (window.mncad.run).
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3962): E2E_BASE=http://127.0.0.1:3962 node e2e/cad-w25-a21f.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21f').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3962').replace(/\/$/, '');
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

  const job = (n, brief, model, tail = ['výkres z modelu', 'výkres dokótovat', 'předat']) => ['zakázka konec', `zakázka začít model "${n}"`, `zadání "${brief}. Materiál ocel."`, `nový díl "${n}"`, ...model, ...tail].join('\n');
  const C = [
    ['Deska T1', 'Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12.', ['kvádr 70 70 10'], 'BLOKOVÁNO', /12 ≠ 10/],
    ['Deska T2', 'Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12.', ['kvádr 70 70 12'], 'HOTOVO'],
    ['Deska H8', 'Deska 60 × 60 × 10, středová díra Ø10 H7 skrz', ['kvádr 60 60 10', 'díra 10 skrz v 30 30', 'výkres z modelu', 'výkres tolerance Ø10 H8'], 'BLOKOVÁNO', /tolerance Ø10: zadání H7, výkres H8/],
    ['Desticka', 'Destička 40 × 30 × 5 z hliníku EN AW-6082', ['kvádr 40 30 5', 'materiál S235JR'], 'BLOKOVÁNO', /materiál: zadání EN AW-6082, model S235JR/],
    ['Deska Z', 'Deska 60 × 40 × 12, díra Ø8,5 skrz se zahloubením Ø15 hloubky 9 v 15; 20', ['kvádr 60 40 12', 'díra 8,5 skrz v 15 20 zahloubení 15 9'], 'HOTOVO'],
    ['Podstavec', 'Podstavec: deska 80 × 80 × 10, na ní čtvercový sloupek 30 × 30 uprostřed, celková výška 45', ['kvádr 80 80 10', 'kvádr 30 30 35 v 25 25 10'], 'HOTOVO'],
    ['Deska K', 'Deska 1 200 × 300 × 20', ['kvádr 1200 300 20'], 'HOTOVO'],
    ['Plate', 'Plate 4 x 2 x 1/2 in', ['kvádr 101,6 50,8 12,7'], 'HOTOVO'],
    ['Deska E1', 'Deska 90 × 50 × 8, díra Ø7 skrz 25 mm od levé hrany a 15 mm od spodní hrany', ['kvádr 90 50 8', 'díra 7 skrz v 25 15'], 'HOTOVO'],
    ['Deska E2', 'Deska 90 × 50 × 8, díra Ø7 skrz 25 mm od levé hrany a 15 mm od spodní hrany', ['kvádr 90 50 8', 'díra 7 skrz v 25 20'], 'BLOKOVÁNO', /poloha díry Ø7/],
    ['Deska P', 'Deska 100 × 60 × 15, vybrání 20 × 20 hloubky 5 uprostřed horní plochy', ['kvádr 100 60 15', 'kvádr 20 20 10 střed v 50 30 15 odebrat'], 'HOTOVO'],
  ];
  for (const [n, brief, model, want, why] of C) {
    const log = await run(job(n, brief, model));
    fs.writeFileSync(S + `a21f-${n.replace(/\s+/g, '-')}.txt`, log);
    ok(stateOf(log) === want && (!why || why.test(proto(log))), `${n} „${brief}“: stav ${stateOf(log)} (čeká se ${want})`);
  }
  await p.screenshot({ path: S + 'a21f-konzole.png' }).catch(() => {});

  // DE „bei 10/10“ přes window.mncad.run (agentní API)
  const t1 = await p.evaluate(() => window.mncad.run(['zakázka konec', 'zakázka začít model "Platte"', 'zadání "Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10. Materiál ocel."', 'nový díl "Platte"', 'kvádr 90 45 8', 'díra 6 skrz v 10 10', 'výkres z modelu', 'výkres dokótovat', 'předat'].join('\n'))).then(String);
  fs.writeFileSync(S + 'a21f-bei.txt', t1);
  ok(stateOf(t1) === 'HOTOVO', `window.mncad.run „bei 10/10“, model 10; 10: stav ${stateOf(t1)}`);
  const t2 = await p.evaluate(() => window.mncad.run(['zakázka konec', 'zakázka začít model "Platte 2"', 'zadání "Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10. Materiál ocel."', 'nový díl "Platte 2"', 'kvádr 90 45 8', 'díra 6 skrz v 10 12', 'výkres z modelu', 'výkres dokótovat', 'předat'].join('\n'))).then(String);
  ok(stateOf(t2) === 'BLOKOVÁNO' && /NESHODA [1-9]/.test(proto(t2)), `window.mncad.run „bei 10/10“, model 10; 12: stav ${stateOf(t2)}`);

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
