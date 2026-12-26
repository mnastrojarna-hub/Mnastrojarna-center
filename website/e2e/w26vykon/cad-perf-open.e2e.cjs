// Vlna 26 (kap. 5, cad-perf-open + cad-perf-mem): jeden řádek tabulky hranic prohlížeče pro syntetickou sestavu – otevření
// z nabídky Soubor, první obraz, špička paměti celého prohlížeče, otáčení, druhé otevření z mezipaměti.
//   E2E_BASE=… E2E_BIG_DIR=… E2E_PERF_PARTS=300 node e2e/w26vykon/cad-perf-open.e2e.cjs
//   E2E_PERF_FILE = vlastní soubor; E2E_PERF_OUT = JSON s výsledkem
//   E2E_PERF_BASE = JSON z minula: zhoršení o víc než 20 % (časy přepočtené na rychlost stroje) je chyba
//   práh vlastní práce hlavního vlákna 200 ms se hlídá do 500 dílů (záznam větších sestav by měření sám zkreslil)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad, canvasOnTop } = require('./start.cjs');
const { browserMB, traceMain, machineMs, regressions } = require('./perf.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const DIR = process.env.E2E_BIG_DIR || os.tmpdir();
const PARTS = process.env.E2E_PERF_PARTS || '300';
const file = process.env.E2E_PERF_FILE || path.join(DIR, `mn-perf-${PARTS}.step`);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', PARTS, '--out', file], { stdio: 'inherit', timeout: 900000 });
const out = { file: path.basename(file), stepMB: +(fs.statSync(file).size / 1048576).toFixed(1), machineMs: machineMs() };
const save = () => process.env.E2E_PERF_OUT && fs.writeFileSync(process.env.E2E_PERF_OUT, JSON.stringify(out, null, 2));

async function open(p) {
  const wait = p.waitForEvent('filechooser', { timeout: 20000 });
  await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
  await p.getByText('Otevřít / importovat…', { exact: true }).first().click();
  const fc = await wait;
  const t = Date.now();
  await fc.setFiles(file);
  const img = p.waitForFunction(() => { const s = window.__mncadRender?.stats(); return s && s.objects > 0; }, null, { timeout: 1200000, polling: 100 }).then(() => Date.now() - t, () => null);
  // hláška po pár sekundách zmizí – text se bere hned, jak se objeví
  const text = await (await p.waitForFunction(() => (document.body.innerText.match(/[^\n]*(zobrazena za|se nepodařilo)[^\n]*/) || [''])[0], null, { timeout: 1500000, polling: 100 })).jsonValue();
  return { all: Date.now() - t, first: await img, text };
}
/** otáčení myší 4 s: snímky za sekundu */
async function orbit(p) {
  const box = await p.locator('main canvas').first().boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const over = await canvasOnTop(p, x, y);
  if (over) return ok(false, `střed 3D okna překrývá „${over}“`), null;
  const f0 = await p.evaluate(() => window.__mncadRender.stats().frames);
  await p.evaluate(() => { window.__raf = []; window.__on = true; const f = (t) => { window.__raf.push(t); if (window.__on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await p.mouse.move(x, y);
  await p.mouse.down({ button: 'right' }); // schéma ZW3D: pravé tlačítko otáčí
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < 4000; i++) await p.mouse.move(x + 200 * Math.sin(i / 25), y + 60 * Math.cos(i / 31));
  const raf = await p.evaluate(() => { window.__on = false; return window.__raf; });
  await p.mouse.up({ button: 'right' });
  const drew = (await p.evaluate(() => window.__mncadRender.stats().frames)) - f0;
  ok(drew > raf.length * 0.5, `otáčení opravdu kreslí (${drew} snímků modelu z ${raf.length} snímků obrazovky)`);
  // první sekunda = dorovnání podrobnosti (MotionTuner)
  const l = raf.filter((t) => t > raf[0] + 1000);
  return l.length > 1 ? +(((l.length - 1) * 1000) / (l[l.length - 1] - l[0])).toFixed(1) : null;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(DIR, 'open-'));
  const small = Number(PARTS) <= 500 && !process.env.E2E_PERF_FILE;
  const session = async () => {
    const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1400, height: 900 }, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=4096', `--mn-mark=${dir}`] });
    const p = ctx.pages()[0] || (await ctx.newPage());
    p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    p.on('crash', () => { out.failed = 'stránka spadla (paměť)'; save(); });
    await startCad(p, BASE);
    await p.waitForTimeout(1500);
    return { ctx, p };
  };
  let peak = 0;
  const mem = setInterval(() => (peak = Math.max(peak, browserMB(dir))), 1000);
  try {
    let { ctx, p } = await session();
    await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
    await p.getByRole('button', { name: 'Soubory', exact: true }).click();
    await p.locator('[data-lite-cache]').check();
    await p.keyboard.press('Escape');
    peak = 0;
    const stop = small && ctx.browser() ? await traceMain(ctx.browser()) : null;
    const a = await open(p);
    const main = stop ? await stop() : null;
    ok(/zobrazena za/.test(a.text), `otevřeno: ${a.text.slice(0, 140)}`);
    const n = a.text.match(/za [^:]*: ([\d\s\u00a0]+) komponent/);
    Object.assign(out, { instances: n ? Number(n[1].replace(/\D/g, '')) : null, firstImageMs: a.first, openMs: a.all, openPeakMB: peak, ...(main ? { mainCpuMs: main.cpu, mainWallMs: main.wall } : {}) });
    save();
    await p.waitForTimeout(3000);
    out.orbitFps = await orbit(p);
    out.jsMB = Math.round(await p.evaluate(() => (performance.memory?.usedJSHeapSize || 0) / 1048576));
    // zápis mezipaměti doběhne po zobrazení
    let last = -1;
    for (let i = 0; i < 60; i++) {
      const now = await p.evaluate(async () => (await navigator.storage.estimate()).usage);
      if (now > 0 && now === last) break;
      last = now;
      await p.waitForTimeout(2000);
    }
    ok(!p.errs.length, `bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
    ({ ctx, p } = await session());
    peak = 0;
    const b = await open(p);
    ok(/zobrazena za/.test(b.text), `podruhé: ${b.text.slice(0, 140)}`);
    Object.assign(out, { secondFirstMs: b.first, secondMs: b.all, secondPeakMB: peak });
    out.secondPerf = (await p.evaluate(() => window.mncad.perf().filter((e) => /^ui\./.test(e.stage)).map((e) => `${e.stage} ${Math.round(e.ms)}`)).catch(() => [])).slice(0, 12);
    await ctx.close();
  } finally {
    clearInterval(mem);
    fs.rmSync(dir, { recursive: true, force: true });
    save();
  }
  console.log(JSON.stringify(out));
  if (out.mainCpuMs !== undefined) ok(out.mainCpuMs <= 200, `vlastní práce hlavního vlákna v jedné úloze ≤ 200 ms (${out.mainCpuMs} ms; i s čekáním na softwarové vykreslení ${out.mainWallMs} ms)`);
  if (process.env.E2E_PERF_BASE && fs.existsSync(process.env.E2E_PERF_BASE)) {
    const bad = regressions(out, JSON.parse(fs.readFileSync(process.env.E2E_PERF_BASE, 'utf8')), ['firstImageMs', 'openMs', 'secondMs', 'openPeakMB', 'secondPeakMB', 'orbitFps']);
    ok(!bad.length, `bez zhoršení o víc než 20 % proti minulému měření ${bad.join('; ')}`);
  }
})().catch((e) => { out.failed ??= String(e.message).split('\n')[0]; save(); console.error(e); process.exit(1); });
