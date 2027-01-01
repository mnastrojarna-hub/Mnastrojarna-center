// Vlna 27 (VS27-01 až 04): sekání velké sestavy – pozná se příčina, nabídne se jen to, co pomůže, jednou; tytéž volby v Zobrazení
// → Odlehčit; uložení do počítače, otevření bez sítě, plný disk, zavření uprostřed ukládání, dvě karty, smazání.
// Klikáním jako člověk na PC i v okně telefonu. Příčina se vyvolá uměle (pomalé kreslení / pomalá stránka / plná paměť).
//   E2E_BASE=… node e2e/cad-w27-velke.e2e.cjs   (E2E_WHO=PC|telefon, E2E_SHOTS=složka na obrázky)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');
const { ribbonClick } = require('./lib/ribbon.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const PARTS = 110;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-velke-'));
const file = path.join(tmp, 'sestava.step');
execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', String(PARTS), '--out', file], { stdio: 'ignore', timeout: 300000 });

/** odmítne prohlížeč zápis 200 kB pro nedostatek místa? */
const probeFull = () => new Promise((res) => {
  const q = indexedDB.open('mn-probe', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('a');
  q.onerror = () => res(true);
  q.onsuccess = () => {
    const t = q.result.transaction('a', 'readwrite');
    t.objectStore('a').put(new Uint8Array(2e5), 1);
    const end = (full) => { q.result.close(); indexedDB.deleteDatabase('mn-probe'); res(full); };
    t.oncomplete = () => end(false);
    t.onabort = () => end(true);
  };
});
/** umělé brzdy: __slowGl = každé kreslení trvá déle, __slowJs = práce stránky mezi snímky, __fullMem = skoro plná paměť */
const brakes = () => {
  window.__mcadCloud = 'off';
  const spin = (ms) => { const t = performance.now() + ms; while (performance.now() < t); };
  const clear = WebGL2RenderingContext.prototype.clear;
  let last = -1;
  WebGL2RenderingContext.prototype.clear = function (...a) {
    const now = document.timeline.currentTime;
    if (window.__slowGl && now !== last) { last = now; spin(window.__slowGl); }
    return clear.apply(this, a);
  };
  // práce stránky převažuje na každém stroji: aspoň __slowJs a dvojnásobek toho, co ve snímku zabere všechno ostatní
  let at = 0, spun = 0;
  const raf = () => {
    const now = performance.now();
    const rest = Math.min(700, now - at - spun);
    at = now;
    spun = window.__slowJs ? Math.max(window.__slowJs, 2 * rest) : 0;
    if (spun) spin(spun);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
  const real = Object.getOwnPropertyDescriptor(Performance.prototype, 'memory');
  Object.defineProperty(Performance.prototype, 'memory', { configurable: true, get() { const m = real.get.call(this); return window.__fullMem ? { usedJSHeapSize: 0.93 * m.jsHeapSizeLimit, jsHeapSizeLimit: m.jsHeapSizeLimit, totalJSHeapSize: m.totalJSHeapSize } : m; } });
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [who, view] of [['PC', { width: 1400, height: 900 }], ['telefon', { width: 390, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
    const phone = view.width < 600;
    const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `velke-${who}-${n}.png`) }); };
    const context = async () => {
      const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone, locale: 'cs-CZ' });
      await ctx.addInitScript(brakes);
      // karta o pomalé grafice patří ke kreslení přes WebGL; bez karty jinak kreslí vlákna (cad-w27-bez-karty) a brzda by nic nezpomalila
      await ctx.addInitScript(() => localStorage.setItem('mcad.cpu3d', 'off'));
      return ctx;
    };
    const page = async (ctx) => {
      const p = await ctx.newPage();
      p.errs = [];
      p.on('pageerror', (e) => p.errs.push(e.message));
      await startCad(p, BASE);
      return p;
    };
    const menu = async (p, item) => {
      await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
      await p.getByText(item, { exact: true }).first().click();
    };
    const open = async (p) => {
      const n = await p.evaluate(() => window.mcad.perf().filter((e) => e.stage === 'ui.asm.all').length);
      const w = p.waitForEvent('filechooser', { timeout: 20000 });
      w.catch(() => undefined);
      const from = Date.now();
      try {
        await menu(p, 'Otevřít / importovat…');
        await (await w).setFiles(file);
      } catch (e) {
        await p.screenshot({ path: path.join(SHOTS || '.', `velke-${who}-zasek-otevreni.png`), timeout: 60000 }).catch(() => undefined);
        console.log(`${who}: otevření se zaseklo po ${Date.now() - from} ms`);
        throw e;
      }
      await p.waitForFunction((k) => window.mcad.perf().filter((e) => e.stage === 'ui.asm.all').length > k, n, { timeout: 300000, polling: 200 });
      await p.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
      await p.waitForTimeout(1500);
    };
    const cloud = (p, k) => p.locator(`[data-cloud-card="${k}"]`);
    const slow = (p) => p.locator('[data-slow-card]');
    /** otáčí modelem pravým tlačítkem, dokud nenastane `stop` (nejdéle `ms`) */
    const rotate = async (p, ms, stop = async () => false) => {
      const c = await p.locator('main canvas').first().boundingBox();
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2];
      await p.mouse.move(x, y);
      await p.mouse.down({ button: 'right' });
      let hit = false;
      // myš se hýbe dál, i když stránka nestíhá (nejvýš 4 pohyby čekají) – jako ruka člověka
      let wait = 0;
      for (let i = 0, t = Date.now(), at = 0; Date.now() - t < ms; i++) {
        if (wait < 4) { wait++; void p.mouse.move(x + Math.sin(i / 5) * 90, y + Math.cos(i / 7) * 60).catch(() => undefined).then(() => wait--); }
        await p.waitForTimeout(25);
        if (Date.now() - at > 400) { at = Date.now(); if ((hit = await stop())) break; }
      }
      for (let k = 0; wait && k < 200; k++) await p.waitForTimeout(50);
      await p.mouse.up({ button: 'right' });
      await p.keyboard.press('Escape'); // na telefonu může puštění pravého tlačítka otevřít místní nabídku
      return hit;
    };
    const causes = (p) => p.evaluate(() => window.mcad.perf().filter((e) => e.stage === 'ui.slow.cause').map((e) => e.cause ?? e.info?.cause ?? e.data?.cause));
    const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 200))) if (await f()) return true; return false; };
    const hits = async (p) => (await p.evaluate(() => window.mcad.perf())).filter((e) => e.stage === 'ui.asm.lite' || e.stage === 'ui.lite.hits').reduce((s, e) => s + (e.hits ?? e.info?.hits ?? e.data?.hits ?? 0), 0);
    const seen = (p) => p.evaluate(() => window.mcad.run('zobraz odlehčit').then((r) => String(r)));
    /** Zobrazení → Odlehčit → položka */
    const light = async (p, item) => {
      await p.getByRole('button', { name: 'Zobrazení', exact: true }).first().click();
      await ribbonClick(p, 'light');
      await p.locator('[data-cad-menu]').getByText(item, { exact: true }).first().click();
    };
    const count = (p) => p.evaluate(async () => {
      if (!(await indexedDB.databases()).some((d) => d.name === 'mn-cad-lite-v1')) return 0;
      const d = await new Promise((r, j) => { const q = indexedDB.open('mn-cad-lite-v1'); q.onsuccess = () => r(q.result); q.onerror = j; });
      const n = d.objectStoreNames.contains('info') ? await new Promise((r) => { const q = d.transaction('info').objectStore('info').getAllKeys(); q.onsuccess = () => r(q.result.filter((k) => k !== '#v').length); }) : 0;
      d.close();
      return n;
    });
    const settings = async (p) => {
      if (phone) await menu(p, 'Nastavení…');
      else await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
      await p.getByRole('button', { name: 'Soubory', exact: true }).click();
    };
    const inside = async (p, l) => { const r = await l.boundingBox(); return !!r && r.x >= 0 && r.y >= 0 && r.x + r.width <= view.width && r.y + r.height <= view.height; };
    let step = '';
    try {
      const ctx = await context();
      let p = await page(ctx);

      step = 'grafika';
      await open(p);
      await cloud(p, 'ask').waitFor({ timeout: 30000 });
      ok(Number(await p.locator('[data-disk-need]').getAttribute('data-disk-need', { timeout: 10000 })) > 1000, `${who}: otázka na uložení ukazuje velikost a volné místo („${(await p.locator('[data-disk-need]').innerText()).trim()}“)`);
      ok(await until(() => p.evaluate(() => Number(document.querySelector('main canvas')?.parentElement.dataset.asyncFrames) > 0), 10000), `${who}: bez grafické karty se sestava kreslí stranou a obraz se do okna dostal`);
      await p.evaluate(() => { window.__slowGl = 90; });
      await rotate(p, 5000);
      ok((await slow(p).count()) === 0, `${who}: dokud visí jiná otázka, druhá se neukáže`);
      await cloud(p, 'ask').getByRole('button', { name: 'Ne', exact: true }).click();
      ok(await rotate(p, 30000, () => slow(p).isVisible()), `${who}: pomalé kreslení → karta sama vyskočí`);
      ok((await slow(p).getAttribute('data-slow-card')) === 'graphics', `${who}: příčina = grafika`);
      ok((await slow(p).locator('[data-slow-help="motion"]').isVisible()) && !(await slow(p).locator('[data-slow-help="disk"]').count()), `${who}: nabízí odlehčit otáčení, uložení na disk neslibuje`);
      ok(await inside(p, slow(p)), `${who}: karta se vejde do okna`);
      await shot(p, '1-karta');
      await slow(p).locator('[data-slow-help="motion"]').click();
      ok(/motion=on/.test(await seen(p)), `${who}: odlehčení otáčení je zapnuté`);
      await rotate(p, 7000);
      ok((await slow(p).count()) === 0, `${who}: u téže sestavy se znovu neptá`);
      await p.evaluate(() => { window.__slowGl = 0; });

      step = 'nabídka Zobrazení';
      await light(p, 'Skrýt normálie');
      const bar = p.locator('[data-light-bar]');
      await bar.waitFor({ timeout: 10000 });
      const hiddenN = Number(await bar.getAttribute('data-light-bar'));
      ok(hiddenN > 5 && (await inside(p, bar)), `${who}: skryté normálie (${hiddenN}) a pruh s návratem`);
      const parts = (t) => (/\((\d+) dílů/.exec(t) || /(\d+) komponent/.exec(t) || [])[1];
      ok(Number(parts(await p.evaluate(() => window.mcad.status()))) > 5, `${who}: v sestavě díly zůstávají (${parts(await p.evaluate(() => window.mcad.status()))})`);
      await shot(p, '2-bez-normalii');
      await p.locator('[data-light-all]').click();
      ok(await until(async () => (await bar.count()) === 0), `${who}: Ukázat vše vrátí celou sestavu`);
      await light(p, 'Při otáčení jen velké díly');
      ok(/motion=off/.test(await seen(p)), `${who}: v nabídce jde odlehčení vypnout`);
      ok(/std=hidden/.test(await p.evaluate(() => window.mcad.run('zobraz odlehčit normálie'))) && (await bar.isVisible()), `${who}: totéž textem`);
      await p.evaluate(() => window.mcad.run('zobraz odlehčit vyp'));

      step = 'plný disk';
      const cdp = await ctx.newCDPSession(p);
      const origin = new URL(BASE).origin;
      await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 20000 });
      // Chromium si volné místo pamatuje asi 30 s: počkat, až plný disk opravdu platí
      ok(await until(() => p.evaluate(probeFull), 60000), `${who}: disk je plný`);
      await light(p, 'Uložit do zařízení pro rychlé otevření…');
      await p.getByRole('button', { name: 'Ano, do tohoto zařízení' }).click();
      await cloud(p, 'fail').waitFor({ timeout: 30000 });
      ok(/není dost místa/.test(await cloud(p, 'fail').innerText()) && (await count(p)) === 0, `${who}: plný disk = pravdivá hláška („${(await cloud(p, 'fail').innerText()).trim().slice(0, 110)}“), nic nezůstalo`);
      await shot(p, '3-plny-disk');
      await cdp.send('Storage.overrideQuotaForOrigin', { origin });

      step = 'uložení a otevření bez sítě';
      await light(p, 'Uložit do zařízení pro rychlé otevření…');
      await p.getByRole('button', { name: 'Ano, do tohoto zařízení' }).click();
      await cloud(p, 'done').waitFor({ timeout: 60000 });
      const n = await count(p);
      ok(n > 50, `${who}: uloženo do počítače (${n} různých dílů)`);
      await shot(p, '4-ulozeno');
      await p.waitForTimeout(2000);
      // síť vypadne dřív, než se stáhne jádro (i náhradní cesta ?cele): pravdivá hláška (ne „poškozený model“), po obnovení se načte samo
      const v = await ctx.newPage();
      let block = true;
      await v.route('**/*.wasm*', (r) => (block ? r.abort('internetdisconnected') : r.continue()));
      await v.goto(BASE + '/cad', { waitUntil: 'domcontentloaded' });
      const off = v.locator('[data-core-offline]');
      ok(await off.waitFor({ state: 'attached', timeout: 60000 }).then(() => true, () => false) && !/poškozený|spuštěno znovu/.test(await v.evaluate(() => document.body.innerText)), `${who}: jádro se nestáhlo → okno řekne, že chybí připojení`);
      block = false;
      await v.evaluate(() => window.dispatchEvent(new Event('online')));
      ok(await off.waitFor({ state: 'detached', timeout: 60000 }).then(() => true, () => false) && (await v.evaluate(() => window.mcad.run('nový díl "Zkouška sítě"\nkvádr 10 10 10').then((r) => String(r.text ?? r)))).length > 0, `${who}: po obnovení připojení se jádro načte samo a počítá`);
      await v.close();
      const q = await page(ctx); // druhá karta: stránka i jádro se načtou, pak vypadne síť
      await q.waitForFunction(() => window.mcad && !document.querySelector('[data-core-status="loading"], [data-core-status="error"]'), null, { timeout: 120000 });
      await ctx.setOffline(true);
      await open(q);
      ok((await hits(q)) >= n * 0.9, `${who}: druhá karta bez sítě otevřela sestavu z počítače (${await hits(q)} dílů)`);
      await ctx.setOffline(false);
      ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);

      step = 'dvě karty';
      await settings(q);
      await q.locator('[data-lite-wipe]').scrollIntoViewIfNeeded();
      await shot(q, '5-nastaveni');
      await q.locator('[data-lite-wipe]').click();
      ok(await until(async () => (await count(q)) === 0), `${who}: tlačítko v Nastavení uložené sestavy smazalo`);
      await q.keyboard.press('Escape');
      // s jediným jádrem program pomocná vlákna nepouští a všechny díly jsou přesné – řádek o odlehčení tam být nemá, sestava musí být celá
      const st = String(await p.evaluate(() => window.mcad.status()));
      const one = (await p.evaluate(() => navigator.hardwareConcurrency)) === 1;
      const whole = Number(parts(st)) === 172 && (one ? !/lightweight=/.test(st) : /lightweight=\d+/.test(st));
      ok(whole && !p.errs.length, `${who}: první karta pracuje dál${whole ? '' : ` (stav: ${st.slice(0, 600)})`} ${p.errs.slice(0, 2).join(' | ')}`);
      await q.close();
      await p.close();
      p = await page(ctx);
      await open(p);
      ok((await hits(p)) === 0 && (await until(async () => (await count(p)) > 50, 60000)), `${who}: po smazání se sestava otevře ze souboru a uloží znovu`);
      await p.close();

      step = 'zavření uprostřed ukládání';
      const fresh = await context();
      p = await page(fresh);
      await p.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { const t = performance.now() + 15; while (performance.now() < t); return put.apply(this, a); }; });
      await open(p);
      await cloud(p, 'ask').getByRole('button', { name: 'Ano, do tohoto zařízení' }).click();
      await p.waitForTimeout(700);
      await p.close();
      p = await page(fresh);
      await open(p);
      ok(/Sestava/.test(await p.evaluate(() => window.mcad.status())) && !p.errs.length, `${who}: po zavření uprostřed ukládání se sestava otevře bez chyby (z počítače ${await hits(p)} dílů)`);
      await cloud(p, 'ask').getByRole('button', { name: 'Zavřít' }).click({ timeout: 8000 }).catch(() => undefined);

      step = 'výpočet a paměť';
      await p.evaluate(() => { window.__slowJs = 250; });
      // rozhoduje se nejméně ze 6 snímků; na pomalém stroji trvá jeden i přes sekundu
      await rotate(p, 40000, async () => (await causes(p)).length > 0);
      const seenWin = await p.evaluate(() => window.mcad.perf().filter((e) => e.stage === 'ui.slow.window').map((e) => `${(e.info ?? e.data ?? e).cause || 'nejisté'}: práce stránky ${(e.info ?? e.data ?? e).own} %, ${(e.info ?? e.data ?? e).frames} snímků za ${e.ms} ms`));
      console.log(`${who}: posouzení ${seenWin.join(' | ') || 'žádné'}`);
      ok((await causes(p))[0] === 'compute' && (await slow(p).count()) === 0, `${who}: brzdí-li práce stránky, příčina = výpočet a nic nepomáhajícího se nenabízí (${(await causes(p)).join(', ')})`);
      await p.close();
      p = await page(fresh);
      await open(p);
      await cloud(p, 'ask').getByRole('button', { name: 'Zavřít' }).click({ timeout: 8000 }).catch(() => undefined);
      await p.evaluate(() => { window.__fullMem = true; });
      ok(await until(() => slow(p).isVisible(), 40000), `${who}: plná paměť → karta`);
      ok((await slow(p).getAttribute('data-slow-card')) === 'memory' && (await slow(p).locator('[data-slow-help="std"]').isVisible()), `${who}: příčina = paměť, nabízí ukázat jen část`);
      await shot(p, '6-pamet');
      step = 'už se neptat';
      await slow(p).locator('[data-slow-never]').check();
      await slow(p).getByRole('button', { name: 'Teď ne' }).click();
      await p.close();
      p = await page(fresh);
      await open(p);
      await cloud(p, 'ask').getByRole('button', { name: 'Zavřít' }).click({ timeout: 8000 }).catch(() => undefined);
      await p.evaluate(() => { window.__slowGl = 90; });
      await rotate(p, 9000);
      ok((await slow(p).count()) === 0, `${who}: po „Už se neptat“ se neptá ani po novém spuštění`);
      await p.evaluate(() => { window.__slowGl = 0; });
      await light(p, 'Nabídnout pomoc, když se sestava seká');
      await p.evaluate(() => { window.__slowGl = 90; });
      ok(await rotate(p, 30000, () => slow(p).isVisible()), `${who}: v nabídce Zobrazení jde dotaz zase zapnout`);
      ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await fresh.close();
      await ctx.close();
    } catch (e) {
      ok(false, `${who}, ${step}: ${e.message.split('\n').slice(0, 4).join(' | ')}`);
      for (const c of b.contexts()) for (const x of c.pages()) await x.screenshot({ path: path.join(SHOTS || tmp, `velke-${who}-chyba.png`) }).catch(() => undefined);
      for (const c of b.contexts()) await c.close();
    }
  }
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
