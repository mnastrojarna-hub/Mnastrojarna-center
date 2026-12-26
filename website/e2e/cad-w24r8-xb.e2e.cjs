// Vlna 24, kolo 8, stopa xb – myší v prohlížeči (WebGL swiftshader):
//  RES7-XV-PRUZINA       broušená tlačná pružina d 2 De 20 L0 50 n 8: export STEP z menu Soubor → úloha „ok“, ✓ „věrná kopie
//                        modelu“ (dřív ✗ out.reload-invalid – broušené konce: hrany mimo plochy v toleranci); konzole
//                        `kontrola přesně step` dá týž verdikt
//  RES7-XV-PAIR08-POHYB  průvodce soukolí (pás Tvorba → Soukolí, šnek m 2 q 8 z₁ 4 z₂ 28) vloží i uložení (ložisko šneku, čep
//                        kola, Ukotvit ×2, Závěs ×2 → 5 vazeb ok); panel Pohybová studie: + Nový motor na Závěs šneku,
//                        0 → 90°, 4 kroky, Kolize zapnout, spojitě vypnout, Spočítat → žádný průnik v 5 polohách, šnek 90°,
//                        kolo 12,857° (jedna rozteč)
// Spuštění: E2E_BASE=http://localhost:3791 node e2e/cad-w24r8-xb.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r8-xb').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3791').replace(/\/$/, '');
const ASM = 'Šnekové soukolí m2 z4/z28';
const WORM = 'Šnek m2 q8 z4';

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
  // běžný uživatel s dialogem File System Access: náhrada zaznamená zápis (export z menu jde přes „Uložit jako“)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__fs = { picked: [], writes: [] };
    window.showSaveFilePicker = async (o) => {
      const name = (o && o.suggestedName) || 'x';
      window.__fs.picked.push(name);
      return { name, kind: 'file', createWritable: async () => ({ write: async (blob) => void window.__fs.writes.push([name, blob.size]), close: async () => undefined }), remove: async () => undefined };
    };
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), t).then((x) => JSON.parse(String(x)));
  const status = () => p.evaluate(() => window.mncad.status());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 600000 }).catch(() => {}); await p.waitForTimeout(300); };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const menuStep = async () => {
    const before = await p.evaluate(() => [...new Set([...window.mncad.exports().map((x) => x.id), ...[...document.querySelectorAll('[data-export-job]')].map((e) => e.getAttribute('data-export-job'))])]);
    await p.getByRole('button', { name: 'Soubor', exact: true }).click();
    await p.getByRole('button', { name: /STEP AP214/ }).first().click();
    const h = await p.waitForFunction((before) => [...document.querySelectorAll('[data-export-job][data-export-state="done"]')].find((e) => !before.includes(e.getAttribute('data-export-job'))), before, { timeout: 300000 });
    const check = await h.evaluate((e) => e.getAttribute('data-export-check'));
    const rec = await p.evaluate(() => ((window.mncad.getDocument().outputs || []).slice(-1)[0] || {}).job || null);
    return { check, rec };
  };

  // ═══ RES7-XV-PRUZINA: export STEP broušené pružiny z menu ═══
  const js = await run('nový díl "Pružina tlačná"\npružina tlačná d 2 De 20 L0 50 n 8');
  await idle();
  ok(js.counts.errors === 0, `pružina d 2 De 20 L0 50 n 8 postavena bez chyby (chyb ${js.counts.errors})`);
  const g = await menuStep();
  const gText = (g.rec && g.rec.check && g.rec.check.text) || '';
  ok(g.check === 'ok' && g.rec && g.rec.check && g.rec.check.ok === true && /→ věrná kopie modelu/.test(gText) && !/NEPROJDE/.test(gText), `PRUZINA: menu Soubor → STEP – úloha „ok“, ✓ věrná kopie (${gText.slice(-180)})`);
  const fsLog = await p.evaluate(() => window.__fs);
  ok(fsLog.picked.some((n) => /\.step$/.test(n)) && fsLog.writes.length >= 1, `PRUZINA: menu nabídlo „Uložit jako“ a soubor zapsalo ${JSON.stringify(fsLog)}`);
  const jk = await run('kontrola přesně step');
  ok(jk.counts.errors === 0 && !jk.entries.some((e) => e.code === 'out.reload-invalid') && jk.entries.some((e) => e.level === 'ok' && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text)), `PRUZINA: konzole „kontrola přesně step“ – týž verdikt ✓ (${(jk.entries.find((e) => /kontrola STEP/.test(e.text || '')) || {}).text || '-'})`);
  await p.screenshot({ path: S + 'xb-1-pruzina.png' });

  // ═══ RES7-XV-PAIR08-POHYB: průvodce soukolí šnek → uložení → motor myší s kolizemi ═══
  const W = '[data-gear-wizard]';
  const rowIn = (key) => p.locator(`${W} [data-gear-row="${key}"] input`).first();
  await run('nový díl Soukoli');
  await idle();
  await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
  await ribbonBtn('gear.pair').click();
  await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
  await p.locator('[data-gear-pair-kind]').selectOption('worm');
  await p.waitForTimeout(500);
  for (const [k, v] of [['m', '2'], ['q', '8'], ['z1', '4'], ['z2', '28']]) { await rowIn(k).fill(v); await rowIn(k).press('Tab'); await p.waitForTimeout(250); }
  await p.locator('[data-gear-pair-create] button').first().click();
  await p.waitForSelector(W, { state: 'detached', timeout: 300000 }).catch(() => {});
  await idle();
  let st = '';
  const t0 = Date.now();
  while (Date.now() - t0 < 300000) { st = String(await status()); if (/Vazby: 5 \(5 ok\)/.test(st)) break; await p.waitForTimeout(1000); }
  ok(/Vazby: 5 \(5 ok\)/.test(st) && st.includes(ASM), `PAIR08: průvodce – sestava „${ASM}“, ozubení + ložisko šneku + čep kola (Ukotvit ×2, Závěs ×2): ${(st.match(/Vazby:[^\n·]*/) || [''])[0]}`);
  const mates = JSON.stringify(await run('sestava vazby'));
  ok(mates.includes('Ložisko Šnek m2 q8 z4') && mates.includes('Čep Šnekové kolo m2 z28'), 'PAIR08: vazby Závěs na „Ložisko Šnek m2 q8 z4“ a „Čep Šnekové kolo m2 z28“');
  await p.screenshot({ path: S + 'xb-2-soukoli.png' });

  // panel Pohybová studie myší
  await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
  const motionBtn = ribbonBtn('motion');
  if (await motionBtn.isVisible().catch(() => false)) await motionBtn.click();
  else await p.locator('button', { hasText: 'Pohybová studie' }).first().click();
  const mp = p.locator('[data-motion-panel]');
  await mp.waitFor({ timeout: 15000 });
  await mp.locator('[data-motor-new]').click();
  const opts = await mp.locator('[data-motor-mate] option').allInnerTexts();
  const hingeOpt = opts.find((o) => /Závěs/.test(o) && o.includes(WORM) && /Ložisko/.test(o));
  ok(!!hingeOpt, 'PAIR08: rotační motor nabízí Závěs šneku v ložisku: ' + opts.join(' | '));
  if (hingeOpt) await mp.locator('[data-motor-mate]').selectOption({ label: hingeOpt });
  const to = mp.locator('[data-motor-field="to"] input').first();
  await to.fill('90'); await to.press('Tab');
  await p.waitForTimeout(300);
  await mp.locator('[data-motor-add]').click();
  await mp.locator('[data-motor]').first().waitFor({ timeout: 8000 });
  const steps = mp.locator('input[aria-label="Počet kroků"]');
  await steps.fill('4'); await steps.press('Enter');
  await p.waitForTimeout(300);
  const coll = mp.locator('[data-motion-collisions]');
  if (!(await coll.isChecked())) await coll.check();
  await p.waitForTimeout(300);
  const cont = mp.locator('[data-motion-continuous]');
  if ((await cont.count()) && (await cont.isChecked())) await cont.uncheck();
  await p.waitForTimeout(300);
  const d = await p.evaluate(() => window.mncad.getDocument().motion);
  ok(!!d && d.motors.length === 1 && d.motors[0].from === 0 && d.motors[0].to === 90 && d.steps === 4 && d.collisions === true && d.clearance && d.clearance.refine === false, 'PAIR08: studie z panelu – 1 motor 0 → 90°, 4 kroky, kolize v polohách ' + JSON.stringify(d && { motors: d.motors.map((m) => [m.from, m.to]), steps: d.steps, collisions: d.collisions, clearance: d.clearance }));
  await mp.locator('[data-motion-run]').click();
  await mp.locator('[data-motion-result]').waitFor({ timeout: 900000 });
  await idle();
  const sum = await mp.locator('[data-motion-summary]').innerText();
  ok(/Kolize: žádný průnik v 5 polohách/.test(sum) && /„Šnek m2 q8 z4“: Δ 0 mm · natáčí se 90°/.test(sum) && /„Šnekové kolo m2 z28“: Δ 0 mm · natáčí se 12,857°/.test(sum), 'PAIR08: Spočítat – žádný průnik v 5 polohách, šnek 90°, kolo 12,857°\n' + sum.split('\n').filter((l) => /Kolize|Šnek|kolo|Vazby/.test(l)).join(' | '));
  const ps = await run('pohyb stav');
  const mo = ps.entries.find((e) => /motion steps=4 /.test(e.text || ''));
  ok(ps.counts.errors === 0 && !!mo && /clash\.steps=0\/5 .*real=0/.test(mo.text) && !ps.entries.some((e) => e.code === 'clash.real'), `PAIR08: konzole „pohyb stav“ – clash.steps=0/5, real=0 (${mo ? mo.text.slice(0, 200) : JSON.stringify(ps.entries.map((e) => [e.level, e.code, (e.text || '').slice(0, 90)]))})`);
  await p.screenshot({ path: S + 'xb-3-pohyb.png' });

  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
