// Vlna 26 (A1, A2, A9): otevření velké sestavy z nabídky, Zrušit, rychlé znovuotevření z mezipaměti a odlehčený režim –
// klikáním jako člověk, na PC i v okně telefonu. Bez volby v Nastavení se nic neukládá.
//   E2E_BASE=… E2E_BIG_DIR=… E2E_PERF_PARTS=300 node e2e/w26vykon/cad-perf-reopen.e2e.cjs
//   E2E_REOPEN_ONLY=measure = jen změřit první a druhé otevření (velké soubory); E2E_PERF_OUT = JSON s výsledky
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./start.cjs');
const { browserMB } = require('./perf.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const DIR = process.env.E2E_BIG_DIR || os.tmpdir();
const PARTS = process.env.E2E_PERF_PARTS || '300';
const ONLY = process.env.E2E_REOPEN_ONLY || '';
let tmpDir = '';
const out = { parts: PARTS };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

const file = path.join(DIR, `mn-perf-${PARTS}.step`);
if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', PARTS, '--out', file], { stdio: 'inherit', timeout: 900000 });

const probe = () => {
  window.__lt = [];
  // `__pozdrzet` = o kolik ms později dostane jádro pokyn ke čtení struktury (viz krok Zrušit při čtení struktury)
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, ...rest) {
    const ms = m?.op === 'stepSplit' ? window.__pozdrzet || 0 : 0;
    if (ms) setTimeout(() => send.call(this, m, ...rest), ms);
    else send.call(this, m, ...rest);
  };
  // hláška o otevření zmizí sama – při dlouhém kreslení dřív, než se na ni test zeptá: zapsat ji hned, jak vznikne
  addEventListener('DOMContentLoaded', () => new MutationObserver((l) => {
    for (const m of l) for (const n of m.addedNodes.length ? m.addedNodes : [m.target]) if (/Otevírání souboru .* zrušeno/.test(n.textContent || '')) window.__zruseno = Date.now(); else if (/zobrazena za|se nepodařilo/.test(n.textContent || '')) window.__done = Date.now();
  }).observe(document.body, { subtree: true, childList: true, characterData: true }));
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch { /* bez API */ }
};
/** položka červené nabídky Soubor */
async function menu(p, item) {
  await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
  await p.getByText(item, { exact: true }).first().click();
}
/** otevře soubor klikáním: nabídka Soubor → Otevřít */
async function openByMenu(p) {
  const wait = p.waitForEvent('filechooser', { timeout: 20000 });
  await menu(p, 'Otevřít / importovat…');
  const t = Date.now();
  await (await wait).setFiles(file);
  return t;
}
/** ukazatel výpočtu zmizel (po Zrušit si aplikace ještě znovu načte jádro) */
const idle = async (p) => {
  await p.waitForTimeout(700);
  return p.waitForFunction(() => { window.__idle = document.querySelector('[data-compute]') ? 0 : (window.__idle || 0) + 1; return window.__idle > 10; }, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
};
const done = (p) => p.waitForFunction(() => window.__done, null, { timeout: 1200000, polling: 100 }).then((h) => h.jsonValue());
const firstImage = (p, id) => p.waitForFunction((n) => { const s = window.__mcadRender?.stats(); return s && s.objects > n; }, id, { timeout: 600000, polling: 100 }).then(() => Date.now(), () => NaN);

async function session(b, dir, view) {
  const ctx = dir ? await chromium.launchPersistentContext(dir, { viewport: view, args: [...ARGS, `--mn-mark=${dir}`] }) : await b.newContext({ viewport: view, hasTouch: view.width < 600, isMobile: view.width < 600 });
  await ctx.addInitScript(probe);
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await startCad(p, BASE);
  await p.waitForTimeout(1200);
  return { ctx, p };
}
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=4096'];
const dbBytes = (p) => p.evaluate(async () => {
  const l = await indexedDB.databases();
  if (!l.some((d) => d.name === 'mn-cad-lite-v1')) return 0;
  const d = await new Promise((r, j) => { const q = indexedDB.open('mn-cad-lite-v1'); q.onsuccess = () => r(q.result); q.onerror = j; });
  const n = d.objectStoreNames.contains('info') ? await new Promise((r) => { const q = d.transaction('info').objectStore('info').getAll(); q.onsuccess = () => r(q.result.reduce((s, x) => s + (x.n || 0), 0)); }) : 0;
  d.close();
  return n;
});
async function enableCache(p) {
  await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
  await p.getByRole('button', { name: 'Soubory', exact: true }).click();
  await p.locator('[data-lite-cache]').check();
  await p.keyboard.press('Escape');
}
const perfOf = (l, stage, k) => l.filter((e) => e.stage === stage).reduce((s, e) => s + (e[k] ?? e.info?.[k] ?? e.data?.[k] ?? 0), 0);
/** OPFS proti IndexedDB: tytéž uložené záznamy zapsat a přečíst [ms] */
const diskBench = (p) => p.evaluate(async () => {
  const q = (r) => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
  const src = await q(indexedDB.open('mn-cad-lite-v1'));
  const store = [...src.objectStoreNames].find((n) => n !== 'info');
  const rows = await q(src.transaction(store).objectStore(store).getAll());
  src.close();
  const bytes = async (r) => { const v = r.d ?? r.data ?? r; return v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : v instanceof ArrayBuffer ? new Uint8Array(v) : v.buffer ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : new Uint8Array(0); };
  const data = await Promise.all(rows.map(bytes));
  const out = { n: data.length, mb: +(data.reduce((s, x) => s + x.length, 0) / 1048576).toFixed(1) };
  const db = await new Promise((a, b) => { const r = indexedDB.open('mn-bench'); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => a(r.result); r.onerror = b; });
  let t = performance.now();
  await new Promise((a, b) => { const x = db.transaction('b', 'readwrite'); data.forEach((d, i) => x.objectStore('b').put(d, i)); x.oncomplete = a; x.onerror = b; });
  out.idbWrite = Math.round(performance.now() - t);
  t = performance.now();
  await q(db.transaction('b').objectStore('b').getAll());
  out.idbRead = Math.round(performance.now() - t);
  db.close();
  indexedDB.deleteDatabase('mn-bench');
  const root = await navigator.storage.getDirectory();
  const h = await root.getFileHandle('mn-bench', { create: true });
  t = performance.now();
  const w = await h.createWritable();
  for (const d of data) await w.write(d);
  await w.close();
  out.opfsWrite = Math.round(performance.now() - t);
  t = performance.now();
  const f = await h.getFile();
  let at = 0;
  await Promise.all(data.map((d) => f.slice(at, (at += d.length)).arrayBuffer()));
  out.opfsRead = Math.round(performance.now() - t);
  t = performance.now();
  await f.arrayBuffer();
  out.opfsReadAll = Math.round(performance.now() - t);
  await root.removeEntry('mn-bench');
  return out;
});
async function measure(p, name) {
  let peak = 0;
  const mem = setInterval(() => (peak = Math.max(peak, browserMB(tmpDir))), 1500);
  const t0 = await openByMenu(p);
  const img = firstImage(p, 0);
  const t1 = await done(p);
  const r = { openMs: t1 - t0, firstMs: (await img) - t0 };
  const lt = await p.evaluate(() => window.__lt.map((x) => x[1]));
  r.longest = Math.round(Math.max(0, ...lt));
  r.jsMB = Math.round(await p.evaluate(() => (performance.memory?.usedJSHeapSize || 0) / 1048576));
  clearInterval(mem);
  // rozpad času podle měření aplikace (součty podle názvu)
  const perf = (await p.evaluate(() => window.mcad.perf())) || [];
  r.steps = {};
  for (const e of perf) if (e.ms >= 20) { const k = (r.steps[e.stage] ??= { n: 0, ms: 0, max: 0 }); k.n++; k.ms += Math.round(e.ms); k.max = Math.max(k.max, Math.round(e.ms)); }
  r.peakMB = peak || undefined;
  if (ONLY) {
    // klid: jádro po otevření i druhá kopie vrcholů se mají uvolnit samy (vlna 27)
    await p.waitForTimeout(25000);
    r.restMB = browserMB(tmpDir);
    r.freedMB = perfOf(await p.evaluate(() => window.mcad.perf()), 'ui.batch.compact', 'mb');
    console.log(`${name}: prohlížeč v klidu ${r.restMB} MB (z kopií vrcholů uvolněno ${r.freedMB} MB)`);
  }
  out[name] = r;
  console.log(`${name}: první obraz ${r.firstMs} ms, celá ${r.openMs} ms, nejdelší úloha ${r.longest} ms, JS ${r.jsMB} MB, špička prohlížeče ${peak} MB`);
  return r;
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  const tmp = (tmpDir = fs.mkdtempSync(path.join(DIR, 'reopen-')));
  const pc = { width: 1400, height: 900 };
  try {
    if (!ONLY) {
      // ── Zrušit z ukazatele průběhu, pak dočíst; PC i telefon ──
      for (const [who, view] of [['PC', pc], ['telefon', { width: 390, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
        const { ctx, p } = await session(b, null, view);
        // Zrušit už při čtení struktury: žádná nová záložka, žádná chyba. Ukazatel se objeví až po 0,3 s a překresluje se čtyřikrát
        // za sekundu, takže krok kratší než zhruba půl vteřiny nemusí být vidět vůbec – na rychlém stroji se tu dřív marně čekalo.
        // Čtení se proto pozdrží (jako u velkého souboru nebo pomalého počítače) a klikne se, jak se krok na ukazateli objeví
        await p.evaluate(() => {
          window.__zruseno = window.__krok = 0;
          window.__pozdrzet = 3000;
          const o = new MutationObserver(() => {
            const t = document.querySelector('[data-compute-label]')?.textContent || '';
            const b = document.querySelector('[data-compute-cancel]');
            if (!b || !/Čtu strukturu/.test(t)) return;
            o.disconnect();
            window.__krok = t;
            b.click();
          });
          o.observe(document.body, { subtree: true, childList: true, characterData: true });
        });
        await openByMenu(p);
        await p.waitForFunction(() => window.__krok, null, { timeout: 60000 });
        await p.waitForFunction(() => window.__zruseno, null, { timeout: 15000 });
        await idle(p);
        ok((await p.locator('[data-asm-missing]').count()) === 0, `${who}: Zrušit při čtení struktury nic neotevřelo`);
        await p.evaluate(() => (window.__pozdrzet = 0));
        await openByMenu(p);
        await p.waitForFunction(() => /Načítám díl/.test(document.querySelector('[data-compute-label]')?.textContent || '') && Number(document.querySelector('[data-compute-pct]')?.getAttribute('data-compute-pct') || 0) >= 5, null, { timeout: 240000, polling: 50 });
        const label = await p.locator('[data-compute-label]').innerText();
        ok(/díl \d+\/\d+/i.test(label), `${who}: průběh ukazuje díl k z n („${label.slice(0, 60)}“)`);
        await p.evaluate(() => (window.__zruseno = 0));
        await p.locator('[data-compute-cancel]').click();
        await p.waitForFunction(() => window.__zruseno, null, { timeout: 15000 });
        ok(await idle(p), `${who}: po Zrušit nic neběží`);
        if (view.width < 600) await p.locator('button[aria-label="Správce historie"]').first().click();
        const miss = p.locator('[data-asm-missing]');
        ok(await miss.isVisible(), `${who}: strom ukazuje nenačtené díly („${(await miss.innerText().catch(() => '')).replace(/\s+/g, ' ')}“)`);
        await p.locator('[data-asm-resume]').click();
        await p.waitForFunction(() => !document.querySelector('[data-asm-missing]') && document.querySelector('[data-light-info]'), null, { timeout: 400000 });
        ok(true, `${who}: Načíst zbývající dočetlo celou sestavu`);
        ok((await dbBytes(p)) === 0, `${who}: bez volby v Nastavení se do prohlížeče nic neuložilo`);
        ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
        await ctx.close();
      }
    }
    // ── první otevření se zapnutou mezipamětí, zavřít prohlížeč, druhé otevření ──
    let s = await session(b, tmp, pc);
    await enableCache(s.p);
    await measure(s.p, 'first');
    let bytes = 0;
    for (let i = 0; i < 240; i++) { const n = await dbBytes(s.p); if (n && n === bytes) break; bytes = n; await s.p.waitForTimeout(2000); }
    out.cacheMB = +(bytes / 1048576).toFixed(1);
    ok(bytes > 0, `sítě uložené (${out.cacheMB} MB)`);
    if (ONLY) console.log('IndexedDB × OPFS:', JSON.stringify(await diskBench(s.p).catch((e) => String(e))));
    const st1 = await s.p.evaluate(() => window.mcad.status());
    await s.ctx.close();
    s = await session(b, tmp, pc);
    const r2 = await measure(s.p, 'second');
    ok(r2.openMs < out.first.openMs / 2, `druhé otevření rychlejší (${out.first.openMs} → ${r2.openMs} ms)`);
    const st2 = await s.p.evaluate(() => window.mcad.status());
    const pick = (t) => (t.match(/Sestava: [^\n]*/) || [''])[0].replace(/ \(u \d+[^)]*\)/, '');
    ok(pick(st1) && pick(st1) === pick(st2), `stejná obálka, objem i hmotnost („${pick(st2).slice(0, 140)}“)`);
    ok(/lightweight=\d+ exact=0\b/.test(st2), `stav říká odlehčený režim (${(st2.match(/\[lightweight[^\]]*\]/) || [''])[0]})`);
    if (!ONLY) {
      // ── odlehčený díl: výběr ve stromu, vlastnosti, Načíst přesně, místní nabídka ──
      const p = s.p;
      ok(await p.locator('[data-light-info]').isVisible(), `souhrn nad stromem („${(await p.locator('[data-light-info]').innerText()).slice(0, 80)}“)`);
      const chips = await p.locator('[data-light-chip]').count();
      ok(chips > 0, `díly ve stromu mají značku odlehčený (${chips})`);
      const n0 = Number(await p.locator('[data-light-info]').getAttribute('data-light'));
      // pravé tlačítko na díl nejvyšší úrovně ve stromu; sestava jen s podsestavami (i ve více úrovních) → rozpouštět první
      // podsestavu z nabídky, dokud se nahoře neobjeví díl (řádky mimo dohled strom nedrží, proto posun na konec)
      let row = p.locator('div.group.ml-3:has([data-light-chip])').first();
      for (let i = 0; i < 5 && !(await row.count()); i++) {
        const subs = await p.evaluate(() => window.mcad.getDocument().components.length);
        await p.locator('div.group.ml-3:has(button[title="Rozbalit podsestavu"])').first().click({ button: 'right' });
        await p.getByText('Rozpustit podsestavu').click();
        await p.waitForFunction((n) => window.mcad.getDocument().components.length !== n, subs, { timeout: 30000 });
        await p.waitForTimeout(800);
        if (!(await row.count())) {
          await p.evaluate(() => { let e = document.querySelector('div.group.ml-3'); while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; if (e) { e.scrollTop = e.scrollHeight; } });
          await p.waitForTimeout(800);
          if (!(await row.count())) await p.evaluate(() => { let e = document.querySelector('div.group.ml-3'); while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; if (e) e.scrollTop = 0; });
          await p.waitForTimeout(500);
        }
      }
      ok(await row.count(), 'po rozpuštění podsestav je ve stromu díl nejvyšší úrovně se značkou odlehčený');
      await row.click();
      const prop = p.locator('[data-light-prop]');
      ok((await prop.getAttribute('data-light-prop')) === 'lightweight', `vlastnosti dílu: „${(await prop.innerText()).split('\n')[0]}“`);
      await p.locator('[data-light-load]').click();
      await p.waitForFunction(() => document.querySelector('[data-light-prop]')?.getAttribute('data-light-prop') === 'exact', null, { timeout: 120000 });
      ok(true, 'tlačítko Načíst přesně → „Geometrie: přesné těleso“');
      const n1 = Number(await p.locator('[data-light-info]').getAttribute('data-light'));
      ok(n1 < n0, `počet odlehčených klesl (${n0} → ${n1})`);
      row = p.locator('div.group.ml-3:has([data-light-chip])').first();
      await row.click({ button: 'right' });
      await p.getByText('Načíst přesné těleso').click();
      await p.waitForFunction((n) => Number(document.querySelector('[data-light-info]')?.getAttribute('data-light')) < n, n1, { timeout: 120000 });
      ok(true, 'místní nabídka Načíst přesné těleso funguje');
      ok(!p.errs.length, `bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      // vypnutí volby data smaže
      await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
      await p.getByRole('button', { name: 'Soubory', exact: true }).click();
      await p.locator('[data-lite-cache]').uncheck();
      // na vytíženém stroji smazání chvíli trvá; podstatné je, že nic nezůstane ani se nic nedopíše dodatečně
      const t0 = Date.now();
      let left = await dbBytes(p);
      while (left && Date.now() - t0 < 15000) { await p.waitForTimeout(250); left = await dbBytes(p); }
      const ms = Date.now() - t0;
      await p.waitForTimeout(2500);
      const late = await dbBytes(p);
      const flag = await p.evaluate(() => localStorage.getItem('mn-cad-lite-cache-v1'));
      ok(left === 0 && late === 0 && flag === null, `vypnutí volby uložené sítě smaže (${ms} ms, zbylo ${left} B, po 2,5 s ${late} B, volba ${flag})`);
    }
    await s.ctx.close();
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
    if (process.env.E2E_PERF_OUT) fs.writeFileSync(process.env.E2E_PERF_OUT, JSON.stringify(out, null, 1));
  }
})().catch((e) => { console.error(e); process.exit(1); });
