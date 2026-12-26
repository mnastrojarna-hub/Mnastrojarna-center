// Vlna 25 kolo 10 (A21, stopa a21g) v prohlížeči (konzole agenta a window.mncad.run):
//  - změny zadání obecně: „šířka bude nakonec 55“, „místo díry Ø8 bude Ø10“, „Změna: díru posunout na 30; 25“, EN „change … to“
//    – starý model NESHODA (BLOKOVÁNO), správný HOTOVO;
//  - druhé zadání v zakázce (V9-7): ⚠ kit.brief-changed „tloušťka 8 → 12“, zpráva „Změny zadání“, J brief=changed:1;
//  - zaoblení R5 ze zadání × model R3 → NESHODA;
//  - díra Ø6 ↧10 v čele s drážkami: měřit díry hloubka 10 od roviny vstupu, ne 9,733; odsazení skici řezu 19 není doplněno agentem.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :3972): E2E_BASE=http://127.0.0.1:3972 node e2e/cad-w25-a21g.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-a21g').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3972').replace(/\/$/, '');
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
  const C = [
    ['Deska S1', ['Deska 80 × 50 × 10. Pozor, šířka bude nakonec 55.'], ['kvádr 80 50 10'], 'BLOKOVÁNO'],
    ['Deska S2', ['Deska 80 × 50 × 10. Pozor, šířka bude nakonec 55.'], ['kvádr 80 55 10'], 'HOTOVO'],
    ['Deska M1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Místo díry Ø8 bude Ø10 v 20; 25.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO'],
    ['Deska M2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Místo díry Ø8 bude Ø10 v 20; 25.'], ['kvádr 80 50 10', 'díra 10 skrz v 20 25'], 'HOTOVO'],
    ['Deska P1', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díru posunout na 30; 25.'], ['kvádr 80 50 10', 'díra 8 skrz v 20 25'], 'BLOKOVÁNO'],
    ['Deska P2', ['Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díru posunout na 30; 25.'], ['kvádr 80 50 10', 'díra 8 skrz v 30 25'], 'HOTOVO'],
    ['Plate C', ['Plate 80 x 50 x 10, hole Ø8 through at 20; 25. Change hole Ø8 to Ø10.'], ['kvádr 80 50 10', 'díra 10 skrz v 20 25'], 'HOTOVO'],
    ['Block R', ['Block 60 x 40 x 20, corner radius R5 on all vertical edges'], ['kvádr 60 40 20', 'zaoblit 3 hrany svislé'], 'BLOKOVÁNO'],
    ['Block R5', ['Block 60 x 40 x 20, corner radius R5 on all vertical edges'], ['kvádr 60 40 20', 'zaoblit 5 hrany svislé'], 'HOTOVO'],
  ];
  for (const [n, briefs, model, want] of C) {
    const log = await run(job(n, briefs, model));
    fs.writeFileSync(S + `a21g-${n.replace(/\s+/g, '-')}.txt`, log);
    ok(stateOf(log) === want, `${n} „${briefs.join(' | ')}“: stav ${stateOf(log)} (čeká se ${want})`);
  }
  // V9-7: druhé zadání v téže zakázce
  const rb = await run(job('Deska Z', ['Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15.'], ['kvádr 50 30 12', 'díra 6 skrz v 10 15', 'zadání "Deska 50 × 30 × 12, díra Ø6 skrz v 10; 15. Materiál ocel."']));
  fs.writeFileSync(S + 'a21g-rebrief.txt', rb);
  ok(/⚠ [^\n]*zadání změněno proti dřívějšímu zadání zakázky: tloušťka 8 → 12/.test(rb) && /kit\.brief-changed/.test(rb), 'druhé zadání: ⚠ kit.brief-changed „tloušťka 8 → 12“');
  ok(/Změny zadání \(1\):\s*1\) zadání č\. 2 přepsalo: tloušťka 8 → 12/.test(rb), 'zpráva: oddíl Změny zadání');
  // vlna 25 kolo 11 (a21h, záměrná změna): přepis zadání druhým zadáním = K POTVRZENÍ (změnu zadání potvrdí zákazník)
  ok(stateOf(rb) === 'K POTVRZENÍ' && /změnu zadání potvrdí zákazník/.test(rb), `druhé zadání, model 12: stav ${stateOf(rb)}`);
  ok(/brief=changed:1/.test(rb), 'J: brief=changed:1');
  await p.screenshot({ path: S + 'a21g-konzole.png' }).catch(() => {});

  // T04 (syntetický náboj) přes window.mncad.run: hloubka díry od roviny vstupu, odsazení skici řezu pomocné
  const hub = ['zakázka konec', 'zakázka začít model "Naboj"', 'zadání "Náboj rotací profilu v rovině XZ: (20,0) (120,0) (120,12) (40,50) (40,70) (20,70), osa Z. Hirth: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje. 2× Ø6 hloubka 10 na roztečné kružnici Ø60. Materiál ocel."', 'nový díl "Naboj"', 'skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít', 'rotovat 360 osa Z', 'skica YZ odsazení 19: čára -3 70 3 70 0 67 uzavřít', 'vysunout 22 odebrat', 'pole kruhové 36 osa Z', 'díra 6 hloubka 10 v 30 0 70', 'pole kruhové 2 osa Z', 'měřit díry', 'výkres z modelu', 'výkres dokótovat', 'předat'];
  const t = await p.evaluate((s) => window.mncad.run(s), hub.join('\n')).then(String);
  fs.writeFileSync(S + 'a21g-naboj.txt', t);
  ok(/D2 Ø 6 mm: vstup \[30; 0; 70\] · slepá, hloubka 10 mm/.test(t) && !/hloubka 9,733/.test(t), 'měřit díry: hloubka 10 od roviny vstupu (ne 9,733)');
  ok(!/doplněno agentem \(není v zadání\):[^\n]*\b19\b/.test(t), 'odsazení skici řezu 19 není doplněno agentem');

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
