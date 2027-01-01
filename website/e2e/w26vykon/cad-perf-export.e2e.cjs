// Vlna 26 (A8 zbytek, B3, B5) skutečným klikáním na PC i telefonu se syntetickou velkou sestavou:
//   paměť     málo paměti na zobrazení → otevře se část dílů s vysvětlením; skrytí dílu uvolní místo a další se načtou samy;
//             „Přidat paměť a načíst“ načte další
//   díl       místní nabídka komponenty → Exportovat díl do STEP: soubor s kontrolou zpětným načtením
//   export    Soubor → STEP celé sestavy: průběh po dílech, Zrušit, pak hotový soubor s kontrolou po dílech
//   E2E_BASE=… [E2E_PERF_FILE=…step] [E2E_BIG_DIR=…] [E2E_WHO=PC|telefon] node e2e/w26vykon/cad-perf-export.e2e.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const file = process.env.E2E_PERF_FILE || path.join(process.env.E2E_BIG_DIR || os.tmpdir(), 'mn-perf-300.step');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', '300', '--out', file], { stdio: 'ignore', timeout: 900000 });

async function session(b, view, memGB) {
  const phone = view.width < 600;
  const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone, acceptDownloads: true });
  await ctx.addInitScript((gb) => {
    delete window.showSaveFilePicker; // cíl = stažení, dialog systému prohlížeč ve zkoušce nemá
    if (gb) Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => gb });
  }, memGB ?? 0);
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await startCad(p, BASE);
  const wait = p.waitForEvent('filechooser', { timeout: 20000 });
  await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
  await p.getByText('Otevřít / importovat…', { exact: true }).first().click();
  await (await wait).setFiles(file);
  const text = await (await p.waitForFunction(() => (document.body.innerText.match(/[^\n]*(zobrazena za|se nepodařilo)[^\n]*/) || [''])[0], null, { timeout: 600000, polling: 100 })).jsonValue();
  if (phone) await p.locator('button[aria-label="Správce historie"]').first().click();
  return { ctx, p, text };
}
const missing = (p) => p.evaluate(() => Number(document.querySelector('[data-asm-missing]')?.getAttribute('data-asm-missing') || 0));
/** hotové soubory STEP ze stažení */
const steps = (p) => { const l = []; p.on('download', async (d) => { const f = await d.path(); l.push({ name: d.suggestedFilename(), size: f ? fs.statSync(f).size : 0, head: f ? fs.readFileSync(f).subarray(0, 60).toString('latin1') : '' }); }); return l; };
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms; ) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [who, view] of [['PC', { width: 1400, height: 900 }], ['telefon', { width: 390, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
    // ── málo paměti ──
    {
      const { ctx, p, text } = await session(b, view, 0.5);
      ok(/zobrazena za/.test(text) && /paměť na zobrazení je plná/.test(text), `${who}: s málo pamětí se otevře část a řekne to („${text.trim().slice(0, 200)}“)`);
      const n0 = await missing(p);
      const box = p.locator('[data-asm-missing]');
      ok(n0 > 0 && (await box.getAttribute('data-asm-full')) !== null && /Skryjte díly/.test(await box.innerText()), `${who}: nad stromem je počet nenačtených dílů (${n0}) a rada`);
      const idle = () => until(async () => !(await p.locator('[data-compute-cancel]').count()), 200000);
      await idle();
      // skrytí podsestavy, která paměť drží, místo uvolní a načtou se jiné díly (dřív až po „Přidat paměť“ – dnes se po ní vejde vše)
      const comp = p.getByText(/^Linka_B1$/).first();
      await comp.click({ button: 'right' });
      await p.getByText('Skrýt', { exact: true }).last().click();
      ok(await until(async () => (await missing(p)) < n0, 120000), `${who}: po skrytí velké podsestavy se načetly další díly (nenačtených ${n0} → ${await missing(p)})`);
      await idle();
      await comp.click({ button: 'right' });
      await p.getByText('Zobrazit', { exact: true }).last().click();
      await p.waitForTimeout(1500);
      await idle();
      const n1 = await missing(p);
      ok(n1 > 0, `${who}: po zobrazení se díly vrátily (nenačtených ${n1})`);
      await p.locator('[data-asm-resume]').click();
      ok(await until(async () => (await missing(p)) < n1, 120000), `${who}: „Přidat paměť a načíst“ načetlo další díly (${n1} → ${await missing(p)})`);
      await idle();
      ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await ctx.close();
    }
    // ── export ──
    const { ctx, p, text } = await session(b, view);
    ok(/zobrazena za/.test(text) && (await missing(p)) === 0, `${who}: celá sestava načtená`);
    const got = steps(p);
    const part = p.getByText(/^Podlozka_M6_B1$/).first();
    // strom kreslí jen řádky na očích: podsestavy sbalit, ať jsou vidět samostatné díly pod nimi
    if (!(await part.count())) await p.getByRole('button', { name: /^Podsestavy\s*\d/ }).first().click();
    await part.scrollIntoViewIfNeeded();
    await part.click({ button: 'right' });
    await p.getByText('Exportovat díl do STEP', { exact: true }).click();
    ok(await until(() => got.length === 1, 180000) && /^ISO-10303-21/.test(got[0].head) && got[0].size < 2e6, `${who}: díl z místní nabídky jako samostatný STEP (${got[0] && `${got[0].name}, ${Math.round(got[0].size / 1024)} kB`})`);
    if (view.width < 600) await p.locator('button[aria-label="Správce historie"]').first().click().catch(() => undefined);
    const start = async () => {
      await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
      await p.getByRole('button', { name: /STEP AP214/ }).first().click();
    };
    const running = () => p.waitForFunction(() => /(Exportuji|Přesně kontroluji) díl \d/.test(document.querySelector('[data-compute-label]')?.textContent || ''), null, { timeout: 180000, polling: 50 });
    await start();
    await running();
    const label = await p.locator('[data-compute-label]').innerText();
    ok(/Exportuji díl \d+\/\d+/.test(label), `${who}: průběh exportu po dílech („${label.slice(0, 70)}“)`);
    await p.locator('[data-export-cancel]').last().click();
    ok(await until(async () => (await p.locator('[data-export-state="cancelled"]').count()) > 0, 30000) && got.length === 1, `${who}: Zrušit export zastavilo a nic nezapsalo`);
    const t = Date.now();
    await start();
    await running();
    const done = p.locator('[data-export-job][data-export-state="done"]').last();
    const fine = await until(() => got.length === 2, 600000);
    const rec = await p.evaluate(() => (window.mcad.getDocument().outputs || []).slice(-1)[0]?.job?.check?.text || '');
    ok(fine && (await until(async () => /kontrolováno po dílech/.test(await p.evaluate(() => (window.mcad.getDocument().outputs || []).slice(-1)[0]?.job?.check?.text || '')), 10000)), `${who}: celá sestava uložená za ${Math.round((Date.now() - t) / 1000)} s, kontrola po dílech („${rec.slice(0, 260)}“)`);
    ok((await done.count()) === 0 || (await done.getAttribute('data-export-check')) === 'ok', `${who}: seznam Exporty ukazuje ✓`);
    // soubor je od zhuštění zápisu (w28rychlost/step-compact.ts) menší než předloha; úplnost drží počet těles a objem
    ok(/těles: 491,.*rozdíl 0,0000 %/.test(rec) && got[1]?.size > 0.3 * fs.statSync(file).size, `${who}: soubor ${Math.round((got[1]?.size || 0) / 1048576)} MB`);
    ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
