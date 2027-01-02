/**
 * Měření velkých sestav očima zákazníka (vlna 28, VE28-13 / VE28-17 / LT28-18): první a druhé otevření souboru `.mcad`, první obraz,
 * otáčení, výběr dílu, otevření podsestavy a paměť – na počítači i na napodobeném mobilu.
 *   node e2e/cad-w28-velke-sestavy.e2e.cjs <složka> ; VELKE_SOUBOR="a.mcad,b.mcad" (bez něj si zkouška sestavu o VELKE_KUSU kusech složí)
 *   KDE=pc,tel   KARTA=1 = okno kreslí jako s grafickou kartou (výchozí); KARTA=0 = jako počítač bez karty
 *   VELKE_MS = mez času procesoru jedné úlohy při otáčení a výběru (200), VELKE_DRUHE = mez druhého otevření [ms] (2000)
 * Mobil = dotyk, 390 × 844, 4 GB a hlavní vlákno 4× pomalejší. Skutečný čas na vytíženém stroji roste, proto se hlídá čas procesoru.
 */
const K = require('./lib/klik.cjs');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { cpuTasks } = require('./w26vykon/cpu-tasks.cjs');
const { ok, S } = K.suite('cad-w28-velke-sestavy', process.argv[2]);
const LIMIT = Number(process.env.VELKE_MS || 200);
const AGAIN = Number(process.env.VELKE_DRUHE || 2000);
const SLOW = Number(process.env.E2E_SLOW) || 1;
const GPU = process.env.KARTA !== '0';
const FILE = 'input[type="file"][accept*=".mcad"]';
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

/** zkušební sestava: podsestavy s deskou, šrouby a čepy */
async function sample(b) {
  const n = Number(process.env.VELKE_KUSU || 7200);
  const p = await K.openCad(b, 'pc');
  const holes = Array.from({ length: 24 }, (_, i) => `díra 6 skrz v ${20 + (i % 8) * 25} ${20 + Math.floor(i / 8) * 30}`);
  const parts = ['nový díl Deska', 'kvádr 220 100 12', ...holes, 'nový díl Čep', 'válec 3 40', 'zkosit 0.5', 'nový díl Hlava', 'válec 5 6', 'zaoblit 1'];
  await K.run(p, parts.join('\n'));
  await K.run(p, ['nová sestava Panel', 'vložit "Deska" v 0 0 0', ...Array.from({ length: 24 }, (_, i) => [`vložit "Čep" v ${20 + (i % 8) * 25} ${20 + Math.floor(i / 8) * 30} -10`, `vložit "Hlava" v ${20 + (i % 8) * 25} ${20 + Math.floor(i / 8) * 30} 30`]).flat()].join('\n'));
  const k = Math.ceil(n / 49);
  await K.run(p, ['nová sestava Velká', ...Array.from({ length: k }, (_, i) => `vložit "Panel" v ${(i % 10) * 240} ${Math.floor((i % 100) / 10) * 120} ${Math.floor(i / 100) * 80}`)].join('\n'));
  const r = await p.evaluate(() => window.mcad.exportFile('mcad'));
  const f = path.join(S, 'velka.mcad');
  fs.writeFileSync(f, Buffer.from(r.base64, 'base64'));
  await p.context().close();
  return f;
}

/** paměť vykreslovacích procesů prohlížeče [MB] */
const rss = () => execSync("ps -eo rss,args | grep -- '--type=renderer' | grep -v grep | awk '{s+=$1} END {print int(s/1024)}'").toString().trim() * 1;

