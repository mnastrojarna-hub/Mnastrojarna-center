// OP28 – náčrt se nevysouvá sám: člověk vybere náčrt nebo jeho křivky (před operací i v ní), neuzavřené místo je červeně
// označené ve skice i v modelu, jde přiblížit a dopojit, nebo se místo tělesa udělají jen plochy. PC i mobil, vše klikáním.
//   E2E_BASE=http://127.0.0.1:8944 node e2e/cad-w28-krivky.e2e.cjs [složka snímků]
const K = require('./lib/klik.cjs');
const { S, ok, step, wants } = K.suite('cad-w28-krivky', process.argv[2]);

/** obdélník 40 × 20 s mezerou 0,004 mm v počátku, vedle kružnice Ø 10 */
const OPEN = 'skica XY: čára 0 0 40 0; čára 40 0 40 20; čára 40 20 0 20; čára 0 20 0 0.004; kružnice 10 v 60 10';
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t;

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of ['pc', 'tel']) {
    if (!['skica', 'predvyber', 'operace', 'plochy', 'tazeni'].some((n) => wants(`${kind}-${n}`))) continue;
    const p = await K.openCad(b, kind);
    const shot = (n) => p.screenshot({ path: `${S}${kind}-${n}.png` });
    const fresh = async (t) => { await K.run(p, 'nový díl "Zkouška"'); for (const x of [].concat(t)) { const r = await K.run(p, x); if (!(await K.feats(p)).length) ok(false, `příprava: ${r.slice(0, 200)}`); } await K.cubeTop(p); await p.evaluate(() => window.mcad.run('zobrazit vše')); await p.waitForTimeout(900); };
    /** bod roviny XY na displeji */
    const at = async ([x, y]) => p.evaluate(([X, Y]) => {
      const el = document.querySelector('[data-sketch-picks]');
      const r = el.getBoundingClientRect();
      const [o, ex, ey] = el.dataset.view.split(' ').map((s) => s.split(',').map(Number));
      return [r.left + o[0] + ((ex[0] - o[0]) * X + (ey[0] - o[0]) * Y) / 100, r.top + o[1] + ((ex[1] - o[1]) * X + (ey[1] - o[1]) * Y) / 100];
    }, [x, y]);
    const click = async (mm) => { const [x, y] = await at(mm); await K.pressAt(p, x, y); await p.waitForTimeout(500); };
    const tapSel = async (s) => { const l = p.locator(s).first(); await l.waitFor(); await l.scrollIntoViewIfNeeded(); await K.press(p, l); await p.waitForTimeout(500); };
    const picked = () => p.locator('[data-sketch-picked]').getAttribute('data-sketch-picked');
    const spots = () => p.locator('[data-spot]').count();

    await step(`${kind}-skica`, p, async () => {
      await fresh([]);
      await K.run(p, OPEN);
      const before = (await K.feats(p)).length;
      await click([20, 0]);
      await p.getByRole('button', { name: 'Upravit skicu' }).first().click();
      await p.locator('[data-sketch-canvas]').waitFor();
      await p.waitForTimeout(600);
      ok((await p.locator('[data-sketch-spot]').count()) === 1, 've skice je červené kolečko u mezery');
      await tapSel('[data-sketch-open-toggle]');
      await shot('skica');
      await tapSel('[data-spot-zoom="0"]');
      const k = Number((await p.locator('[data-sketch-canvas]').getAttribute('data-view')).split(' ')[2]);
      ok(k > 50, `přiblížení na místo (${k.toFixed(0)} px na mm)`);
      await shot('skica-blizko');
      await tapSel('[data-sketch-fix-all]');
      ok((await p.locator('[data-sketch-spot]').count()) === 0, 'po dopojení značka zmizela');
      await p.locator('[data-sketch-finish]').locator('visible=true').first().click();
      await p.waitForTimeout(800);
      ok((await K.feats(p)).length === before, 'po dokončení náčrtu se nic nevysunulo samo');
      ok(await p.locator('[data-sketch-chip]').isVisible(), 'náčrt zůstal označený a nabízí operace');
      await shot('po-skice');
    });
    await step(`${kind}-predvyber`, p, async () => {
      await fresh(OPEN);
      await click([60, 15]);
      ok((await picked()) === '5', 'klepnutí označilo celá skica');
      await tapSel('[data-sketch-chip] [data-profile-mode="curves"]');
      await p.locator('[data-sketch-chip]').getByRole('button', { name: 'Zrušit výběr' }).click();
      await click([60, 15]);
      ok((await picked()) === '1', 'v režimu křivek je označená jen kružnice');
      await shot('predvyber');
      await tapSel('[data-chip-op="extrude"]');
      await K.idle(p);
      const f = await K.last(p);
      ok(f.type === 'extrude' && f.curves?.length === 1, 'vysunutí vzalo jen označenou křivku');
      await K.okBtn(p);
      ok(near(await K.volume(p), (Math.PI * 25 * 20) / 1000), `válec Ø 10 × 20 (${await K.volume(p)} cm³)`);
    });
    await step(`${kind}-operace`, p, async () => {
      await fresh(OPEN);
      await K.escAll(p);
      await K.ribbon(p, 'extrude');
      ok(!(await K.last(p)).sketchId, 'operace bez výběru nic nevysunula a čeká');
      await shot('ceka');
      await click([20, 0]);
      ok((await K.last(p)).sketchId && (await spots()) === 1, 'náčrt vybraný v operaci, místo je v modelu červeně');
      await K.idle(p);
      await K.peek(p, false);
      await shot('cervene');
      await tapSel('[data-profile-fix-all]');
      await K.idle(p);
      ok((await spots()) === 0, 'automatické dopojení odstranilo značku');
      await K.okBtn(p);
      ok(near(await K.volume(p), (800 + Math.PI * 25) * 20 / 1000) && (await K.noErrors(p)), `těleso z celého náčrtu (${await K.volume(p)} cm³)`);
    });
    await step(`${kind}-plochy`, p, async () => {
      await fresh(OPEN);
      await K.ribbon(p, 'extrude');
      await K.peek(p, false);
      await tapSel('[data-profile-panel] [data-profile-mode="curves"]');
      await K.peek(p, true);
      await click([20, 0]);
      await click([40, 10]);
      ok((await K.last(p)).curves?.length === 2, 'dvě křivky přidané klepnutím');
      await click([40, 10]);
      ok((await K.last(p)).curves?.length === 1, 'druhé klepnutí křivku odebralo');
      const [x, y] = await at([40, 10]);
      if (kind === 'tel') { await p.touchscreen.tap(x, y); await p.waitForTimeout(80); await p.touchscreen.tap(x, y); } else await p.mouse.dblclick(x, y);
      await p.waitForTimeout(600);
      ok((await K.last(p)).curves?.length === 4, 'dvojité klepnutí vzalo všechny navazující');
      await K.peek(p, false);
      await tapSel('[data-profile-surface]');
      await K.idle(p);
      await shot('plochy');
      const f = await K.last(p);
      ok(f.type === 'ext' && f.ext === 'surf.extrude' && f.data.curves.length === 4, 'z neuzavřeného obrysu jsou jen plochy');
      await K.okBtn(p);
      ok(await K.noErrors(p), 'plochy se postavily bez chyby');
    });
    await step(`${kind}-tazeni`, p, async () => {
      await fresh(['skica XY: kružnice 10 v 60 10', 'skica XZ: čára 60 0 60 50']);
      await K.ribbon(p, 'sweep');
      await click([60, 15]);
      const f = await K.last(p);
      ok(f.profileId && !f.pathId, 'první klepnutí vybralo profil, dráha čeká');
      await p.evaluate(() => window.mcad.run('pohled iso'));
      await p.waitForTimeout(900);
      await K.peek(p, false);
      await shot('tazeni');
      await K.escAll(p);
    });
    ok(p.errs.length === 0, `${kind}: žádná chyba stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})();
