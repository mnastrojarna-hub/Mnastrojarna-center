// Vlna 27 (druhá dávka hlášení): strany ploch slovem a dynamika dílu bez opory klikáním v panelu Pohybová studie – počítač i telefon.
// Spuštění: E2E_BASE=http://localhost:3571 node e2e/cad-w27-hlaseni31.e2e.cjs [složka snímků]
const { chromium } = require('./lib/ribbon.cjs');
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.argv[2];
let tag = '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m + tag); if (!c) process.exitCode = 1; };
const MODEL = ['nový díl "Rám"', 'kvádr 60 60 20', 'díra 20 skrz v 30 30 20', 'nový díl "Hřídel"', 'válec 20 60', 'nová sestava "Zkouška"', 'vložit "Rám" ukotvit', 'vložit "Hřídel" v 30 30 0',
  'sestava vazba souosost "Hřídel" válcová "Rám" válcová'].join('\n');

async function pass(name, ctxOpts) {
  tag = ` [${name}]`;
  const b = await chromium.launch({ args: ['--disable-gpu', '--use-gl=swiftshader'] });
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await p.waitForFunction(() => !!(window.mncad && window.mncad.run), null, { timeout: 240000 });
  const run = async (t) => String(await p.evaluate((x) => window.mncad.run(x), t));
  let log = await run(MODEL);
  ok(!/^✗/m.test(log), 'model hřídel v rámu jen na souososti');
  const mp = p.locator('[data-motion-panel]');
  if (!(await mp.isVisible().catch(() => false))) {
    await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
    await p.locator('button', { hasText: 'Pohybová studie' }).first().click();
    await mp.waitFor({ timeout: 15000 });
  }
  await mp.locator('[data-motion-mode-btn="dyn"]').click();
  const col = mp.locator('[data-motion-collisions]').locator('input').or(mp.locator('input[data-motion-collisions]')).first();
  if (!(await col.isChecked())) await col.click();
  await mp.locator('[data-motion-run]').first().click();
  await p.waitForFunction(() => /nic nedrží ve směru gravitace/.test(document.querySelector('[data-motion-panel]')?.textContent ?? ''), null, { timeout: 120000 }).catch(() => {});
  let t = (await mp.textContent()) ?? '';
  ok(/díl „Hřídel“ nic nedrží ve směru gravitace/.test(t) && /sestava vazba závěs "Hřídel" F1 <dosedací plocha> "Rám" F\d+ <dosedací plocha>/.test(t), 'panel: díl bez opory pojmenován a příkaz vazby připraven');
  ok(/opustily obálku sestavy: Hřídel/.test(t) && /kolize se od toho snímku nepočítají/.test(t), 'panel: opuštění obálky sestavy s časem');
  const box = await mp.boundingBox();
  ok(box && box.x >= -1 && box.x + box.width <= ctxOpts.viewport.width + 1, 'panel se vejde do šířky');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/w27-hlaseni31-${name}.png` });
  // opora slovem: spodek hřídele na dolní plochu rámu → upozornění zmizí
  log = await run('sestava vazba vzdálenost "Hřídel" dolní "Rám" dolní hodnota 0');
  ok(!/^✗/m.test(log) && /Vzdálenost „Hřídel“ F\d+ → „Rám“ F\d+ · 0 mm( · obráceně)?: ok/.test(log), 'vazba „dolní“ × „dolní“ přijata – ' + (log.split('\n').find((l) => /Vzdálenost|✗/.test(l)) ?? ''));
  await mp.locator('[data-motion-run]').first().click();
  await p.waitForFunction(() => !/nic nedrží ve směru gravitace/.test(document.querySelector('[data-motion-panel]')?.textContent ?? ''), null, { timeout: 120000 }).catch(() => {});
  t = (await mp.textContent()) ?? '';
  ok(!/nic nedrží|opustily obálku/.test(t), 'po doplnění opory bez upozornění');
  ok(!errs.length, 'bez chyb stránky ' + errs.join('; '));
  await b.close();
}
(async () => {
  await pass('počítač', { viewport: { width: 1440, height: 900 } });
  await pass('telefon', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
})().catch((e) => { console.error(e); process.exit(1); });