async function measure(b, file, kind) {
  const name = path.basename(file, '.mcad');
  const tag = `${kind} ${name}`;
  const p = await K.openCad(b, kind, kind === 'tel' ? { userAgent: UA } : {});
  if (kind === 'tel') await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const cpu = await cpuTasks(b, p);
  const steps = [];
  const step = async (label, f, rest = 1200, strict = true) => {
    const a = await cpu.mark();
    const t = Date.now();
    const r = await f();
    steps.push({ label, ms: Date.now() - t, r, strict });
    await p.waitForTimeout(rest);
    Object.assign(steps.at(-1), { a, z: await cpu.mark() });
    return r;
  };
  let peak = 0;
  const watch = setInterval(() => { try { peak = Math.max(peak, rss()); } catch { /* prohlížeč právě končí */ } }, 1000);
  /** otevře soubor: čas do prvního obrazu s dílem a do klidného úplného obrazu */
  const open = async () => {
    await p.evaluate(() => {
      const t = { on: true, at: performance.now(), first: 0, full: 0, n: 0, same: 0 };
      window.__open = t;
      window.__mcadRender?.reset();
      const f0 = document.querySelector('[data-cpu-frames]')?.dataset.cpuFrames;
      const tick = () => {
        if (!t.on) return;
        const st = window.__mcadRender?.stats();
        const now = performance.now() - t.at;
        if (t.ready && st && (st.frames > 0 || document.querySelector('[data-cpu-frames]')?.dataset.cpuFrames !== f0) && st.objects > 1 && st.triangles > 0) {
          t.first ||= now;
          if (st.objects !== t.n) [t.n, t.full] = [st.objects, now];
        }
        setTimeout(tick, 30);
      };
      document.querySelector('input[type="file"]')?.addEventListener('change', () => { t.at = performance.now(); }, { once: true, capture: true });
      tick();
    });
    await p.evaluate(() => { window.__open.ready = true; }); // okno je prázdné, první kreslené objekty jsou z otevřeného souboru (kopii dokumentu by sondování počítalo samo sobě)
    await p.locator(FILE).first().setInputFiles(file);
    await p.waitForFunction(() => window.__open.first && !document.querySelector('[data-loading="1"]') && !window.mcad.progress() && performance.now() - window.__open.at - window.__open.full > 1500 && document.querySelector('[data-settled]')?.dataset.settled === '1', null, { timeout: 900000, polling: 100 });
    return p.evaluate(() => { window.__open.on = false; const { first, full, n } = window.__open; return { first: Math.round(first), full: Math.round(full), n }; });
  };
  const o1 = await step('první otevření', open, 1500, false);
  await p.screenshot({ path: path.join(S, `${kind}-${name}.png`) });
  const cv = await p.locator('main canvas').first().boundingBox();
  const [cx, cy] = [cv.x + cv.width / 2, cv.y + cv.height / 2];
  const cdp = kind === 'tel' ? await p.context().newCDPSession(p) : null;
  const orbit = async () => { // na PC otáčí pravé tlačítko (prostřední posouvá)
    await p.evaluate(() => { window.__mcadRender.reset(); const r = (window.__raf = { on: true, t: [], tri: [] }); const f = (t) => { r.t.push(t); r.tri.push(window.__mcadRender.stats().triangles); if (r.on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
    else { await p.mouse.move(cx, cy); await p.mouse.down({ button: 'right' }); }
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 4000; i++) {
      const [x, y] = [cx + Math.sin(i / 14) * cv.width * 0.3, cy + Math.cos(i / 20) * cv.height * 0.12];
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      else await p.mouse.move(x, y);
      await p.waitForTimeout(12);
    }
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await p.mouse.up({ button: 'right' });
    return p.evaluate(() => {
      const r = window.__raf;
      r.on = false;
      const s = window.__mcadRender.stats();
      // trojúhelníky = prostřední snímek otáčení; poslední už bývá klidový, v plných podrobnostech
      const d = r.t.slice(1).map((t, i) => t - r.t[i]).sort((a, b) => a - b);
      return { fps: Math.round((1000 * d.length) / d.reduce((a, b) => a + b, 0)), p95: Math.round(d[Math.floor(d.length * 0.95)]), worst: Math.round(d.at(-1)), frames: s.frames, js: +(s.totalMs / Math.max(1, s.frames)).toFixed(1), calls: s.calls, tri: r.tri.sort((a, b) => a - b)[r.tri.length >> 1] };
    });
  };
  const r1 = await step('otáčení hned po otevření', orbit);
  await p.waitForTimeout(3000);
  const r2 = await step('otáčení v klidu', orbit);
  // klepnutí vedle dílu nic neměří: zkouší se místa kolem středu, dokud něco vybrané opravdu není
  const picked = await step('výběr dílu', async () => {
    for (const [dx, dy] of [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08], [0.16, 0.05], [-0.16, -0.05], [0.24, 0], [-0.24, 0]]) {
      await K.pressAt(p, cx + dx * cv.width, cy + dy * cv.height);
      const n = await p.evaluate(() => window.mcad.selection().length);
      if (n) return n;
    }
    return 0;
  });
  ok(picked > 0, `${tag}: klepnutím se vybral díl`);
  const sub = await p.evaluate(() => window.mcad.getDocument().components.find((c) => c.source.kind === 'asm')?.name);
  await K.pressAt(p, cv.x + 30, cv.y + cv.height * 0.6);
  if (sub) await step('otevření podsestavy', async () => { const r = String(await p.evaluate((n) => window.mcad.run(`sestava otevřít "${n}"`), sub)); await K.idle(p); return /^✗/m.test(r) ? r.slice(0, 200) : sub; }, 1500, false);
  const mem1 = rss();
  // druhé otevření v téže relaci: zákazník sestavu zavřel a otevírá ji znovu
  for (let i = 0; i < 2; i++) await p.evaluate(() => window.mcad.run('zavřít záložku'));
  await p.waitForTimeout(1500);
  const o2 = await step('druhé otevření', open, 1500, false);
  clearInterval(watch);
  const heap = await p.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576));
  const of = await cpu.stop();
  for (const s of steps) Object.assign(s, { t: of(s.a, s.z) });
  const r = { soubor: name, kde: kind, MB: +(fs.statSync(file).size / 1048576).toFixed(1), prvni: o1, druhe: o2, otaceni: r1, otaceniKlid: r2, pametMB: mem1, spickaMB: peak, haldaMB: heap, zaseknuti: Object.fromEntries(steps.map((s) => [s.label, { cpu: s.t?.cpu, skutecne: s.t?.wall, ms: s.ms }])) };
  console.log(JSON.stringify(r));
  const errs = p.errs.slice();
  await p.context().close();
  ok(!errs.length, `${tag}: bez chyb stránky ${errs.join(' | ')}`);
  ok(o2.full <= AGAIN * SLOW, `${tag}: druhé otevření ${o2.full} ms (mez ${AGAIN}); první obraz ${o1.first} ms, celá ${o1.full} ms, podruhé obraz ${o2.first} ms`);
  for (const s of steps) if (s.strict) ok((s.t?.cpu ?? 0) <= LIMIT, `${tag}: ${s.label} – nejdelší zásek ${s.t?.cpu} ms procesoru, ${s.t?.wall} ms skutečně (mez ${LIMIT})`);
  // samo otevření: program se spouští po částech, jedna úloha nesmí okno zastavit na vteřinu (dřív 1,1–1,3 s na mobilu)
  for (const s of steps) if (!s.strict) ok((s.t?.cpu ?? 0) <= 3 * LIMIT, `${tag}: ${s.label} – nejdelší zásek ${s.t?.cpu} ms procesoru (mez ${3 * LIMIT})`);
  ok(r2.calls <= 1500, `${tag}: otáčení ${r2.fps} snímků/s, ${r2.calls} kreslicích volání, program ${r2.js} ms na snímek`);
  return r;
}

