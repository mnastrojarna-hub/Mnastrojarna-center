// Odezva hlavního vlákna u velké sestavy (vlna 25, kolo 17f – majitel: „vždy nějaký loading, ať to nevypadá jako seklé;
// prohlížeč hlásí, že stránka neodpovídá“). Otevře syntetickou sestavu s > 400 různými díly (díly jen kvádry, aby zkoušku
// neovlivnilo softwarové vykreslování SwiftShaderu) a hlídá:
//   • žádná úloha hlavního vlákna nad mezí času procesoru během otevření a kontroly kolizí,
//   • velká sestava se kreslí stranou (okno nečeká na obraz),
//   • ukazatel průběhu je vidět do 1,5 s od výběru souboru a během načítání (ukazatel výpočtu nebo „Stavím komponenty…“),
//   • kontrola kolizí delší než 1 s ukáže ukazatel průběhu.
// Mez E2E_RESP_MAX_CPU (výchozí 120 ms) je čas procesoru hlavního vlákna v jedné úloze (stopa prohlížeče). Skutečný čas se jen
// vypisuje: na stejném sestavení vycházel 113 až 421 ms podle toho, jak moc procesor zabrala pomocná jádra a sousedé na stroji.
// Že měření zpomalení pozná, dokazuje každý běh vloženým výpočtem 250 ms; E2E_BLOK=250 ho vloží přímo do otevření a kolizí → FAIL.
//
//   E2E_BASE=http://127.0.0.1:4092 node e2e/cad-perf-responsive.e2e.cjs [soubor.step]
//   bez souboru vygeneruje scripts/gen-perf-asm.mjs --parts E2E_RESP_PARTS (výchozí 450) --simple do E2E_BIG_DIR
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');
const { cpuTasks } = require('./w26vykon/cpu-tasks.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const DIR = process.env.E2E_BIG_DIR || os.tmpdir();
const MAX_CPU = Number(process.env.E2E_RESP_MAX_CPU || 120);
const BLOK = Number(process.env.E2E_BLOK || 0);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

function fixture(parts) {
  const file = path.join(DIR, `mn-perf-${parts}s.step`);
  if (!fs.existsSync(file) || fs.statSync(file).size < 1000) execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', String(parts), '--simple', '--out', file], { stdio: 'inherit', timeout: 600000 });
  return file;
}

const initProbe = () => {
  window.__lt = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  } catch { /* bez longtask API */ }
  window.__busy = [];
  window.__seen = [];
  setInterval(() => {
    const t = document.body ? document.body.innerText : '';
    const chip = document.querySelector('[data-compute]');
    if (chip || /Stavím komponenty|Čtu strukturu sestavy|Načítám díl/.test(t)) window.__busy.push([performance.now(), chip ? chip.textContent.slice(0, 80) : 'chip']);
    for (const m of t.match(/(Sestava [^\n]* zobrazena za[^\n]*|Soubor [^\n]* se nepodařilo[^\n]*|Jádro CAD[^\n]*)/g) || [])
      if (!window.__seen.some((x) => x.text === m)) window.__seen.push({ at: performance.now(), text: m });
  }, 100);
};
const lts = (p, from, to = Infinity) => p.evaluate(([f, t]) => (window.__lt || []).filter((x) => x[0] >= f && x[0] <= t), [from, to]);

