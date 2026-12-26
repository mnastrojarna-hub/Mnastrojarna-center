// Vlna 25 kolo 16 (stopa cli) v prohlížeči (konzole agenta a window.mncad.run) – změny jádra sdílené s CLI:
//  - CLI16-05: „zpět“ bez historie = ✗ history.empty s radou (? řádek), ne obecné msg.error;
//  - CLI16-09: nereálně velké číslo v příkazu = ✗ parse.error (dřív potichu zaokrouhleno); číslo v razítku projde;
//  - CLI16-13: export skript – šum plovoucí čárky (12.000000000000002) se nezapíše;
//  - CLI16-04: výchozí drsnost / hrany z Nastavení = ℹ drawing.title-defaults u exportu PDF.
// Syntetické díly, neutrální názvy, hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Spuštění (server na :4045): E2E_BASE=http://127.0.0.1:4045 node e2e/cad-w25-cli.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-cli').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4045').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 240000 });

let b = null;
(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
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

  // CLI16-05: konzole – v jednom běhu se vrátí vše, co běh změnil; další „zpět“ už nemá co vrátit
  const t5 = await run(['nový díl "Deska Z"', 'kvádr 100 60 12', 'zpět', 'zpět', 'zpět'].join('\n'));
  fs.writeFileSync(S + 'cli05-konzole.txt', t5);
  ok(/history\.empty/.test(t5) && /smazat poslední/.test(t5), `CLI16-05: ✗ history.empty s radou v konzoli (${/history\.empty/.test(t5)})`);
  ok(!/msg\.error/.test(t5), 'CLI16-05: bez obecného msg.error');
  await p.screenshot({ path: S + 'cli05-konzole.png' }).catch(() => {});

  // CLI16-09: nereálně velké číslo
  const t9 = await p.evaluate((s) => window.mncad.run(s), ['nový díl "Deska H"', 'kvádr 12345678901 60 12'].join('\n')).then(String);
  fs.writeFileSync(S + 'cli09.txt', t9);
  ok(/parse\.error/.test(t9) && /nereálně velké/.test(t9), 'CLI16-09: ✗ parse.error „nereálně velké“');
  const t9b = await p.evaluate((s) => window.mncad.run(s), ['nový díl "Deska R"', 'kvádr 100 60 12', 'výkres z modelu', 'výkres razítko číslo="12345678901234"'].join('\n')).then(String);
  fs.writeFileSync(S + 'cli09-razitko.txt', t9b);
  ok(!/nereálně velké/.test(t9b), 'CLI16-09: dlouhé číslo v razítku není rozměr – bez chyby');

  // CLI16-13: export skript bez šumu
  const t13 = await p.evaluate((s) => window.mncad.run(s), ['nový díl "Deska S"', 'kvádr 100 60 10', 'díra 9 skrz v 50 10 12.000000000000002', 'export skript'].join('\n')).then(String);
  fs.writeFileSync(S + 'cli13.txt', t13);
  const script = await p.evaluate(() => { try { return String(window.mncad.script ? window.mncad.script() : ''); } catch { return ''; } });
  const both = t13 + '\n' + script;
  ok(!/12\.000000000000002/.test(both), 'CLI16-13: v protokolu ani skriptu není 12.000000000000002');

  // CLI16-04: výchozí razítko z Nastavení = ℹ u exportu PDF
  const t4 = await p.evaluate((s) => window.mncad.run(s), ['nový díl "Deska T"', 'kvádr 80 50 10', 'výkres z modelu', 'výkres dokótovat', 'výkres nepředepsané ISO 2768-mK', 'výkres export pdf'].join('\n')).then(String);
  fs.writeFileSync(S + 'cli04.txt', t4);
  ok(/drawing\.title-defaults|výchozí údaje z Nastavení/.test(t4), 'CLI16-04: ℹ drawing.title-defaults u exportu PDF');

  ok(real.length === 0, `žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
