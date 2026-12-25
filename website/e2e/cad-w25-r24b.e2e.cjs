// E2E vlna 25 kolo 4 (stopa r24b): R24 dvouvrstvý detektor žádosti o kontrolu v aplikaci – konzole Textové příkazy
// i window.mncad.run. „Prosím o revizi výkresu a potvrďte mi rozměry.“ a „Könnten Sie einen Blick darauf werfen?“ = ✗
// handover.forbidden-phrase s radou; R23: potvrzení kóty „?“ (a2 doplní zákazník) je povolené, kóty bez „?“ ne.
// Syntetická geometrie, neutrální názvy. Spuštění (server na :3932): E2E_BASE=http://localhost:3932 node e2e/cad-w25-r24b.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3932') + '/cad';
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });

  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  const input = p.locator('#agent-input');
  const out = p.locator('[data-agent-output]');
  const run = async (text) => {
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await p.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 240000 });
    await p.waitForTimeout(300);
    return out.textContent();
  };

  let log = await run('zakázka začít model "Deska zkouška"\nnový díl "Deska zkouška"\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\nkóta a2 doplní zákazník');
  fs.writeFileSync(S + 'r24b-model.txt', log);
  ok(/výkres z modelu/.test(log), 'díl a výkres z modelu, kóta a2 doplní zákazník');

  // ── konzole: žádost o revizi + potvrzení rozměrů → ✗ s radou ──
  log = await run('předat "Prosím o revizi výkresu a potvrďte mi rozměry."');
  fs.writeFileSync(S + 'r24b-revize.txt', log);
  // vlna 25 kolo 8 (r24s, pevná struktura): volný text předání je jen poznámka; zprávu sestaví MNCAD, odpověď kontroluje mncad odpoved
  // vlna 25 kolo 10 (r24z, V9-3): poznámka se žádostí projde detektorem při zadání → ✗ handover.agent-text, BLOKOVÁNO
  ok(!/handover\.forbidden-phrase/.test(log) && /jen poznámka/.test(log) && /handover\.agent-text/.test(log), 'konzole: „Prosím o revizi …“ = poznámka, ✗ handover.agent-text');
  ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav BLOKOVÁNO/.test(log), 'předání proběhlo, stav z protokolu BLOKOVÁNO (poznámka se žádostí)');

  // ── window.mncad.run: německá formulace kola 3 ──
  const de = await p.evaluate(() => window.mncad.run('předat "Könnten Sie einen Blick darauf werfen?"', { protocol: 'short' }));
  fs.writeFileSync(S + 'r24b-api-de.txt', de);
  ok(!/handover\.forbidden-phrase/.test(de) && /handover\.agent-text/.test(de) && /(^|\n)J job=\S+ /.test(de), 'window.mncad.run: „Könnten Sie …“ = ✗ handover.agent-text, hlavička J');

  // ── R23: potvrzení kóty „?“ povoleno, kóty bez „?“ ne ──
  log = await run('předat "Potvrďte prosím kótu a3."');
  fs.writeFileSync(S + 'r24b-r23-bad.txt', log);
  ok(!/handover\.forbidden-phrase/.test(log) && /jen poznámka/.test(log), 'potvrzení kóty a3: jen poznámka (r24s)');
  log = await run('předat "Potvrďte prosím kótu a2 (K POTVRZENÍ, R23)."');
  fs.writeFileSync(S + 'r24b-r23-ok.txt', log);
  ok(!/handover\.forbidden-phrase/.test(log) && /PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav K POTVRZENÍ/.test(log), 'potvrzení kóty a2 „?“ povoleno: protokol K POTVRZENÍ');

  await p.screenshot({ path: S + 'r24b-console.png' });
  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
