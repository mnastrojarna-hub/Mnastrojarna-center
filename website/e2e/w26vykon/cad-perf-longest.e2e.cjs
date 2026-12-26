// Vlna 27: z čeho se skládá nejdelší úloha hlavního vlákna při otevření sestavy 450 dílů (stejný postup jako cad-perf-responsive).
// Nic nehlídá, jen vypíše tři nejdelší úlohy i s vnořenými událostmi prohlížeče a kroky aplikace, které do nich spadly.
//   E2E_BASE=… E2E_BIG_DIR=… node e2e/w26vykon/cad-perf-longest.e2e.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./start.cjs');
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const file = path.join(process.env.E2E_BIG_DIR || os.tmpdir(), 'mn-perf-450s.step');
if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', '450', '--simple', '--out', file], { stdio: 'inherit', timeout: 600000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  // jako stroj s jiným počtem jader procesoru (podle něj se volí počet pomocných jader CADu)
  if (process.env.E2E_CORES) await p.addInitScript((n) => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => n }), Number(process.env.E2E_CORES));
  await startCad(p, BASE);
  await p.waitForTimeout(1500);
  const cdp = await b.newBrowserCDPSession();
  const ev = [];
  const names = new Map();
  cdp.on('Tracing.dataCollected', (e) => { for (const x of e.value) if (x.name === 'thread_name') names.set(`${x.pid}:${x.tid}`, x.args.name); else if (x.ph === 'X' || x.name === 'mn-t0') ev.push(x); });
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['toplevel', 'cc', 'viz', 'blink', 'base', 'mojom', 'v8.wasm', 'disabled-by-default-v8.wasm', 'disabled-by-default-v8.gc', 'sequence_manager', 'renderer.scheduler', 'devtools.timeline', 'blink.user_timing', 'v8', 'gpu', 'gpu.angle', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.device', 'disabled-by-default-devtools.timeline'] }, transferMode: 'ReportEvents' });
  await p.evaluate(() => performance.mark('mn-t0'));
  const t0 = await p.evaluate(() => performance.getEntriesByName('mn-t0')[0].startTime);
  const w0 = Date.now();
  await p.locator('input[type=file]').first().setInputFiles(file);
  await p.waitForFunction(() => /zobrazena za/.test(document.body.innerText), null, { timeout: 300000, polling: 250 });
  console.log(`otevření ${Date.now() - w0} ms, jader ${process.env.E2E_CORES || 'podle stroje'}`);
  await p.waitForTimeout(1500);
  const what = process.env.E2E_LONGEST || 'otevření'; // „kolize“ = úlohy při kontrole kolizí téže sestavy
  let from = 0;
  if (what === 'kolize') {
    await p.waitForTimeout(4000);
    from = await p.evaluate(() => performance.now());
    await p.evaluate(() => window.mncad.run('kolize'));
    await p.waitForTimeout(600);
  }
  const end = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end');
  await end;
  const perf = await p.evaluate(() => window.mncad.perf().map((e) => ({ ...e, t: e.at - performance.timeOrigin }))); // t = konec kroku
  const z = ev.find((x) => x.name === 'mn-t0');
  const off = z ? z.ts / 1000 - t0 : 0;
  const main = (x) => names.get(`${x.pid}:${x.tid}`) === 'CrRendererMain' && (!z || x.pid === z.pid);
  const tasks = ev.filter((x) => main(x) && /RunTask/.test(x.name) && x.dur > 40000 && x.ts / 1000 - off >= from).sort((a, b2) => b2.dur - a.dur).filter((x, i, l) => !l.slice(0, i).some((y) => x.ts >= y.ts && x.ts < y.ts + y.dur)).slice(0, 3);
  for (const t of tasks) {
    const at = t.ts / 1000 - off;
    console.log(`úloha ${Math.round(t.dur / 1000)} ms (procesor ${Math.round((t.tdur || 0) / 1000)} ms), ${Math.round(at - (from || t0))} ms od začátku (${what})`);
    const sum = new Map();
    for (const x of ev) if (main(x) && x !== t && x.ts >= t.ts && x.ts + x.dur <= t.ts + t.dur && x.dur >= 3000) {
      const d = x.args?.data || {};
      const k = `${x.name} ${d.functionName || ''} ${(d.url || '').split('/').pop()}${d.lineNumber !== undefined ? ':' + d.lineNumber + ':' + d.columnNumber : ''}`.trim();
      const s = sum.get(k) || { n: 0, ms: 0, cpu: 0 };
      s.n++; s.ms += x.dur / 1000; s.cpu += (x.tdur || 0) / 1000;
      sum.set(k, s);
    }
    for (const [k, s] of [...sum].sort((a, c) => c[1].ms - a[1].ms).slice(0, 14)) console.log(`    ${Math.round(s.ms)} ms (procesor ${Math.round(s.cpu)}) ${s.n}× ${k}`);
    // co mezitím dělal proces grafiky (při softwarovém vykreslení na něj stránka čeká)
    const gpu = new Map();
    for (const x of ev) if (x.ts < t.ts + t.dur && x.ts + x.dur > t.ts && x.dur >= 3000 && /Gpu|SwiftShader|Viz/i.test(names.get(`${x.pid}:${x.tid}`) || '')) {
      const g = gpu.get(x.name) || { n: 0, ms: 0, cpu: 0 };
      g.n++; g.ms += x.dur / 1000; g.cpu += (x.tdur || 0) / 1000;
      gpu.set(x.name, g);
    }
    console.log('    grafika: ' + [...gpu].sort((a, c) => c[1].ms - a[1].ms).slice(0, 16).map(([k, g]) => `${k} ${g.n}× ${Math.round(g.ms)} (${Math.round(g.cpu)})`).join(', '));
    // ostatní vlákna stránky (pomocná jádra, úklid paměti): co se s úlohou překrývá a trvá aspoň 10 ms
    const oth = new Map();
    for (const x of ev) if (!main(x) && x.ts < t.ts + t.dur && x.ts + x.dur > t.ts && x.dur >= 10000) {
      const k = `${names.get(`${x.pid}:${x.tid}`)}#${x.tid} ${x.name}`;
      oth.set(k, `${Math.round((x.ts - t.ts) / 1000)}+${Math.round(x.dur / 1000)} (${Math.round((x.tdur || 0) / 1000)})`);
    }
    console.log('    vlákna: ' + [...oth].slice(0, 24).map(([k, v]) => `${k} ${v}`).join(', '));
    const mark = perf.filter((e) => { return e.t >= at - 5 && e.t - (e.ms || 0) <= at + t.dur / 1000 + 5; });
    console.log('    kroky: ' + mark.filter((e) => e.ms >= 2 || /first|warm/.test(e.stage)).map((e) => `${e.stage} ${Math.round(e.ms)}`).slice(0, 14).join(', '));
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
