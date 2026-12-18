// Vlna 25, kolo 15, stopa drw6 – v prohlížeči (window.mncad.run = konzole Textové příkazy; žádná síť na skutečné úložiště
// ani produkci – požadavky na supabase.co / mnastrojarna.cz se ruší a počítají):
//  1) bod 6+8: náboj (veřejné zadání T04, syntetický) – dokótovat dá polohu 2 děr pole roztečnou kružnicí Ø60, ne „70“;
//     díra osou v drážce čela = ℹ (hloubka od čela)
//  2) bod 7: nápověda tahák obsahuje `předat blokováno "…"` a `kóta a2 doplní zákazník poloha`
//  3) bod 4: `zakázka stav` po předání – řádek „verdikty:“ nese příkaz/těleso/původ/export/odkaz jako J
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:4023 node e2e/cad-w25-drw6.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-drw6').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4023').replace(/\/$/, '');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function open(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  const real = [];
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await open(ctx);
  p.on('pageerror', (e) => errs.push(e.message));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const HUB = [
    'nový díl "Náboj"',
    'skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít', 'rotovat 360 osa Z',
    'díra 8 skrz polárně Ø216 11,25', 'pole kruhové 16 osa Z v 0 0 0',
    'skica YZ odsazení 20: čára -3 70 3 70 0 67 uzavřít', 'vysunout 20 odebrat', 'pole kruhové 36 osa Z v 0 0 0',
    'díra 6 hloubka 10 v 30 0', 'pole kruhové 2 osa Z v 0 0 0',
  ];

  await step('t04', async () => {
    const r = await run(['zakázka konec', ...HUB, 'výkres A0 pohledy přední,horní,iso', 'výkres řez XZ', 'výkres dokótovat'].join('\n'));
    fs.writeFileSync(S + 't04.txt', r);
    const fill = (/doplněno kót: .*$/m.exec(r) || [''])[0];
    ok(/a\d+ Ø60 \(poloha Díra 2 – X 30\)/.test(fill), `bod 6: poloha Díra 2 roztečnou kružnicí Ø60 (${fill.slice(0, 160)})`);
    ok(!/a\d+ 70 \(poloha Díra 2/.test(fill), 'bod 6: žádná délková 70 přes středovou díru');
    ok(/ℹ díra v \[30; 0\] začíná na čele 70 .*drážka \/ prohlubeň/.test(r), 'bod 8: ℹ díra osou v drážce čela');
  });

  await step('tahak', async () => {
    const r = await run('nápověda tahák');
    fs.writeFileSync(S + 'tahak.txt', r);
    ok(r.includes('`předat blokováno "…"`'), 'bod 7: tahák – předat blokováno "…"');
    ok(r.includes('`kóta a2 doplní zákazník poloha`'), 'bod 7: tahák – kóta a2 doplní zákazník poloha');
  });

  await step('stav', async () => {
    const r0 = await run(['zakázka konec', 'nový díl "Deska S"', 'zakázka začít model "Deska S"', 'zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15."', 'kvádr 50 30 8', 'díra 6 skrz v 10 15', 'výkres z modelu', 'výkres dokótovat', 'předat pdf step'].join('\n'));
    const r = await run('zakázka stav');
    fs.writeFileSync(S + 'stav.txt', r0 + '\n-----\n' + r);
    const J = (/^J (.*)$/m.exec(r.slice(r.lastIndexOf('\nJ ') + 1)) || ['', ''])[1];
    // konzole prohlížeče: strojový řádek „= … job=“ se v textu nezobrazí – pravdivost nese lidský řádek „verdikty:“ (týž zdroj)
    const V = (/^verdikty: příkaz (\S+) · těleso (\S+) · původ (\S+) · export (\S+) · odkaz (\S+)/m.exec(r) || []).slice(1);
    const f = (k) => (new RegExp(`\\b${k}=(\\S+)`).exec(J) || [])[1];
    ok(!!J && V.length === 5, `bod 4: J i řádek verdikty (${V.join(' ')})`);
    ['cmd', 'solid', 'origin', 'export', 'link'].forEach((k, i) => ok(V[i] === f(k), `bod 4: ${k} verdikty (${V[i]}) = J (${f(k)})`));
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