(async () => {
  const b = await K.chromium.launch({ args: [...K.GL, '--enable-precise-memory-info', '--js-flags=--max-old-space-size=4096'] });
  if (GPU) {
    // program kreslí stejnou cestou jako u zákazníka s grafickou kartou; samo kreslení trojúhelníků (práce karty) se vynechá, jinak by
    // hlavní vlákno čekalo na procesor, který kartu napodobuje, a měřilo by se to místo programu
    const mk = b.newContext.bind(b);
    b.newContext = async (o) => {
      const c = await mk(o);
      await c.addInitScript((mem) => {
        for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
          const [g, x] = [C.prototype.getParameter, C.prototype.getExtension];
          C.prototype.getParameter = function (q) { return q === 37446 ? 'ANGLE (NVIDIA GeForce RTX 3060)' : q === 37445 ? 'Google Inc. (NVIDIA)' : g.call(this, q); };
          for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (C.prototype[k]) C.prototype[k] = () => {};
          C.prototype.getExtension = function (n) { const e = x.call(this, n); if (e && /multi_draw/.test(n)) for (const k of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) Object.defineProperty(e, k, { value: () => {} }); return e; };
        }
        Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => mem });
      }, o?.hasTouch ? 4 : 8);
      return c;
    };
  }
  const files = process.env.VELKE_SOUBOR ? process.env.VELKE_SOUBOR.split(',') : [await sample(b)];
  const all = [];
  for (const f of files) for (const k of (process.env.KDE || 'pc,tel').split(',')) {
    try { all.push(await measure(b, f, k)); } catch (e) { ok(false, `${k} ${path.basename(f)}: ${String(e).slice(0, 400)}`); }
  }
  fs.writeFileSync(path.join(S, 'velke-sestavy.json'), JSON.stringify(all, null, 1));
  await b.close();
})().catch((e) => { ok(false, String(e).slice(0, 400)); process.exit(1); });
