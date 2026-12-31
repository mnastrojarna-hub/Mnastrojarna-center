/**
 * Výkres sestavy s desítkami tisíc součástí (vlna 28, VE28-02): nový list, přepnutí na jinou kartu a zpět na otevřený list.
 * Hlídá nejdelší zastavení okna (čas procesoru hlavního vlákna), počet čar na listu a že se obraz po přepnutí nezměnil.
 *   KUSU = součástí v řadě (výchozí 200, řad je 100) · OKNO_MS = mez zastavení (výchozí 500)
 */
const K = require('./lib/klik.cjs');
const { startCad } = require('./w26vykon/start.cjs');
const { cpuTasks } = require('./w26vykon/cpu-tasks.cjs');
const { ok, S } = K.suite('cad-w28-velky-list', process.argv[2]);
const LIMIT = Number(process.env.OKNO_MS || 500);
const [ROWS, N] = [100, Number(process.env.KUSU || 200)];

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(900000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await startCad(p, K.BASE());
  const run = (t) => p.evaluate((x) => window.mcad.run(x).then(String), t);
  const bad = (r) => r.split('\n').filter((l) => /^✗/.test(l)).slice(0, 2).join(' | ');
  // řady kvádrů vedle sebe – v pohledu shora je vidět každý
  const r0 = await run(['nový díl "Kostka"', 'kvádr 6 6 6', 'nová sestava "Rošt"', 'vložit "Kostka"'].join('\n'));
  ok(!bad(r0), `základ sestavy ${bad(r0)}`);
  const n = await p.evaluate(async ([rows, n]) => {
    const d = window.mcad.getDocument();
    const c = d.components[0];
    d.components = [];
    d.name = 'Mříž';
    for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) d.components.push({ ...c, id: `k${y}_${x}`, placement: { position: [x * 10, y * 10, 0], rotation: [0, 0, 0] } });
    await window.mcad.run(JSON.stringify(d));
    return window.mcad.getDocument().components.length;
  }, [ROWS, N]);
  ok(n === ROWS * N, `sestava má ${n} součástí`);
  await K.idle(p);
  await p.waitForTimeout(5000);

  const cpu = await cpuTasks(b, p);
  const steps = [];
  const step = async (name, f, rest = 4000) => {
    const a = await cpu.mark();
    const t0 = Date.now();
    const r = await f();
    const ms = Date.now() - t0;
    await p.waitForTimeout(rest);
    steps.push({ name, ms, a, z: await cpu.mark() });
    return r;
  };
  /** čáry nakresleného listu (největší SVG na stránce, bez ikon): počet úseků ve všech cestách a otisk jejich textu */
  const sheet = () => p.evaluate(() => {
    let best = { lines: 0, hash: 0 };
    for (const svg of document.querySelectorAll('svg[viewBox]')) {
      let [lines, hash] = [0, 0];
      for (const e of svg.querySelectorAll('path, polyline, line')) {
        const t = e.getAttribute('d') || e.getAttribute('points') || 'M';
        for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (c === 77) lines++; hash = (hash * 31 + c) | 0; }
      }
      if (lines > best.lines) best = { lines, hash };
    }
    return best;
  });
  /** počká, až je na obrazovce aspoň `min` čar listu */
  const drawn = async (min) => { for (const t0 = Date.now(); Date.now() - t0 < 300000 && (await sheet()).lines < min;) await p.waitForTimeout(1000); };
  const r1 = await step('nový list', async () => { const r = await run('výkres A2 na šířku pohledy přední,horní'); await drawn(n); return r; });
  const s1 = await sheet();
  ok(!bad(r1) && s1.lines >= n, `na listu je ${s1.lines} čar ${bad(r1)}`);
  await p.screenshot({ path: `${S}list.png` });
  const r2 = await step('přepnutí na díl', () => run('záložka "Kostka"'));
  const r3 = await step('zpět na sestavu', () => run('záložka "Mříž"'));
  ok(!bad(r2 + r3), `přepínání karet ${bad(r2 + r3)}`);
  await step('otevření listu', async () => { await run('výkres list 1'); await drawn(s1.lines); });
  const s2 = await sheet();
  ok(s2.lines === s1.lines && s2.hash === s1.hash, `po návratu je list stejný (${s2.lines} čar)`);
  const of = await cpu.stop();
  for (const s of steps) { const m = of(s.a, s.z); ok(m && m.cpu <= LIMIT, `${s.name}: nejdelší zastavení ${m?.cpu} ms procesoru, ${m?.wall} ms skutečně (mez ${LIMIT}), celkem ${s.ms} ms`); }
  ok(!errs.length, `bez chyb stránky ${errs.join(' | ')}`);
  await b.close();
})().catch((e) => { ok(false, String(e).slice(0, 600)); process.exit(1); });
