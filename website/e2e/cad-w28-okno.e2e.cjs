/**
 * Okno se u velké sestavy nikdy nezastaví (vlna 28, VE28-02): 30 000 výskytů – otevření, stav, kontrola kolizí, výběr, skrytí a
 * otáčení. Hlídá čas procesoru nejdelší úlohy hlavního vlákna (skutečný čas se vypisuje; na vytíženém stroji roste i bez viny
 * programu), že při přestavbě scény obraz neproblikne do prázdna a že Zrušit zastaví běh hned a sestava zůstane celá.
 *   OKNO_MS = mez času procesoru (výchozí 200), OKNO_KUSU = počet výskytů, OKNO_SOUBOR = vlastní STEP
 */
const K = require('./lib/klik.cjs');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');
const { cpuTasks } = require('./w26vykon/cpu-tasks.cjs');
const { ok, S } = K.suite('cad-w28-okno', process.argv[2]);
const LIMIT = Number(process.env.OKNO_MS || 200);
const N = Number(process.env.OKNO_KUSU || 30000);

(async () => {
  let file = process.env.OKNO_SOUBOR;
  if (!file) {
    file = path.join(process.env.E2E_BIG_DIR || os.tmpdir(), `mn-perf-b${N}.step`);
    if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--bolts', String(N), '--out', file], { stdio: 'inherit', timeout: 600000 });
  }
  const b = await K.chromium.launch({ args: [...K.GL, '--js-flags=--max-old-space-size=4096'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.addInitScript(() => {
    window.__seen = null;
    addEventListener('DOMContentLoaded', () => new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes.length ? m.addedNodes : [m.target]) { const t = /Sestava [^\n]* zobrazena za[^\n]*|Soubor [^\n]* se nepodařilo[^\n]*/.exec(n.textContent || ''); if (t && !window.__seen) window.__seen = t[0].slice(0, 160); } }).observe(document.body, { subtree: true, childList: true, characterData: true }));
    /** kolik bodů obrazu kreslí model: nejméně během sledování */
    window.__least = () => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [70, 45];
      const x = c.getContext('2d', { willReadFrequently: true });
      const s = { min: Infinity, first: 0, n: 0, on: true };
      const tick = () => {
        const v = document.querySelector('[data-cpu-view]');
        if (v && v.style.display !== 'none' && v.width) {
          x.clearRect(0, 0, 70, 45);
          x.drawImage(v, 0, 0, 70, 45);
          const d = x.getImageData(0, 0, 70, 45).data;
          let k = 0;
          for (let i = 3; i < d.length; i += 4) if (d[i] > 200) k++;
          s.first ||= k;
          s.min = Math.min(s.min, k);
          s.n++;
        }
        if (s.on) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return (window.__look = s);
    };
  });
  await startCad(p, K.BASE());
  await p.waitForTimeout(1500);
  const cpu = await cpuTasks(b, p);
  const run = (t) => p.evaluate((x) => window.mcad.run(x).then(String), t);
  const steps = [];
  const step = async (name, f, rest = 1500) => {
    const a = await cpu.mark();
    const t = Date.now();
    const r = await f();
    const ms = Date.now() - t;
    await p.waitForTimeout(rest);
    steps.push({ name, ms, a, z: await cpu.mark() });
    return r;
  };
  const clean = (r) => !/^✗/m.test(r);

  const seen = await step('otevření', async () => {
    await p.locator('input[type=file]').first().setInputFiles(file);
    await p.waitForFunction(() => window.__seen, null, { timeout: 600000, polling: 100 });
    return p.evaluate(() => window.__seen);
  }, 5000);
  ok(/zobrazena za/.test(seen) && seen.replace(/\D/g, '').includes(String(N)), `sestava otevřena: ${seen}`);
  const st = await step('stav', () => run('stav'));
  ok(clean(st), 'stav proběhl');
  const kol = await step('kolize', () => run('kolize'));
  ok(clean(kol) && /kolize: /.test(kol), `kontrola kolizí doběhla: ${(kol.match(/kolize: [^\n]*/) || [''])[0].slice(0, 90)}`);

  await p.evaluate(() => void window.__least());
  await step('výběr', () => p.mouse.click(700, 450));
  const first = await p.evaluate(() => window.mcad.getDocument().components[0].name);
  const hid = await step('skrytí podsestavy', () => run(`sestava skrýt "${first}"`), 2500);
  const back = await step('zobrazení', () => run('sestava zobrazit vše'), 2500);
  ok(clean(hid) && clean(back), 'skrytí a zobrazení proběhlo');
  const look = await p.evaluate(() => ((window.__look.on = false), window.__look));
  // jedna ze šedesáti podsestav ubere nejvýš zlomek obrazu; prázdný nebo poloviční snímek by klesl k nule
  ok(!look.n || look.min > look.first * 0.6, `při přestavbě scény obraz neproblikl (nejméně ${look.min} z ${look.first} bodů, ${look.n} snímků)`);
  await step('otáčení myší', async () => {
    await p.mouse.move(700, 450);
    await p.mouse.down({ button: 'middle' });
    for (let i = 0; i < 30; i++) await p.mouse.move(700 + i * 7, 450 + i * 2);
    await p.mouse.up({ button: 'middle' });
  });

  // Zrušit uprostřed: běh skončí hned a sestava zůstane celá, další příkaz funguje
  await run('sestava posun "' + first + '" 0 0 1').catch(() => '');
  const cancel = await step('Zrušit kontrolu kolizí', () => p.evaluate(async () => {
    const c = new AbortController();
    let at = 0;
    setTimeout(() => { at = performance.now(); c.abort(); }, 300);
    const text = String(await window.mcad.run('kolize', { signal: c.signal }));
    return { text, ms: Math.round(performance.now() - at), aborted: at > 0, n: window.mcad.getDocument().components.length };
  }));
  ok(cancel.aborted && /zrušen/i.test(cancel.text) && cancel.ms < 3000, `Zrušit: běh skončil ${cancel.ms} ms po zrušení (${cancel.text.split('\n').find((l) => /zrušen/i.test(l))?.slice(0, 90)})`);
  const after = await run('stav');
  ok(clean(after) && cancel.n > 1, `po zrušení sestava dál funguje (${cancel.n} komponent nejvyšší úrovně)`);

  const of = await cpu.stop();
  // krok bez jediné úlohy nad 20 ms nemá co měřit; že stopa čas procesoru opravdu nese, dokazuje otevření
  ok(of(steps[0].a, steps[0].z)?.clock, 'stopa nese čas procesoru');
  for (const s of steps) {
    const m = of(s.a, s.z);
    ok(m && m.cpu <= LIMIT, `${s.name}: ${s.ms} ms, nejdelší úloha ${m?.cpu} ms procesoru, ${m?.wall} ms skutečně (mez ${LIMIT} ms procesoru)`);
  }
  ok(!errs.length, `bez chyb stránky ${errs.join(' | ')}`);
  await p.screenshot({ path: `${S}sestava.png` });
  await b.close();
})().catch((e) => { ok(false, String(e).slice(0, 400)); process.exit(1); });
