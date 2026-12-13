// Vlna 25, kolo 11, stopa drw – kóty k potvrzení a list výkresu v prohlížeči (window.mncad.run = konzole Textové příkazy;
// žádná síť na skutečné úložiště ani produkci – požadavky na supabase.co / mnastrojarna.cz se ruší a počítají):
//  1) Z1: `kóta aN doplní zákazník` u hloubky kapsy → tabulka r23 nevytlačí celkovou kótu 60 (žádné ✗ dims-incomplete)
//  2) Z1: `výkres dokótovat` nechá „↧5?“ → `předat` K POTVRZENÍ (unjustified=0), ne BLOKOVÁNO
//  3) Z2: „(poloha?)“ přežije `upravit` prvku + `výkres přepočítat`
//  4) A18: řez XZ středem kapsy – šířka kapsy 20 a celková 60 v horním pohledu, bez „nevešlo se“
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3984 node e2e/cad-w25-drw.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-drw').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3984').replace(/\/$/, '');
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
const lastView = (r, v) => { const m = [...r.matchAll(new RegExp(`^ {2}${v}: (.*)$`, 'gm'))].pop(); return m ? m[1] : ''; };
const idOf = (r, re) => { const l = [...r.matchAll(/^ *Id \(výkres upravit[^:]*: (.*)$/gm)].pop(); return ((l ? l[1] : '').split(' · ').find((x) => re.test(x.slice(x.indexOf(' ') + 1))) || '').split(' ')[0]; };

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

  await step('z1', async () => {
    const r0 = await run(['nový díl "Deska D"', 'zakázka začít model "Deska D"', 'zadání "Deska 100 × 60 × 10; 4× Ø8 skrz, rozteč 80 × 40, souměrně; uprostřed kapsa 30 × 20, hloubka kapsy na výkrese chybí; výkres A4"', 'kvádr 100 60 10', 'díra 8 skrz v 10 10', 'pole 2 rozteč 80 směr X 2 rozteč 40 směr Y', 'skica XY odsazení 10: obdélník 30 20 v 50 30', 'vysunout 5 odebrat obráceně', 'výkres A4 na šířku pohledy přední,horní,iso', 'kótovat', 'výkres dokótovat', 'výkres nepředepsané ISO 2768-mK', 'výkres stav vše'].join('\n'));
    fs.writeFileSync(S + 'z1-0.txt', r0);
    const depth = idOf(r0, /^↧5 \(horní\)$/);
    ok(!!depth, `hloubka kapsy ↧5 má id (${depth})`);
    const r1 = await run([`kóta ${depth} doplní zákazník`, 'výkres stav vše'].join('\n'));
    fs.writeFileSync(S + 'z1-1.txt', r1);
    ok(/Tabulka „Kóty k potvrzení zákazníkem“ \(id r23\)/.test(r1), 'tabulka r23 na listu');
    ok(!/drawing\.dims-incomplete|nevešlo se/.test(r1), 'tabulka nevytlačila žádnou kótu (bez ✗ dims-incomplete / nevešlo se)');
    ok(/↧5\?.* 60\b/.test(lastView(r1, 'horní')), `horní pohled: ↧5? i 60 (${lastView(r1, 'horní')})`);
    await p.screenshot({ path: S + 'z1-list.png' });
    const r2 = await run(['výkres dokótovat', 'výkres stav vše', 'předat pdf step'].join('\n'));
    fs.writeFileSync(S + 'z1-2.txt', r2);
    ok(/↧5\?/.test(lastView(r2, 'horní')), 'po výkres dokótovat zůstal „↧5?“');
    ok(/^Stav: K POTVRZENÍ/m.test(r2) && /^J .*missing=1 .*cmd=ok /m.test(r2) && !/dim\.unjustified|^Stav: BLOKOVÁNO/m.test(r2), 'předání K POTVRZENÍ, žádná nezdůvodněná kóta, ne BLOKOVÁNO');
  });

  await step('z2', async () => {
    const r0 = await run(['zakázka konec', 'nový díl "Naboj D"', 'skica XZ: čára 15 0 100 0 100 10 35 40 35 60 15 60 uzavřít', 'rotovat 360 osa Z', 'díra 7 skrz v 90 0 12', 'pole kruhové 12 osa Z', 'výkres A3 pohledy přední,horní,iso', 'kótovat', 'výkres dokótovat', 'výkres stav vše'].join('\n'));
    const holes = idOf(r0, /^12× Ø7 skrz/);
    ok(!!holes, `popis 12× Ø7 má id (${holes})`);
    const r1 = await run([`kóta ${holes} doplní zákazník poloha`, 'upravit "Díra 1" position=85;0;12', 'výkres přepočítat', 'výkres stav vše', 'kóty zdroje'].join('\n'));
    fs.writeFileSync(S + 'z2.txt', r1);
    ok(/12× Ø7 skrz[^·\n]*\(poloha\?\)/.test(lastView(r1, 'horní')), `po upravit + přepočítat zůstalo „(poloha?)“ (${lastView(r1, 'horní')})`);
    ok(!/dim\.unjustified|bez otazníku/.test(r1), 'žádná kóta k potvrzení bez otazníku');
  });

  await step('a18', async () => {
    const r0 = await run(['zakázka konec', 'nový díl "Deska R"', 'kvádr 100 60 10', 'díra 8 skrz v 10 10 10', 'díra 8 skrz v 90 10 10', 'díra 8 skrz v 10 50 10', 'díra 8 skrz v 90 50 10', 'kvádr 30 20 5 v 35 20 5 odebrat', 'výkres A4 pohledy přední,horní,iso', 'výkres dokótovat', 'výkres stav vše'].join('\n'));
    const floor = idOf(r0, /^↧5 \(horní\)$/);
    ok(!!floor, `hloubka kapsy ↧5 má id (${floor})`);
    const r1 = await run([`výkres smazat ${floor}`, 'výkres řez XZ odsazení -30', 'výkres kóta svisle pohled řez 40 5 40 10', 'výkres stav vše'].join('\n'));
    fs.writeFileSync(S + 'a18.txt', r1);
    ok(/^20 · .* 60$/.test(lastView(r1, 'horní')) && !/↧5/.test(lastView(r1, 'horní')), `horní pohled: šířka kapsy 20 i celková 60 (${lastView(r1, 'horní')})`);
    ok(!/nevešlo se|drawing\.dims-incomplete/.test(r1), 'řez XZ středem kapsy nic nevytlačil');
    await p.screenshot({ path: S + 'a18-list.png' });
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
