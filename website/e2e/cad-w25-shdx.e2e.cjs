// Vlna 25, kolo 17, stopa shdx – myší v prohlížeči (WebGL swiftshader):
//  S17-14  karta Sestava → „Vložit díl / model“: s jiným otevřeným dílem nabídne rozbalovací nabídku „Otevřené díly“
//          (Otevřený díl: Deska E2E · Ze souboru…); klik na otevřený díl ho vloží jako komponentu (bez souboru, bez
//          nové záložky), druhý klik vloží druhý kus; bez jiného otevřeného dílu zůstává tlačítko přímým výběrem souboru.
//  S17-13  konzole aplikace: `pohyb graf poloha` v kinematické studii vypíše hodnoty (dřív ✗ „jen dynamická studie“).
//  S17-09/10  konzole aplikace: plech bez edges ✓ + `akce sheet.dxf` vrátí soubor rozvinu (cesta okna beze změny).
// Spuštění: E2E_BASE=http://localhost:4064 node e2e/cad-w25-shdx.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-shdx').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4064').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then((x) => String(x));
  const doc = () => p.evaluate(() => window.mncad.getDocument());
  const tabs = () => p.evaluate(() => window.mncad.tabs());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 600000 }).catch(() => {}); await p.waitForTimeout(400); };
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(400); };
  const insBtn = () => p.locator('[data-ribbon] [data-tip-id="ins"] button').first();

  // ═══ S17-14: bez jiného otevřeného dílu = přímý výběr souboru (filechooser) ═══
  await run('nová sestava "Prázdná E2E"');
  await idle();
  await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
  const onlyAsm = !(await p.evaluate(() => (window.mncad.tabs() || []).some((t) => t.kind === 'part' && !t.active)));
  if (onlyAsm) {
    const fc = p.waitForEvent('filechooser', { timeout: 8000 }).then(() => true).catch(() => false);
    await insBtn().click();
    ok(await fc, 'S17-14: bez jiného otevřeného dílu otevře „Vložit díl / model“ rovnou výběr souboru');
    await p.keyboard.press('Escape');
  } else ok(true, 'S17-14: (v relaci už je otevřený díl – přímý výběr souboru se nezkouší)');

  // ═══ S17-14: otevřený díl v jiné záložce → nabídka → vložit ═══
  const r1 = await run('nový díl "Deska E2E"\nkvádr 60 40 10');
  await idle();
  ok(!/^✗/m.test(r1), `díl Deska E2E postaven: ${r1.split('\n').find((l) => /Kvádr/.test(l)) || r1.slice(0, 120)}`);
  await run('nová sestava "Sestava E2E"');
  await idle();
  const n0 = (await tabs()).length;
  ok((await doc()).kind === 'assembly' && ((await doc()).components || []).length === 0, 'aktivní záložka = prázdná sestava');
  await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
  await insBtn().click();
  await p.waitForTimeout(500);
  const entry = p.getByRole('button', { name: /Otevřený díl: Deska E2E/ }).first();
  const fileEntry = p.getByRole('button', { name: /Ze souboru…/ }).first();
  ok(await entry.isVisible().catch(() => false), 'S17-14: nabídka „Vložit díl / model“ ukazuje „Otevřený díl: Deska E2E“');
  ok(await fileEntry.isVisible().catch(() => false), 'S17-14: nabídka nechává i „Ze souboru… (.mncad, STEP, IGES, STL)“');
  await p.screenshot({ path: `${S}s17-14-menu.png` });
  await entry.click();
  await idle();
  let d = await doc();
  const comps = d.components || [];
  ok(d.kind === 'assembly' && comps.length === 1 && /Deska E2E/.test(comps[0].name || ''), `S17-14: komponenta vložena z otevřené záložky (${comps.map((c) => c.name).join(', ')})`);
  ok(comps[0] && comps[0].source && comps[0].source.kind === 'part' && (comps[0].source.doc.features || []).length >= 1, 'S17-14: komponenta nese geometrii dílu (zdroj part s prvky), ne prázdný díl');
  ok((await tabs()).length === n0, 'S17-14: vložení nezaložilo novou záložku');
  await insBtn().click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: /Otevřený díl: Deska E2E/ }).first().click();
  await idle();
  d = await doc();
  ok((d.components || []).length === 2, `S17-14: druhý klik vloží druhý kus (${(d.components || []).length})`);
  const st = await run('stav');
  ok(/komp|Komponent|comp=2/.test(st) && !/✗/.test(st.split('\n')[0] || ''), 'stav sestavy po vložení bez chyby');
  await p.screenshot({ path: `${S}s17-14-vlozeno.png` });

  // ═══ S17-13: graf polohy v kinematice z konzole aplikace ═══
  const g = await run('nový díl "Deska G"\nkvádr 100 60 12\ndíra 21 skrz v 25 30\nnový díl "Čep G"\nválec 20 30\nnová sestava "Pohyb G"\nvložit "Deska G" v 0 0 0 ukotvit jako "D1"\nvložit "Čep G" v 25 30 20 jako "K48"\nsestava vazba souosost "K48" Ø20 "D1" Ø21\nsestava vazba vzdálenost "K48" -Z "D1" horní hodnota 20\npohyb motor lineární vazba 2 20..-20 krok 5\npohyb spustit\npohyb graf poloha');
  await idle();
  ok(/Graf „Poloha komponent“ \[mm\] – 9 hodnot/.test(g) && !/graf „poloha“ má jen dynamická studie/.test(g), `S17-13: pohyb graf poloha v kinematice vypíše hodnoty: ${(g.match(/Graf „Poloha[^\n]*/) || ['?'])[0]}`);

  // ═══ S17-09 / S17-10: plech bez edges + akce sheet.dxf v aplikaci (cesta okna) ═══
  const sm = await run('nový díl "U E2E"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=2 r=2\nprvek sheet.flange length=25 angle=90');
  await idle();
  ok(/hrany nezadány – výchozí rovné hrany obrysu horní plochy plechu/.test(sm) && !/^✗/m.test(sm), 'S17-09: plech bez edges ✓ s výchozími hranami horní plochy');
  const act = await p.evaluate(() => window.mncad.action('sheet.dxf')).catch((e) => ({ err: String(e) }));
  ok(act && Array.isArray(act.files) && act.files.some((f) => /\.dxf$/i.test(f.name)), `S17-10: akce sheet.dxf v aplikaci vrátí soubor rozvinu (${act && act.files ? act.files.map((f) => f.name).join(', ') : JSON.stringify(act).slice(0, 120)})`);

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
