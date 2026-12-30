#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
// Vlna 28 (VE28-11): kolik se stáhne, než jde CAD ovládat a stojí první kvádr (pevná mez), a že odložené části – textový příkaz,
// výkres, paleta, seznam příkazů – fungují i hned po startu, na pomalé síti a po výpadku. PC i mobil, čeština, angličtina, němčina.
// E2E_BASE=<statický web> node e2e/cad-w28-start.e2e.cjs [out-dir/]
const zlib = require('zlib');
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3300';
const OUT = process.argv[2] || '/tmp/';
/** [MB] po zabalení, do prvního kvádru, bez druhé části jádra. Překročení = velký kus se vrátil do startu – patří za import(). */
const LIMIT = 4.4;
let failed = 0;
const ok = (v, name, more = '') => { console.log(`${v ? 'ok' : 'FAIL'}: ${name}${more ? ` – ${more}` : ''}`); if (!v) failed++; };
const DEV = { pc: { viewport: { width: 1280, height: 800 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const LATE = /\/_next\/static\/chunks\/\d+\.[0-9a-f]{16}\.js$/;

async function open(b, kind, lang = '') {
  const c = await b.newContext({ ...DEV[kind], serviceWorkers: 'block', locale: 'cs-CZ' });
  await c.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await c.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  const p = await c.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.start = () => p.goto(`${BASE}${lang}/cad`, { waitUntil: 'commit' }).then(() => p.waitForFunction(() => !!window.mcad, null, { timeout: 120000 }));
  return p;
}
const box = async (p) => {
  await p.locator('[data-start-action="part"]').first().click();
  const make = p.locator('[data-ribbon] [data-tip-id="box"] button').first();
  await make.click();
  await p.waitForFunction(() => window.mcad.getDocument().features.length === 1 && /cm³|mm³/.test(document.body.innerText), null, { timeout: 60000 });
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const kind of ['pc', 'tel']) {
    const p = await open(b, kind);
    const got = [];
    let counting = true;
    p.on('response', (r) => { if (counting && r.url().startsWith(BASE) && r.ok()) got.push(r); });
    await p.start();
    await box(p);
    counting = false;
    const rows = new Map();
    for (const r of got) {
      const u = new URL(r.url()).pathname;
      if (/-2\.[^/]*wasm|part2/.test(u)) continue;
      const raw = await r.body().catch(() => Buffer.alloc(0));
      rows.set(u, /\.(js|css|html|json|svg)$|\/cad\/?$/.test(u) ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : /\.wasm\.br$/.test(u) ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : raw.length);
    }
    const mb = [...rows.values()].reduce((s, n) => s + n, 0) / 1e6;
    ok(mb < LIMIT, `${kind}: do prvního kvádru nejvýš ${LIMIT} MB`, `${mb.toFixed(2)} MB, ${rows.size} souborů`);
    if (mb >= LIMIT || process.env.VYPIS) for (const [u, n] of [...rows].sort((x, y) => y[1] - x[1]).slice(0, 25)) console.log(`   ${Math.round(n / 1000)} kB ${u}`);
    await p.screenshot({ path: `${OUT}start-${kind}.png` });
    ok(!p.errs.length, `${kind}: bez chyb stránky`, p.errs.join(' | '));
    await p.context().close();
  }
  // odložené části na pomalé síti a s výpadkem: první textový příkaz a výkres hned po startu
  for (const [lang, kind] of [['', 'pc'], ['/en', 'tel'], ['/de', 'pc']]) {
    const p = await open(b, kind, lang);
    const tries = new Map();
    let cut = 0, armed = false;
    await p.route('**/_next/static/chunks/**', async (r) => {
      const u = r.request().url(), n = tries.get(u) ?? 0;
      tries.set(u, n + 1);
      if (armed && LATE.test(u) && !n) { cut++; return r.abort('internetdisconnected'); }
      await new Promise((f) => setTimeout(f, armed ? 400 : 0));
      return r.continue();
    });
    await p.start();
    armed = true;
    const name = `${lang || '/cs'} ${kind}`;
    const list = await p.evaluate(() => window.mcad.commands());
    ok(Array.isArray(list) && list.length > 100 && list.some((c) => /^kvádr/.test(c)), `${name}: seznam příkazů hned po startu`, `${list.length}`);
    const t = String(await p.evaluate(() => window.mcad.run('nový díl "Deska"\nkvádr 80 50 10\ndíra 6 skrz v 20 20\nvýkres auto\nstav')));
    ok(/✓|OK/.test(t) && !/^✗/m.test(t), `${name}: první textový příkaz i výkres`, `${cut} výpadků${/^✗/m.test(t) ? ` ${t.slice(0, 400)}` : ''}`);
    ok(cut > 0, `${name}: části spadly a stáhly se znovu`);
    ok((await p.locator('[data-page-failed], [data-lazy-failed]').count()) === 0 && !p.errs.length, `${name}: stránka drží`, p.errs.join(' | '));
    if (lang) {
      const cz = await p.evaluate(() => document.body.innerText.split('\n').filter((l) => /[ěřůĚŘŮ]/.test(l) && !/Čeština/.test(l)).slice(0, 5));
      ok(!cz.length, `${name}: žádný nepřeložený text`, cz.join(' | '));
    }
    await p.screenshot({ path: `${OUT}start-prikaz${lang.replace('/', '-') || '-cs'}.png` });
    await p.context().close();
  }
  // paleta příkazů otevřená dřív, než je rozbor textu stažený: nabídka „Provést příkaz“ se doplní
  {
    const p = await open(b, 'pc');
    await p.start();
    await p.locator('[data-start-action="part"]').first().click();
    await p.locator('[data-ribbon] [data-tip-id="extrude"] button').first().hover();
    const tip = await p.locator('#cad-microtip [data-tip-what]').first().innerText({ timeout: 20000 }).catch(() => '');
    ok(tip.length > 20, 'český mikronávod se stáhne s prvním najetím', tip.slice(0, 60));
    await p.mouse.move(640, 600);
    await p.keyboard.press('Control+k');
    await p.keyboard.type('kvádr 10 20 30');
    const go = p.getByText('Provést příkaz: kvádr 10 20 30').first();
    ok(await go.waitFor({ timeout: 20000 }).then(() => true, () => false), 'paleta: textový příkaz se nabídne i hned po startu');
    await p.screenshot({ path: `${OUT}start-paleta.png` });
    await p.context().close();
  }
  await b.close();
  console.log(failed ? `SELHALO ${failed}` : 'VŠE OK');
  process.exit(failed ? 1 : 0);
})();
