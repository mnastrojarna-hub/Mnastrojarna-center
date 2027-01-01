/**
 * Práce ve velké sestavě (vlna 28, VE28-02): 1 200 lopatek ve 12 řadách, dvě desky s vazbou a jeden volný díl. Tažení dílu úchopem –
 * obraz i poloha po puštění, Zpět, Znovu a uložený soubor; řez; přehrávání pohybu; snímek a tažení uprostřed přestavby scény, která
 * se u velké sestavy staví po kouscích stranou. Vypisuje nejdelší úlohu hlavního vlákna každého kroku, mez je v čase procesoru.
 *   OKNO_MS = mez času procesoru (výchozí 200)
 */
const K = require('./lib/klik.cjs');
const { startCad } = require('./w26vykon/start.cjs');
const { cpuTasks } = require('./w26vykon/cpu-tasks.cjs');
const { ok, S } = K.suite('cad-w28-okno-prace', process.argv[2]);
const LIMIT = Number(process.env.OKNO_MS || 200);
const clean = (r) => !/^✗/m.test(r);
const near = (a, b, tol = 0.01) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await startCad(p, K.BASE());
  const run = (t, q = p) => q.evaluate((x) => window.mcad.run(x).then(String), t);
  const rows = ['nový díl "Lopatka"', 'kvádr 30 4 60 v 200 0 0', 'nový díl "Deska"', 'kvádr 100 100 10', 'nový díl "Kostka"', 'kvádr 80 80 80', 'nová sestava "Rotor"'];
  for (let i = 0; i < 12; i++) rows.push(`vložit "Lopatka" v 0 0 ${i * 90} jako "Řada ${i + 1}"`, `sestava pole "Řada ${i + 1}" kruhové 100 osa Z`);
  rows.push('vložit "Deska" v 600 0 0 jako "Spodní" ukotvit', 'vložit "Deska" v 600 0 100 jako "Horní"', 'sestava vazba vzdálenost "Horní" spodní "Spodní" horní hodnota 90 název "ZDVIH"', 'vložit "Kostka" v 450 0 500 jako "Volná"');
  const out = await run(rows.join('\n'));
  const count = () => p.evaluate(() => window.mcad.getDocument().components.length);
  ok((await count()) === 1203, `sestava má ${await count()} součástí ${out.split('\n').filter((l) => /^✗/.test(l)).slice(0, 2).join(' | ')}`);
  await K.idle(p);
  await p.waitForTimeout(3000);

  const cpu = await cpuTasks(b, p);
  const steps = [];
  const step = async (name, f, rest = 1200) => {
    const a = await cpu.mark();
    const r = await f();
    await p.waitForTimeout(rest);
    steps.push({ name, a, z: await cpu.mark() });
    return r;
  };
  const pos = (name, q = p) => q.evaluate((n) => { const go = (l) => { for (const c of l) { if (c.name === n || c.alias === n) return c.placement.position; const r = c.source.kind === 'asm' && go(c.source.doc.components || []); if (r) return r; } return null; }; return go(window.mcad.getDocument().components); }, name);
  /** plátna modelu složená přes sebe; `want` = barva hledaných bodů */
  const look = (want) => p.evaluate((want) => {
    const list = [...document.querySelectorAll('main canvas')].filter((c) => c.width > 300 && getComputedStyle(c).display !== 'none' && c.style.opacity !== '0');
    const box = list[0].getBoundingClientRect();
    const o = document.createElement('canvas');
    [o.width, o.height] = [Math.round(box.width), Math.round(box.height)];
    const g = o.getContext('2d', { willReadFrequently: true });
    for (const c of list) { const r = c.getBoundingClientRect(); if (Math.abs(r.width - box.width) < 4) g.drawImage(c, 0, 0, o.width, o.height); }
    const d = g.getImageData(0, 0, o.width, o.height).data;
    let n = 0, sx = 0, sy = 0, top = 1e9, bot = -1;
    const row = new Map();
    for (let y = 0, i = 0; y < o.height; y++) for (let x = 0; x < o.width; x++, i += 4) {
      const [r, gg, bb, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
      if (a < 200) continue;
      if (want === 'z' ? !(bb > 200 && r < 60 && gg < 60) : want === 'cervena' ? !(r > 90 && gg < r * 0.45 && bb < r * 0.45) : false) continue;
      n++; sx += x; sy += y; top = Math.min(top, y); bot = Math.max(bot, y);
      if (!row.has(y)) row.set(y, []);
      row.get(y).push(x);
    }
    const y = Math.max(top, bot - 6); // spodní hrot šipky
    const xs = n ? row.get(y) || row.get(bot) : [];
    return { n, x: box.left + (n ? sx / n : 0), y: box.top + (n ? sy / n : 0), tip: n ? { x: box.left + xs[xs.length >> 1], y: box.top + y } : null };
  }, want);

  // ── tažení úchopem ──
  ok(clean(await run('sestava komponenta "Volná" barva #d01010\nzobraz přední')), 'barva dílu a pohled zepředu');
  await p.waitForTimeout(1500);
  const p0 = await pos('Volná');
  // zatížený stroj bez grafické karty nakreslí nový pohled a barvu i po několika vteřinách
  let red0 = await look('cervena');
  for (const t0 = Date.now(); red0.n <= 100 && Date.now() - t0 < 20000; red0 = await look('cervena')) await p.waitForTimeout(250);
  ok(red0.n > 100, `volný díl je vidět červeně (${red0.n} bodů)`);
  await p.mouse.click(red0.x, red0.y);
  await p.waitForTimeout(600);
  const sel = await p.evaluate(() => window.mcad.selection());
  ok(sel.length === 1 && /Volná|Kostka/.test(JSON.stringify(sel)), `klik vybral volný díl (${JSON.stringify(sel).slice(0, 120)})`);
  await p.keyboard.press('g');
  await p.waitForTimeout(900);
  const arrow = await look('z');
  ok(!!arrow.tip && Math.abs(arrow.x - red0.x) < 40 && Math.abs(arrow.y - red0.y) < 60, `úchop je u vybraného dílu (šipka Z u ${arrow.x.toFixed(0)}, ${arrow.y.toFixed(0)}, díl ${red0.x.toFixed(0)}, ${red0.y.toFixed(0)})`);
  await p.screenshot({ path: `${S}uchop.png` });
  let mid = null;
  const pull = async (dy, before) => {
    const a = (await look('z')).tip;
    if (before) await before();
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(a.x, a.y + (dy * i) / 12); await p.waitForTimeout(25); }
    await p.waitForTimeout(400);
    mid = await look('cervena');
    await p.mouse.up();
  };
  await step('tažení úchopem', () => pull(120), 1800);
  const p1 = await pos('Volná');
  const red1 = await look('cervena');
  ok(p1[2] < p0[2] - 20 && near(p1.slice(0, 2), p0.slice(0, 2)), `po puštění je díl posunutý jen v ose Z (${p0} → ${p1})`);
  ok(mid.y > red0.y + 40 && Math.abs(red1.y - mid.y) < 6 && Math.abs(red1.x - red0.x) < 6, `obraz: díl jede s myší a po puštění zůstane na místě (výška ${red0.y.toFixed(0)} → při tažení ${mid.y.toFixed(0)} → po puštění ${red1.y.toFixed(0)})`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  await step('Zpět', () => p.keyboard.press('Control+z'), 1800);
  const red2 = await look('cervena');
  ok(near(await pos('Volná'), p0) && Math.abs(red2.y - red0.y) < 3 && Math.abs(red2.n - red0.n) < red0.n * 0.05, `Zpět vrátí polohu i obraz (${await pos('Volná')}, výška ${red2.y.toFixed(0)})`);
  await step('Znovu', () => p.keyboard.press('Control+y'), 1800);
  ok(near(await pos('Volná'), p1), `Znovu vrátí posun (${await pos('Volná')})`);

  // ── uložení a otevření v novém okně ──
  const dl = p.waitForEvent('download', { timeout: 60000 });
  await step('uložení', async () => { await p.keyboard.press('Control+s'); await (await dl).saveAs(`${S}rotor.mcad`); });
  const q = await ctx.newPage();
  await startCad(q, K.BASE());
  await q.locator('input[type=file]').first().setInputFiles(`${S}rotor.mcad`);
  await q.waitForFunction(() => window.mcad.getDocument().components?.length === 1203, null, { timeout: 120000 }).catch(() => {});
  const p2 = await pos('Volná', q).catch(() => null);
  ok(p2 && near(p2, p1, 1e-6), `uložený soubor má polohu po tažení (${p2})`);
  await q.close();
  await p.bringToFront();

  // ── snímek uprostřed přestavby scény: nikdy nesmí ukázat starý ani poloviční stav ──
  const shots = await step('snímky během přestavby', () => p.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const read = async () => {
      const s = await window.mcad.screenshot();
      const im = new Image();
      im.src = typeof s === 'string' ? s : s.dataUrl || s.url || (s.base64 && `data:image/png;base64,${s.base64}`);
      await im.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [im.width, im.height];
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let red = 0, dark = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 90 && d[i + 1] < d[i] * 0.45 && d[i + 2] < d[i] * 0.45) red++; else if (d[i] + d[i + 1] + d[i + 2] < 330) dark++; }
      return [red, dark];
    };
    const out = [];
    for (let k = 0; k < 6; k++) {
      await window.mcad.run(k % 2 ? 'sestava zobrazit vše' : 'sestava skrýt "Volná"');
      for (let i = 0; i < k >> 1; i++) await frame(); // pokaždé o snímek později
      out.push({ shown: k % 2, at: await read() });
      await new Promise((r) => setTimeout(r, 900));
    }
    return out;
  }), 1200);
  const darks = shots.map((x) => x.at[1]);
  ok(shots.every((x) => (x.shown ? x.at[0] > 100 : x.at[0] < 20)), `snímek hned po změně ukazuje nový stav (červených bodů ${shots.map((x) => x.at[0]).join(', ')})`);
  ok(Math.min(...darks) > 1000 && Math.min(...darks) > Math.max(...darks) * 0.9, `na žádném snímku nechybí část sestavy (tmavých bodů ${darks.join(', ')})`);

  // ── tažení začaté uprostřed přestavby ──
  await p.mouse.click(5 + (await look('cervena')).x, (await look('cervena')).y);
  await p.waitForTimeout(500);
  await p.keyboard.press('g');
  await p.waitForTimeout(900);
  const q0 = await pos('Volná');
  await step('tažení během přestavby', () => pull(-60, () => run('sestava skrýt "Řada 12"')), 1800);
  const q1 = await pos('Volná');
  const hid = await p.evaluate(() => window.mcad.getDocument().components.filter((c) => c.hidden).length);
  const red3 = await look('cervena');
  ok(q1[2] > q0[2] + 10 && near(q1.slice(0, 2), q0.slice(0, 2)) && hid === 1 && Math.abs(red3.y - mid.y) < 6, `díl tažený během přestavby skončí tam, kde byl puštěn, a souběžná změna zůstane (${q0} → ${q1}, skrytých ${hid})`);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await run('sestava zobrazit vše');
  await p.waitForTimeout(1500);

  // ── řez ──
  const full = await look('');
  await step('řez zapnout', () => run('řez Y 0'), 1800);
  const cut = await look('');
  ok(cut.n > 500 && Math.abs(cut.n - full.n) > 100, `řez se projeví v obraze (${full.n} → ${cut.n} bodů)`);
  await p.screenshot({ path: `${S}rez.png` });
  await step('řez posunout', () => run('řez Y 100'), 1500);
  await step('řez vypnout', () => run('řez vyp'), 1800);
  const back = await look('');
  ok(Math.abs(back.n - full.n) < full.n * 0.02, `po vypnutí řezu je obraz jako předtím (${back.n} z ${full.n} bodů)`);

  // ── pohyb ──
  const mot = await step('výpočet pohybu', () => run('pohyb motor lineární vazba "ZDVIH" 90..30 kroky 20'), 1500);
  ok(clean(mot), `studie pohybu spočítaná ${mot.split('\n').filter((l) => /^✗/.test(l)).join(' | ')}`);
  const player = p.locator('[data-motion-player]');
  await player.waitFor({ timeout: 30000 });
  await p.locator('[data-player-scrub]').fill('0');
  await p.waitForTimeout(800);
  const m0 = await look('');
  const frames = await step('přehrávání pohybu', () => p.evaluate(() => new Promise((res) => {
    const seen = new Set();
    const t0 = performance.now();
    const btn = () => document.querySelector('[data-player-play]');
    btn().click();
    const tick = () => {
      seen.add(document.querySelector('[data-player-time]')?.textContent || '');
      const on = btn().textContent.includes('❚');
      if ((!on && performance.now() - t0 > 300) || performance.now() - t0 > 30000) return res({ n: seen.size, ms: Math.round(performance.now() - t0), on });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })));
  ok(frames.n >= 5 && !frames.on, `přehrávání proběhlo do konce (${frames.n} různých poloh za ${frames.ms} ms)`);
  await p.locator('[data-player-scrub]').fill('20');
  await p.waitForTimeout(800);
  const m1 = await look('');
  ok(Math.abs(m1.y - m0.y) + Math.abs(m1.n - m0.n) > 0.5, `deska se v obraze posunula (těžiště obrazu ${m0.y.toFixed(1)} → ${m1.y.toFixed(1)}, bodů ${m0.n} → ${m1.n})`);
  await p.screenshot({ path: `${S}pohyb.png` });

  const of = await cpu.stop();
  for (const s of steps) { const m = of(s.a, s.z); ok(m && m.cpu <= LIMIT, `${s.name}: nejdelší úloha ${m?.cpu} ms procesoru, ${m?.wall} ms skutečně (mez ${LIMIT} ms procesoru)`); }
  ok(!errs.length, `bez chyb stránky ${errs.join(' | ')}`);
  await b.close();
})().catch((e) => { ok(false, String(e).slice(0, 600)); process.exit(1); });
