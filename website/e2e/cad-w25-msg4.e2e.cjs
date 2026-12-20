// Vlna 25, kolo 13, stopa msg4 – přísný režim a otevřené body v prohlížeči (window.mncad.run = konzole Textové příkazy;
// žádná síť na skutečné úložiště ani produkci – požadavky na supabase.co / mnastrojarna.cz se ruší a počítají):
//  1) „přísně“ + `výkres tolerance a4 H7` a `kóta a4 doplní zákazník poloha` v obou pořadích → bez STOP, zpráva K POTVRZENÍ
//  2) P po HOTOVO: „beze změny a nic jiného“, nikdy „navíc jen otázky“
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:4003 node e2e/cad-w25-msg4.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-msg4').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4003').replace(/\/$/, '');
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
  const DESKA = (n) => [`nový díl "${n}"`, `zakázka začít model "${n}"`, `zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15. Materiál ocel."`, 'kvádr 50 30 8', 'díra 6 skrz v 10 15', 'výkres z modelu', 'výkres dokótovat'];
  const POS = (n) => [`nový díl "${n}"`, `zakázka začít model "${n}"`, 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník. Materiál ocel."', 'kvádr 100 60 10', 'díra 6 skrz v 20 30', 'díra 6 skrz v 80 30', 'výkres z modelu', 'výkres dokótovat'];
  const pOf = (r) => { const m = /^P (.*)$/m.exec(r.slice(r.lastIndexOf('\nJ ') + 1)); return m ? m[1] : ''; };

  // bod 1: otevřený bod k potvrzení (kóta „doplní zákazník“) není chyba – v přísném režimu nezastaví běh v žádném pořadí
  for (const [name, order] of [['tol-mark', ['výkres tolerance a4 H7', 'kóta a4 doplní zákazník poloha']], ['mark-tol', ['kóta a4 doplní zákazník poloha', 'výkres tolerance a4 H7']]]) {
    await step(name, async () => {
      const r = await run(['zakázka konec', ...POS(`Deska ${name}`), 'přísně', ...order, 'předat pdf step'].join('\n'));
      fs.writeFileSync(S + name + '.txt', r);
      const m = msgOf(r);
      ok(!/^STOP|⛔/m.test(r), `${name}: přísný běh bez STOP`);
      ok(/^Stav: K POTVRZENÍ$/m.test(m), `${name}: zpráva K POTVRZENÍ`);
    });
  }

  // bod 2: řádek P po HOTOVO = zpráva beze změny a nic jiného (žádné „navíc jen otázky“)
  await step('hotovo-p', async () => {
    const r = await run(['zakázka konec', ...DESKA('Deska HP'), 'předat pdf step'].join('\n'));
    fs.writeFileSync(S + 'hotovo-p.txt', r);
    ok(/^Stav: HOTOVO$/m.test(msgOf(r)), 'zpráva HOTOVO');
    ok(/beze změny a nic jiného/.test(r) && !/navíc jen otázky/.test(r), `P po HOTOVO bez „navíc“ (${pOf(r).slice(0, 120)})`);
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
