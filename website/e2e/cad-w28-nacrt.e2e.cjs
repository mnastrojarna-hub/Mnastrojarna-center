// NA28-01/02/03: skica na modelu skutečným klikáním, PC i mobil – model je pod kresbou vidět, jeho rohy a hrany se chytají,
// kótuje se od nich a skica je po změně modelu sleduje; koule nemá čáru švu; tlačítka pásu jsou ve skice menší.
// Spuštění: E2E_BASE=http://127.0.0.1:8942 node e2e/cad-w28-nacrt.e2e.cjs <složka>
const L = require('./lib/klik.cjs');
const { ok, step, S } = L.suite('cad-w28-nacrt', process.argv[2]);
const near = (a, b) => Math.abs(a - b) < 0.02;
const sketches = async (p) => (await L.feats(p)).filter((f) => f.type === 'sketch');

async function flow(b, k) {
  const p = await L.openCad(b, k);
  const open = async () => {
    const item = p.getByText('Skica 1', { exact: true }).first();
    if (k === 'tel' && !(await item.isVisible())) await L.press(p, p.getByRole('button', { name: 'Správce historie' }));
    await L.press(p, item);
    await p.locator('[data-sketch-canvas]').waitFor();
    await p.locator('[data-model-under]').waitFor({ timeout: 20000, state: 'attached' });
    await p.waitForTimeout(700);
  };
  /** rohy modelu v mm skici (počátek je v těžišti plochy) – z popisků pro výběr */
  const corners = async () => {
    await p.waitForFunction(() => window.mcad.hints().some((h) => /roh modelu/.test(h.title)), null, { timeout: 20000 });
    const l = (await p.evaluate(() => window.mcad.hints().map((h) => h.title))).filter((t) => /roh modelu/.test(t)).map((t) => /\[(-?[\d,.]+); (-?[\d,.]+)\]$/.exec(t).slice(1).map((x) => parseFloat(x.replace(',', '.'))));
    const [X, Y] = [l.map((c) => c[0]), l.map((c) => c[1])];
    return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) };
  };
  /** vodorovná vzdálenost středu kružnice od svislé hrany modelu převzaté do skici */
  const gap = (s) => { const c = s.entities.find((e) => e.type === 'circle' && !e.from); const l = s.entities.find((e) => e.type === 'line' && e.from); return c && l ? Math.abs(l.a[0] - c.cx) : NaN; };
  const box = (sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });

  await step(`${k}-model-pod-skicou`, p, async () => {
    await L.run(p, 'nový díl "Deska"\nkvádr 100 60 20 v 0 0 0\nválec ⌀16 h40 v 30 30 -5 odebrat\nskica plocha horní: bod 70 45');
    await open();
    const d = await p.locator('[data-model-under] path').evaluateAll((l) => l.map((e) => e.getAttribute('d').length));
    ok(d[1] > 0 && d[3] > 0, `${k}: pod skicou je stín modelu, plocha i hrany` + ' ' + JSON.stringify(d));
  });
  await step(`${k}-chytani`, p, async () => {
    await p.screenshot({ path: `${S}${k}-skica.png` });
    await L.ribbon(p, 'line');
    const v = await L.sketchView(p);
    const k0 = await corners();
    await L.sk(p, v, [k0.x0 + 0.4, k0.y0 + 0.3]);
    await L.sk(p, v, [k0.x1 - 0.4, k0.y1 - 0.3]);
    await p.waitForTimeout(400);
    const s = (await sketches(p)).pop();
    const own = s.entities.find((e) => e.type === 'line' && !e.from);
    ok(own && near(own.a[0], k0.x0) && near(own.a[1], k0.y0) && near(own.b[0], k0.x1) && near(own.b[1], k0.y1), `${k}: úsečka se chytla rohů modelu` + ' ' + JSON.stringify(own));
    ok(s.entities.some((e) => e.from && e.construction) && s.constraints.some((c) => c.type === 'coincident' && c.refs.some((r) => r.e === own.id)), `${k}: rohy drží vazbou na hrany modelu` + ' ' + JSON.stringify(s.constraints));
  });
  await step(`${k}-kota`, p, async () => {
    await L.run(p, 'nový díl "Deska 2"\nkvádr 100 60 20 v 0 0 0\nválec ⌀16 h40 v 30 30 -5 odebrat\nskica plocha horní: kružnice 10 v 20 -5');
    await open();
    await L.ribbon(p, 'dimension');
    const v = await L.sketchView(p);
    const k0 = await corners();
    await L.sk(p, v, [20, -5]); // střed kružnice
    await L.sk(p, v, [k0.x1, 11]); // pravá hrana modelu
    await L.sk(p, v, [35, -17]); // umístění
    const i = p.locator('input:focus');
    await i.fill('22');
    await i.press('Enter');
    await p.waitForTimeout(500);
    const s = (await sketches(p)).pop();
    const c = s.entities.find((e) => e.type === 'circle' && !e.from);
    ok(c && near(gap(s), 22), `${k}: kóta od hrany modelu posunula kružnici` + ' ' + JSON.stringify(c));
    const m = p.locator('[data-model-under]');
    await p.locator('[data-snap-bar] button', { hasText: 'Model' }).click();
    ok((await m.count()) === 0, `${k}: model jde skrýt`);
    await p.locator('[data-snap-bar] button', { hasText: 'Model' }).click();
    ok((await m.count()) === 1, `${k}: a zase ukázat`);
    await p.screenshot({ path: `${S}${k}-kota.png` });
    const btn = await box('[data-ribbon-group] [data-cmd] button svg');
    ok(btn.h <= 36, `${k}: ikony pásu ve skice jsou menší` + ' ' + JSON.stringify(btn));
    if (k === 'tel') await L.press(p, p.getByRole('button', { name: 'Zavřít', exact: true }).first()); else await p.locator('[data-sketch-close]').click();
    await p.waitForTimeout(500);
    // širší deska: kružnice drží 20 mm od pravé hrany
    const said = await L.run(p, 'upravit "Kvádr 1" {"size": [140, 60, 20]}');
    await p.waitForTimeout(2500);
    const s2 = (await sketches(p)).pop();
    const edge = s2.entities.find((e) => e.from);
    ok(near(edge.from.sig.c[0], 140) && near(gap(s2), 22), `${k}: po rozšíření desky na 140 zůstala kružnice 22 mm od její hrany ${said.slice(0, 200)} ${JSON.stringify(s2.entities)}`);
    const big = await box('[data-ribbon-group] [data-cmd] button svg');
    ok(big.h >= 44, `${k}: mimo skicu mají ikony původní velikost` + ' ' + JSON.stringify(big));
  });
  if (k === 'pc')
    await step('pc-dvojklik', p, async () => {
      // pás skici nesmí změnit výšku: strom by poskočil a druhé kliknutí by otevřelo jinou skicu
      await L.run(p, 'nový díl "Dve"\nskica XY: úsečka 0 0 50 5\nskica XZ: úsečka 0 0 40 7');
      const h0 = await box('[data-ribbon-strip]');
      await p.getByText('Skica 1', { exact: true }).first().dblclick();
      await p.locator('[data-sketch-canvas]').waitFor();
      const h1 = await box('[data-ribbon-strip]');
      const said = await L.run(p, 'vazba vodorovně e1');
      ok(Math.abs(h0.h - h1.h) < 0.6 && /ve skice „Skica 1“/.test(said), `pc: dvojklik otevřel správnou skicu, pás drží výšku ${h0.h} → ${h1.h}`);
      await p.screenshot({ path: `${S}pc-pas.png` });
      await L.escAll?.(p);
      await p.locator('[data-sketch-close]').click();
    });
  await step(`${k}-koule`, p, async () => {
    await L.run(p, 'nový díl "Koule"\nkoule ⌀40');
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${S}${k}-koule.png` });
    ok((await L.feats(p)).length === 1, `${k}: koule se postavila`);
  });
  ok(p.errs.length === 0, `${k}: žádná chyba stránky ${p.errs[0] || ''}`);
  await p.context().close();
}
(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const k of ['pc', 'tel']) await flow(b, k);
  await b.close();
})().catch((e) => { ok(false, 'pád zkoušky: ' + String(e).slice(0, 400)); process.exit(1); });
