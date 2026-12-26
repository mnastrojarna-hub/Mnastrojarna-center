// Vlna 27 (TV27-01): hranol, jehlan, klín a prstenec SKUTEČNÝM KLIKÁNÍM na PC (1440×900) i na telefonu (390×844): z nabídky
// Primitiva, čísla čárkou i vzorcem, tažení šipkou v modelu, klepnutí na číslo u šipky, zpět / znovu, česká hláška při chybném
// počtu hran, šroub se šestihrannou hlavou, uložení a otevření souboru. Ověřuje se objem proti výpočtu.
// Spuštění: E2E_BASE=http://127.0.0.1:3377 node e2e/cad-w27-tvary.e2e.cjs <složka>   (ONLY=tel … jen část)
const L = require('./lib/klik.cjs');
const { S, ok, step, wants } = L.suite('cad-w27-tvary', process.argv[2]);
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t;
/** objem hranolu [cm³]: n hran, rozměr přes plochy s, výška h */
const prism = (n, s, h) => (n * (s / 2) ** 2 * Math.tan(Math.PI / n) * h) / 1000;
const SHOT = process.env.SHOTS; // obrázky pro majitele
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}.png` }); };
const handle = (p, id) => p.locator(`[data-handle="${id}"]`).first();
/** tažení šipky v modelu o px ve směru, kam ukazuje (na telefonu dotykem přes CDP) */
async function dragHandle(p, id, px) {
  const h = handle(p, id); await h.waitFor();
  const b = await h.boundingBox();
  const ang = await h.locator('svg').evaluate((e) => parseFloat(/rotate\((-?[\d.]+)deg/.exec(e.style.transform)?.[1] ?? '0'));
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  const [ux, uy] = [Math.cos((ang * Math.PI) / 180), Math.sin((ang * Math.PI) / 180)];
  const at = (k) => ({ x: x + ux * px * k, y: y + uy * px * k });
  if (p.kind === 'tel') {
    const c = await p.context().newCDPSession(p);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
    for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 8)] });
    await shot(p, 'tel-tazeni');
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) { const q = at(i / 8); await p.mouse.move(q.x, q.y); }
    await p.waitForTimeout(150); await shot(p, 'pc-tazeni');
    await p.mouse.up();
  }
  await L.idle(p);
}
const clear = async (p) => { await L.escAll(p); await L.run(p, 'nový díl'); };

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const kind of ['pc', 'tel']) {
    if (!wants(`${kind}-hranol`) && !wants(`${kind}-tahla`) && !wants(`${kind}-ostatni`) && !wants(`${kind}-sroub`) && !wants(`${kind}-soubor`) && !wants(`${kind}-druhy`)) continue;
    const p = await L.openCad(b, kind, SHOT ? { deviceScaleFactor: 2 } : {});
    await step(`${kind}-hranol`, p, async () => {
      if (kind === 'pc') { await p.locator('[data-variants-open="create/prim"]').click(); await p.waitForTimeout(400); await shot(p, 'pc-nabidka-primitiva'); await p.keyboard.press('Escape'); }
      await L.ribbon(p, 'prim.prism'); await L.idle(p);
      const f = await L.last(p);
      ok(f.ext === 'prim.prism' && f.data.n === 6, `${kind}: hranol je hned šestihran (${f.ext}, ${f.data.n})`);
      await L.field(p, 'Přes plochy (klíč)', '18'); await L.field(p, 'Výška', '15/2'); await L.idle(p);
      ok(near(await L.volume(p), prism(6, 18, 7.5)), `${kind}: klíč 18, výška vzorcem 15/2 → ${await L.volume(p)} cm³ (vzorec ${prism(6, 18, 7.5).toFixed(3)})`);
      await L.button(p, 'Přes rohy'); await L.idle(p);
      ok(near(await L.volume(p), prism(6, 18, 7.5)), `${kind}: přepnutí na „přes rohy“ tvar nezmění`);
      await L.button(p, 'Přes plochy (klíč)'); await L.button(p, '8 hran'); await L.idle(p);
      ok(near(await L.volume(p), prism(8, 18, 7.5)), `${kind}: 8 hran jedním klepnutím → ${await L.volume(p)}`);
      await L.field(p, 'Počet hran', '2'); await p.waitForFunction(() => /celé číslo 3 až 100/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => undefined);
      ok(/celé číslo 3 až 100/.test(await p.evaluate(() => document.body.innerText)), `${kind}: 2 hrany → česká rada`);
      await L.field(p, 'Počet hran', '6'); await L.idle(p);
      await shot(p, `${kind}-hranol`);
      await L.okBtn(p);
      ok(await L.noErrors(p), `${kind}: hranol bez chyb`);
    });
    await step(`${kind}-tahla`, p, async () => {
      await clear(p);
      await L.ribbon(p, 'prim.prism'); await L.idle(p); await L.peek(p, true);
      const h0 = (await L.last(p)).data.height;
      await dragHandle(p, 'h', 40);
      const h1 = (await L.last(p)).data.height;
      ok(h1 > h0, `${kind}: tažením šipky výška ${h0} → ${h1}`);
      const s = (await L.last(p)).data.size;
      ok(near(await L.volume(p), prism(6, s, h1), 0.05), `${kind}: objem po tažení odpovídá`);
      await L.press(p, p.locator('[data-handle-label="size"]').first());
      const inp = p.locator('[data-handle-input="size"]'); await inp.waitFor(); await inp.fill('24,5'); await inp.press('Enter'); await L.idle(p);
      ok((await L.last(p)).data.size === 24.5, `${kind}: číslo u šipky zapsané čárkou → ${(await L.last(p)).data.size}`);
      await L.okBtn(p);
      ok((await p.locator('[data-handle]').count()) === 0, `${kind}: po OK šipky zmizí`);
      await p.evaluate(() => window.mncad.run('zpět')); await L.idle(p);
      const back = (await L.feats(p)).slice(-1)[0]?.data?.size;
      await p.evaluate(() => window.mncad.run('znovu')); await L.idle(p);
      ok(back !== 24.5, `${kind}: zpět vrátí stav před zápisem 24,5 (${back})`);
      ok((await L.last(p)).data.size === 24.5 && (await L.noErrors(p)), `${kind}: znovu vrátí klíč 24,5`);
    });
    await step(`${kind}-ostatni`, p, async () => {
      for (const [id, name, vol] of [['prim.pyramid', 'jehlan', null], ['prim.wedge', 'klín', null], ['prim.torus', 'prstenec', null]]) {
        await clear(p); await L.ribbon(p, id); await L.idle(p);
        ok((await L.last(p)).ext === id && (await L.noErrors(p)) && (await L.volume(p)) > 0, `${kind}: ${name} jedním klepnutím, objem ${await L.volume(p)}${vol ?? ''}`);
        await L.peek(p, true); ok((await p.locator('[data-handle]').count()) >= 2, `${kind}: ${name} má šipky v modelu`);
        await shot(p, `${kind}-${id.slice(5)}`); await L.okBtn(p);
      }
    });
    await step(`${kind}-sroub`, p, async () => {
      await clear(p);
      await L.ribbon(p, 'cylinder'); await L.field(p, 'Průměr', '12'); await L.field(p, 'Výška', '40'); await L.okBtn(p);
      await L.ribbon(p, 'prim.prism');
      await p.getByLabel('Hlava šroubu podle normy (ISO 4014)').selectOption('M12'); await L.idle(p);
      const v = prism(6, 18, 7.5) + (Math.PI * 36 * 40) / 1000;
      ok(near(await L.volume(p), v, 0.03), `${kind}: šroub M12 – hlava se sama posadí na dřík, ${await L.volume(p)} cm³ (vzorec ${v.toFixed(3)})`);
      await shot(p, `${kind}-sroub`); await L.okBtn(p);
      ok((await L.feats(p)).length === 2 && (await L.noErrors(p)), `${kind}: šroub jsou dva prvky bez chyb`);
    });
    await step(`${kind}-druhy`, p, async () => {
      // MG27-09: druhý tvar z okna těleso vždy změní – Přidat stojí navrchu, Odebrat se zapustí; bez upozornění už před OK
      const warn = () => p.locator('[data-form-warning]').count();
      for (const id of ['box', 'cylinder', 'tube', 'cone', 'sphere', 'prim.prism', 'prim.pyramid', 'prim.wedge', 'prim.torus']) {
        await clear(p); await L.ribbon(p, id); await L.okBtn(p); const v0 = await L.volume(p);
        await L.ribbon(p, id); await L.idle(p); const [v1, w1] = [await L.volume(p), await warn()];
        await L.button(p, 'Odebrat'); await L.idle(p); const [v2, w2] = [await L.volume(p), await warn()];
        await L.okBtn(p);
        ok(v1 > v0 + 0.001 && v2 < v0 - 0.001 && !w1 && !w2 && (await L.noErrors(p)), `${kind}: ${id} na ${id}: přidat ${v0} → ${v1}, odebrat → ${v2} cm³, bez upozornění`);
      }
      await clear(p); await L.ribbon(p, 'box'); await L.okBtn(p); await L.ribbon(p, 'box'); await L.idle(p);
      const det = p.locator('details[data-exact-xyz]').first(); if ((await det.getAttribute('open')) === null) await L.press(p, det.locator('summary'));
      const z = det.getByLabel('Z', { exact: true }).first(); await z.fill('0'); await z.press('Enter'); await L.idle(p);
      ok(/leží celý uvnitř tělesa/.test(await p.locator('[data-form-warning]').innerText()), `${kind}: kvádr posunutý do prvního → okno před OK řekne proč`);
      ok(await p.locator('[data-shape-seat]').evaluate((e) => { let q = e.parentElement; const r = e.getBoundingClientRect(); while (q) { const b = q.getBoundingClientRect(); if (/auto|scroll|hidden/.test(getComputedStyle(q).overflowY) && (r.bottom > b.bottom + 1 || r.top < b.top - 1)) return false; q = q.parentElement; } return true; }), `${kind}: tlačítko „Posadit na vrch“ je vidět celé`);
      await shot(p, `${kind}-uvnitr`);
      await L.press(p, p.locator('[data-shape-seat]')); await L.idle(p);
      ok(near(await L.volume(p), 96) && !(await warn()), `${kind}: „Posadit na vrch“ to napraví (${await L.volume(p)} cm³)`);
      await shot(p, `${kind}-druhy`); await L.okBtn(p);
    });
    await step(`${kind}-soubor`, p, async () => {
      const v0 = await L.volume(p); const txt = await p.evaluate(() => JSON.stringify(window.mncad.getDocument()));
      await L.run(p, 'nový díl'); const v1 = await L.volume(p);
      await p.evaluate((t) => window.mncad.setDocument(JSON.parse(t)), txt); await L.idle(p);
      ok(!near(v1 || 0, v0) && near(await L.volume(p), v0, 0.001) && (await L.noErrors(p)), `${kind}: uložený dokument se otevře stejně (${await L.volume(p)})`);
    });
    ok(!p.errs.length, `${kind}: žádná chyba stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
