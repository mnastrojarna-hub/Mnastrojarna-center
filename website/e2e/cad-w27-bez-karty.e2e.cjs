// Vlna 27 (P0): velká sestava na počítači bez grafické karty. Při otáčení, kolečku a výběru nesmí padnout jediné volání WebGL –
// kreslí vlákna (w27velke/cpu-paint.ts). Klidový obraz musí mít tytéž díly jako obraz WebGL téže scény a řez se v klidu
// dokreslí přes WebGL (šrafy). Vypnutý přepínač = kreslí WebGL jako dřív.
//   E2E_BASE=… node e2e/cad-w27-bez-karty.e2e.cjs   (E2E_WHO=PC|telefon, E2E_SHOTS=složka na obrázky)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-bez-karty-'));

/** počítá kreslení WebGL */
const count = () => {
  window.__gl = 0;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const f = C.prototype[k];
    if (f) C.prototype[k] = function (...a) { window.__gl++; return f.apply(this, a); };
  }
  const ext = WebGL2RenderingContext.prototype.getExtension;
  const seen = new WeakSet();
  WebGL2RenderingContext.prototype.getExtension = function (n) {
    const e = ext.call(this, n);
    if (e && /multi_draw/i.test(n) && !seen.has(e)) {
      seen.add(e);
      for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) { const f = e[k].bind(e); e[k] = (...a) => { window.__gl++; return f(...a); }; }
    }
    return e;
  };
};
/** co je v okně vidět (bez pozadí): body plátna, které je právě ukázané */
const picture = () => {
  const box = document.querySelector('[data-gl-host]');
  const cpu = box.querySelector('[data-cpu-view]');
  const src = cpu && cpu.style.display !== 'none' ? cpu : box.querySelector('canvas:not([data-cpu-view])');
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0);
  return { from: src === cpu ? 'vlákna' : 'WebGL', w: c.width, h: c.height, url: c.toDataURL(), data: [...g.getImageData(0, 0, c.width, c.height).data] };
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const file = path.join(tmp, 'sestava.step');
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', '120', '--out', file], { stdio: 'ignore', timeout: 300000 });
    for (const [who, view] of [['PC', { width: 1300, height: 800 }], ['telefon', { width: 412, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
      const pics = {};
      for (const mode of ['vlákna', 'WebGL']) {
        const ctx = await b.newContext({ viewport: view, hasTouch: who === 'telefon', isMobile: who === 'telefon', locale: 'cs-CZ' });
        await ctx.addInitScript(count);
        await ctx.addInitScript((off) => { window.__mncadCloud = 'off'; localStorage.setItem('mn-cad-light-view-v1', '{"ask":false}'); if (off) localStorage.setItem('mncad.cpu3d', 'off'); }, mode === 'WebGL');
        const p = await ctx.newPage();
        const errs = [];
        p.on('pageerror', (e) => errs.push(e.message));
        const run = (s) => p.evaluate((x) => window.mncad.run(x).then(String), s);
        const rest = async () => { await p.waitForTimeout(400); await p.waitForFunction(() => document.querySelector('[data-settled]')?.dataset.settled === '1', null, { timeout: 90000 }); };
        await startCad(p, BASE);
        await p.locator('input[type=file]').first().setInputFiles(file);
        await p.waitForFunction(() => window.mncad.perf().some((e) => e.stage === 'ui.asm.all'), null, { timeout: 300000, polling: 200 });
        await p.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
        await p.locator('[data-cloud-card="ask"]').getByRole('button', { name: 'Zavřít' }).click({ timeout: 15000 }).catch(() => undefined);
        await run('zobraz iso');
        await rest();
        pics[mode] = await p.evaluate(picture);
        if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `bez-karty-${who}-${mode}.png`), Buffer.from(pics[mode].url.split(',')[1], 'base64')); }
        ok(pics[mode].from === mode, `${who}: klidový obraz kreslí ${pics[mode].from} (má ${mode})`);
        if (mode === 'vlákna') {
          // náhled do nedávných souborů (asi 10 s po otevření) se vezme z hotového obrazu, WebGL se kvůli němu nekreslí
          const quiet = await p.evaluate(() => window.__gl);
          await p.waitForTimeout(12000);
          const drew = (await p.evaluate(() => window.__gl)) - quiet;
          ok(drew === 0, `${who}: v klidu po otevření žádné kreslení WebGL na pozadí (${drew})`);
          const c = await p.locator('main canvas').first().boundingBox();
          const [x, y] = [c.x + c.width / 2, c.y + c.height / 2];
          const state = () => p.evaluate(() => ({ gl: window.__gl, frames: Number(document.querySelector('[data-gl-host]').dataset.cpuFrames || 0) }));
          let a = await state();
          if (who === 'PC') {
            await p.mouse.move(x, y);
            await p.mouse.down({ button: 'right' });
            for (let i = 1; i <= 25; i++) { await p.mouse.move(x + i * 8, y + i * 3); await p.waitForTimeout(16); }
            await p.mouse.up({ button: 'right' });
            for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -40); await p.waitForTimeout(30); }
          } else {
            const cdp = await ctx.newCDPSession(p);
            const finger = (type, X, Y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] });
            await finger('touchStart', x, y);
            for (let i = 1; i <= 25; i++) { await finger('touchMove', x + i * 4, y + i * 2); await p.waitForTimeout(16); }
            await finger('touchEnd');
          }
          await rest();
          let z = await state();
          ok(z.frames - a.frames >= 10, `${who}: otáčení nakreslilo ${z.frames - a.frames} obrazů`);
          ok(z.gl === a.gl, `${who}: při otáčení a po zastavení žádné kreslení WebGL (${z.gl - a.gl})`);
          // výběr a skrytí se na obraze projeví
          const before = await p.evaluate(picture);
          // bod uvnitř dílu co nejblíž středu: světlá plocha i v okolí 3 bodů
          const solid = (i, j) => { const o = (j * before.w + i) * 4; return before.data[o + 3] === 255 && before.data[o] > 120; };
          let hit = null;
          for (let i = 60; i < before.w - 60; i++) for (let j = 60; j < before.h - 60; j++) {
            const d = Math.hypot(i - before.w / 2, j - before.h / 2);
            if ((!hit || d < hit[2]) && solid(i, j) && [[-3, 0], [3, 0], [0, -3], [0, 3], [2, 2], [-2, -2]].every(([q, r]) => solid(i + q, j + r))) hit = [i, j, d];
          }
          const [hx, hy] = [c.x + (hit[0] / before.w) * c.width, c.y + (hit[1] / before.h) * c.height];
          if (who === 'PC') await p.mouse.click(hx, hy); else await p.touchscreen.tap(hx, hy);
          await rest();
          if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `bez-karty-${who}-vyber.png`) });
          const after = await p.evaluate(picture);
          let ch = 0;
          for (let i = 0; i < before.data.length; i += 4) if (Math.abs(before.data[i] - after.data[i]) + Math.abs(before.data[i + 2] - after.data[i + 2]) > 30) ch++;
          ok(ch > 50, `${who}: klik do modelu je na obraze vidět (${ch} bodů)`);
          await p.keyboard.press('Escape');
          a = await state();
          await run('řez X');
          await rest();
          z = await state();
          ok(await p.evaluate(() => document.documentElement.hasAttribute('data-cpu3d')), `${who}: rozostření nad plátnem je v tomhle režimu vypnuté`);
          ok(z.gl > a.gl && (await p.evaluate(picture)).from === 'WebGL', `${who}: řez se v klidu dokreslí přes WebGL`);
        }
        ok(!errs.length, `${who}, ${mode}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
        await ctx.close();
      }
      const [u, v] = [pics['vlákna'], pics.WebGL];
      ok(u.w === v.w && u.h === v.h, `${who}: stejné rozlišení ${u.w}×${u.h} / ${v.w}×${v.h}`);
      let ink = 0, only = 0, sum = 0;
      for (let i = 0; i < u.data.length; i += 4) {
        const [p, q] = [u.data[i + 3] > 127, v.data[i + 3] > 127];
        if (p || q) ink++;
        if (p !== q) only++;
        else if (p) sum += (Math.abs(u.data[i] - v.data[i]) + Math.abs(u.data[i + 1] - v.data[i + 1]) + Math.abs(u.data[i + 2] - v.data[i + 2])) / 3;
      }
      ok(ink > 5000 && only / ink < 0.03, `${who}: tvar se shoduje s WebGL (jinak ${((only / ink) * 100).toFixed(2)} % z ${ink} bodů)`);
      ok(sum / ink < 25, `${who}: průměrný rozdíl jasu ${(sum / ink).toFixed(1)} z 255`);
    }
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
