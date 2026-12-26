// Vlna 24, kolo 11, stopa xe – myší v prohlížeči (WebGL swiftshader):
//  RES10-XD-SPOJITE  průvodce soukolí (pás Tvorba → Soukolí, šnek m 2 q 8 z₁ 4 z₂ 28 s uložením) → panel Pohybová studie:
//                    + Nový motor na Závěs šneku, 0 → 90°, 12 kroků, Kolize zapnout, výchozí spojitá kontrola:
//                    a) nastavení vůle: „Zjemnění automaticky“ je výchozí (zaškrtnuté, bez polí pevné meze); odškrtnutí ukáže pole
//                       a uloží pevnou mez hloubka 6, zpětné zaškrtnutí ji smaže (studie zase automaticky);
//                    b) Spočítat → doběhne: štítek „Kontrola kolizí: kontrolováno spojitě i mezi polohami“ (data-motion-sweep=
//                       continuous), žádná rada „Mez zjemnění dosažena“ (data-refine-hit), konzole `pohyb stav` – clash.mode=
//                       continuous, real=0, bez ⚠ clash.uncertain (dřív „spojitě jen částečně … ⚠“);
//                    c) skutečná kolize jen mezi kroky (klika projde kolíkem mezi polohami 30°): Spočítat v panelu → tlačítko
//                       kolize mezi kroky 11–12 (data-clearance-between), štítek spojitě, diskrétně by ji nenašlo.
// Spuštění: E2E_BASE=http://localhost:3798 node e2e/cad-w24r11-xe.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r11-xe').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3798').replace(/\/$/, '');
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
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), t).then((x) => JSON.parse(String(x)));
  const status = () => p.evaluate(() => window.mncad.status());
  const motionDoc = () => p.evaluate(() => window.mncad.getDocument().motion);
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 600000 }).catch(() => {}); await p.waitForTimeout(300); };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const openMotion = async () => {
    await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
    if (await p.locator('[data-motion-panel]').isVisible().catch(() => false)) return;
    const motionBtn = ribbonBtn('motion');
    if (await motionBtn.isVisible().catch(() => false)) await motionBtn.click();
    else await p.locator('button', { hasText: 'Pohybová studie' }).first().click();
    await p.locator('[data-motion-panel]').waitFor({ timeout: 15000 });
  };
  /** Spočítat v panelu a počkat na výsledek (tlačítko bez průběhu a výsledek v panelu) */
  const runStudy = async (mp, limitMs) => {
    const t0 = Date.now();
    await mp.locator('[data-motion-run]').click();
    await p.waitForFunction(() => /Počítám krok/.test((document.querySelector('[data-motion-run]') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(() => !/Počítám krok/.test((document.querySelector('[data-motion-run]') || {}).innerText || '') && !!document.querySelector('[data-motion-result]'), null, { timeout: limitMs }).catch(() => {});
    await idle();
    return (Date.now() - t0) / 1000;
  };

  // ═══ průvodce soukolí myší: šnek m2 q8 z4/z28 s uložením ═══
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
  ok(/Vazby: 5 \(5 ok\)/.test(st) && st.includes(ASM), `průvodce – sestava „${ASM}“ s uložením (5 vazeb ok): ${(st.match(/Vazby:[^\n·]*/) || [''])[0]}`);

  // ═══ panel Pohybová studie: motor, 12 kroků, kolize ═══
  await openMotion();
  const mp = p.locator('[data-motion-panel]');
  await mp.locator('[data-motor-new]').click();
  const opts = await mp.locator('[data-motor-mate] option').allInnerTexts();
  const hingeOpt = opts.find((o) => /Závěs/.test(o) && o.includes(WORM) && /Ložisko/.test(o));
  ok(!!hingeOpt, 'rotační motor nabízí Závěs šneku v ložisku');
  if (hingeOpt) await mp.locator('[data-motor-mate]').selectOption({ label: hingeOpt });
  const to = mp.locator('[data-motor-field="to"] input').first();
  await to.fill('90'); await to.press('Tab');
  await p.waitForTimeout(300);
  await mp.locator('[data-motor-add]').click();
  await mp.locator('[data-motor]').first().waitFor({ timeout: 8000 });
  const steps = mp.locator('input[aria-label="Počet kroků"]');
  await steps.fill('12'); await steps.press('Enter');
  await p.waitForTimeout(300);
  const coll = mp.locator('[data-motion-collisions]');
  if (!(await coll.isChecked())) await coll.check();
  await p.waitForTimeout(300);

  // a) Zjemnění automaticky – výchozí; odškrtnout → pevná mez 6, zaškrtnout → zpět automaticky
  const autoBox = mp.locator('[data-refine-auto]').first();
  await autoBox.waitFor({ timeout: 10000 });
  const lim = mp.locator('[data-refine-limits]').first();
  const fields0 = await lim.getByLabel(/Hloubka zjemnění/).count();
  ok((await autoBox.isChecked()) && fields0 === 0, `a) výchozí „Zjemnění automaticky“ zaškrtnuté, pole pevné meze skrytá (${fields0})`);
  await autoBox.uncheck();
  await p.waitForTimeout(500);
  const d1 = await motionDoc();
  const depthVal = await lim.getByLabel(/Hloubka zjemnění/).first().inputValue().catch(() => '');
  ok(!!d1 && d1.clearance && d1.clearance.depth === 6 && depthVal === '6', `a) odškrtnuto → pevná mez hloubka 6 uložena a pole ukázána (${JSON.stringify(d1 && d1.clearance)}, pole ${depthVal})`);
  await p.screenshot({ path: S + 'xe-1-pevna-mez.png' });
  await autoBox.check();
  await p.waitForTimeout(500);
  const d2 = await motionDoc();
  ok(!!d2 && !(d2.clearance && (d2.clearance.depth !== undefined || d2.clearance.budget !== undefined)) && (await lim.getByLabel(/Hloubka zjemnění/).count()) === 0, `a) zaškrtnuto → pevná mez smazána, studie automaticky (${JSON.stringify(d2 && d2.clearance)})`);
  const cont = mp.locator('[data-motion-continuous]');
  ok((await cont.count()) > 0 && (await cont.isChecked()) && d2 && d2.motors.length === 1 && d2.steps === 12 && d2.collisions === true, 'studie z panelu – 1 motor 0 → 90°, 12 kroků, kolize, výchozí spojitá kontrola');

  // b) výchozí spojitá kontrola – jednoznačně, bez ⚠
  const fullS = await runStudy(mp, 900000);
  const sum = await mp.locator('[data-motion-summary]').innerText().catch(() => '');
  const sweep = mp.locator('[data-motion-sweep]').first();
  const mode = await sweep.getAttribute('data-motion-sweep').catch(() => null);
  const label = await sweep.innerText().catch(() => '');
  const hit = await mp.locator('[data-refine-hit]').count();
  ok(/Kolize: žádný průnik v 13 polohách/.test(sum) && mode === 'continuous' && /kontrolováno spojitě i mezi polohami/.test(label) && hit === 0, `b) spojitě za ${fullS.toFixed(1)} s – štítek ${mode}: „${label.replace(/\s+/g, ' ').slice(0, 170)}“, rada meze ${hit}`);
  ok(!/spojitě jen částečně|⚠/.test(label), 'b) štítek kontroly bez „spojitě jen částečně“ a bez ⚠');
  ok(fullS < 180, `b) výchozí spojitá kontrola 12 kroků v prohlížeči za ${fullS.toFixed(1)} s`);
  const ps = await run('pohyb stav');
  const mo = ps.entries.find((e) => /motion steps=12 /.test(e.text || ''));
  ok(ps.counts.errors === 0 && !!mo && /clash\.steps=0\/13 .*real=0/.test(mo.text) && /clash\.mode=continuous/.test(mo.text) && !/clash\.between=|clash\.unproven=/.test(mo.text) && !ps.entries.some((e) => e.code === 'clash.uncertain' || e.code === 'clash.real'), `b) konzole „pohyb stav“ – continuous, real=0, bez ⚠ clash.uncertain (${mo ? mo.text.slice(0, 240) : JSON.stringify(ps.entries.map((e) => [e.level, e.code, (e.text || '').slice(0, 90)]))})`);
  await p.screenshot({ path: S + 'xe-2-spojite.png' });

  // c) skutečná kolize jen mezi kroky – klika projde kolíkem mezi polohami (neutrální díly, text) → Spočítat v panelu
  await run([
    'nový díl Základ', 'kvádr 100 100 10', 'díra 10 skrz v 50 50',
    'nový díl Klika', 'kvádr 40 10 5', 'díra 10 skrz v 5 5',
    'nový díl Kolík', 'válec 6 20',
    'nová sestava Rot', 'vložit "Základ" ukotvit', 'vložit "Klika" v 45 45 11', 'vložit "Kolík" v 86,565 59,798 10,5 ukotvit',
    'sestava vazba souosost "Klika" válcová "Základ" Ø10', 'sestava vazba vzdálenost "Klika" spodní "Základ" horní hodnota 1',
    'pohyb motor rotační "Klika" 0..360 kroky 12 kolize',
  ].join('\n'));
  await idle();
  await openMotion();
  const mp2 = p.locator('[data-motion-panel]');
  const autoOn = await mp2.locator('[data-refine-auto]').first().isChecked().catch(() => false);
  const crankS = await runStudy(mp2, 300000);
  const between = mp2.locator('[data-clearance-between]');
  const segs = await between.evaluateAll((els) => els.map((e) => e.getAttribute('data-clearance-between'))).catch(() => []);
  const mode2 = await mp2.locator('[data-motion-sweep]').first().getAttribute('data-motion-sweep').catch(() => null);
  const ps2 = await run('pohyb stav');
  const mo2 = ps2.entries.find((e) => /motion steps=12 /.test(e.text || ''));
  const real2 = ps2.entries.find((e) => e.code === 'clash.real');
  ok(autoOn && segs.includes('11-12') && mode2 === 'continuous', `c) klika × kolík za ${crankS.toFixed(1)} s – kolize mezi kroky ${segs.join(', ')} v panelu, štítek ${mode2}, automaticky ${autoOn}`);
  ok(!!mo2 && /clash\.steps=0\/13 .*real=1 /.test(mo2.text) && /clash\.between=1\b/.test(mo2.text) && !!real2 && /mezi kroky 11 a 12/.test(real2.text) && /v krocích samotných není/.test(real2.text), `c) konzole: ${mo2 ? mo2.text.slice(0, 200) : '-'} | ${real2 ? real2.text.slice(0, 160) : '-'}`);
  if (segs.length) {
    await between.first().click();
    await p.waitForTimeout(800);
  }
  await p.screenshot({ path: S + 'xe-3-kolize-mezi-kroky.png' });

  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
