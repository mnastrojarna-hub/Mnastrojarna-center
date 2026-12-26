// Vlna 25 kolo 12 (A21, stopa a21i) v prohlížeči (konzole agenta a window.mncad.run):
//  - relativní posun díry se směrem („o 10 mm doprava“) – nezměněný model BLOKOVÁNO, posunutý HOTOVO; bez směru K POTVRZENÍ;
//  - další díra bez Ø („Add a second identical hole at 60; 20“) – jedna díra BLOKOVÁNO, dvě HOTOVO;
//  - změna materiálu („Materiál nově AlMg3“, „Werkstoff ändert sich auf 1.4301“) – starý materiál BLOKOVÁNO, nový HOTOVO;
//  - „Tloušťku navýšit o 2 mm“ se správným modelem HOTOVO;
//  - pojmenovaný prvek bez nativní podpory (Hirth, rýhování) → K POTVRZENÍ „…který MNCAD nativně nemá“.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3992): E2E_BASE=http://127.0.0.1:3992 node e2e/cad-w25-a21i.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21i').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3992').replace(/\/$/, '');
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

  const job = (n, briefs, model, tail = ['výkres z modelu', 'výkres dokótovat', 'předat']) => ['zakázka konec', `zakázka začít model "${n}"`, ...briefs.map((x) => `zadání "${x}. Materiál ocel."`), `nový díl "${n}"`, ...model, ...tail].join('\n');
  // [název, zadání, model, čekaný stav ('NOT' = cokoli kromě HOTOVO), vzor v protokolu]
  const C = [
    ['Deska P1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm doprava.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20'], 'BLOKOVÁNO'],
    ['Deska P2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm doprava.'], ['kvádr 80 50 10', 'díra 8 skrz v 30 20'], 'HOTOVO'],
    ['Deska P3', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm.'], ['kvádr 80 50 10', 'díra 8 skrz v 30 20'], 'K POTVRZENÍ', /jednoznačný směr posunu/],
    ['Plate A1', ['Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second identical hole at 60; 20.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20'], 'BLOKOVÁNO'],
    ['Plate A2', ['Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second identical hole at 60; 20.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20', 'díra 8 skrz v 60 20'], 'HOTOVO'],
    ['Deska M1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20, materiál S235. Materiál nově AlMg3.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20', 'materiál S235'], 'BLOKOVÁNO', /materiál: zadání AlMg3/],
    ['Deska M2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20, materiál S235. Materiál nově AlMg3.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20', 'materiál AlMg3'], 'HOTOVO'],
    ['Platte W1', ['Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20, Werkstoff S235. Werkstoff ändert sich auf 1.4301.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 20', 'materiál S235'], 'BLOKOVÁNO'],
    ['Deska T', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Tloušťku navýšit o 2 mm.'], ['kvádr 80 50 12', 'díra 8 skrz v 20 20'], 'HOTOVO'],
    ['Kotouc H', ['Kotouč Ø80 × 10 s Hirthovým ozubením na horním čele.'], ['válec 80 10'], 'K POTVRZENÍ', /který MNCAD nativně nemá/],
    ['Valec R', ['Válec Ø20 × 30, rýhování RAA 1 na plášti.'], ['válec 20 30'], 'K POTVRZENÍ', /„rýhování“, který MNCAD nativně nemá/],
  ];
  for (const [n, briefs, model, want, re] of C) {
    const log = await run(job(n, briefs, model));
    fs.writeFileSync(S + `a21i-${n.replace(/\s+/g, '-')}.txt`, log);
    const st = stateOf(log);
    const good = (want === 'NOT' ? st !== 'HOTOVO' && st !== '?' : st === want) && (!re || re.test(proto(log)));
    ok(good, `${n} „${briefs.join(' | ')}“: stav ${st} (čeká se ${want === 'NOT' ? 'ne HOTOVO' : want}${re ? ' + ' + re.source : ''})`);
  }
  await p.screenshot({ path: S + 'a21i-konzole.png' }).catch(() => {});

  // totéž přes window.mncad.run: relativní posun doleva (správný model HOTOVO)
  const api = ['zakázka konec', 'zakázka začít model "Deska API"', 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 30; 20. Díru posunout o 10 mm doleva. Materiál ocel."', 'nový díl "Deska API"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'výkres z modelu', 'výkres dokótovat', 'předat'];
  const t = await p.evaluate((s) => window.mncad.run(s), api.join('\n')).then(String);
  fs.writeFileSync(S + 'a21i-api.txt', t);
  ok(stateOf(t) === 'HOTOVO', `window.mncad.run posun doleva: stav ${stateOf(t)}`);

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
