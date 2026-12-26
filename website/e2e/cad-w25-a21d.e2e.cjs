// E2E vlna 25 kolo 7 (stopa a21d): A21 v aplikaci – konzole Textové příkazy a window.mncad.run.
//  - N3: změna „z Ø20 na Ø22“ ve STEJNÉM zadání jako původní rozměr → HOTOVO (dřív „díry Ø22: model 1×, zadání 2×“),
//    model se starým Ø20 → NESHODA;
//  - N2: zadání v cm s modelem v mm stejných čísel → NESHODA, správný model → HOTOVO a vypsaný převod jednotek;
//  - P2: závit M8 hloubka 10 → správný model HOTOVO, M10 → NESHODA (window.mncad.run);
//  - bod 4: „místo 40 bude 42“ nejednoznačné → K POTVRZENÍ, ne BLOKOVÁNO.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3971): E2E_BASE=http://127.0.0.1:3971 node e2e/cad-w25-a21d.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21d').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3971').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 240000 });
const proto = (t) => { const i = t.lastIndexOf('PROTOKOL PŘEDÁNÍ'); return i < 0 ? '' : t.slice(i); };
const stateOf = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav ([^\n]+)/.exec(proto(t)) || [])[1] || '?';

const ONE = 'zadání "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Změna: otvor zvětšit z Ø20 na Ø22. Materiál ocel."';
const flange = (n, d) => ['zakázka konec', `zakázka začít model "${n}"`, ONE, `nový díl "${n}"`, 'válec 60 12', `díra ${d} skrz v 0 0 12`, 'díra 6 skrz v 22 0 12', 'pole kruhové 6', 'výkres z modelu', 'předat'];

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

  // 1) N3 v konzoli: změna ve stejném zadání – model Ø22 HOTOVO, Ø20 NESHODA
  let log = await run(flange('Priruba A', 22).join('\n'));
  fs.writeFileSync(S + 'a21d-one-22.txt', log);
  ok(stateOf(log) === 'HOTOVO' && !/model 1×, zadání 2×/.test(proto(log)), `jedno zadání se změnou, model Ø22: stav ${stateOf(log)}`);
  await p.screenshot({ path: S + 'a21d-one-22.png' }).catch(() => {});
  log = await run(flange('Priruba B', 20).join('\n'));
  fs.writeFileSync(S + 'a21d-one-20.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO' && /díra Ø22 ze zadání/.test(proto(log)), `jedno zadání se změnou, model Ø20: stav ${stateOf(log)}, NESHODA Ø22`);

  // 2) N2: cm
  const CM = 'zadání "Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm. Materiál ocel."';
  log = await run(['zakázka konec', 'zakázka začít model "Deska U"', CM, 'nový díl "Deska U"', 'kvádr 8 5 1', 'díra 0,8 skrz v 2 2', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21d-cm-mm.txt', log);
  ok(stateOf(log) === 'BLOKOVÁNO' && /zadání 80 × 50 × 10/.test(proto(log)), `cm × model mm stejných čísel: stav ${stateOf(log)}`);
  log = await run(['zakázka konec', 'zakázka začít model "Deska V"', CM, 'nový díl "Deska V"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21d-cm-ok.txt', log);
  ok(stateOf(log) === 'HOTOVO' && /jednotky převedeny na mm/.test(log), `cm × správný model: stav ${stateOf(log)}, převod vypsán`);

  // 3) P2 přes window.mncad.run: závit
  const thr = (d) => p.evaluate((x) => window.mncad.run(['zakázka konec', 'zakázka začít model "Deska E"', 'zadání "Deska 80 × 50 × 10, závit M8 hloubka 10 v 40; 25. Materiál ocel."', 'nový díl "Deska E"', 'kvádr 80 50 10', x, 'výkres z modelu', 'předat'].join('\n')), d).then(String);
  const t1 = await thr('díra závit M8 hloubka 10 v 40 25');
  fs.writeFileSync(S + 'a21d-m8.txt', t1);
  ok(stateOf(t1) === 'HOTOVO', `window.mncad.run závit M8: stav ${stateOf(t1)}`);
  const t2 = await thr('díra závit M10 hloubka 10 v 40 25');
  fs.writeFileSync(S + 'a21d-m10.txt', t2);
  ok(stateOf(t2) === 'BLOKOVÁNO' && /závit M8 ze zadání: model má M10/.test(proto(t2)), `window.mncad.run závit M10: stav ${stateOf(t2)}`);

  // 4) bod 4: nejednoznačná změna bez Ø → K POTVRZENÍ
  log = await run(['zakázka konec', 'zakázka začít model "Deska A"', 'zadání "Deska 100 × 40 × 10, díra Ø8 skrz v 40; 20. Změna: místo 40 bude 42. Materiál ocel."', 'nový díl "Deska A"', 'kvádr 100 42 10', 'díra 8 skrz v 40 20', 'výkres z modelu', 'předat'].join('\n'));
  fs.writeFileSync(S + 'a21d-ambig.txt', log);
  ok(stateOf(log) === 'K POTVRZENÍ' && /neuvádí, kterého rozměru se týká/.test(proto(log)), `místo 40 bude 42 (nejednoznačné): stav ${stateOf(log)}`);

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
