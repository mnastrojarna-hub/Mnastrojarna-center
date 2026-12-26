// Vlna 25, kolo 16b, stopa a21n – obecný parser změn zadání v prohlížeči (konzole), neutrální deska 100 × 60 × 12:
//  1. „Make the plate three quarters as wide.“ – nezměněná šířka → ne HOTOVO, šířka 45 → HOTOVO;
//  2. „Bohrung 20 % kleiner.“ – Ø12 → ne HOTOVO, Ø9,6 → HOTOVO;
//  3. výčet „Délku na 120, šířku na 70 a díru na Ø14.“ – vše → HOTOVO, šířka nezměněna → ne HOTOVO;
//  4. „Shorten by 15 mm and move the hole 5 mm to the right.“ → HOTOVO;
//  5. slovo změny bez hodnoty „Make the hole bigger.“ → K POTVRZENÍ s citací;
//  6. T05 doplněk „Otvor uprostřed bude nově Ø42 s tolerancí H7.“ → HOTOVO se „Změny zadání“.
// Spuštění: E2E_BASE=http://localhost:4062 node e2e/cad-w25-a21n.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4062').replace(/\/$/, '');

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

  const B = 'Deska 100 × 60 × 12, díra Ø12 skrz v 30; 30.';
  const BE = 'Plate 100 x 60 x 12, hole Ø12 through at 30; 30.';
  const BD = 'Platte 100 × 60 × 12, Bohrung Ø12 durchgehend bei 30; 30.';
  const plate = (L, W, H, hole) => [`kvádr ${L} ${W} ${H}`, hole || 'díra 12 skrz v 30 30'];
  const pair = async (key, z, good, bad) => {
    const t1 = await job(key + 'a', [...start(key + 'a'), `zadání "${z}. Materiál ocel."`, ...good, ...TAIL]);
    fs.writeFileSync(S + key + '-ok.txt', t1);
    ok(stateOf(t1) === 'HOTOVO', `${key}: správný model → HOTOVO (je ${stateOf(t1)})`);
    const t2 = await job(key + 'b', [...start(key + 'b'), `zadání "${z}. Materiál ocel."`, ...bad, ...TAIL]);
    fs.writeFileSync(S + key + '-ne.txt', t2);
    ok(stateOf(t2) !== 'HOTOVO', `${key}: odchylka → ne HOTOVO (je ${stateOf(t2)})`);
  };
  await step('three-quarters', () => pair('N1', `${BE} Make the plate three quarters as wide.`, plate(100, 45, 12), plate(100, 60, 12)));
  await step('pct-kleiner', () => pair('N2', `${BD} Bohrung 20 % kleiner.`, plate(100, 60, 12, 'díra 9,6 skrz v 30 30'), plate(100, 60, 12)));
  await step('enum', () => pair('N3', `${B} Délku na 120, šířku na 70 a díru na Ø14.`, plate(120, 70, 12, 'díra 14 skrz v 30 30'), plate(120, 60, 12, 'díra 14 skrz v 30 30')));
  await step('shorten-move', async () => {
    const t = await job('N4', [...start('N4'), `zadání "${BE} Shorten by 15 mm and move the hole 5 mm to the right. Materiál ocel."`, ...plate(85, 60, 12, 'díra 12 skrz v 35 30'), ...TAIL]);
    fs.writeFileSync(S + 'n4.txt', t);
    ok(stateOf(t) === 'HOTOVO', `zkrátit o 15 a díru o 5 doprava → HOTOVO (je ${stateOf(t)})`);
  });
  await step('no-value', async () => {
    const t = await job('N5', [...start('N5'), `zadání "${BE} Make the hole bigger. Materiál ocel."`, ...plate(100, 60, 12), ...TAIL]);
    fs.writeFileSync(S + 'n5.txt', t);
    ok(stateOf(t) === 'K POTVRZENÍ' && /Make the hole bigger/.test(t), `slovo změny bez hodnoty → K POTVRZENÍ s citací (je ${stateOf(t)})`);
  });
  await step('t05', async () => {
    const Z = 'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523."';
    const t = await job('N6', [...start('N6'), Z, 'válec 120 12', 'válec 60 32', 'díra 40 skrz v 0 0', 'díra 10 skrz v 45 0', 'pole kruhové 4 osa Z v 0 0 0', 'materiál 11 523', 'výkres A3 měřítko 1:1 pohledy přední,horní,iso', 'výkres dokótovat', 'zadání doplnit "Otvor uprostřed bude nově Ø42 s tolerancí H7."', 'upravit "Díra 1" diameter=42', 'výkres přepočítat', 'výkres tolerance Ø42 H7', 'výkres stav vše', 'předat']);
    fs.writeFileSync(S + 'n6.txt', t);
    ok(stateOf(t) === 'HOTOVO' && /Změny zadání/.test(t), `T05 „bude nově Ø42 s tolerancí H7“ → HOTOVO se Změnami zadání (je ${stateOf(t)})`);
  });
  await p.screenshot({ path: S + 'konec.png' }).catch(() => {});
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
