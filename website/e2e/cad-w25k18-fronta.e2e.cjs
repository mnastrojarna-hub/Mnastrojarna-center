// Vlna 25 kolo 18, stopa fronta – GUI cesta agenta (window.mncad.run v prohlížeči, WebGL swiftshader) na PC i telefonu:
//  F1 2d křivka s opakovaným režimem oblouk/úsečka · F5 pohyb pohled uložit … kamera směr/cíl · F4 výkres z modelu
//  řez osou válce mimo Y=0 · NS18-01 Z01 platné těleso · NS18-04/05 kusovník (normálie 1 řádek, pružina = normálie)
//  NS18-06 ISO 4026 / DIN 912 · NS18-02 bez falešného asm.stale-copy po výkresu dílu se skicou.
// Syntetická geometrie, neutrální názvy; požadavky mimo testovaný server se zahodí (nic nejde ven).
// Spuštění: E2E_BASE=http://localhost:4083 node e2e/cad-w25k18-fronta.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25k18-fronta').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4083').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

const SCRIPTS = {
  pline: ['2d nový', '2d křivka 0,0 40,0 oblouk 50,10 oblouk 40,20 úsečka 0,20 úsečka 0,0'].join('\n'),
  camera: ['nový díl "Kotouc"', 'válec 20 10', 'nová sestava "Sest"', 'vložit "Kotouc"', 'pohyb pohled uložit "P1" kamera směr 1 1 1 cíl 0 0 0'].join('\n'),
  section: ['nový díl "Cep"', 'válec 10 40 v 0 10.5 0', 'výkres z modelu'].join('\n'),
  library: ['nový díl "Prazdny"', 'normálie ISO 4026 M8x10', 'normálie DIN 912 M6x20', 'normálie vodicí sloupek bez límce 20x140'].join('\n'),
  bom: ['nový díl "Deska"', 'kvádr 100 60 20', 'nový díl "Viko"', 'kvádr 100 60 10', 'nová sestava "Sestava"', 'vložit "Deska" v 0 0 0 ukotvit jako "D"', 'vložit "Viko" v 0 0 40 jako "V"',
    'normálie M8x30 v 20 20 50', 'normálie M8x30 v 80 20 50', 'normálie M8x30 v 20 40 50',
    'sestava pružina nová d 2 De 16 L0 25 n 6 mezi "D" horní "V" spodní v 50 30 20 název "Pruzina"', 'kusovník'].join('\n'),
  stale: ['nový díl "Blok"', 'kvádr 100 60 20', 'skica XY: obdélník 30 20 roh 35 20', 'vysunout 20 odebrat', 'nová sestava "SB"', 'vložit "Blok" v 0 0 0 ukotvit jako "B1"',
    'záložka "Blok"', 'výkres A4 měřítko 1:2 pohledy přední,horní', 'záložka "SB"', 'kolize'].join('\n'),
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of [{ tag: 'pc', viewport: { width: 1500, height: 950 } }, { tag: 'tel', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
    const errs = [];
    const run = async (name) => {
      const ctx = await b.newContext({ viewport: dev.viewport, ...(dev.isMobile ? { isMobile: true, hasTouch: true } : {}) });
      await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errs.push(e.message));
      await p.route((u) => !String(u).startsWith(BASE), (r) => r.abort());
      await start(p, `${BASE}/cad?agent=0`);
      const t = String(await p.evaluate((s) => window.mncad.run(s), SCRIPTS[name]));
      fs.writeFileSync(`${S}${dev.tag}-${name}.txt`, t);
      await p.screenshot({ path: `${S}${dev.tag}-${name}.png` });
      await ctx.close();
      return t;
    };
    const T = dev.tag;
    const pl = await run('pline');
    ok(!/neplatný bod|invalid point/i.test(pl) && !/✗/.test(pl), `${T} F1 2d křivka s opakovaným režimem oblouk/úsečka bez ✗`);
    const cam = await run('camera');
    ok(!/parse\.error|chyba zápisu/.test(cam), `${T} F5 pohyb pohled uložit … kamera směr/cíl: bez chyby zápisu`);
    const sec = await run('section');
    ok(/řez XZ odsazení -10,5/.test(sec) && !/section-miss|neprotíná|^✗/m.test(sec), `${T} F4 výkres z modelu: řez osou válce (XZ odsazení -10,5 = rovina Y 10,5), ne Y=0, bez ✗`);
    const lib = await run('library');
    ok(/ISO 4026 – M8×10/.test(lib) && /ISO 4762 – M6×20/.test(lib) && !/knihovna nezná/.test(lib) && !/^✗/m.test(lib), `${T} NS18-06 ISO 4026 = stavěcí, DIN 912 = ISO 4762`);
    ok(!/solid\.invalid|neplatnou geometrii/.test(lib), `${T} NS18-01 Z01 platné těleso`);
    const bom = await run('bom');
    const rows = bom.split('\n').filter((l) => /^\s*\d+ \| .*M8×30 ISO 4762/.test(l));
    ok(rows.length === 1 && /\| 3 \|/.test(rows[0]), `${T} NS18-04 kusovník: šrouby M8×30 jeden řádek, 3 ks (${rows.length} ř.)`);
    ok(/DIN 2095/.test(bom) && !/vyráběné díly bez označení materiálu \(jen třída\): [^\n]*Pruzina/.test(bom), `${T} NS18-05 pružina = normálie DIN 2095`);
    const st = await run('stale');
    ok(!/asm\.stale-copy|starší než díl/.test(st), `${T} NS18-02 bez falešného asm.stale-copy po výkresu dílu se skicou`);
    ok(errs.length === 0, `${T} bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
