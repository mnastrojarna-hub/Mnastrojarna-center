// Vlna 25, kolo 10, stopa msg2 – předávací zpráva a tabulka r23 v prohlížeči (window.mncad.run = konzole Textové příkazy;
// žádná síť na skutečné úložiště ani produkci – požadavky na supabase.co / mnastrojarna.cz se ruší a počítají):
//  1) V9-8: ✗ běhu po `předat pdf step` → zpráva „Stav: BLOKOVÁNO“ s důvodem z hlavičky J (cmd=fail), výstupy = zapsané
//     soubory označené jako pracovní (nikdy „HOTOVO“ + „Výstupy: žádné“)
//  2) V9-10: `předat pdf step` bez výkresu → „PDF: nevytvořeno – dokument nemá výkres“, stav BLOKOVÁNO
//  3) T04-3: tabulka „Kóty k potvrzení zákazníkem“ na A0 bez překryvu s rámem, id r23, posun `výkres upravit r23 posun=`
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3973 node e2e/cad-w25-msg2.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-msg2').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3973').replace(/\/$/, '');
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
  const msgOf = (r) => { const i = r.lastIndexOf('MNCAD – předávací zpráva'); return i < 0 ? '' : r.slice(i); };
  const DESKA = (n) => [`nový díl "${n}"`, `zakázka začít model "${n}"`, `zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15. Materiál ocel."`, 'kvádr 50 30 8', 'díra 6 skrz v 10 15'];

  await step('v9-8', async () => {
    const r = await run([...DESKA('Deska NA'), 'výkres z modelu', 'výkres dokótovat', 'předat pdf step', 'upravit "Neexistuje" depth=3'].join('\n'));
    fs.writeFileSync(S + 'v9-8.txt', r);
    const m = msgOf(r);
    ok(!!m, 'zpráva předání je na konci běhu');
    ok(/^Stav: BLOKOVÁNO/m.test(m) && !/^Stav: HOTOVO/m.test(m), 'po ✗ běhu zpráva není HOTOVO');
    ok(/^Důvod stavu: .*J cmd=fail/m.test(m), 'důvod stavu z hlavičky J (cmd=fail)');
    ok(/^Výstupy \(pracovní, nepředávat\):\n(?: {2}.+\n)*? {2}.*\.step/m.test(m) && /\.pdf/.test(m) && !/Výstupy: žádné/.test(m), 'výstupy = zapsané PDF a STEP jako pracovní');
  });

  await step('v9-10', async () => {
    const r = await run(['zakázka konec', ...DESKA('Deska NB'), 'předat pdf step'].join('\n'));
    fs.writeFileSync(S + 'v9-10.txt', r);
    const m = msgOf(r);
    ok(/PDF: nevytvořeno – dokument nemá výkres/.test(m), 'zpráva: PDF nevzniklo a proč');
    ok(/^Stav: BLOKOVÁNO/m.test(m), 'stav BLOKOVÁNO');
  });

  await step('r23', async () => {
    const r = await run(['zakázka konec', 'nový díl "Naboj N"', 'skica XZ: čára 15 0 100 0 100 10 35 40 35 60 15 60 uzavřít', 'rotovat 360 osa Z', 'díra 7 skrz v 90 0 12', 'pole kruhové 12 osa Z', 'díra 5 hloubka 8 v 25 0 60', 'pole kruhové 2 osa Z', 'výkres A0 pohledy přední,horní,iso', 'výkres řez XZ odsazení 0', 'kótovat', 'výkres dokótovat', 'kóta a8 doplní zákazník poloha', 'kóta a7 doplní zákazník poloha', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'r23.txt', r);
    ok(!/drawing\.overlap/.test(r), 'tabulka kót k potvrzení bez překryvu s rámem (žádné ⚠ drawing.overlap)');
    const a = /Tabulka „Kóty k potvrzení zákazníkem“ \(id r23\): x (\d+)…\d+, y (\d+)…/.exec(r);
    ok(!!a, 'výkres stav ukáže tabulku r23 a její polohu');
    const r2 = await run(['výkres upravit r23 posun="-600 0"', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'r23-posun.txt', r2);
    const b2 = /Tabulka „Kóty k potvrzení zákazníkem“ \(id r23\): x (\d+)…\d+, y (\d+)…/.exec(r2);
    ok(!!a && !!b2 && Number(b2[1]) === Number(a[1]) - 600 && b2[2] === a[2], `posun r23 o 600 mm doleva (kolo 11 drw: tabulka vpravo nahoře) (${a && a[1]} → ${b2 && b2[1]})`);
    ok(!/drawing\.overlap|\(r23\) přesahuje/.test(r2), 'po posunu bez překryvu');
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
