// Vlna 27: okno pracovního kontaktu zadané v krocích se po změně počtu kroků v panelu Pohybová studie přepočítá podle času – počítač i telefon.
// Spuštění: E2E_BASE=http://localhost:3571 node e2e/cad-w27-pravidlo-kroky.e2e.cjs [složka snímků]
const { chromium } = require('./lib/ribbon.cjs');
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.argv[2];
let tag = '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m + tag); if (!c) process.exitCode = 1; };
const MODEL = ['nový díl "Deska"', 'kvádr 120 200 20', 'nový díl "Jezdec"', 'kvádr 60 40 20', 'nová sestava "S"', 'vložit "Deska" ukotvit', 'vložit "Jezdec" v 30 0 19',
  'sestava vazba vzdálenost "Jezdec" -Y "Deska" -Y 0 název "Z"', 'pohyb motor lineární vazba "Z" 0..240', 'pohyb kroky 24 kolize', 'kolize'].join('\n');

async function pass(name, ctxOpts) {
  tag = ` [${name}]`;
  const b = await chromium.launch({ args: ['--disable-gpu', '--use-gl=swiftshader'] });
  const p = await (await b.newContext(ctxOpts)).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await p.waitForFunction(() => !!(window.mncad && window.mncad.run), null, { timeout: 240000 });
  const log = String(await p.evaluate((x) => window.mncad.run(x), MODEL));
  ok(!/^✗/m.test(log) && /skutečné/.test(log), 'model s kolizí v pohybu');
  const cp = p.locator('[data-clash-panel]').first();
  if (!(await cp.count())) {
    await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
    await p.locator('button', { hasText: 'Kolize' }).first().click();
  }
  await cp.waitFor({ state: 'attached', timeout: 30000 });
  // telefon: okna jsou karty jednoho listu
  const card = async (t) => {
    if (name !== 'telefon') return;
    await p.locator('.cad-list-zal:visible', { hasText: t }).first().click();
  };
  await card('Kolize');
  await cp.locator('[data-clash-rule-add]').first().click();
  const form = p.locator('[data-clash-rule-form]');
  await p.waitForTimeout(500);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/w27-okna-${name === "počítač" ? "pc" : "tel"}.png` });
  await form.locator('[data-clash-rule-mode]').selectOption('steps');
  await form.locator('[data-clash-rule-k1]').fill('4');
  await form.locator('[data-clash-rule-k1]').press('Tab');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/w27-pravidlo-${name === "počítač" ? "pc" : "tel"}.png` });
  await form.locator('[data-clash-rule-save]').click();
  const rule = p.locator('[data-clash-rule]').first();
  await rule.waitFor({ state: 'attached', timeout: 15000 });
  ok(/v krocích 0–4 \(čas 0–0,333 s\)/.test((await rule.textContent()) ?? ''), 'pravidlo v krocích ukazuje i čas – ' + (await rule.textContent()));
  await card('Pohyb');
  const mp = p.locator('[data-motion-panel]');
  const steps = mp.locator('label', { hasText: 'Počet kroků' }).locator('input').first();
  await steps.fill('48');
  await steps.press('Tab');
  await p.waitForFunction(() => /zadáno kroky 0–4 z 24/.test(document.querySelector('[data-clash-rule]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  ok(/v krocích 0–8 \(čas 0–0,333 s; zadáno kroky 0–4 z 24\)/.test((await rule.textContent()) ?? ''), 'po změně na 48 kroků stejný čas, jiné kroky – ' + (await rule.textContent()));
  ok(!errs.length, 'bez chyb stránky ' + errs.join('; '));
  await b.close();
}
(async () => {
  await pass('počítač', { viewport: { width: 1440, height: 900 } });
  await pass('telefon', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
})().catch((e) => { console.error(e); process.exit(1); });
