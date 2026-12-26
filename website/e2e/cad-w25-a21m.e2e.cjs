// Vlna 25, kolo 15, stopa a21m – kontrola zadání v prohlížeči (konzole), neutrální desky:
//  1. „Reduce the length by 10 mm and the width by 10 mm“ – druhá změna za „and“ se čte: jen délka → ne HOTOVO, obě → HOTOVO;
//  2. „Díru Ø10 nahradit závitem M12“ – díra Ø10 → ne HOTOVO, závit M12 → HOTOVO;
//  3. zlomek „o polovinu“ – správný model HOTOVO (ne BLOKOVÁNO);
//  4. třída za polohou („… v 40; 25 H7.“) patří díře – H8 na výkrese → ne HOTOVO;
//  5. nesrozumitelný doplněk („like last time but different, see call“) → K POTVRZENÍ s citací;
//  6. doplněk „Ø12 H7 místo Ø10“ → HOTOVO, „Změny zadání“ s H7, bez „H7 … H7“;
//  7. prohloubená kapsa: hloubka sedí → HOTOVO, nesedí → BLOKOVÁNO s hloubkou kapsy.
// Spuštění: E2E_BASE=http://localhost:4022 node e2e/cad-w25-a21m.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4022').replace(/\/$/, '');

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

  const B = 'Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25.';
  const BE = 'Plate 80 × 50 × 10, hole Ø10 through at 40; 25.';
  const plate = (L, W, hole) => [`kvádr ${L} ${W} 10`, hole || 'díra 10 skrz v 40 25'];
  await step('two-reductions', async () => {
    const Z = `zadání "${BE} Reduce the length by 10 mm and the width by 10 mm. Materiál ocel."`;
    const t1 = await job('M1', [...start('M1'), Z, ...plate(70, 50), ...TAIL]);
    fs.writeFileSync(S + 'm1.txt', t1);
    ok(stateOf(t1) !== 'HOTOVO', `jen délka zkrácena → ne HOTOVO (je ${stateOf(t1)})`);
    const t2 = await job('M2', [...start('M2'), Z, ...plate(70, 40), ...TAIL]);
    fs.writeFileSync(S + 'm2.txt', t2);
    ok(stateOf(t2) === 'HOTOVO', `délka i šířka → HOTOVO (je ${stateOf(t2)})`);
  });
  await step('thread', async () => {
    const Z = `zadání "${B} Díru Ø10 nahradit závitem M12. Materiál ocel."`;
    const t1 = await job('M3', [...start('M3'), Z, ...plate(80, 50), ...TAIL]);
    fs.writeFileSync(S + 'm3.txt', t1);
    ok(stateOf(t1) !== 'HOTOVO', `díra Ø10 místo závitu → ne HOTOVO (je ${stateOf(t1)})`);
    const t2 = await job('M4', [...start('M4'), Z, ...plate(80, 50, 'díra závit M12 skrz v 40 25'), ...TAIL]);
    fs.writeFileSync(S + 'm4.txt', t2);
    ok(stateOf(t2) === 'HOTOVO', `závit M12 → HOTOVO (je ${stateOf(t2)})`);
  });
  await step('half', async () => {
    const t = await job('M5', [...start('M5'), `zadání "${B} Desku prodloužit o polovinu. Materiál ocel."`, ...plate(120, 50), ...TAIL]);
    fs.writeFileSync(S + 'm5.txt', t);
    ok(stateOf(t) === 'HOTOVO', `„o polovinu“ 80 → 120 → HOTOVO (je ${stateOf(t)})`);
  });
  await step('class-after-pos', async () => {
    const t = await job('M6', [...start('M6'), `zadání "${B.slice(0, -1)} H7. Materiál ocel."`, ...plate(80, 50), 'výkres z modelu', 'výkres dokótovat', 'výkres tolerance Ø10 H8', 'výkres stav vše', 'předat']);
    fs.writeFileSync(S + 'm6.txt', t);
    ok(stateOf(t) !== 'HOTOVO', `H7 za polohou, výkres H8 → ne HOTOVO (je ${stateOf(t)})`);
  });
  await step('nonsense', async () => {
    const t = await job('M7', [...start('M7'), `zadání "${BE}. Materiál ocel."`, 'zadání doplnit "Make the thing like last time but different, see call."', ...plate(80, 50), ...TAIL]);
    fs.writeFileSync(S + 'm7.txt', t);
    ok(stateOf(t) === 'K POTVRZENÍ' && /like last time but different, see call/.test(t), `nesrozumitelný doplněk → K POTVRZENÍ s citací (je ${stateOf(t)})`);
  });
  await step('fit-amend', async () => {
    const t = await job('M8', [...start('M8'), `zadání "${B}. Materiál ocel."`, 'zadání doplnit "Zákazník chce díru Ø12 H7 místo Ø10."', ...plate(80, 50, 'díra 12 skrz v 40 25'), 'výkres z modelu', 'výkres dokótovat', 'výkres tolerance Ø12 H7', 'výkres stav vše', 'předat']);
    fs.writeFileSync(S + 'm8.txt', t);
    ok(stateOf(t) === 'HOTOVO' && /Změny zadání[\s\S]*Ø10 → Ø12 H7/.test(t), `„Ø12 H7 místo Ø10“ → HOTOVO, Změny zadání s H7 (je ${stateOf(t)})`);
    ok(/Ø12H7 skrz/.test(t) && !/Ø12 ?H7 skrz H7/.test(t), 'popis díry „Ø12H7 skrz“ bez druhého H7 (kolo 14: „Ø42H7 skrz H7“)');
  });
  await step('pocket', async () => {
    const Z = 'zadání "Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm. Materiál ocel."';
    const t1 = await job('M9', [...start('M9'), Z, 'kvádr 80 50 10', 'skica XY: obdélník 30 20 roh 25 15', 'vysunout 6 odebrat', ...TAIL]);
    fs.writeFileSync(S + 'm9.txt', t1);
    ok(stateOf(t1) === 'HOTOVO', `kapsa 4 + 2 = 6 → HOTOVO (je ${stateOf(t1)})`);
    const t2 = await job('M10', [...start('M10'), Z, 'kvádr 80 50 10', 'skica XY: obdélník 30 20 roh 25 15', 'vysunout 4 odebrat', ...TAIL]);
    fs.writeFileSync(S + 'm10.txt', t2);
    ok(stateOf(t2) === 'BLOKOVÁNO' && /hloubka kapsy 30 × 20: zadání 6, model 4/.test(t2), `kapsa neprohloubena → BLOKOVÁNO (je ${stateOf(t2)})`);
  });
  await p.screenshot({ path: S + 'konec.png' }).catch(() => {});
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
