// Vlna 28 (BD28-11, 12, 13) – výroba z tolerancí, změny od předání a barvy tolerancí v sestavě: jen klikáním, PC i mobil.
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-vyroba.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-vyroba').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PART = ['nový díl "Víko"', 'kvádr 80 50 20', 'díra 10 skrz v 15 15 20', 'díra 9 skrz v 60 30 20', 'barva #1f6fd1', 'tolerance plocha "Díra 1" H7', 'tolerance plocha horní Ra 0,4', 'tolerance obecná ISO 2768-mK Ra 3,2', 'barvy odmítnout vše'].join('\n');

async function openCad(b, opts, url) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(url || BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  if (!url) {
    const cont = p.getByText(/Pokračovat v práci/).first();
    if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  }
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.keyboard.press('Escape').catch(() => {});
  return { ctx, p };
}
const run = (p, text) => p.evaluate(async (t) => { const r = await window.mcad.run(t); return typeof r === 'string' ? r : JSON.stringify(r); }, text);
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(500); };
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
const files = async (p, n, act) => {
  const got = [];
  const on = (d) => got.push(d);
  p.on('download', on);
  await act();
  for (let i = 0; i < 120 && got.length < n; i++) await p.waitForTimeout(500);
  p.off('download', on);
  return got;
};

/** kolik bodů obrazovky má barvu výsledku; proužky v okně měření jsou o řád menší než plocha dílu */
const paint = async (p) => {
  const png = (await p.screenshot()).toString('base64');
  return p.evaluate(async (d) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const a = x.getImageData(0, 0, c.width, c.height).data; let green = 0, red = 0, orange = 0, blue = 0;
    for (let i = 0; i < a.length; i += 4) {
      const [R, G, B] = [a[i], a[i + 1], a[i + 2]];
      if (G > 60 && G > R * 1.12 && G > B * 1.12) green++;
      if (R > 150 && R > G * 1.25 && R < G * 2.2 && G > B * 1.4) orange++;
      if (B > 110 && B > R * 1.9 && B > G * 1.2) blue++;
      if (R > 90 && R > G * 2.6 && R > B * 2.6) red++;
    }
    return { green, red, orange, blue };
  }, png);
};

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
      if (process.env.ONLY && process.env.ONLY !== name) continue;
      const tap = !!opts.isMobile;
      const { ctx, p } = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl s tolerancemi vznikl`);
      await p.waitForTimeout(1500);
      await tab(p, 'Nástroje');
      await ribbon(p, 'mbd', tap);
      await p.locator('[data-mbd-tech]').waitFor();
      ok((await p.locator('[data-mbd-changes]').count()) === 0, `${name} 01: před předáním okno o změnách mlčí`);
      await hit(p, '[data-mbd-tech] > summary', tap);
      const rows = p.locator('[data-mbd-tech-row]');
      const first = await rows.first().innerText();
      ok((await rows.first().getAttribute('data-level')) === '4' && /brousit/.test(first) && /Levnější by bylo Ra 0,8/.test(first), `${name} 01: nejdražší plocha je první (${first.replace(/\s+/g, ' ')})`);
      const before = await paint(p);
      await hit(p, '[data-mbd-tech-show]', tap);
      await p.waitForTimeout(1500);
      const cost = await paint(p);
      ok(cost.red > before.red + 8000 && cost.blue < before.blue / 2, `${name} 02: náročnost barvou, barva dílu ustoupila (červená ${before.red} → ${cost.red}, modrá ${before.blue} → ${cost.blue})`);
      await p.screenshot({ path: `${S}${name}-01-vyroba.png` });
      await hit(p, '[data-mbd-tech-show]', tap);
      await p.waitForTimeout(1200);
      ok((await paint(p)).blue > before.blue * 0.8, `${name} 02: vypnutím se vrátí barva dílu`);
      // předání dílně a potom změna
      const step = await files(p, 1, () => p.getByRole('button', { name: /Soubor pro dílnu/ }).click());
      ok(step.length === 1, `${name} 03: soubor pro dílnu vznikl`);
      ok(!/^✗/m.test(await run(p, 'tolerance plocha horní Ra 1,6\ntolerance plocha "Díra 2" H7')), `${name} 03: údaje změněny`);
      const ch = p.locator('[data-mbd-changes]');
      await ch.waitFor();
      ok(/Ra 0,4 → Ra 1,6/.test(await ch.innerText()) && /nově Ø9 H7/.test(await ch.innerText()), `${name} 03: seznam změn (${(await ch.innerText()).replace(/\s+/g, ' ')})`);
      await hit(p, '[data-mbd-changes-show]', tap);
      await p.waitForTimeout(1500);
      const rev = await paint(p);
      ok(rev.orange > 8000, `${name} 03: změněná plocha je oranžová (${rev.orange})`);
      await p.screenshot({ path: `${S}${name}-02-zmeny.png` });
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: okno se vejde na šířku`);
      // sestava: barvy dílů a barvy tolerancí
      ok(!/^✗/m.test(await run(p, 'nová sestava "Sestava"\nvložit "Víko" v 0 0 0 ukotvit\nvložit "Víko" v 0 0 60')), `${name} 04: sestava vznikla`);
      await p.waitForTimeout(2500);
      const parts = await paint(p);
      await tab(p, 'Nástroje');
      await ribbon(p, 'mbd', tap);
      await p.waitForTimeout(3000);
      const tol = await paint(p);
      await p.screenshot({ path: `${S}${name}-03-sestava.png` });
      ok(parts.blue > 4000 && tol.blue < parts.blue / 4, `${name} 04: barvy dílů se přepnuly na barvy tolerancí (modrá ${parts.blue} → ${tol.blue})`);
      await ribbon(p, 'mbd', tap);
      await p.waitForTimeout(2000);
      ok((await paint(p)).blue > parts.blue * 0.8, `${name} 04: a zase zpět`);
      ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `CHYB: ${fails}` : 'VŠE V POŘÁDKU');
})();
