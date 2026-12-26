// Vlna 26 (V26-11) – výkres sestavy po podsestavách klikáním (PC 1500×950 i telefon 390×844), syntetické díly.
//  01 panel „Pozice a překryvy“ › „Řádky a pozice“ = podsestavy → 2 řádky a 2 pozice, číslo podsestavy v řádku, „Hmotnost/ks“
//  02 zámek pozice zanikne při změně úrovně, zpět na všechny díly = 3 pozice, volba je v dokumentu
//  03 sestava bez podsestav volbu nenabízí
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w26-podsestavy.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-podsestavy').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const ASM = ['nový díl "Deska"', 'kvádr 80 60 15', 'díra 20 skrz v 40 30', 'materiál 1.0570', 'nový díl "Pouzdro"', 'válec 20 25', 'díra 12 skrz v 0 0', 'materiál 1.2842', 'nový díl "Kolík"', 'válec 12 50', 'materiál 1.7131',
  'nová sestava "Spodek"', 'vložit "Deska" ukotvit', 'vložit "Pouzdro" v 40 30 0', 'výkres A4', 'výkres razítko číslo="SYN-10"',
  'nová sestava "Celek"', 'vložit "Spodek" ukotvit', 'vložit "Kolík" v 40 30 0', 'výkres A3 pohledy přední,horní,iso'].join('\n');

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mncad.run(x), t)); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1000); return l; };
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
/** klepnutí na prvek panelu listu (na telefonu se nejdřív otevře spodní list) */
async function press(p, sel, tap) {
  if (tap && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}

const balloons = (p) => p.locator('[data-balloon-view-select]').count();
const level = (p) => p.evaluate(() => window.mncad.getDocument().drawings?.[0]?.options.bomLevel ?? '');

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]].filter((x) => !process.env.JEN || x[0] === process.env.JEN)) {
    const tap = name === 'telefon';
    try {
      const p = await openCad(b, opts);
      const log = await run(p, ASM);
      ok(!/^✗/m.test(log), `${name}: sestava s podsestavou vznikla`);
      await run(p, 'výkres');
      await settle(p);
      if (tap) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
      const sel = p.locator('[data-bom-level]').first();
      await sel.scrollIntoViewIfNeeded();
      ok((await sel.inputValue()) === 'parts' && (await balloons(p)) === 3, `${name} 01: bez volby všechny díly, pozic ${await balloons(p)}`);
      await press(p, '[data-balloon-lock]', tap);
      await settle(p);
      const locked = await p.locator('[data-balloon-mode="locked"]').count();
      await sel.selectOption('subs');
      await settle(p);
      const t = await texts(p);
      ok((await balloons(p)) === 2 && t.includes('Spodek') && t.includes('SYN-10') && !t.includes('Deska'), `${name} 01: po podsestavách 2 pozice, řádek Spodek s číslem SYN-10, díly podsestavy na listu nejsou`);
      ok(t.includes('Hmotnost/ks'), `${name} 01: sloupec hmotnosti je na 1 kus`);
      ok(locked === 1 && (await p.locator('[data-balloon-mode="locked"]').count()) === 0, `${name} 02: zámek pozice změnou úrovně zanikl`);
      ok((await level(p)) === 'subs', `${name} 02: volba je uložená v listu`);
      const box = await sel.boundingBox();
      ok(!!box && box.x >= 0 && box.x + box.width <= p.viewportSize().width + 1, `${name}: výběr se vejde na šířku obrazovky`);
      await p.screenshot({ path: S + name + '-podsestavy.png' });
      await sel.selectOption('parts');
      await settle(p);
      ok((await balloons(p)) === 3 && (await level(p)) === 'parts', `${name} 02: zpět na všechny díly – 3 pozice`);
      // 03 sestava bez podsestav
      await run(p, 'záložka "Spodek"\nvýkres');
      await settle(p);
      ok((await p.locator('[data-bom-place]').count()) > 0 && (await p.locator('[data-bom-level]').count()) === 0, `${name} 03: sestava bez podsestav volbu nenabízí`);
      ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await p.context().close();
    } catch (e) { const q = b.contexts().at(-1)?.pages().at(-1); await q?.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); ok(false, `${name}: ${String(e).slice(0, 400)}`); }
  }
  await b.close();
  console.log(fails ? `\nCHYBY: ${fails}` : '\nVšechny kontroly prošly');
})();
