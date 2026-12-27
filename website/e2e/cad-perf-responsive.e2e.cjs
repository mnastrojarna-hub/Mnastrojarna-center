// Odezva hlavního vlákna u velké sestavy (vlna 25, kolo 17f – majitel: „vždy nějaký loading, ať to nevypadá jako seklé;
// prohlížeč hlásí, že stránka neodpovídá“). Otevře syntetickou sestavu s > 400 různými díly (díly jen kvádry, aby zkoušku
// neovlivnilo softwarové vykreslování SwiftShaderu) a hlídá:
//   • žádná dlouhá úloha hlavního vlákna nad prahem (PerformanceObserver 'longtask') během otevření a kontroly kolizí,
//   • ukazatel průběhu je vidět do 1,5 s od výběru souboru a během načítání (ukazatel výpočtu nebo „Stavím komponenty…“),
//   • kontrola kolizí delší než 1 s ukáže ukazatel průběhu.
// Práh dlouhé úlohy E2E_RESP_MAX_LT (výchozí 200 ms – prohlížeč hlásí „stránka neodpovídá“ až po sekundách, uživatel vnímá
// zásek od ~100–200 ms; v SwiftShaderu stojí i malé vykreslení desítky ms, proto ne 100 ms).
//
//   E2E_BASE=http://127.0.0.1:4092 node e2e/cad-perf-responsive.e2e.cjs [soubor.step]
//   bez souboru vygeneruje scripts/gen-perf-asm.mjs --parts E2E_RESP_PARTS (výchozí 450) --simple do E2E_BIG_DIR
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const DIR = process.env.E2E_BIG_DIR || os.tmpdir();
const MAX_LT = Number(process.env.E2E_RESP_MAX_LT || 200);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

function fixture(parts) {
  const file = path.join(DIR, `mn-perf-${parts}s.step`);
  if (!fs.existsSync(file) || fs.statSync(file).size < 1000) execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', String(parts), '--simple', '--out', file], { stdio: 'inherit', timeout: 600000 });
  return file;
}

const initProbe = () => {
  // rozbor nejdelších snímků do výpisu (na podmínky zkoušky nemá vliv): kdy, jak dlouho, z toho skripty a styly s rozložením
  window.__laf = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__laf.push([e.startTime, e.duration, e.scripts.reduce((q, x) => q + x.duration, 0), e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0, e.scripts.map((x) => x.invoker + ' ' + Math.round(x.duration)).join(', ').slice(0, 160)]); }).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* starší prohlížeč */ }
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

  // ── otevření ──
  const t0 = await p.evaluate(() => performance.now());
  await p.locator('input[type=file]').first().setInputFiles(file);
  let fin = null;
  for (let i = 0; i < 1200 && !fin; i++) {
    await p.waitForTimeout(250);
    fin = (await p.evaluate(() => window.__seen)).find((x) => x.at >= t0) || null;
  }
  ok(fin && /zobrazena za/.test(fin.text), `sestava otevřena (${fin ? fin.text.slice(0, 110) : 'bez výsledku'})`);
  await p.waitForTimeout(1500); // dokreslení a poslední dávky
  const t1 = await p.evaluate(() => performance.now());
  const openLt = await lts(p, t0, t1);
  const busy = (await p.evaluate(() => window.__busy)).filter((x) => x[0] >= t0 && x[0] <= t1);
  const openMs = fin ? fin.at - t0 : t1 - t0;
  const maxOpen = Math.round(openLt.reduce((m, x) => Math.max(m, x[1]), 0));
  console.log(`otevření ${Math.round(openMs)} ms: dlouhé úlohy ${openLt.length}× Σ${Math.round(openLt.reduce((s, x) => s + x[1], 0))} ms, nejdelší ${maxOpen} ms; ukazatel vidět ${busy.length}× (první za ${busy.length ? Math.round(busy[0][0] - t0) : '–'} ms)`);
  const laf = (await p.evaluate(() => window.__laf)).filter((x) => x[0] >= t0 && x[0] <= t1).sort((x, y) => y[1] - x[1]).slice(0, 4);
  for (const x of laf) console.log(`  snímek +${Math.round(x[0] - t0)} ms: ${Math.round(x[1])} ms, skripty ${Math.round(x[2])}, styly a kreslení ${Math.round(x[3])} – ${x[4]}`);
  ok(maxOpen <= MAX_LT, `otevření bez dlouhé úlohy nad ${MAX_LT} ms (nejdelší ${maxOpen} ms)`);
  ok(openMs < 1500 || (busy.length > 0 && busy[0][0] - t0 <= 1500), 'ukazatel průběhu je vidět do 1,5 s od výběru souboru');
  // během načítání nesmí být dlouhá doba bez ukazatele (mezery mezi záznamy po 100 ms; první 1,5 s a konec se nepočítají)
  let gap = 0;
  const marks = [t0 + 1500, ...busy.map((x) => x[0]).filter((x) => x > t0 + 1500 && x < t0 + openMs - 500)];
  for (let i = 1; i < marks.length; i++) gap = Math.max(gap, marks[i] - marks[i - 1]);
  if (openMs > 3000 && marks.length > 1) ok(gap <= 2500, `ukazatel průběhu po celou dobu načítání (největší mezera ${Math.round(gap)} ms)`);

  // strom velké podsestavy se staví po kouscích – po otevření v něm nesmí nic chybět
  const want = Number((fin ? fin.text : '').match(/: ([\d\s\u00a0]+) komponent/)?.[1].replace(/\D/g, '') || 0);
  const rows = await p.locator('[data-sub-row]').count();
  ok(rows >= want && want > 0, `strom sestavy má všechny řádky (${rows} řádků podsestav, ${want} komponent)`);

  // ── kontrola kolizí ──
  const k0 = await p.evaluate(() => performance.now());
  const log = String(await p.evaluate(() => window.mncad.run('kolize')).catch((e) => 'chyba: ' + e.message));
  const k1 = await p.evaluate(() => performance.now());
  await p.waitForTimeout(500);
  const kLt = await lts(p, k0, k1 + 500);
  const kBusy = (await p.evaluate(() => window.__busy)).filter((x) => x[0] >= k0 && x[0] <= k1);
  const maxK = Math.round(kLt.reduce((m, x) => Math.max(m, x[1]), 0));
  console.log(`kolize ${Math.round(k1 - k0)} ms: dlouhé úlohy ${kLt.length}× nejdelší ${maxK} ms; ukazatel ${kBusy.length}×; ${log.split('\n')[0].slice(0, 120)}`);
  ok(!/chyba:/.test(log), 'kontrola kolizí doběhla');
  ok(maxK <= MAX_LT, `kontrola kolizí bez dlouhé úlohy nad ${MAX_LT} ms (nejdelší ${maxK} ms)`);
  if (k1 - k0 > 1000) ok(kBusy.length > 0, 'kontrola kolizí delší než 1 s ukazuje průběh');
  ok(!errs.length, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
