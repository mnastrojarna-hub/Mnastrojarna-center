// Vlna 27 (VS27-07): velká sestava na počítači s (třeba starou) grafickou kartou. V klidu se geometrie spojí a snímek otáčení je pár
// volání karty – i v prohlížeči bez WEBGL_multi_draw, kde je jinak každý výskyt samostatné volání (staré ovladače, Chrome 109).
// 49 podsestav, 747 různých dílů, 2 450 výskytů, štítky s písmem; skrytí, izolace a výběr nesmějí geometrii stavět znovu.
// Hlídají se počty (nezávisí na rychlosti stroje); čas jen hrubě.
//   E2E_BASE=… node e2e/cad-w27-spojena.e2e.cjs   (E2E_WHO=PC|telefon, E2E_SHOTS=složka na obrázky)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-spojena-'));

/** počítač se slabou kartou; `multi` = prohlížeč umí WEBGL_multi_draw. Počítá volání a kusy po snímcích a posílání vrcholů. */
const card = (multi) => {
  window.__mncadCloud = 'off';
  localStorage.setItem('mn-cad-light-view-v1', '{"ask":false}');
  const G = (window.__gl = { frames: 0, calls: 0, pieces: 0, upload: 0 });
  const P = WebGL2RenderingContext.prototype;
  const param = P.getParameter;
  P.getParameter = function (n) { return n === 0x9246 || n === 0x1f01 ? 'ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0)' : param.call(this, n); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = P[k]; P[k] = function (...a) { G.calls++; G.pieces++; return f.apply(this, a); }; }
  const put = P.bufferData;
  P.bufferData = function (...a) { G.upload += a[1]?.byteLength ?? 0; return put.apply(this, a); };
  const list = P.getSupportedExtensions;
  P.getSupportedExtensions = function () { return list.call(this).filter((n) => multi || n !== 'WEBGL_multi_draw'); };
  const ext = P.getExtension;
  const seen = new WeakSet();
  P.getExtension = function (n) {
    if (n !== 'WEBGL_multi_draw') return ext.call(this, n);
    const e = multi ? ext.call(this, n) : null;
    if (e && !seen.has(e)) {
      seen.add(e);
      for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) { const f = e[k].bind(e); e[k] = (...a) => { G.calls++; G.pieces += a[a.length - 1]; return f(...a); }; }
    }
    return e;
  };
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const file = path.join(tmp, 'sestava.step');
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--modules', '49', '--out', file], { stdio: 'ignore', timeout: 400000 });
    for (const [who, view, multi] of [['PC', { width: 1300, height: 800 }, false], ['telefon', { width: 412, height: 844 }, true]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
      const phone = who === 'telefon';
      const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone, locale: 'cs-CZ' });
      await ctx.addInitScript(card, multi);
      const p = await ctx.newPage();
      p.setDefaultTimeout(60000);
      const errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      const run = (s) => p.evaluate((x) => window.mncad.run(x).then(String), s);
      const rest = async () => { await p.waitForTimeout(600); await p.waitForFunction(() => document.querySelector('[data-settled]')?.dataset.settled === '1', null, { timeout: 120000 }); };
      await startCad(p, BASE);
      await p.locator('input[type=file]').first().setInputFiles(file);
      await p.waitForFunction(() => window.mncad.perf().some((e) => e.stage === 'ui.asm.all'), null, { timeout: 400000, polling: 300 });
      await p.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
      for (const l of await p.locator('[data-cloud-card],[data-slow-card]').getByRole('button', { name: 'Zavřít' }).all()) await l.click({ timeout: 4000 }).catch(() => undefined);
      await run('zobraz iso');
      await rest();
      const c = await p.locator('main canvas').first().boundingBox();
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2];
      const cdp = await ctx.newCDPSession(p);
      const finger = (type, X, Y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] });
      /** otočí modelem; průměr na snímek */
      const orbit = async () => {
        await p.evaluate(() => {
          Object.assign(window.__gl, { frames: 0, calls: 0, pieces: 0 });
          window.__mo = new MutationObserver(() => window.__gl.frames++);
          window.__mo.observe(document.querySelector('[data-settled]'), { attributes: true, attributeFilter: ['data-cam-dir'] });
        });
        const n = 24;
        if (phone) await finger('touchStart', x, y); else { await p.mouse.move(x, y); await p.mouse.down({ button: 'right' }); }
        const t = Date.now();
        for (let i = 1; i <= n; i++) { if (phone) await finger('touchMove', x + i * 4, y + i * 2); else await p.mouse.move(x + i * 7, y + i * 3); await p.waitForTimeout(16); }
        const g = await p.evaluate(() => { window.__mo.disconnect(); return { ...window.__gl }; });
        if (phone) await finger('touchEnd'); else await p.mouse.up({ button: 'right' });
        await rest();
        return { frames: g.frames, calls: g.calls / Math.max(1, g.frames), pieces: g.pieces / Math.max(1, g.frames), ms: (Date.now() - t) / Math.max(1, g.frames) };
      };
      const picture = () => p.evaluate(() => {
        const s = document.querySelector('[data-gl-host] canvas:not([data-cpu-view])');
        const k = document.createElement('canvas');
        k.width = s.width; k.height = s.height;
        const g = k.getContext('2d', { willReadFrequently: true });
        g.drawImage(s, 0, 0);
        const d = g.getImageData(0, 0, k.width, k.height).data;
        let ink = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 127) ink++;
        return { ink, w: k.width, h: k.height, data: [...d] };
      });
      const differs = (a, z) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - z.data[i]) + Math.abs(a.data[i + 2] - z.data[i + 2]) > 30) n++; return n; };
      const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, `spojena-${who}-${n}.png`) }); } };
      const few = (g, what) => ok(g.frames >= 5 && g.calls <= 10 && g.pieces <= 20, `${who}, ${what}: na snímek ${g.calls.toFixed(1)} volání a ${g.pieces.toFixed(1)} kusů (${g.frames} snímků, ${Math.round(g.ms)} ms)`);
      few(await orbit(), 'otáčení celé sestavy');
      await run('zobraz iso');
      await rest();
      const whole = await picture();
      await shot('cela');
      const upload = () => p.evaluate(() => window.__gl.upload / 1048576);
      let u = await upload();
      const still = async (what) => { const z = await upload(); ok(z - u < 2, `${who}, ${what}: vrcholy se neposílají znovu (${(z - u).toFixed(1)} MB)`); u = z; };
      // výběr klikem
      // bod uvnitř dílu co nejblíž středu okna
      const at = await p.evaluate(({ data, w, h }) => {
        const inside = (i, j) => [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3]].every(([q, r]) => { const o = ((j + r) * w + i + q) * 4; return data[o + 3] === 255 && data[o] > 90; });
        let hit = null;
        for (let j = 80; j < h - 80; j++) for (let i = 80; i < w - 80; i++) { const d = Math.hypot(i - w / 2, j - h / 2); if ((!hit || d < hit[2]) && inside(i, j)) hit = [i, j, d]; }
        return hit && [hit[0] / w, hit[1] / h];
      }, whole);
      at[0] = c.x + at[0] * c.width;
      at[1] = c.y + at[1] * c.height;
      if (phone) await p.touchscreen.tap(...at); else await p.mouse.click(...at);
      await rest();
      // na pomalém stroji se výběr vykreslí až po klidovém okně `rest` (naměřeno: 0 bodů v 0,5 s, celý hned potom) – čekat na něj, ne číst jednou
      let picked = 0;
      for (const t = Date.now(); (picked = differs(whole, await picture())) <= 20 && Date.now() - t < 15000; ) await p.waitForTimeout(300);
      ok(picked > 20, `${who}: vybraný díl je vidět (${picked} bodů)`);
      few(await orbit(), 'otáčení s vybraným dílem');
      await still('výběr');
      await p.keyboard.press('Escape');
      // skrytí jedné podsestavy, izolace a zpět
      const name = await p.evaluate(() => window.mncad.getDocument().components[0].name);
      ok((await p.evaluate(() => window.mncad.getDocument().components.length)) >= 49, `${who}: podsestavy jsou komponenty`);
      await run(`sestava komponenta "${name}" skrýt`);
      await run('zobraz iso');
      await rest();
      const less = await picture();
      ok(less.ink < whole.ink, `${who}: skrytá podsestava z obrazu zmizela (${whole.ink} → ${less.ink} bodů)`);
      await run(`sestava izolovat "${name}"`);
      await rest();
      await shot('izolace');
      ok((await picture()).ink > 0, `${who}: izolovaná podsestava je vidět`);
      few(await orbit(), 'otáčení izolované podsestavy');
      await run('sestava zobrazit vše');
      await run('zobraz iso');
      await rest();
      await still('skrytí, izolace a zobrazení všeho');
      const again = differs(whole, await picture());
      ok(again < whole.ink * 0.002, `${who}: po zobrazení všeho je obraz stejný (${again} bodů jinak)`);
      few(await orbit(), 'otáčení po zobrazení všeho');
      ok(!errs.length, `${who}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
      await ctx.close();
    }
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
