// Benchmark 3D okna u velké sestavy (vlna 25, kolo 17f): otevře sestavu STEP, změří otevření (čas, paměť, dlouhé úlohy
// hlavního vlákna), otáčení myší (draw cally, trojúhelníky, ms JS na snímek, snímky za sekundu, dlouhé úlohy), najetí myší,
// výběr dílu kliknutím a posun stromu sestavy. Vypíše tabulku a JSON; s prahy (E2E_PERF_GATE=1) hlídá, aby se výkon nevrátil.
//
//   E2E_BASE=http://127.0.0.1:4091 node e2e/cad-perf-orbit.e2e.cjs [soubor.step …]
//   bez souborů: vygeneruje syntetickou sestavu (scripts/gen-perf-asm.mjs) – E2E_PERF_PARTS (výchozí 300 dílů ≈ 24 MB; 3000 ≈ 250 MB), složka E2E_BIG_DIR
//   E2E_PERF_LIGHT=1 = s volbou „Při otáčení jen velké díly“
//   E2E_PERF_JSON=<cesta>  zapíše naměřené hodnoty; E2E_PERF_GATE=1 kontroluje prahy (draw cally, ms/snímek, dlouhé úlohy)
// Prohlížeč běží se softwarovým WebGL (SwiftShader) – absolutní snímky/s jsou nízké, porovnávají se hlavně poměry a počty.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad, canvasOnTop } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const DIR = process.env.E2E_BIG_DIR || os.tmpdir();
const GATE = process.env.E2E_PERF_GATE === '1';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

function fixture(parts) {
  // „b30000“ = 30 000 výskytů šroubu a matice (instance, A3)
  const bolts = /^b\d+$/.test(String(parts));
  const file = path.join(DIR, `mn-perf-${parts}.step`);
  if (!fs.existsSync(file) || fs.statSync(file).size < 1000) {
    console.log(`… generuji ${path.basename(file)} (jen poprvé)`);
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), bolts ? '--bolts' : '--parts', String(parts).replace(/^b/, ''), '--out', file], { stdio: 'inherit', timeout: 3600000 });
  }
  return file;
}

/** záznam dlouhých úloh hlavního vlákna a hlášek aplikace (init skript) */
const initProbe = () => {
  window.__lt = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  } catch { /* bez longtask API */ }
  window.__seen = [];
  const rec = () => {
    const t = document.body ? document.body.innerText : '';
    for (const m of t.match(/(Sestava [^\n]* zobrazena za[^\n]*|Model [^\n]* zobrazen za[^\n]*|Soubor [^\n]* se nepodařilo[^\n]*|Soubor [^\n]* je neúplný[^\n]*|Jádro CAD[^\n]*)/g) || [])
      if (!window.__seen.some((x) => x.text === m)) window.__seen.push({ at: Date.now(), text: m });
  };
  let timer = 0;
  new MutationObserver(() => { if (!timer) timer = setTimeout(() => { timer = 0; rec(); }, 100); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
};
/** dlouhé úlohy od času `from` (performance.now) */
const longTasks = (p, from) => p.evaluate((f) => {
  const l = (window.__lt || []).filter((x) => x[0] >= f);
  return { n: l.length, total: Math.round(l.reduce((s, x) => s + x[1], 0)), max: Math.round(l.reduce((m, x) => Math.max(m, x[1]), 0)) };
}, from);
const now = (p) => p.evaluate(() => performance.now());
const heap = (p) => p.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1));
const rstats = (p) => p.evaluate(() => (window.__mncadRender ? window.__mncadRender.stats() : null));

