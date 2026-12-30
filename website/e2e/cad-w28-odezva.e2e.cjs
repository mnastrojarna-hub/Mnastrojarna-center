/** Odezva ve velké sestavě (vlna 28, VE28-13): 1 200 součástí – posun, skrytí, zpět, vložení dílu, přepnutí záložky a otáčení nesmí zaseknout okno. */
const K = require('./lib/klik.cjs');
const { ok, S } = K.suite('cad-w28-odezva', process.argv[2]);
/** nejdelší zaseknutí okna v ms; místní cíl je 200, stroj CI bývá 2× pomalejší */
const LIMIT = Number(process.env.ODEZVA_MS || 500);
(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.addInitScript(() => { window.__l = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__l.push(Math.round(e.duration)))).observe({ type: 'longtask' }); });
  await p.goto(K.BASE() + '/cad', { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => !!window.mcad, null, { timeout: 240000 });
  const run = (t) => p.evaluate((x) => window.mcad.run(x).then(String), t);
  const rows = ['nový díl "Lopatka"', 'kvádr 30 4 60 v 200 0 0', 'válec 6 80 v 200 0 -10', 'nový díl "Kotouč"', 'válec 380 20', 'válec 60 30 v 0 0 -5 odebrat', 'nová sestava "Rotor"', 'vložit "Kotouč"'];
  for (let i = 0; i < 12; i++) rows.push(`vložit "Lopatka" v 0 0 ${i * 90} jako "Řada ${i + 1}"`, `sestava pole "Řada ${i + 1}" kruhové 100 osa Z`);
  const out = await run(rows.join('\n'));
  const n = await p.evaluate(() => window.mcad.getDocument().components.length);
  ok(n === 1201, `sestava má ${n} součástí ${out.split('\n').filter((l) => /^✗/.test(l)).slice(0, 2).join(' | ')}`);
  await p.waitForTimeout(3000);
  const step = async (name, f, check) => {
    await p.evaluate(() => { window.__l = []; });
    const t0 = Date.now();
    const r = await f();
    const ms = Date.now() - t0;
    await p.waitForTimeout(700);
    const worst = Math.max(0, ...(await p.evaluate(() => window.__l)));
    ok(worst <= LIMIT && (!check || check(r)), `${name}: ${ms} ms, nejdelší zaseknutí ${worst} ms`);
  };
  const clean = (r) => !/^✗/m.test(r);
  await step('posun dílu', () => run('sestava komponenta "Kotouč" posun 0 0 5'), clean);
  await step('zpět', () => run('zpět'), clean);
  await step('skrýt', () => run('sestava skrýt "Kotouč"'), clean);
  await step('zobrazit', () => run('sestava zobrazit vše'), clean);
  await step('vložit další díl', () => run('vložit "Kotouč" v 0 0 1200 jako "Kotouč 2"'), clean);
  await step('stav', () => run('stav'), (r) => clean(r) && /1\s?202/.test(r));
  // přepnutí záložky zakládá 3D okno znovu nad týmiž sítěmi (w28pamet-bounds.ts)
  await step('přepnout na díl', () => run('záložka "Kotouč"'), clean);
  await step('přepnout zpět na sestavu', () => run('záložka "Rotor"'), clean);
  await step('otáčení myší', async () => {
    await p.mouse.move(700, 450);
    await p.mouse.down({ button: 'middle' });
    for (let i = 0; i < 30; i++) await p.mouse.move(700 + i * 7, 450 + i * 2);
    await p.mouse.up({ button: 'middle' });
  });
  ok(!errs.length, `bez chyb stránky ${errs.join(' | ')}`);
  await p.screenshot({ path: `${S}rotor.png` });
  await b.close();
})();
