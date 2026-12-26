// Vlna 26 (A5 + B2 / B3): soubor STEP nad 2 GB v prohlížeči – průběh čtení, zrušení, struktura, první obraz, rozpočet paměti
// zobrazení a paměť celého prohlížeče. Soubor je syntetický a po měření se maže:
//   node scripts/gen-perf-asm.mjs --parts 3000 --out a.step; node scripts/gen-perf-asm.mjs --from a.step --copies 9 --out huge.step
//   E2E_BASE=… E2E_PERF_FILE=huge.step [E2E_PERF_OUT=…json] [E2E_LIMIT_MIN=60] node e2e/w26vykon/cad-perf-huge.e2e.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./start.cjs');
const { browserMB, machineMs } = require('./perf.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const file = process.env.E2E_PERF_FILE;
const LIMIT = Number(process.env.E2E_LIMIT_MIN || 60) * 60000;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const out = { stepMB: +(fs.statSync(file).size / 1048576).toFixed(1), machineMs: machineMs() };
const save = () => process.env.E2E_PERF_OUT && fs.writeFileSync(process.env.E2E_PERF_OUT, JSON.stringify(out, null, 2));

async function pick(p) {
  const wait = p.waitForEvent('filechooser', { timeout: 20000 });
  await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
  await p.getByText('Otevřít / importovat…', { exact: true }).first().click();
  await (await wait).setFiles(file);
  return Date.now();
}

(async () => {
  const dir = fs.mkdtempSync(path.join(process.env.E2E_BIG_DIR || os.tmpdir(), 'huge-'));
  let peak = 0;
  const mem = setInterval(() => (peak = Math.max(peak, browserMB(dir))), 1000);
  try {
    const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1400, height: 900 }, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', `--mn-mark=${dir}`] });
    const p = ctx.pages()[0] || (await ctx.newPage());
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('crash', () => { out.failed = 'stránka spadla (paměť)'; save(); console.log('FAIL: ' + out.failed); process.exit(1); });
    await startCad(p, BASE);
    // průběh čtení a zrušení
    await pick(p);
    const seen = await (await p.waitForFunction(() => (document.body.innerText.match(/Čtu soubor STEP[^\n]*/) || [''])[0], null, { timeout: 60000, polling: 100 })).jsonValue();
    ok(!!seen, `průběh čtení je vidět: „${seen}“`);
    await p.waitForTimeout(3000);
    const t0 = Date.now();
    await p.getByRole('button', { name: /^Zrušit/ }).first().click();
    await p.waitForFunction(() => !/Čtu soubor STEP/.test(document.body.innerText), null, { timeout: 60000 });
    out.cancelMs = Date.now() - t0;
    ok(out.cancelMs < 10000, `Zrušit zastavilo čtení za ${out.cancelMs} ms`);
    await p.waitForTimeout(1500);
    // celé otevření
    peak = 0;
    const t = await pick(p);
    await p.waitForFunction(() => { const s = window.__mncadRender?.stats(); return s && s.objects > 0; }, null, { timeout: LIMIT, polling: 200 });
    Object.assign(out, { firstImageMs: Date.now() - t, firstImagePeakMB: peak });
    save();
    console.log(JSON.stringify(out));
    const log = setInterval(async () => console.log(Math.round((Date.now() - t) / 1000) + ' s', browserMB(dir) + ' MB', await p.evaluate(() => (document.body.innerText.match(/(Načítám|Nenačtené)[^\n]*/) || [''])[0]).catch(() => '')), 60000);
    const text = await (await p.waitForFunction(() => (document.body.innerText.match(/[^\n]*(zobrazena za|se nepodařilo)[^\n]*/) || [''])[0], null, { timeout: LIMIT, polling: 200 })).jsonValue();
    clearInterval(log);
    Object.assign(out, { openMs: Date.now() - t, openPeakMB: peak, held: await p.locator('[data-asm-missing]').getAttribute('data-asm-missing', { timeout: 5000 }).catch(() => null) });
    ok(/zobrazena za/.test(text), `otevřeno: ${text.slice(0, 260)}`);
    ok(!errs.length, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  } finally {
    clearInterval(mem);
    fs.rmSync(dir, { recursive: true, force: true });
    save();
  }
  console.log(JSON.stringify(out));
})().catch((e) => { console.error(e); process.exit(1); });
