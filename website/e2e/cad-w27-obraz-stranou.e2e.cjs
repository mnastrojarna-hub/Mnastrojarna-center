// Vlna 27: velká sestava se bez grafické karty kreslí stranou a do okna se překopíruje až hotová (w27velke/async-paint.ts).
// Zkouška porovná takový obraz bod po bodu s obrazem kresleným rovnou do okna: 3 sestavy, barvy, průhlednost, řez, vybraný
// a skrytý díl, změna velikosti okna, změna hustoty bodů a rychlé otočení hned po otevření. Jediný jiný bod = FAIL.
// Přímé kreslení vyvolá změna šířky okna o bod a zpět (po změně velikosti program kreslí vždy rovnou).
//   E2E_BASE=… node e2e/cad-w27-obraz-stranou.e2e.cjs   (E2E_SHOTS=složka: při rozdílu uloží oba obrazy)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || process.argv[2] || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-stranou-'));
const gen = (name, ...a) => { const f = path.join(tmp, name); execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), ...a, '--out', f], { stdio: 'ignore', timeout: 300000 }); return f; };

const main = () => [...document.querySelectorAll('main canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
const frames = (p) => p.evaluate(`Number((${main})().parentElement.dataset.asyncFrames || 0)`);
/** počká, až se nic nekreslí, nečeká na překreslení a pohled stojí (data-settled) nepřetržitě 600 ms – bez pohybu myší */
const settle = (p) => p.evaluate(`new Promise((done, fail) => { const t0 = performance.now(); let since = 0; const look = () => { const now = performance.now(); if ((${main})().parentElement.dataset.settled !== '1') since = 0; else since ||= now; if (since && now - since > 600) done(since); else if (now - t0 > 120000) fail(new Error('obraz se do 120 s neustálil')); else requestAnimationFrame(look); }; requestAnimationFrame(() => requestAnimationFrame(look)); })`);
const grab = (p, key) => p.evaluate(`(() => { const c = (${main})(); const x = document.createElement('canvas'); x.width = c.width; x.height = c.height; const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0); (window.__obraz ||= {}).${key} = g.getImageData(0, 0, c.width, c.height); return c.width + '×' + c.height; })()`);
const diff = (p, a, b) => p.evaluate(([k, l]) => {
  const [x, y] = [window.__obraz[k], window.__obraz[l]];
  if (x.width !== y.width || x.height !== y.height) return { n: -1, max: 255, ink: 0 };
  let n = 0, max = 0, ink = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]), Math.abs(x.data[i + 3] - y.data[i + 3]));
    if (d) { n++; max = Math.max(max, d); }
    if (x.data[i + 3]) ink++;
  }
  return { n, max, ink };
}, [a, b]);
const save = (p, key, name) => SHOTS && p.evaluate((k) => { const d = window.__obraz[k]; const c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d').putImageData(d, 0, 0); return c.toDataURL(); }, key).then((u) => { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(u.split(',')[1], 'base64')); });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const sets = [
      ['strojní díly s dírami', gen('dily.step', '--parts', '60'), 1],
      ['šrouby a matice', gen('srouby.step', '--bolts', '200'), 2],
      ['kvádry', gen('kvadry.step', '--parts', '200', '--simple'), 1.5],
    ];
    for (const [name, file, dpr] of sets) {
      const p = await (await b.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: dpr })).newPage();
      await p.addInitScript(() => localStorage.setItem('mncad.cpu3d', 'off')); // zkouší se obraz WebGL; kreslení ve vláknech má cad-w27-bez-karty
      const errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      let size = { width: 1200, height: 800, dpr };
      const run = (s) => p.evaluate((x) => window.mncad.run(x).then(String), s);
      const cdp = await p.context().newCDPSession(p);
      const resize = (s) => cdp.send('Emulation.setDeviceMetricsOverride', { width: s.width, height: s.height, deviceScaleFactor: s.dpr, mobile: false });
      /** po změně velikosti se kreslí rovnou – obraz stranou vznikne až překreslením stejné scény */
      const redraw = async () => { await settle(p); await run('zobraz stínovaný'); await settle(p); await run('zobraz hrany'); };
      /** překreslení rovnou do okna: změna šířky o bod a zpět */
      const direct = async (key) => {
        for (let i = 0; i < 4; i++) {
          await settle(p);
          const n = await frames(p);
          await resize({ ...size, width: size.width + 1 });
          await settle(p);
          await resize(size);
          await settle(p);
          if ((await frames(p)) === n) { await grab(p, key); return true; }
        }
        return false;
      };
      /** obraz stranou × rovnou × rovnou podruhé; `change` = co se mezi tím má stát */
      const check = async (what, change) => {
        await p.mouse.move(5, 5);
        await settle(p);
        const before = await frames(p);
        await grab(p, 'minuly');
        const t0 = await p.evaluate(() => performance.now());
        await change();
        const old = Math.round((await settle(p)) - t0); // myš se od změny nehnula
        const drawn = (await frames(p)) - before;
        const px = await grab(p, 'stranou');
        const isDirect = (await direct('rovnou')) && (await direct('rovnou2'));
        const d = await diff(p, 'stranou', 'rovnou');
        const own = await diff(p, 'rovnou', 'rovnou2');
        const c = await diff(p, 'minuly', 'stranou');
        const same = drawn > 0 && isDirect && d.n === 0 && d.ink > 1000 && c.n !== 0;
        ok(same, `${name}, ${what}: obraz stranou = přímé kreslení (${px}, kresba ${d.ink} bodů, jiných ${d.n}, největší rozdíl ${d.max}; přímé × přímé ${own.n}; změna proti minulému ${c.n < 0 ? 'velikost' : c.n}; obrazů stranou ${drawn}; nový obraz za ${old} ms${isDirect ? '' : '; přímý obraz se nepodařil'})`);
        if (!same) { await save(p, 'stranou', `${dpr}-${what}-stranou.png`); await save(p, 'rovnou', `${dpr}-${what}-rovnou.png`); }
      };
      await startCad(p, BASE);
      await p.waitForTimeout(1000);

      await check('rychlé otočení hned po otevření', async () => { // za pohybu se kreslí rovnou, stranou až obraz po zastavení
        await p.locator('input[type=file]').first().setInputFiles(file);
        await p.waitForFunction(() => window.__mncadRender?.stats().objects > 0, null, { timeout: 120000, polling: 50 });
        const c = await p.locator('main canvas').first().boundingBox();
        await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        await p.mouse.down({ button: 'right' });
        for (let i = 1; i <= 14; i++) await p.mouse.move(c.x + c.width / 2 + i * 14, c.y + c.height / 2 + i * 5);
        await p.mouse.up({ button: 'right' });
        await p.waitForFunction(() => window.mncad.perf().some((e) => e.stage === 'ui.asm.all'), null, { timeout: 180000, polling: 200 });
        await p.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
      });
      const list = await run('sestava');
      const ids = [...list.matchAll(/#(\d+(?:\.\d+)*)/g)].map((m) => m[1]).filter((x, i, l) => l.indexOf(x) === i);
      if (process.env.E2E_VYPIS) console.log(list.slice(0, 900));
      await check('barva', () => run(`sestava komponenta "#${ids[0]}" barva #2563eb`));
      await check('průhlednost', () => run('zobraz průhledný'));
      await check('řez', async () => { await run('zobraz hrany'); await run('řez X'); }); // druhá změna přijde do rozkresleného obrazu
      await check('vybraný a skrytý díl', async () => {
        await run('řez vyp');
        if (ids.length > 1) await run(`sestava komponenta "#${ids[1]}" skrýt`);
        const c = await p.locator('main canvas').first().boundingBox();
        await settle(p);
        await grab(p, 'bez');
        // výběr myší jen tam, kde nějaký díl je (mezi díly jsou mezery, po otočení pokaždé jinde), od středu okna
        const spots = await p.evaluate(() => {
          const { width: w, height: h, data } = window.__obraz.bez;
          const full = (x, y) => [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]].every(([i, j]) => data[((y + j) * w + x + i) * 4 + 3] === 255);
          const all = [];
          for (let y = Math.round(h * 0.2); y < h * 0.8; y += 6) for (let x = Math.round(w * 0.1); x < w * 0.9; x += 6) if (full(x, y)) all.push([x / w, y / h, Math.hypot(x - w / 2, y - h / 2)]);
          all.sort((a, z) => a[2] - z[2]);
          return Array.from({ length: 11 }, (_, i) => all[Math.floor((i * all.length) / 11)]).filter(Boolean);
        });
        for (const [fx, fy] of spots) {
          await p.mouse.click(c.x + c.width * fx, c.y + c.height * fy);
          await p.mouse.move(5, 5);
          await settle(p);
          await grab(p, 'vyber');
          if ((await diff(p, 'bez', 'vyber')).n) return;
        }
        ok(false, `${name}: díl se nepodařilo vybrat (míst s dílem ${spots.length})`);
      });
      await check('po změně velikosti okna', async () => { size = { ...size, width: 1010, height: 690 }; await resize(size); await redraw(); });
      const w = await p.evaluate(`(${main})().width`);
      await check('po změně hustoty bodů', async () => { size = { ...size, dpr: dpr === 2 ? 1 : 2 }; await resize(size); await redraw(); });
      const w2 = await p.evaluate(`(${main})().width`);
      ok(Math.abs(w2 / w - size.dpr / dpr) < 0.01, `${name}: plátno má po změně hustoty bodů plné rozlišení (${w} → ${w2})`);
      ok(!errs.length, `${name}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
      await p.context().close();
    }
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
