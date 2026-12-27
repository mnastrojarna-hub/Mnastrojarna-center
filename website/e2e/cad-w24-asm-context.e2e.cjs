// Vlna 24, stopa sestava – GUI regrese:
//  Q-B02 a) Nový díl v sestavě → přepsat název nahoře → Tab: pruh „Úprava dílu v sestavě“ i „← Zpět do sestavy“ zůstanou;
//        b) Upravit díl v sestavě → Nový výkres → zavřít výkres: totéž; návrat do sestavy zachová komponenty.
//  Q-U06 panel komponenty: poloha nad nástrojem „Pružina mezi komponentami“, který je u nepružiny sbalený.
// Spuštění: E2E_BASE=http://localhost:3702 node e2e/cad-w24-asm-context.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 180000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const run = (p, t) => p.evaluate((t) => window.mncad.run(t), t);
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());
// reprodukce z reportu QA-1: sestava 13 komponent (testdata/qa1)
const ASM = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../testdata/qa1/modely/MN-QA_SESTAVA_13K_VYKRES_POHYB_GUI.mncad'), 'utf8'));
const N = ASM.components.length;
const EDIT = 'MN-QA-02 HRIDEL GUI';
const EDIT_ID = ASM.components.find((c) => c.name === EDIT).id;
const ROTOR = 'MN-QA-05 ROTOR GUI';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 }); await start(p);
  const banner = p.locator('[data-back-to-asm]');
  await run(p, JSON.stringify(ASM));
  await p.waitForTimeout(8000);

  // a) Nový díl v sestavě → přejmenovat → Tab
  await p.locator('[data-ribbon-group="Vložit"]').getByText('Nový díl', { exact: true }).first().click();
  await banner.waitFor({ timeout: 10000 });
  ok(await banner.isVisible(), 'a) nový díl v sestavě: pruh Zpět do sestavy');
  const name = p.getByLabel('Název dokumentu');
  await name.click(); await name.fill('Vlozka W24'); await p.keyboard.press('Tab');
  await p.waitForTimeout(800);
  ok(await banner.isVisible(), 'a) po přejmenování a Tab pruh zůstal');
  ok(/Úprava dílu/.test(await p.locator('body').innerText()), 'a) text „Úprava dílu v sestavě“ zůstal');
  await p.screenshot({ path: S + 'a-po-tab.png' });
  await banner.click();
  await p.waitForTimeout(2000);
  let d = await getDoc(p);
  ok(d.kind === 'assembly' && (d.components || []).length === N + 1, `a) návrat do sestavy: N+1 komponent (${(d.components || []).length})`);
  ok((d.components || []).some((c) => c.source.kind === 'part' && c.source.doc.name === 'Vlozka W24'), 'a) zdroj nového dílu má nový název');

  // b) Upravit díl → Nový výkres → zavřít výkres
  await p.locator('aside').first().getByText(EDIT, { exact: true }).first().click();
  await p.getByRole('button', { name: 'Upravit díl', exact: true }).click();
  await banner.waitFor({ timeout: 10000 });
  await p.waitForTimeout(2500);
  ok(await banner.isVisible(), 'b) Upravit díl: pruh Zpět do sestavy');
  await p.locator('[data-member="drawing"]').first().click(); // R26: klik na člena, který není, ho založí
  await p.locator('[data-member="drawing"][aria-current]').first().waitFor({ timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(1000);
  await p.screenshot({ path: S + 'b-vykres.png' });
  // R26: výkres nemá vlastní kartu – je to člen pruhu; zpět na model klikem na Model
  ok(await p.locator('[data-member="drawing"][aria-current]').count() > 0, 'b) výkres otevřen (člen pruhu)');
  await p.locator('[data-member="model"]').first().click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: S + 'b-po-zavreni.png' });
  ok(await banner.isVisible(), 'b) po zavření výkresu pruh Zpět do sestavy zůstal');
  await banner.click();
  await p.waitForTimeout(2000);
  d = await getDoc(p);
  ok(d.kind === 'assembly' && (d.components || []).length === N + 1, `b) návrat do sestavy: N+1 komponent (${(d.components || []).length})`);
  ok(((d.components || []).find((c) => c.id === EDIT_ID)?.source.doc.drawings || []).length >= 1, 'b) výkres dílu se vrátil se zdrojem komponenty');

  // Q-U06: poloha nad pružinou, pružina sbalená
  await p.locator('aside').first().getByText(ROTOR, { exact: true }).first().click();
  await p.waitForTimeout(800);
  const html = await p.locator('[data-command-window]').filter({ hasText: 'Komponenta' }).innerText();
  const iPos = html.indexOf('Poloha [mm]'.toUpperCase()) >= 0 ? html.indexOf('Poloha [mm]'.toUpperCase()) : html.indexOf('Poloha [mm]');
  const iSpr = html.toUpperCase().indexOf('PRUŽINA MEZI KOMPONENTAMI');
  ok(iPos >= 0 && iSpr > iPos, `Q-U06: poloha (${iPos}) nad pružinou (${iSpr})`);
  const det = p.locator('details[data-asm-spring]');
  ok((await det.count()) === 1 && !(await det.first().evaluate((e) => e.open)), 'Q-U06: pružina u nepružiny sbalená');
  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
