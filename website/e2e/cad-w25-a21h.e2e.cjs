// Vlna 25 kolo 11 (A21, stopa a21h) v prohlížeči (konzole agenta a window.mncad.run):
//  - revize / „instead“ / relativní změna / vypuštění díry – starý model není HOTOVO, správný model HOTOVO;
//  - obecná pojistka: věta zadání s rozměrem, kterou kontrola nepřečetla → K POTVRZENÍ se seznamem nepřečtených vět;
//  - přepis zadání druhým zadáním → K POTVRZENÍ „změnu zadání potvrdí zákazník“; pokyn ke změně v jednom zadání HOTOVO;
//  - DE složeniny („zwei Durchgangsbohrungen Ø9“) HOTOVO;
//  - Z3: hodnota z přepsané úpravy (17,7) se už nehlásí jako doplněná agentem.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3982): E2E_BASE=http://127.0.0.1:3982 node e2e/cad-w25-a21h.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21h').replace(/\/?$/, '/');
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

  const job = (n, briefs, model, tail = ['výkres z modelu', 'výkres dokótovat', 'předat']) => ['zakázka konec', `zakázka začít model "${n}"`, ...briefs.map((x) => `zadání "${x}. Materiál ocel."`), `nový díl "${n}"`, ...model, ...tail].join('\n');
  // [název, zadání, model, čekaný stav ('NOT' = cokoli kromě HOTOVO), vzor v protokolu]
  const C = [
    ['Deska R1', ['Deska 80 × 50 × 10 s dírou Ø8 skrz v 20; 25. Revize: tloušťka 12.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO'],
    ['Deska R2', ['Deska 80 × 50 × 10 s dírou Ø8 skrz v 20; 25. Revize: tloušťka 12.'], ['kvádr 80 50 12', 'díra 8 skrz v 20 25'], 'HOTOVO'],
    ['Plate I1', ['Plate 80 x 50 x 10 with through hole Ø8 at 20; 25 - make it 12 thick instead.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO'],
    ['Plate I2', ['Plate 80 x 50 x 10 with through hole Ø8 at 20; 25 - make it 12 thick instead.'], ['kvádr 80 50 12', 'díra 8 skrz v 20 25'], 'HOTOVO'],
    ['Deska L1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Délku prodloužit o 10 mm.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO'],
    ['Deska L2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Délku prodloužit o 10 mm.'], ['kvádr 90 50 10', 'díra 8 skrz v 20 25'], 'HOTOVO'],
    ['Deska V1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25 – díru vypustit.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO', /vypouští/],
    ['Deska V2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25 – díru vypustit.'], ['kvádr 80 50 10'], 'HOTOVO'],
    ['Deska N1', ['Deska 80 × 50 × 10. Zákazník by chtěl raději 12 tlustou.'], ['kvádr 80 50 10'], 'K POTVRZENÍ', /nepřečten/],
    ['Deska N2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Dodat 5 ks do 14 dnů, cena do 300 Kč, měřítko 1:1.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'HOTOVO'],
    ['Platte D', ['Platte 100 × 60 × 8, zwei Durchgangsbohrungen Ø9 bei 15; 30 und 85; 30'], ['kvádr 100 60 8', 'díra 9 skrz v 15 30', 'díra 9 skrz v 85 30'], 'HOTOVO'],
    ['Deska J', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díru zvětšit z Ø8 na Ø10.'], ['kvádr 80 50 10', 'díra 10 skrz v 20 25'], 'HOTOVO'],
    ['Deska Z', ['Deska 80 × 50 × 10', 'Deska 80 × 50 × 12'], ['kvádr 80 50 12'], 'K POTVRZENÍ', /změnu zadání potvrdí zákazník/],
  ];
  for (const [n, briefs, model, want, re] of C) {
    const log = await run(job(n, briefs, model));
    fs.writeFileSync(S + `a21h-${n.replace(/\s+/g, '-')}.txt`, log);
    const st = stateOf(log);
    const good = (want === 'NOT' ? st !== 'HOTOVO' && st !== '?' : st === want) && (!re || re.test(proto(log)));
    ok(good, `${n} „${briefs.join(' | ')}“: stav ${st} (čeká se ${want === 'NOT' ? 'ne HOTOVO' : want}${re ? ' + ' + re.source : ''})`);
  }
  await p.screenshot({ path: S + 'a21h-konzole.png' }).catch(() => {});

  // Z3 přes window.mncad.run: přepsaná úprava polohy (17,7 → 20) se nehlásí jako doplněná agentem
  const z3 = ['zakázka konec', 'zakázka začít model "Deska Z3"', 'zadání "Deska 80 × 50 × 20, díra Ø8 skrz v 20; 25. Materiál ocel."', 'nový díl "Deska Z3"', 'kvádr 80 50 20', 'díra 8 skrz v 20 25', 'upravit "Díra 1" position=20;25;17,7', 'upravit "Díra 1" position=20;25;20', 'výkres z modelu', 'výkres dokótovat', 'předat'];
  const t = await p.evaluate((s) => window.mncad.run(s), z3.join('\n')).then(String);
  fs.writeFileSync(S + 'a21h-z3.txt', t);
  ok(stateOf(t) === 'HOTOVO' && !/17,7/.test(proto(t)), `Z3: stav ${stateOf(t)}, 17,7 v protokolu ${/17,7/.test(proto(t))}`);

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