async function measure(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(initProbe);
  if (process.env.E2E_CORES) await ctx.addInitScript((n) => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => n }), Number(process.env.E2E_CORES));
  if (process.env.E2E_PERF_LIGHT) await ctx.addInitScript(() => localStorage.setItem('mn-cad-light-view-v1', '{"motion":true,"ask":false}')); // Zobrazení → Odlehčit (vlna 27)
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await startCad(p, BASE);
  await p.waitForTimeout(1000);
  const res = { file: path.basename(file), mb: +(fs.statSync(file).size / 1048576).toFixed(1) };

  // ── otevření ──
  const h0 = await heap(p);
  const t0 = Date.now();
  const lt0 = await now(p);
  await p.locator('input[type=file]').first().setInputFiles(file);
  let doneText = '';
  while (Date.now() - t0 < 900000) {
    const s = await p.evaluate(() => window.__seen || []).catch(() => []);
    const fin = s.find((x) => x.at >= t0 && /zobrazena? za|se nepodařilo|je neúplný|Jádro CAD/.test(x.text));
    if (fin) { doneText = fin.text; res.openMs = fin.at - t0; break; }
    await p.waitForTimeout(500);
  }
  if (!doneText) res.openMs = -1;
  await p.waitForTimeout(2500);
  res.openLT = await longTasks(p, lt0);
  res.heapMB = await heap(p);
  res.heapDeltaMB = res.heapMB - h0;
  res.done = doneText.slice(0, 120);
  const st0 = await rstats(p);
  res.calls = st0 && st0.calls;
  res.triangles = st0 && st0.triangles;
  res.lines = st0 && st0.lines;
  res.objects = st0 && st0.objects;
  const status = await p.evaluate(() => window.mncad.status()).catch(() => '');
  res.status = (status.match(/Sestava[^\n]*/) || [''])[0].slice(0, 140);

  const cv = p.locator('main canvas').first();
  const box = await cv.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  res.covered = await canvasOnTop(p, cx, cy);

  // ── otáčení (pravé tlačítko = schéma ZW3D) ──
  const orbit = async () => {
    await p.mouse.move(cx, cy);
    await p.evaluate(() => {
      window.__mncadRender && window.__mncadRender.reset();
      window.__raf = [];
      const loop = (t) => { window.__raf.push(t); if (window.__rafOn) requestAnimationFrame(loop); };
      window.__rafOn = true;
      requestAnimationFrame(loop);
    });
    const lt1 = await now(p);
    const tOrbit = Date.now();
    await p.mouse.down({ button: 'right' });
    for (let i = 0; i < 90; i++) {
      await p.mouse.move(cx + Math.sin(i / 9) * 260, cy + Math.cos(i / 13) * 120);
      await p.waitForTimeout(16);
    }
    await p.mouse.up({ button: 'right' });
    const orbitWall = Date.now() - tOrbit;
    await p.waitForTimeout(800);
    const raf = await p.evaluate(() => { window.__rafOn = false; return window.__raf; });
    const st1 = await rstats(p);
    res.orbit = {
      wallMs: orbitWall,
      frames: st1 ? st1.frames : 0,
      jsMsPerFrame: st1 && st1.frames ? +(st1.totalMs / st1.frames).toFixed(2) : null,
      jsMaxMs: st1 ? Math.round(st1.maxMs) : null,
      calls: st1 && st1.calls,
      lowFrames: st1 && st1.lowFrames,
      fps: null,
      worstFrameMs: null,
      lt: await longTasks(p, lt1),
    };
    if (raf.length > 2) {
      const d = raf.slice(1).map((t, i) => t - raf[i]);
      const span = raf[raf.length - 1] - raf[0];
      res.orbit.fps = +((raf.length - 1) / (span / 1000)).toFixed(1);
      res.orbit.worstFrameMs = Math.round(Math.max(...d));
    }
  };
  await orbit();
  // první otáčení po otevření může spadnout do dokreslování posledních dílů – pak se změří znovu
  if (!res.orbit.frames) { await p.waitForTimeout(1500); await orbit(); }

  // ── najetí myší (bez tlačítka – zvýraznění pod kurzorem) ──
  const lt2 = await now(p);
  const tHover = Date.now();
  for (let i = 0; i < 40; i++) {
    await p.mouse.move(cx - 200 + i * 10, cy - 60 + (i % 7) * 20);
    await p.waitForTimeout(25);
  }
  res.hover = { wallMs: Date.now() - tHover, lt: await longTasks(p, lt2) };

  // ── výběr dílu kliknutím ──
  const lt3 = await now(p);
  const tSel = Date.now();
  await p.mouse.click(cx, cy);
  await p.waitForTimeout(1500);
  res.select = { wallMs: Date.now() - tSel, lt: await longTasks(p, lt3) };

  // ── posun stromu sestavy ──
  const lt4 = await now(p);
  const aside = p.locator('aside').first();
  const ab = await aside.boundingBox().catch(() => null);
  if (ab) {
    await p.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2);
    for (let i = 0; i < 15; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(30); }
  }
  await p.waitForTimeout(500);
  res.tree = { lt: await longTasks(p, lt4) };
  res.errors = errs.slice(0, 3);
  await ctx.close();
  return res;
}

