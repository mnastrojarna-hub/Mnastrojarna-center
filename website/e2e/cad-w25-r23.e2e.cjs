// E2E vlna 25 (stopa r23): přesnost a předání v aplikaci – konzole Textové příkazy a window.mncad.run:
// výkres z modelu (A11), změna Ø a počtu děr → předat BLOKOVÁNO (vazba odpojena) → výkres přepočítat → Ø140, 8×;
// R23 odhad bez souhlasu ✗, se souhlasem „?“ na listu a tabulka kót k potvrzení; R24 zakázaná fráze ✗, stav K POTVRZENÍ.
// Syntetická geometrie, neutrální názvy. Spuštění (server na :3913): E2E_BASE=http://localhost:3913 node e2e/cad-w25-r23.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3913') + '/cad';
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

  // ── A11: výkres z modelu ──
  // kolo 2 integrace: v zakázce – předání vyžaduje štítek původu NATIVNÍ (4a.3)
  let log = await run('zakázka začít model "Kolo zkouška"\nnový díl "Kolo zkouška"\nválec 120 20\ndíra 10 skrz v 45 0 20\nkruhové pole 6 osa Z\nvýkres z modelu\nkóty zdroje');
  fs.writeFileSync(S + 'w25-r23-model.txt', log);
  ok(/výkres z modelu: list „List 1“ – pohledy, řez, osy, Chytré kóty/.test(log), 'výkres z modelu: list s pohledy, řezem, osami a Chytrými kótami');
  ok(/Zdroje kót \(4\): originál 0 · model 4/.test(log), 'kóty zdroje: 4 kóty ze zdroje model');

  // ── změna modelu bez přepočtu → předat BLOKOVÁNO, vazba odpojena ──
  log = await run('upravit "Válec 1" radius=70\nupravit "Pole 1" count=8\npředat');
  fs.writeFileSync(S + 'w25-r23-detached.txt', log);
  ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav BLOKOVÁNO/.test(log), 'předat po změně modelu: BLOKOVÁNO');
  ok(/VAZBA NA MODEL ODPOJENA/.test(log), 'list ze starší revize: VAZBA NA MODEL ODPOJENA');

  // ── přepočet: nové Ø a počet v kótách ──
  log = await run('výkres přepočítat\nvýkres stav');
  fs.writeFileSync(S + 'w25-r23-recompute.txt', log);
  ok(/Ø140/.test(log) && /8× Ø10/.test(log), 'výkres přepočítat: Ø140 a 8× Ø10 na listu');

  // ── R23: odhad bez souhlasu ✗, se souhlasem „?“ ──
  log = await run('kóta a2 odhad');
  ok(/dim\.estimate-consent|odhad bez zapsaného souhlasu/.test(log), 'odhad bez souhlasu = ✗ dim.estimate-consent');
  log = await run('kóta a2 odhad "souhlas: uživatel, zkouška"\nkóta a4 doplní zákazník\nvýkres stav');
  fs.writeFileSync(S + 'w25-r23-estimate.txt', log);
  ok(/20\?/.test(log) && /8× Ø10\? skrz/.test(log), 'na listu „20?“ a „8× Ø10? skrz“');

  // ── R24: zakázaná fráze, stav K POTVRZENÍ ──
  log = await run('předat "Hotovo, zkontrolujte si to"');
  // vlna 25 kolo 8 (r24s, pevná struktura): volný text předání je jen poznámka – do zprávy MNCADu se nedostane, ✗ nevzniká
  // vlna 25 kolo 10 (r24z, V9-3): poznámka se žádostí o kontrolu = ✗ handover.agent-text (nahlášeno), do zprávy se nedostane,
  // otevřený bod → předání BLOKOVÁNO; bez poznámky (níže) zase K POTVRZENÍ z protokolu
  ok(!/handover\.forbidden-phrase/.test(log) && /handover\.agent-text/.test(log) && /PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav BLOKOVÁNO/.test(log), 'předat se žádostí o kontrolu: ✗ handover.agent-text, stav BLOKOVÁNO');
  log = await run('předat');
  fs.writeFileSync(S + 'w25-r23-handover.txt', log);
  ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\S+ – stav K POTVRZENÍ/.test(log), 'předat: stav K POTVRZENÍ');
  ok(/ODHAD 1/.test(log) && /CHYBÍ 1/.test(log), 'souhrn: ODHAD 1, CHYBÍ 1');
  ok(!/stav HOTOVO/.test(log), 'nikdy HOTOVO');
  ok(/Původ: NATIVNÍ – ověřeno přehráním \(native\)/.test(log), 'předat: štítek původu NATIVNÍ v protokolu (deník zakázky přehrán)');
  const short = await p.evaluate(() => window.mncad.run('kóty zdroje', { protocol: 'short' }));
  fs.writeFileSync(S + 'w25-r23-short.txt', short);
  ok(/estimate=1 customer=1/.test(short), 'window.mncad.run (short): = value … estimate=1 customer=1');
  ok(/(^|\n)J job=\S+ verified=0 .*missing=2/.test(short), 'hlavička J: verified=0, missing=2 ' + (short.match(/J job=.*/) || [''])[0]);

  await p.screenshot({ path: S + 'w25-r23-console.png' });
  ok(errs.length === 0, 'bez JS chyb ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