(async () => {
  // scripts/e2e-ci.sh dává jako argument složku na výstupy – soubor je to jen tehdy, když jde o soubor
  const arg = process.argv[2];
  const file = arg && fs.existsSync(arg) && fs.statSync(arg).isFile() ? arg : fixture(Number(process.env.E2E_RESP_PARTS || 450));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(initProbe);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await startCad(p, BASE);
  await p.waitForTimeout(1500);

  const cpu = await cpuTasks(b, p);
  /** schválně vložený výpočet: tolik práce, kolik na volném procesoru trvá `ms` (skutečný čas by na vytíženém stroji lhal) */
  const block = (ms) => p.evaluate((want) => {
    const work = (n) => { let x = 1; for (let i = 0; i < n; i++) x = Math.imul(x ^ i, 1597334677) >>> 1; window.__blok = x; };
    let one = Infinity;
    work(2e6);
    for (let i = 0; i < 8; i++) { const t = performance.now(); work(2e6); one = Math.min(one, performance.now() - t); }
    return new Promise((done) => setTimeout(() => { work(Math.round((2e6 * want) / one)); done(); }, 0));
  }, ms);

  // ── otevření ──
  const m0 = await cpu.mark();
  const t0 = await p.evaluate(() => performance.now());
  await p.locator('input[type=file]').first().setInputFiles(file);
  if (BLOK) void block(BLOK);
  let fin = null;
  for (let i = 0; i < 1200 && !fin; i++) {
    await p.waitForTimeout(250);
    fin = (await p.evaluate(() => window.__seen)).find((x) => x.at >= t0) || null;
  }
  ok(fin && /zobrazena za/.test(fin.text), `sestava otevřena (${fin ? fin.text.slice(0, 110) : 'bez výsledku'})`);
  await p.waitForTimeout(1500); // dokreslení a poslední dávky
  const t1 = await p.evaluate(() => performance.now());
  const m1 = await cpu.mark();
  const openLt = await lts(p, t0, t1);
  const busy = (await p.evaluate(() => window.__busy)).filter((x) => x[0] >= t0 && x[0] <= t1);
  const openMs = fin ? fin.at - t0 : t1 - t0;
  const maxOpen = Math.round(openLt.reduce((m, x) => Math.max(m, x[1]), 0));
  console.log(`otevření ${Math.round(openMs)} ms: dlouhé úlohy ${openLt.length}× Σ${Math.round(openLt.reduce((s, x) => s + x[1], 0))} ms, nejdelší ${maxOpen} ms; ukazatel vidět ${busy.length}× (první za ${busy.length ? Math.round(busy[0][0] - t0) : '–'} ms)`);
  ok(openMs < 1500 || (busy.length > 0 && busy[0][0] - t0 <= 1500), 'ukazatel průběhu je vidět do 1,5 s od výběru souboru');
  // během načítání nesmí být dlouhá doba bez ukazatele (mezery mezi záznamy po 100 ms; první 1,5 s a konec se nepočítají)
  let gap = 0;
  const marks = [t0 + 1500, ...busy.map((x) => x[0]).filter((x) => x > t0 + 1500 && x < t0 + openMs - 500)];
  for (let i = 1; i < marks.length; i++) gap = Math.max(gap, marks[i] - marks[i - 1]);
  if (openMs > 3000 && marks.length > 1) ok(gap <= 2500, `ukazatel průběhu po celou dobu načítání (největší mezera ${Math.round(gap)} ms)`);

  // strom velké podsestavy drží v okně jen řádky poblíž viditelné části (near-rows.tsx) – dohromady nesmí nic chybět a po posunu dolů tam řádky jsou
  const want = Number((fin ? fin.text : '').match(/: ([\d\s\u00a0]+) komponent/)?.[1].replace(/\D/g, '') || 0);
  const tree = () => p.evaluate(() => { const far = [...document.querySelectorAll('[data-far-rows]')]; return { here: document.querySelectorAll('[data-sub-row]').length, far: far.reduce((n, e) => n + Number(e.dataset.farRows), 0), dom: document.getElementsByTagName('*').length }; });
  const before = await tree();
  const rows = before.here + before.far;
  ok(rows >= want && want > 0, `strom sestavy má všechny řádky (${rows} řádků podsestav, ${want} komponent)`);
  ok(before.dom < 15000, `okno drží jen potřebné řádky (${before.here} z ${rows}, prvků stránky ${before.dom})`);
  await p.evaluate(() => { let e = document.querySelector('[data-far-rows]'); while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; e?.setAttribute('data-e2e-strom', ''); if (e) e.scrollTop = e.scrollHeight; });
  await p.waitForTimeout(400);
  const seen = await p.evaluate(() => { const b = document.querySelector('[data-e2e-strom]')?.getBoundingClientRect(); return b ? [...document.querySelectorAll('[data-sub-row]')].filter((r) => { const q = r.getBoundingClientRect(); return q.height && q.top < b.bottom && q.bottom > b.top; }).length : 0; });
  ok(seen > 5, `po posunu na konec stromu jsou řádky vidět (${seen})`);

  // ── kontrola kolizí ──
  const m2 = await cpu.mark();
  const k0 = await p.evaluate(() => performance.now());
  if (BLOK) void block(BLOK);
  const log = String(await p.evaluate(() => window.mncad.run('kolize')).catch((e) => 'chyba: ' + e.message));
  const k1 = await p.evaluate(() => performance.now());
  await p.waitForTimeout(500);
  const m3 = await cpu.mark();
  const kLt = await lts(p, k0, k1 + 500);
  const kBusy = (await p.evaluate(() => window.__busy)).filter((x) => x[0] >= k0 && x[0] <= k1);
  const maxK = Math.round(kLt.reduce((m, x) => Math.max(m, x[1]), 0));
  console.log(`kolize ${Math.round(k1 - k0)} ms: dlouhé úlohy ${kLt.length}× nejdelší ${maxK} ms; ukazatel ${kBusy.length}×; ${log.split('\n')[0].slice(0, 120)}`);
  ok(!/chyba:/.test(log), 'kontrola kolizí doběhla');
  // důkaz, že měření skutečné zpomalení pozná: 250 ms výpočtu vložených do klidné stránky musí být nad mezí
  const m4 = await cpu.mark();
  await block(250);
  await p.waitForTimeout(300);
  const m5 = await cpu.mark();
  const task = await cpu.stop();
  const cpuOf = (what, a, z) => { const t = task(a, z); console.log(`${what}: nejdelší úloha ${t?.cpu} ms procesoru; pro informaci skutečně ${t?.wall} ms, z toho procesor ${t?.wallCpu} ms`); return t || { cpu: Infinity }; };
  const [openCpu, collCpu, proof] = [cpuOf('otevření', m0, m1), cpuOf('kolize', m2, m3), cpuOf('vložených 250 ms', m4, m5)];
  ok(openCpu.cpu <= MAX_CPU, `otevření: nejdelší úloha do ${MAX_CPU} ms procesoru (${openCpu.cpu} ms)`);
  ok(collCpu.cpu <= MAX_CPU, `kontrola kolizí: nejdelší úloha do ${MAX_CPU} ms procesoru (${collCpu.cpu} ms)`);
  ok(proof.clock && proof.cpu > MAX_CPU, `měření pozná vložený výpočet (${proof.cpu} ms nad mezí ${MAX_CPU} ms)`);
  // čekání na kreslení se do času procesoru nepočítá – hlídá se tím, že se velká sestava kreslí stranou (vlákna w27velke/cpu-paint.ts, jinak async-paint.ts)
  const side = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll('[data-async-frames],[data-cpu-frames]')].map((e) => Number(e.dataset.asyncFrames || 0) + Number(e.dataset.cpuFrames || 0))));
  ok(side > 0, `velká sestava se kreslí stranou, okno na ni nečeká (${side} obrazů)`);
  if (k1 - k0 > 1000) ok(kBusy.length > 0, 'kontrola kolizí delší než 1 s ukazuje průběh');
  ok(!errs.length, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
