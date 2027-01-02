// Vlna 28 (ZV28-05, 08, 09): chyba v okně řekne proč, ukáže místo a nabídne opravu – počítač i telefon, bez spojení ven.
//   1. kolize: panel Kolize → Proč a jak opravit → Provést → kolize zmizí
//   2. místo chyby: klik na místo v konzoli → pruh s chybou nad modelem, jde zavřít; překryv na listu se ukáže na výkrese
//   3. sražení větší než díl: formulář prvku → Proč a jak opravit → Použít největší hodnotu → prvek v pořádku
// Spuštění: E2E_BASE=http://127.0.0.1:4377 scripts/zkouska.sh node e2e/cad-w28-vazba.e2e.cjs [složka]
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs');

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:4377';
const S = path.resolve(process.argv[2] || '/tmp/e2e-vazba');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m, d) => { console.log((c ? 'ok: ' : 'FAIL: ') + m + (c || d === undefined ? '' : `\n     ${String(d).slice(0, 900)}`)); if (!c) process.exitCode = 1; return !!c; };
const CLASH = ['nový díl "Deska"', 'kvádr 40 40 20', 'nový díl "Čep"', 'kvádr 20 20 20', 'nová sestava "Sestava zkušební"', 'vložit "Deska"', 'vložit "Čep" v 10 10 15', 'kolize'].join('\n');

const LIST = ['nový díl "Deska"', 'kvádr 60 40 8', 'díra 3 skrz v 5 5', 'díra 3 skrz v 9 5', 'díra 3 skrz v 13 5', 'díra 3 skrz v 5 9', 'díra 3 skrz v 9 9', 'díra 3 skrz v 13 9', 'díra 4 skrz v 30 20', 'díra 4 skrz v 34 20', 'výkres A4 měřítko 1:1 pohledy přední,horní', 'výkres dokótovat', 'výkres poznámka "Odmastit"', 'výkres měřítko 1:2', 'výkres A2', 'výkres upravit a9 posun="20 -10"', 'výkres upravit a7 odsazení=12'];

(async () => {
  const b = mistniSit(await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
  for (const [name, o] of [['počítač', { viewport: { width: 1440, height: 900 } }], ['telefon', { ...devices['Pixel 7'] }]]) {
    const ctx = await b.newContext(o);
    await ctx.addInitScript(() => localStorage.setItem('mcad.lang', 'cs'));
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const run = (t) => p.evaluate((x) => window.mcad.run(x, { protocol: 'short' }), t).then((r) => (typeof r === 'string' ? r : JSON.stringify(r)));
    const fresh = async () => { await p.goto(`${BASE}/cad`); await p.waitForFunction(() => !!window.mcad?.run, null, { timeout: 120000 }); };
    const shot = (n) => p.screenshot({ path: path.join(S, `${name}-${n}.png`) });
    const click = async (sel, t = 30000) => { const l = p.locator(sel).first(); await l.waitFor({ state: 'visible', timeout: t }); await l.click(); return l; };
    try {
      await fresh();
      const r = await run(CLASH);
      ok(/clash\.real/.test(r) && /clashfix/.test(r), `${name}: kolize má radu i v okně`, r);
      const spots = await run('ukázat chybu 1');
      ok(/no=1 code=clash\.real .*at=20,20,17\.5/.test(spots), `${name}: ukázat chybu vrátí souřadnice`, spots);
      await p.locator('[data-spot-bar]').waitFor({ state: 'visible', timeout: 20000 });
      await shot('misto');
      await click('[data-spot-close]');
      ok(await p.locator('[data-spot-bar]').count() === 0, `${name}: pruh s místem jde zavřít`);
      await click('[data-clash-why]');
      await p.locator('[data-clash-advice]').waitFor({ timeout: 60000 });
      await shot('rada');
      await click('[data-clash-fix-run]');
      await p.waitForFunction(() => /Žádný průnik/.test(document.querySelector('[data-clash-panel]')?.textContent ?? ''), null, { timeout: 60000 });
      ok(!/clash\.real/.test(await run('kolize')), `${name}: po provedení rady kolize zmizela`);

      await fresh();
      const f = await run('nový díl "Vzorek"\nkvádr 40 30 10\nzkosit 7');
      ok(/featurefix/.test(f) && /max=4\.9/.test(f), `${name}: největší sražení v protokolu`, f);
      await click('[data-bad-feature]');
      await click('[data-feature-why]');
      await p.locator('[data-feature-advice]').waitFor({ timeout: 60000 });
      await shot('prvek');
      await click('[data-feature-fix]');
      await p.getByRole('button', { name: 'OK', exact: true }).first().click();
      await p.locator('[data-form-status]').waitFor({ state: 'detached', timeout: 60000 });
      await p.waitForFunction(() => !document.querySelector('[data-bad-feature]'), null, { timeout: 60000 });
      const after = await run('stav');
      ok(/valid=1/.test(after) && !/feature\.failed/.test(after) && (await p.evaluate(() => window.mcad.getDocument().features.at(-1).distance)) === 4.9, `${name}: po použití rady a OK je prvek v pořádku`, after);

      // překryv na listu: kroužek na výkrese
      await fresh();
      const l = await run([...LIST, 'výkres stav', 'ukázat chybu'].join('\n'));
      ok(/sheet="[^"]+" xy=\d/.test(l), `${name}: překryv má list a polohu`, l);
      await p.locator('[data-sheet-spots]').waitFor({ state: 'visible', timeout: 60000 });
      await shot('list');
      ok(true, `${name}: překryv je označený na výkrese`);

      // průběh práce: dotaz během výpočtu vrátí krok, uplynulý čas a radu čekat
      await fresh();
      const w = await p.evaluate(async () => {
        const seen = [];
        let end = false;
        const t = window.mcad.run(['nový díl "Mřížka"', 'kvádr 300 300 20', ...Array.from({ length: 60 }, (_, i) => `díra 6 skrz v ${15 + 27 * (i % 10)} ${15 + 40 * Math.floor(i / 10)}`)].join('\n')).finally(() => (end = true));
        while (!end) { const x = window.mcad.progress(); if (x) seen.push(x); await new Promise((r) => setTimeout(r, 50)); }
        await t;
        // okno po běhu ještě dokreslí náhled – i to je skutečná práce; pak ale musí průběh zmizet
        for (let i = 0; i < 200 && window.mcad.progress(); i++) await new Promise((r) => setTimeout(r, 100));
        return { n: seen.length, last: seen.at(-1), after: window.mcad.progress() };
      });
      ok(w.n > 0 && /yes|later|unsure/.test(JSON.stringify(w.last)) && !w.after, `${name}: průběh během výpočtu (${w.n}×) a po něm nic`, JSON.stringify(w));
      ok(!errs.length, `${name}: stránka bez chyb`, errs.join(' | '));
    } catch (e) {
      await shot('pad').catch(() => undefined);
      ok(false, `${name}: zkouška spadla`, e.stack);
    }
    await ctx.close();
  }
  await b.close();
})();
