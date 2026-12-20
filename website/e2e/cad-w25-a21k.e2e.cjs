// Vlna 25, kolo 14, stopa a21k – kontrola zadání v prohlížeči (konzole), neutrální díly:
//  1. „Plate 80 × 50 × 10 in 1.4301“ – „in“ před materiálem nejsou palce → správný model HOTOVO;
//  2. „Ø42 H7 místo Ø40“ jako doplněk zadání (pokyn zákazníka) → správný model HOTOVO, „Změny zadání“ ve zprávě;
//  3. „twice as deep“ – násobná změna se čte: díra 2× hlubší HOTOVO, díra beze změny ne HOTOVO;
//  4. druhé `zadání` s CELÝM novým textem (přepis) → K POTVRZENÍ, bez NESHODY na staré hodnotě;
//  5. věta bez rozměru („trochu víc doprava“) → K POTVRZENÍ s citací věty, nikdy HOTOVO ani NESHODA.
// Spuštění: E2E_BASE=http://localhost:4011 node e2e/cad-w25-a21k.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4011').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  // hlášení nikdy do skutečného úložiště: všechny požadavky mimo vlastní server se zahodí
  await p.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = async (t) => String(await p.evaluate((t) => window.mncad.run(t), t));
  const job = async (name, lines) => {
    const t = await run(lines.join('\n'));
    await run('zakázka konec');
    ok(!/✗ L\d+ job\.active/.test(t) && !/^✗ řádek \d+: zakázka \S+ už běží/m.test(t), `${name}: zakázka začala (bez job.active)`);
    return t;
  };
  const stateOf = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · \S+ – stav ([^\n]+)/.exec(t.slice(t.lastIndexOf('PROTOKOL PŘEDÁNÍ'))) || [])[1] || '?';
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const TAIL = ['výkres z modelu', 'výkres dokótovat', 'výkres stav vše', 'předat'];
  const start = (n) => [`nový díl "${n}"`, `zakázka začít model "${n}"`];

  await step('in-material', async () => {
    const t = await job('K1', [...start('K1'), 'zadání "Plate 80 × 50 × 10 in 1.4301, hole Ø10 through at 40; 25"', 'kvádr 80 50 10', 'díra 10 skrz v 40 25', 'materiál 1.4301', ...TAIL]);
    fs.writeFileSync(S + 'k1.txt', t);
    ok(stateOf(t) === 'HOTOVO', `„in 1.4301“ není palec → HOTOVO (je ${stateOf(t)})`);
  });
  await step('iso-fit-amend', async () => {
    const t = await job('K2', [...start('K2'), 'zadání "Deska 80 × 50 × 10, díra Ø40 skrz v 40; 25. Materiál ocel."', 'zadání doplnit "Pokyn zákazníka: díru udělat Ø42 H7 místo Ø40, jinak nic neměnit."', 'kvádr 80 50 10', 'díra 42 skrz v 40 25', 'výkres z modelu', 'výkres dokótovat', 'výkres tolerance Ø42 H7', 'výkres stav vše', 'předat']);
    fs.writeFileSync(S + 'k2.txt', t);
    ok(stateOf(t) === 'HOTOVO' && /Změny zadání/.test(t), `„Ø42 H7 místo Ø40“ → HOTOVO se Změnami zadání (je ${stateOf(t)})`);
    ok(!/Ø7(?![\d,])/.test(t.slice(t.lastIndexOf('PROTOKOL PŘEDÁNÍ'))), 'třída H7 se nečte jako průměr Ø7');
  });
  await step('twice-deep', async () => {
    const B = 'zadání "Plate 80 x 50 x 20, blind hole Ø10 depth 5 at 40; 25. Make the hole twice as deep. Materiál ocel."';
    const t1 = await job('K3', [...start('K3'), B, 'kvádr 80 50 20', 'díra 10 hloubka 10 v 40 25', ...TAIL]);
    fs.writeFileSync(S + 'k3.txt', t1);
    ok(stateOf(t1) === 'HOTOVO', `„twice as deep“ splněno → HOTOVO (je ${stateOf(t1)})`);
    const t2 = await job('K4', [...start('K4'), B, 'kvádr 80 50 20', 'díra 10 hloubka 5 v 40 25', ...TAIL]);
    fs.writeFileSync(S + 'k4.txt', t2);
    ok(stateOf(t2) !== 'HOTOVO', `„twice as deep“ nesplněno → ne HOTOVO (je ${stateOf(t2)})`);
  });
  await step('rewrite', async () => {
    const t = await job('K5', [...start('K5'), 'zadání "Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Materiál ocel."', 'zadání "Deska 80 × 50 × 12, díra Ø12 skrz v 40; 25, materiál S235"', 'kvádr 80 50 12', 'díra 12 skrz v 40 25', 'materiál S235', ...TAIL]);
    fs.writeFileSync(S + 'k5.txt', t);
    ok(stateOf(t) === 'K POTVRZENÍ' && /NESHODA 0/.test(t), `přepis celým novým zadáním → K POTVRZENÍ bez NESHODY (je ${stateOf(t)})`);
  });
  await step('vague', async () => {
    const t = await job('K6', [...start('K6'), 'zadání "Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru posunout trochu víc doprava. Materiál ocel."', 'kvádr 80 50 10', 'díra 10 skrz v 45 25', ...TAIL]);
    fs.writeFileSync(S + 'k6.txt', t);
    ok(stateOf(t) === 'K POTVRZENÍ' && /věta zadání nepřečtena – „Díru posunout trochu víc doprava\.“/.test(t), `věta bez rozměru → K POTVRZENÍ s citací (je ${stateOf(t)})`);
  });
  await p.screenshot({ path: S + 'konec.png' }).catch(() => {});
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
