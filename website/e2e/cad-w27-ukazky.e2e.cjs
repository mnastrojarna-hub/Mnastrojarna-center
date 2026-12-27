// Vlna 27 (UK27): ukázkové modely klikáním z úvodní obrazovky – PC i telefon.
//   KLIK      každá ukázka se stáhne až po kliknutí (předtím žádný soubor .mnu), otevře se bez chyb a varování
//   OBRAZ     čas od kliknutí do prvního obrazu modelu; u sestav kreslí předem spočítané sítě, ne jádro
//   OBSAH     nástroj: víc než 200 dílů, vazby, pohyb zdvihu; převodovka: víc než 50 dílů; díly: platné těleso
//   VYKRES    první otevření výkresu sestavy z hotových pohledů do 5 s; po změně modelu ho počítá jádro a ukáže procenta
//   STARE     příkaz `ukázka příruba` dál funguje
//   CHYBA     nedostupný soubor = srozumitelná hláška, úvodní model zůstane
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w27-ukazky.e2e.cjs <složka>   (ONLY=pc|telefon|chyba)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w27-ukazky').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w27-ukazky: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const R = '[data-start-screen]';
const launch = () => chromium.launch({ args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(b, opts) {
  const ctx = await b.newContext(opts);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.errs = []; p.mnu = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  p.on('request', (r) => { if (r.url().endsWith('.mnu')) p.mnu.push(r.url().split('/').pop()); });
  await p.goto(BASE + '/cad', { waitUntil: 'load', timeout: 300000 });
  await p.locator(R).waitFor({ timeout: 120000 });
  return p;
}
const UK = [
  { id: 'tool', file: 'postupovy-nastroj', dilu: 200, vazeb: 10, motoru: 5 },
  { id: 'gearbox', file: 'prevodovka', dilu: 50, vazeb: 5, motoru: 1 },
  { id: 'weldment', file: 'svarenec' },
  { id: 'cover', file: 'plechovy-kryt' },
  { id: 'gearshaft', file: 'hridel-prevodovky' },
  { id: 'funnel' },
  { id: 'bolt' },
];
(async () => {
  for (const [name, o] of [['pc', { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 }], ['telefon', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
    if (ONLY && !ONLY.test(name)) continue;
    for (const u of UK) {
      if (process.env.UK && process.env.UK !== u.id) continue;
      const b = await launch();
      const p = await open(b, o);
      await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      ok(!p.mnu.length, `${name} ${u.id}: před kliknutím se nestahuje žádná ukázka`);
      const card = p.locator(`[data-start-example="${u.id}"]`);
      await card.scrollIntoViewIfNeeded();
      if (o.hasTouch) await card.tap(); else await card.click();
      const t0 = Date.now();
      const hotovo = await p.waitForFunction(() => { const d = window.mncad.getDocument(); return d.components?.length || d.features?.length; }, null, { timeout: 120000 }).then(() => true, () => false);
      const tDoc = (Date.now() - t0) / 1000;
      // první obraz: pozadí je svislý přechod – řádek snímku, ve kterém se jas mění, patří modelu
      const obraz = await p.waitForFunction(() => {
        // velkou sestavu kreslí bez grafické karty procesor do vlastního plátna – pak je vidět to
        const cpu = document.querySelector('canvas[data-cpu-view]');
        const c = cpu && cpu.style.display !== 'none' ? cpu : [...document.querySelectorAll('canvas:not([data-cpu-view])')].sort((x, y) => y.width * y.height - x.width * x.height)[0];
        if (!c) return false;
        const q = document.createElement('canvas'); q.width = 64; q.height = 48;
        const g = q.getContext('2d'); g.drawImage(c, 0, 0, 64, 48);
        const d = g.getImageData(0, 0, 64, 48).data;
        for (let y = 8; y < 44; y++) { let lo = 255, hi = 0; for (let x = 28; x < 54; x++) { const v = d[(y * 64 + x) * 4 + 1]; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (hi - lo > 14) return true; }
        return false;
      }, null, { timeout: 60000, polling: 200 }).then(() => true, () => false);
      const tObr = (Date.now() - t0) / 1000;
      const klid = await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 400000 }).then(() => true, () => false);
      const tHot = (Date.now() - t0) / 1000;
      const st = await p.evaluate(async () => { const d = window.mncad.getDocument(); return { kind: d.kind, vazeb: d.mates?.length ?? 0, motoru: d.motion?.motors?.length ?? 0, stav: String(await window.mncad.run('stav')) }; });
      ok(hotovo && klid, `${name} ${u.id}: dokument ${tDoc.toFixed(1)} s, první obraz ${tObr.toFixed(1)} s, hotovo ${tHot.toFixed(1)} s`);
      ok(obraz, `${name} ${u.id}: model je vidět`);
      ok(!/[✗⚠]/.test(st.stav.replace(/0 ✗/g, '')), `${name} ${u.id}: bez chyb a varování (${(st.stav.split('\n').find((l) => /[✗⚠]/.test(l.replace(/0 ✗/g, ''))) || '').slice(0, 160)})`);
      ok(p.mnu.join() === (u.file ? `${u.file}.mnu` : ''), `${name} ${u.id}: stáhl se jen její soubor (${p.mnu.join() || 'žádný'})`);
      if (u.dilu) {
        const n = Number(/kusů (\d+)/.exec(String(await p.evaluate(() => window.mncad.run('kusovník'))))?.[1] ?? 0);
        ok(n > u.dilu && st.vazeb >= u.vazeb && st.motoru === u.motoru, `${name} ${u.id}: ${n} kusů, ${st.vazeb} vazeb, ${st.motoru} motorů`);
      }
      await p.screenshot({ path: `${S}${name}-${u.id}.png` });
      ok(!p.errs.length, `${name} ${u.id}: bez chyb stránky (${p.errs[0] || ''})`);
      if (u.dilu) {
        // rozmístění pozic a kót listu běží mimo jádro, stavba přesných těles na něj nečeká
        const tab = p.locator('button:has-text("1 list")').first();
        const t1 = Date.now();
        if (o.hasTouch) await tab.tap(); else await tab.click();
        const list = await p.waitForFunction(() => document.querySelector('[data-sheet]')?.getAttribute('data-sheet-format'), null, { timeout: 60000, polling: 100 }).then((h) => h.jsonValue(), () => '');
        const tL = (Date.now() - t1) / 1000;
        ok(list && tL < 5 * (Number(process.env.E2E_SLOW) || 1), `${name} ${u.id}: výkres ${list || 'nic'} za ${tL.toFixed(1)} s`);
        await p.screenshot({ path: `${S}${name}-${u.id}-vykres.png` });
        await p.locator('[data-drawing-workspace] button', { hasText: /^Zavřít$/ }).first()[o.hasTouch ? 'tap' : 'click']();
        // změna modelu: hotové pohledy už neplatí
        const posledni = await p.evaluate(() => { const c = window.mncad.getDocument().components; return c[c.length - 1].name; });
        const zm = String(await p.evaluate((n) => window.mncad.run(`sestava komponenta "${n}" skrýt`), posledni));
        ok(!/✗/.test(zm.split('\n')[0]), `${name} ${u.id}: díl „${posledni}“ skrytý`);
        await p.locator('button:has-text("1 list")').first()[o.hasTouch ? 'tap' : 'click']();
        const pct = await p.waitForFunction(() => { const e = document.querySelector('[data-compute-pct]'); return e && /\d+\s%/.test(e.textContent) ? e.textContent : ''; }, null, { timeout: 60000, polling: 50 }).then((h) => h.jsonValue(), () => '');
        ok(/\d+\s%/.test(pct), `${name} ${u.id}: po změně modelu se výkres počítá a ukazuje procenta (${pct.slice(0, 90)})`);
        await p.screenshot({ path: `${S}${name}-${u.id}-vykres-prepocet.png` });
      }
      if (u.id === 'bolt') {
        const log = String(await p.evaluate(() => window.mncad.run('ukázka příruba')));
        ok(/✓ ukázka „Příruba DN50“/.test(log), `${name}: starší název „ukázka příruba“ funguje`);
      }
      await b.close();
    }
  }
  if (!ONLY || ONLY.test('chyba')) {
    const b = await launch();
    const p = await open(b, { viewport: { width: 1366, height: 768 } });
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    await p.route('**/cad/ukazky/*.mnu', (r) => r.fulfill({ status: 404, body: 'nenalezeno' }));
    await p.locator('[data-start-example="gearbox"]').click();
    ok(await p.getByText(/Ukázku se nepodařilo stáhnout/).first().waitFor({ timeout: 20000 }).then(() => true, () => false), 'nedostupný soubor: srozumitelná hláška');
    ok(!p.errs.length, `nedostupný soubor: bez chyb stránky (${p.errs[0] || ''})`);
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
