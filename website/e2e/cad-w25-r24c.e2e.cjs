// E2E vlna 25 kolo 5 (stopa r24c): R24 obrácená logika – ve zprávě předání jen výsledek, soubory/odkazy, otázka na kótu „?“
// (R23) a zdvořilost bez slovesa. Věta pro čtenáře (delegace, „je na vás“, „nechám na vás“, porovnání, podmínka) = ✗
// handover.forbidden-phrase s radou v konzoli i přes window.mncad.run; zpráva jen z povolených typů vět projde.
// Syntetická geometrie, neutrální názvy. Spuštění: E2E_BASE=http://localhost:3943 node e2e/cad-w25-r24c.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3943') + '/cad';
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
  fs.writeFileSync(S + 'r24c-model.txt', log);
  ok(/výkres z modelu/.test(log), 'díl a výkres z modelu, kóta a2 doplní zákazník');

  const bad = [
    ['Nechte to ještě projít technologem, než to půjde na stroj.', 'delegace na technologa'],
    ['Výkres je hotový, ale tohle už nechám na vás.', '„nechám na vás“'],
    ['Je na vás, zda rozměry odpovídají požadavkům.', '„je na vás“'],
    ['Model je done, just please cross-check the chamfers s původním výkresem.', 'cs/en mix cross-check'],
    ['Kdyby něco nesedělo, ozvěte se.', 'podmínka + ozvěte se'],
  ];
  let i = 0;
  for (const [msg, what] of bad) {
    log = await run('předat "' + msg + '"');
    fs.writeFileSync(S + 'r24c-bad' + (++i) + '.txt', log);
    // vlna 25 kolo 8 (r24s, pevná struktura): volný text je jen poznámka, zprávu sestaví MNCAD
    // vlna 25 kolo 10 (r24z, V9-3): poznámka se žádostí = ✗ handover.agent-text (nahlášeno), do zprávy se nedostane
    ok(!/handover\.forbidden-phrase/.test(log) && /handover\.agent-text/.test(log) && /PROTOKOL PŘEDÁNÍ/.test(log), 'konzole: ' + what + ' = ✗ handover.agent-text, předání z protokolu');
  }

  const de = await p.evaluate(() => window.mncad.run('předat "Es empfiehlt sich, das Modell mit der Vorlage zu vergleichen."', { protocol: 'short' }));
  fs.writeFileSync(S + 'r24c-api-de.txt', de);
  ok(!/handover\.forbidden-phrase/.test(de) && /handover\.agent-text/.test(de) && /(^|\n)J job=\S+ /.test(de), 'window.mncad.run: „Es empfiehlt sich …“ = ✗ handover.agent-text, hlavička J');
  const en = await p.evaluate(() => window.mncad.run('předat "Up to you whether the thread callouts are right."', { protocol: 'short' }));
  fs.writeFileSync(S + 'r24c-api-en.txt', en);
  ok(!/handover\.forbidden-phrase/.test(en) && /handover\.agent-text/.test(en), 'window.mncad.run: „Up to you …“ = ✗ handover.agent-text');

  log = await run('předat "Soubory: Deska zkouška.step, Deska zkouška.pdf. Jaká je hodnota kóty a2? Děkuji."');
  fs.writeFileSync(S + 'r24c-ok.txt', log);
  ok(!/handover\.forbidden-phrase/.test(log) && /PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav K POTVRZENÍ/.test(log), 'soubory + otázka na kótu a2 „?“ + Děkuji: povoleno, protokol K POTVRZENÍ');

  await p.screenshot({ path: S + 'r24c-console.png' });
  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
