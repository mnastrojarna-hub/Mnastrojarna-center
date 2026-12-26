// E2E vlna 25 kolo 8 (stopa r24s): R24 pevná struktura – předávací zprávu sestaví MNCAD sám a vypíše ji na konec textu
// běhu (konzole Textové příkazy i window.mncad.run); volný text `předat "…"` je jen poznámka a do zprávy se nedostane.
// Syntetická geometrie, neutrální názvy. Spuštění: E2E_BASE=http://localhost:3981 node e2e/cad-w25-r24s.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3981') + '/cad';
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
  fs.writeFileSync(S + 'r24s-model.txt', log);
  ok(/výkres z modelu/.test(log) && !/PŘEDÁVACÍ ZPRÁVA/.test(log), 'model a výkres; běh bez předat nemá předávací zprávu');

  // ── konzole: volný text s žádostí o kontrolu = jen poznámka, zprávu sestaví MNCAD ──
  // vlna 25 kolo 10 (r24z): poznámka se žádostí o kontrolu je ✗ handover.agent-text (e2e cad-w25-r24z); tady věcná poznámka
  log = await run('předat "Model podle zadání dokončen."');
  fs.writeFileSync(S + 'r24s-console.txt', log);
  ok(/jen poznámka/.test(log) && !/handover\.forbidden-phrase/.test(log), 'konzole: volný text = jen poznámka, bez ✗');
  ok(/──── PŘEDÁVACÍ ZPRÁVA MNCADu/.test(log) && /──── konec předávací zprávy/.test(log), 'konzole: blok předávací zprávy na konci běhu');
  const blk = (log.split('──── PŘEDÁVACÍ ZPRÁVA MNCADu')[1] || '').split('──── konec předávací zprávy')[0];
  ok(/Stav: K POTVRZENÍ/.test(blk) && /Protokol předání: SHODA \d+/.test(blk), 'zpráva: stav K POTVRZENÍ a souhrn protokolu');
  ok(/Otázky ke kótám „\?“ \(\d+\):/.test(blk) && /kóta a2 „[^“]*\?“ – jaká je správná hodnota\?/.test(blk), 'zpráva: otázka na kótu a2 „?“');
  ok(/(^|\n)J job=\S+ /.test(blk), 'zpráva: řádek J');
  ok(!/dokončen/i.test(blk), 'zpráva neobsahuje volný text agenta');

  // ── window.mncad.run: totéž (stručný protokol) ──
  const api = await p.evaluate(() => window.mncad.run('předat', { protocol: 'short' }));
  fs.writeFileSync(S + 'r24s-api.txt', api);
  ok(/PŘEDÁVACÍ ZPRÁVA MNCADu/.test(api) && /Stav: K POTVRZENÍ/.test(api), 'window.mncad.run: předávací zpráva na konci');
  const json = await p.evaluate(() => window.mncad.run('předat', { protocol: 'json' }));
  ok(!/PŘEDÁVACÍ ZPRÁVA MNCADu/.test(json), 'window.mncad.run json: bez textového bloku (data v záznamu)');

  await p.screenshot({ path: S + 'r24s-console.png' });
  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
