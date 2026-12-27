// Vlna 28 – telefon: jednoduchý díl se dá nakreslit jen klepáním a model je při tom vidět. Měří se, kolik displeje zbývá modelu.
//   E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w28-mobil.e2e.cjs [složka snímků]
const K = require('./lib/klik.cjs');
const { S, ok, step } = K.suite('cad-w28-mobil', process.argv[2]);

/** podíl displeje, na kterém klepnutí trefí model [%] */
const free = (p) => p.evaluate(() => {
  let n = 0, all = 0;
  for (let y = 4; y < innerHeight; y += 8) for (let x = 4; x < innerWidth; x += 8) { all++; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') n++; }
  return Math.round((100 * n) / all);
});
const FORM = 'aside[data-bottom-sheet]';
const bar = (p) => p.locator('[data-pas-skryt]').first();
const seen = (p) => p.locator('[data-ribbon]').first().isVisible();
const drag = async (p, dy) => {
  const c = await p.context().newCDPSession(p);
  const b = await p.locator(`${FORM} [data-sheet-handle]`).first().boundingBox();
  const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y + (dy * i) / 12) }] }); await p.waitForTimeout(16); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(500);
};

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  const p = await K.openCad(b, 'tel');
  const shot = (n) => p.screenshot({ path: `${S}${n}.png` });
  await step('kvadr', p, async () => {
    await K.ribbon(p, 'box');
    await p.waitForTimeout(700);
    await shot('formular');
    const f = await free(p);
    ok(f >= 40, `otevřený formulář nechává modelu ${f} % displeje (aspoň 40)`);
    ok(!(await seen(p)), 'pás nástrojů se při formuláři schoval');
    await drag(p, 260);
    await shot('zatazeny');
    const g = await free(p);
    ok(g >= 70, `zatažený formulář nechává modelu ${g} % displeje (aspoň 70)`);
    ok(await p.locator(FORM).isVisible(), 'zatažený formulář zůstal jako proužek');
    await drag(p, -200);
    ok(await p.locator(`${FORM} input`).first().isVisible(), 'tažením nahoru se formulář vrátil');
    await K.okBtn(p);
    ok((await K.feats(p)).length === 1 && (await K.noErrors(p)), 'kvádr je v modelu');
  });
  await step('valec', p, async () => {
    await K.ribbon(p, 'cylinder');
    await K.okBtn(p);
    ok((await K.feats(p)).length === 2, 'válec je v modelu');
  });
  await step('pas', p, async () => {
    const f0 = await free(p);
    ok(await seen(p), 'bez formuláře je pás vidět');
    await bar(p).tap();
    await p.waitForTimeout(400);
    await shot('bez-pasu');
    const f1 = await free(p);
    ok(!(await seen(p)) && f1 >= f0 + 10, `šipka pás schovala, modelu přibylo místo (${f0} → ${f1} %)`);
    await bar(p).tap();
    await p.waitForTimeout(400);
    ok(await seen(p), 'druhé klepnutí pás vrátilo');
  });
  await step('hrana', p, async () => {
    await K.pick(p, 'edge', /./);
    await K.ribbon(p, 'fillet');
    await shot('zaobleni');
    await K.okBtn(p);
    ok((await K.feats(p)).length === 3 && (await K.noErrors(p)), 'hrana vybraná klepnutím je zaoblená');
    await shot('hotovo');
  });
  // lišty: tažením za úchyt po stupních (0 = jen úchyt … 3 = i hlavička)
  const level = async () => Number(await bar(p).getAttribute('data-stupen'));
  const pull = async (dy) => {
    const c = await p.context().newCDPSession(p);
    const h = await bar(p).boundingBox();
    const x = Math.round(h.x + h.width / 2), y = Math.round(h.y + h.height / 2);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.max(1, Math.round(y + (dy * i) / 10)) }] }); await p.waitForTimeout(16); }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(400);
  };
  const header = () => p.locator('[data-logo], header').first().isVisible();
  await step('stupne', p, async () => {
    await pull(-160);
    ok((await level()) === 0, 'tažení úchytu nahoru schovalo všechny lišty');
    const g = await free(p);
    ok(g >= 75, `bez lišt má model ${g} % displeje (aspoň 75)`);
    await pull(45);
    ok((await level()) === 1, 'kousek dolů ukáže karty');
    await pull(45);
    ok((await level()) === 2 && (await seen(p)), 'další kousek nástroje');
    await pull(45);
    ok((await level()) === 3 && (await header()), 'a další celou hlavičku');
  });
  await step('sirka', p, async () => {
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(900);
    const f = await free(p);
    await shot('sirka');
    ok(f >= 65, `telefon na šířku nechává modelu ${f} % displeje (aspoň 65)`);
    await K.ribbon(p, 'box');
    await p.waitForTimeout(700);
    await shot('sirka-formular');
    const g = await free(p);
    ok(g >= 45, `na šířku s otevřeným formulářem ${g} % (aspoň 45)`);
    ok(await p.locator('[data-command-window]').getByRole('button', { name: 'OK', exact: true }).first().isVisible(), 'na šířku je OK vidět bez posouvání');
    await K.okBtn(p);
    ok((await K.feats(p)).length === 4, 'kvádr přidaný na šířku je v modelu');
    await K.run(p, 'výkres auto');
    await K.idle(p);
    // `výkres auto` list podle nastavení rovnou otevře; jinak kartou „Výkres“ v řádku dokumentu
    if (!(await p.locator('[data-drawing-workspace]').isVisible().catch(() => false))) {
      await p.locator('[data-lista-vse]').first().tap({ timeout: 60000 });
      await p.locator('[data-family-member="drawing"], [data-family-strip] button').filter({ hasText: /Výkres/ }).first().tap();
    }
    await p.locator('[data-drawing-workspace]').waitFor();
    await p.waitForTimeout(1500);
    const d = p.locator('[data-drawing-workspace]');
    if ((await level()) === 3) await d.locator('[data-pas-skryt]').tap();
    await p.waitForTimeout(500);
    await shot('sirka-vykres');
    const top = await d.locator('[data-drawing-status]').first().evaluate((e) => e.parentElement.getBoundingClientRect());
    ok(top.height >= 260, `list výkresu má na šířku výšku ${Math.round(top.height)} z 390 px (aspoň 260)`);
  });
  ok(!p.errs.length, `bez chyb stránky ${p.errs.join(' | ')}`);
  await b.close();
})();
