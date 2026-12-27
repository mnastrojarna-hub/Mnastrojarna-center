// Vlna 27: dojezd pohledu. Po puštění myši / prstu, kliknutí na kostku, kolečku a Přizpůsobit musí pohled stát do 0,3 s – i bez
// grafické karty u velké sestavy, kde jeden snímek trvá i přes 100 ms (tam smí dojet až koncem snímku, který to překročil).
// Vypisuje i dobu, kdy je v okně konečný ostrý obraz se všemi díly.
// Na rychlém obraze (jeden díl) musí dojet plynule: několik zmenšujících se kroků, ne skok.
//   E2E_BASE=… node e2e/cad-w27-dojezd.e2e.cjs   (E2E_WHO=PC|telefon, E2E_FILE=jiná sestava, E2E_INFO=1 = jen měří)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const MAX = 300;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c && !process.env.E2E_INFO) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-dojezd-'));

/** v okně: časy změn pohledu, snímků a posledního pokynu uživatele */
const probe = () => {
  window.__cam = [];
  window.__raf = [];
  window.__go = 0;
  window.__done = 0;
  for (const t of ['pointerup', 'touchend', 'wheel', 'click', 'keydown']) addEventListener(t, () => { window.__go = performance.now(); }, { capture: true, passive: true });
  const loop = () => { window.__raf.push(performance.now()); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const hook = () => {
    const c = [...document.querySelectorAll('main canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!c?.parentElement?.dataset.camDir) return setTimeout(hook, 100);
    const e = c.parentElement;
    let last = '';
    new MutationObserver(() => { if (e.dataset.settled === '1') window.__done = performance.now(); }).observe(e, { attributes: true, attributeFilter: ['data-settled'] });
    new MutationObserver(() => { const s = `${e.dataset.camDir}|${e.dataset.camSpan}`; if (s !== last) { last = s; window.__cam.push([performance.now(), s]); } }).observe(e, { attributes: true, attributeFilter: ['data-cam-dir', 'data-cam-span'] });
  };
  hook();
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const big = process.env.E2E_FILE || path.join(tmp, 'sestava.step');
    if (!process.env.E2E_FILE) execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', '300', '--out', big], { stdio: 'ignore', timeout: 300000 });
    for (const [who, view] of [['PC', { width: 1400, height: 900 }], ['telefon', { width: 390, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
      const phone = who === 'telefon';
      for (const kind of ['jeden díl', 'velká sestava']) {
        const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1, locale: 'cs-CZ' });
        await ctx.addInitScript(probe);
        await ctx.addInitScript(() => localStorage.setItem('mn-cad-light-view-v1', '{"ask":false}'));
        const p = await ctx.newPage();
        const errs = [];
        p.on('pageerror', (e) => errs.push(e.message));
        await startCad(p, BASE);
        if (kind === 'jeden díl') await p.evaluate(() => window.mncad.run('kvádr 60 40 25').then(String));
        else {
          await p.locator('input[type=file]').first().setInputFiles(big);
          await p.waitForFunction(() => window.mncad.perf().some((e) => e.stage === 'ui.asm.all'), null, { timeout: 300000, polling: 200 });
          await p.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
          // karta „otevírat příště rychleji“ leží na telefonu přes střed obrazu; zavře se, jako by to udělal člověk
          await p.locator('[data-cloud-card="ask"]').getByRole('button', { name: 'Zavřít' }).click({ timeout: 8000 }).catch(() => undefined);
        }
        const rest = () => p.waitForFunction(() => document.querySelector('[data-settled]')?.getAttribute('data-settled') === '1', null, { timeout: 60000 });
        await p.waitForTimeout(1500);
        await rest();
        const c = await p.locator('main canvas').first().boundingBox();
        const [x, y] = [c.x + c.width * 0.5, c.y + c.height * 0.5];
        const cdp = await ctx.newCDPSession(p);
        const finger = (type, X, Y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] });
        const acts = {
          'otočení tažením': async () => {
            if (phone) await finger('touchStart', x, y);
            else { await p.mouse.move(x, y); await p.mouse.down({ button: 'right' }); }
            for (let i = 1; i <= 12; i++) { const [X, Y] = [x + i * (phone ? 8 : 16), y + i * 4]; await (phone ? finger('touchMove', X, Y) : p.mouse.move(X, Y)); await p.waitForTimeout(12); }
            if (phone) await finger('touchEnd'); else await p.mouse.up({ button: 'right' });
          },
          kostka: () => p.locator('[data-cube-home]').click(),
          ...(phone ? { 'přiblížení dvěma prsty': async () => {
            const two = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - d, y, id: 0 }, { x: x + d, y, id: 1 }] });
            await two('touchStart', 40);
            for (let i = 1; i <= 8; i++) { await two('touchMove', 40 + i * 8); await p.waitForTimeout(12); }
            await two('touchEnd');
          } } : { kolečko: async () => { await p.mouse.move(x, y); await p.mouse.wheel(0, -240); } }),
          přizpůsobit: async () => { await p.evaluate(() => { window.__go = performance.now(); }); await p.evaluate(() => window.mncad.run('zobraz přizpůsobit').then(String)); },
        };
        for (const [name, act] of Object.entries(acts)) {
          await p.evaluate(() => { window.__cam = []; window.__raf = []; window.__go = 0; });
          await act();
          await p.waitForTimeout(700);
          await rest();
          const r = await p.evaluate(() => {
            const go = window.__go;
            const cam = window.__cam.filter((q) => q[0] > go);
            const end = cam.length ? cam[cam.length - 1][0] : go;
            const f = window.__raf.filter((t) => t >= go - 1000);
            // nejdelší snímek od pokynu do zastavení
            let long = 0;
            for (let i = 1; i < f.length; i++) if (f[i] > go && f[i - 1] < end) long = Math.max(long, f[i] - f[i - 1]);
            const v = cam.map((q) => q[1].split('|')[0].split(',').map(Number));
            const turn = v.slice(1).map((d, i) => Math.hypot(...d.map((n, k) => n - v[i][k])));
            return { done: Math.round(Math.max(0, window.__done - go)), ms: Math.round(end - go), long: Math.round(long), steps: cam.length, turn, changed: window.__cam.length };
          });
          const done = `, konečný obraz do ${r.done} ms`;
          ok(r.changed > 0 && r.ms <= MAX + (r.long > 34 ? r.long : 17), `${who}, ${kind}, ${name}: pohled stojí za ${r.ms} ms (kroků ${r.steps}, nejdelší snímek ${r.long} ms${done})`);
          // zbylo-li po zvednutí prstu dojet méně než půl stupně, není na plynulosti co posuzovat
          if (name === 'otočení tažením' && kind === 'jeden díl' && r.long && r.long <= 60 && r.turn.reduce((q, t) => q + t, 0) > 0.01) ok(r.steps >= 3 && r.turn.every((t, i) => !i || t <= r.turn[i - 1] * 1.6 + 0.002), `${who}, ${kind}: na rychlém obraze dojede plynule (kroky ${r.turn.map((t) => (t * 57.3).toFixed(1)).join('; ')} °)`);
        }
        ok(!errs.length, `${who}, ${kind}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
        await ctx.close();
      }
    }
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