(async () => {
  const files = process.argv.slice(2).length ? process.argv.slice(2) : String(process.env.E2E_PERF_PARTS || 300).split(',').map(fixture);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--max-old-space-size=8192'] });
  const all = [];
  for (const f of files) {
    let r;
    try {
      r = await measure(b, f);
    } catch (e) {
      // pád karty prohlížeče (nedostatek paměti) je výsledek měření, ne chyba skriptu
      console.log(`\n${path.basename(f)}: měření selhalo – ${String(e && e.message || e).split('\n')[0]}`);
      all.push({ file: path.basename(f), mb: +(fs.statSync(f).size / 1048576).toFixed(1), failed: String(e && e.message || e).split('\n')[0] });
      ok(false, `${path.basename(f)}: sestava otevřena a změřena`);
      continue;
    }
    all.push(r);
    console.log(`\n${r.file} (${r.mb} MB): otevření ${r.openMs} ms, paměť JS ${r.heapMB} MB (+${r.heapDeltaMB}), dlouhé úlohy ${r.openLT.n}× Σ${r.openLT.total} ms max ${r.openLT.max} ms`);
    console.log(`   ${r.status}`);
    console.log(`   scéna: ${r.calls} draw callů, ${r.triangles} trojúhelníků, ${r.lines} čar, ${r.objects} objektů sestavy`);
    console.log(`   otáčení: ${r.orbit.frames} snímků, JS ${r.orbit.jsMsPerFrame} ms/snímek (max ${r.orbit.jsMaxMs}), ${r.orbit.fps} snímků/s, nejhorší ${r.orbit.worstFrameMs} ms, draw cally ${r.orbit.calls}, dlouhé úlohy ${r.orbit.lt.n}× Σ${r.orbit.lt.total} ms`);
    console.log(`   najetí: dlouhé úlohy ${r.hover.lt.n}× Σ${r.hover.lt.total} ms max ${r.hover.lt.max}; výběr: ${r.select.lt.n}× Σ${r.select.lt.total} ms max ${r.select.lt.max}; strom: ${r.tree.lt.n}× Σ${r.tree.lt.total} ms`);
    if (r.errors.length) console.log('   chyby stránky: ' + r.errors.join(' | '));
    ok(r.openMs > 0 && /zobrazena? za/.test(r.done), `${r.file}: sestava otevřena (${r.done})`);
    ok(!r.errors.length, `${r.file}: bez chyb stránky`);
    ok(!r.covered, `${r.file}: 3D okno nic nezakrývá${r.covered ? ` (${r.covered})` : ''}`);
    ok(r.orbit.frames > 0, `${r.file}: otáčení kreslí snímky (${r.orbit.frames})`);
    if (GATE) {
      const maxCalls = Number(process.env.E2E_PERF_MAX_CALLS || 60);
      const maxMs = Number(process.env.E2E_PERF_MAX_MS || 12);
      ok(r.orbit.calls != null && r.orbit.calls <= maxCalls, `${r.file}: draw cally při otáčení ${r.orbit.calls} ≤ ${maxCalls}`);
      ok(r.orbit.jsMsPerFrame != null && r.orbit.jsMsPerFrame <= maxMs, `${r.file}: JS na snímek ${r.orbit.jsMsPerFrame} ms ≤ ${maxMs} ms`);
      ok(r.orbit.lt.max <= 250, `${r.file}: žádná dlouhá úloha při otáčení nad 250 ms (max ${r.orbit.lt.max} ms)`);
      ok(r.hover.lt.max <= 250, `${r.file}: najetí myší bez dlouhé úlohy nad 250 ms (max ${r.hover.lt.max} ms)`);
      ok(r.select.lt.max <= 400, `${r.file}: výběr dílu bez dlouhé úlohy nad 400 ms (max ${r.select.lt.max} ms)`);
    }
  }
  if (process.env.E2E_PERF_JSON) fs.writeFileSync(process.env.E2E_PERF_JSON, JSON.stringify(all, null, 2));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
