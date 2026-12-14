// Vlna 25, kolo 14, stopa drw5 – konzole Textové příkazy v prohlížeči (window.mncad.run; žádná síť na skutečné úložiště
// ani produkci – požadavky na supabase.co / mnastrojarna.cz se ruší a počítají):
//  1) popis díry s H7 a „?“ polohy jde posunout (`výkres upravit aN posun`), tolerance H7 zůstane
//  2) `díra … polárně Ø60 5 v 0 0 70` = chyba s radou (žádná druhá poloha díry)
//  3) smazaná díra + nová díra + `výkres přepočítat`: kóta smazaného prvku se nepřepojí (⚠, ne „převázána“)
//  4) přísný režim: zadání / přísně / tolerance / „doplní zákazník“ v pořadí T, Z, M (dřív STOP) → bez STOP
//  5) J po `zakázka začít` bez tělesa: verified=0
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:4013 node e2e/cad-w25-drw5.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-drw5').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4013').replace(/\/$/, '');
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
  const POS = (n) => [`nový díl "${n}"`, `zakázka začít model "${n}"`, 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník"', 'kvádr 100 60 10', 'díra 6 skrz v 20 30', 'díra 6 skrz v 80 30', 'výkres z modelu', 'výkres dokótovat'];
  const jOf = (r) => { const m = r.match(/^J .*$/gm); return m ? m[m.length - 1] : ''; };

  await step('posun', async () => {
    const r = await run(['zakázka konec', ...POS('Deska posun'), 'výkres tolerance a4 H7', 'kóta a4 doplní zákazník poloha', 'výkres upravit a4 posun="0 -8"', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'posun.txt', r);
    ok(!/lze: přípona|nelze u popisu/.test(r), 'posun popisu díry přijat');
    ok(/upraveno a4: [^\n]*\(posun 0 -8\)/.test(r), 'výpis úpravy s posunem');
    ok(/a4 2× Ø6H7 skrz \(poloha\?\)/.test(r), 'H7 po posunu zůstává');
  });

  await step('polar', async () => {
    const r = await run(['zakázka konec', 'nový díl "Kotouč"', 'válec 120 12', 'díra 6 hloubka 10 polárně Ø60 5 v 0 0 12', 'stav'].join('\n'));
    fs.writeFileSync(S + 'polar.txt', r);
    ok(/✗/.test(r) && /polárně/.test(r), 'polárně + v = chyba s radou');
    ok(!/Díra 2/.test(r), 'žádná druhá díra');
  });

  await step('smazat', async () => {
    const r = await run(['zakázka konec', 'nový díl "Deska S"', 'kvádr 100 60 10', 'díra 6 skrz v 20 30', 'díra 6 skrz v 80 30', 'výkres z modelu', 'výkres dokótovat', 'smazat "Díra 2"', 'díra 8 skrz v 50 30', 'výkres přepočítat', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'smazat.txt', r);
    ok(!/převázán/.test(r), 'kóta smazaného prvku se nepřepojí');
    ok(/⚠/.test(r), 'osiřelá kóta = ⚠');
  });

  await step('strict-tzm', async () => {
    const r = await run(['zakázka konec', ...POS('Deska TZM'), 'výkres tolerance a4 H7', 'zadání "doplnění: beze změny"', 'přísně', 'kóta a4 doplní zákazník poloha', 'předat pdf step'].join('\n'));
    fs.writeFileSync(S + 'strict-tzm.txt', r);
    ok(!/^STOP|⛔/m.test(r), 'T, Z, M v přísném režimu bez STOP');
    ok(/^Stav: K POTVRZENÍ$/m.test(msgOf(r)), 'zpráva K POTVRZENÍ');
  });

  await step('start-j', async () => {
    const r = await run(['zakázka konec', 'nový díl "Prázdný"', 'zakázka začít model "Prázdný"'].join('\n'));
    fs.writeFileSync(S + 'start-j.txt', r);
    ok(/ verified=0 .*origin=undetermined/.test(jOf(r)), `J po začátku bez tělesa verified=0 (${jOf(r).slice(0, 120)})`);
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
