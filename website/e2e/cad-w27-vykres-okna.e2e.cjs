// Vlna 27 (VM27-02 až VM27-09): výkres z modelu jen klikáním – pás výkresu, okno pohledu, kóty a značky (PC 1500×950, telefon 390×844).
//  01 promítnutý pohled (klik na pohled, klik na stranu), ISO pohled (natočení, vzhled, otočení, měřítko), přesun pohledu tažením
//  02 poloviční řez, otočení řezu, detail oknem s vlastním měřítkem, výřez pohledu
//  03 kóta: teoretická, tolerance se znaménky (−/−, prohozené meze), desetinná místa
//  04 značka svaru, stav hrany a drsnost klikem na hranu a nastavení v okně
//  05 změna modelu označí kóty na listu; kóta → model a prvek modelu → výkres
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-okna.e2e.cjs <složka>
const { chromium, S, GL, ok, PHONE, openCad, run, settle, texts, newDrawing, DIL, press, calc, at, click, clickText, views, shot, win, fill, close, failed } = require('./lib/vykres27.cjs');

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await run(p, DIL);
  await newDrawing(p, tap);
  ok(await p.locator('[data-drawing-bar]').isVisible(), `${name}: pás výkresu je vidět`);
  /** část zkoušky: chyba v jedné nezastaví ostatní, po ní se zavře okno i nástroj */
  const part = async (id, fn) => {
    try { await fn(); } catch (e) {
      ok(false, `${name} ${id}: ${String(e).slice(0, 400)}`);
      await shot(p, `${name}-${id}-chyba`);
      if (await p.locator('[data-drawing-workspace]').count()) await close(p, tap).catch(() => {});
    }
  };
  // 01 pohledy
  await part('01', async () => {
  const n0 = (await views(p)).map((v) => v.key);
  await press(p, '[data-view-tool="project"]', tap);
  await click(p, 'front', 0.5, 0.5, tap);
  const free = !n0.includes('left') ? 1.25 : -0.25;
  await click(p, 'front', free, 0.5, tap);
  await calc(p);
  const n1 = (await views(p)).map((v) => v.key);
  ok(n1.some((k) => ['left', 'right'].includes(k)) && !(await p.locator('[data-view-tool-active]').count()), `${name}: promítnutý bokorys (${n0.join(' ')} → ${n1.join(' ')})`);
  await press(p, '[data-dw="iso"]', tap);
  await calc(p);
  ok(await win(p, 'iso'), `${name}: ISO pohled otevřel své okno`);
  await press(p, '[data-dw-volba="iso-dir"] button >> nth=2', tap);
  await press(p, '[data-dw-volba="iso-style"] [data-v="shaded"]', tap);
  await press(p, '[data-dw-act="rot+"]', tap);
  await p.locator('[data-dw-win] [data-dw-scale="view"]').selectOption('0.5');
  await calc(p);
  ok(await p.locator('[data-sheet] div > svg image').count() === 1, `${name}: ISO pohled je stínovaný`);
  ok((await texts(p)).some((t) => /1:2/.test(t)), `${name}: vlastní měřítko ISO je na listu`);
  ok(await p.locator('[data-dw-num="rot"]').inputValue() === '90', `${name}: otočení 90°`);
  await shot(p, name + '-01-iso');
  await close(p, tap);
  await click(p, 'front', 0.5, 0.35, tap);
  ok(await win(p, 'front'), `${name}: klik na pohled otevřel jeho nastavení`);
  if (!tap) {
    const a = await at(p, 'front', 0.5, 0.35);
    const v0 = (await views(p)).find((v) => v.key === 'front');
    await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 20, a[1], { steps: 4 }); await p.mouse.move(a[0] + 40, a[1], { steps: 4 }); await p.mouse.up();
    await calc(p);
    const v1 = (await views(p)).find((v) => v.key === 'front');
    ok(v1.px > v0.px + 3, `${name}: pohled posunutý tažením (${v0.px.toFixed(1)} → ${v1.px.toFixed(1)})`);
  } else {
    const v0 = (await views(p)).find((v) => v.key === 'front');
    await press(p, '[data-dw-move] [data-by="5 0"]', tap); await calc(p);
    const v1 = (await views(p)).find((v) => v.key === 'front');
    ok(v1.px > v0.px + 3, `${name}: pohled posunutý šipkou`);
  }
  await press(p, '[data-dw-move] [data-by="0"]', tap); await calc(p);
  await close(p, tap);
  });
  // 02 řez, detail oknem, výřez
  await part('02', async () => {
  await press(p, '[data-dw="half"]', tap);
  await calc(p);
  ok(await win(p, 'section') && (await texts(p)).some((t) => /A.A/.test(t)), `${name}: poloviční řez jedním klikem a jeho okno`);
  await press(p, '[data-dw-volba="sec-kind"] [data-v="full"]', tap); await calc(p);
  await press(p, '[data-dw-act="flip"]', tap); await calc(p);
  ok(/původní/.test(await p.locator('[data-dw-act="flip"]').innerText()), `${name}: řez otočený z druhé strany`);
  await close(p, tap);
  await press(p, '[data-view-tool="dwin"]', tap);
  await click(p, 'section', 0.55, 0.1, tap); await click(p, 'section', 0.95, 0.6, tap);
  await calc(p);
  ok(await p.locator('[data-dw-win^="detail:"]').isVisible().catch(() => false), `${name}: detail oknem vložen a vybrán`);
  await p.locator('[data-dw-win] [data-dw-scale="view"]').selectOption('2'); await calc(p);
  ok((await texts(p)).some((t) => /2:1/.test(t)), `${name}: detail v měřítku 2:1`);
  await shot(p, name + '-02-rez-detail');
  await close(p, tap);
  const vk = (await views(p)).map((v) => v.key).find((k) => ['top', 'left', 'right'].includes(k));
  const w0 = (await views(p)).find((v) => v.key === vk).w;
  await press(p, '[data-view-tool="crop"]', tap);
  await click(p, vk, 0.02, 0.02, tap); await click(p, vk, 0.6, 0.97, tap);
  await calc(p);
  ok((await views(p)).find((v) => v.key === vk).w < w0 * 0.8 && (await win(p, vk)), `${name}: výřez pohledu ${vk}`);
  await press(p, '[data-dw-act="crop-off"]', tap); await calc(p);
  ok(Math.abs((await views(p)).find((v) => v.key === vk).w - w0) < 0.1, `${name}: celý pohled zpět`);
  await close(p, tap);
  });
  // 03 kóta
  await part('03', async () => {
  await run(p, 'kótovat'); await calc(p);
  await clickText(p, /^50$/, tap);
  ok(await win(p, 'dim'), `${name}: klik na kótu otevřel její nastavení`);
  await press(p, '[data-dw-volba="role"] [data-v="basic"]', tap);
  await shot(p, name + '-03-teoreticka');
  await press(p, '[data-dw-volba="role"] [data-v="none"]', tap);
  await press(p, '[data-dw-volba="tol-kind"] [data-v="dev"]', tap);
  await press(p, '[data-dw-volba="tol-form"] [data-v="mm"]', tap);
  ok(/−0,05[^]*−0,1/.test((await texts(p)).join(' ')), `${name}: tolerance −0,05/−0,1 na listu`);
  await press(p, '[data-dw-sign="lower"]', tap);
  ok(await p.locator('[data-dw-tol-err]').isVisible().catch(() => false), `${name}: prohozené meze okno ohlásí`);
  await press(p, '[data-dw-act="tol-swap"]', tap);
  ok(!(await p.locator('[data-dw-tol-err]').count()) && /\+0,1/.test((await texts(p)).join(' ')), `${name}: Prohodit meze → +0,1/−0,05`);
  await press(p, '[data-dw-volba="places"] [data-v="2"]', tap);
  ok((await texts(p)).some((t) => /^50,00/.test(t)), `${name}: dvě desetinná místa`);
  await shot(p, name + '-03-tolerance');
  await close(p, tap);
  });
  // 04 značky
  await part('04', async () => {
  await press(p, '[data-ann-tool="weld"]', tap);
  await click(p, 'front', 0, 0.8, tap); await click(p, 'front', -0.12, 0.62, tap);
  ok(await win(p, 'weld'), `${name}: značka svaru vložená, okno otevřené`);
  await press(p, '[data-dw-volba="weld-kind"] [data-v="V"]', tap);
  await press(p, '[data-dw-volba="weld-kind"] [data-v="fillet"]', tap);
  await fill(p, '[data-dw-num="weld-size"]', '5');
  await press(p, '[data-dw-check="weld-allAround"]', tap);
  ok((await texts(p)).some((t) => /a5/.test(t)), `${name}: svar a5`);
  await shot(p, name + '-04-svar');
  await close(p, tap);
  await press(p, '[data-ann-tool="edge"]', tap);
  await click(p, 'front', 1, 0.2, tap); await click(p, 'front', 1.12, 0.1, tap);
  ok(await win(p, 'edge'), `${name}: stav hrany vložený`);
  await press(p, '[data-dw-volba="edge"] [data-v="+0,3"]', tap);
  ok((await texts(p)).some((t) => /\+0,3/.test(t)), `${name}: otřep +0,3 na listu`);
  await close(p, tap);
  });
  // 05 změna modelu a vazba na 3D
  await part('05', async () => {
  await run(p, 'upravit "Kvádr 1" size=100;40;50'); await calc(p); await p.waitForTimeout(1200); await calc(p); // list se po změně modelu počítá dvakrát (model, značky)
  const rc = p.locator('[data-drawing-recompute], [data-outdated-recompute], button:has-text("Přepočítat výkres")').filter({ visible: true }).first();
  if (await rc.isVisible().catch(() => false)) { if (tap) await rc.tap(); else await rc.click(); await calc(p); }
  ok(await p.locator('[data-sheet-changes]').isVisible().catch(() => false) && /80 → 100|80.*→.*100/s.test(await p.locator('[data-sheet-changes]').innerText()), `${name}: změna modelu 80 → 100 je na listu označená`);
  await shot(p, name + '-05-zmena');
  await press(p, '[data-changes-done]', tap);
  ok(!(await p.locator('[data-sheet-changes]').count()), `${name}: vzato na vědomí`);
  await clickText(p, /^100$/, tap);
  await press(p, '[data-dw-act="show3d"]', tap);
  await p.waitForFunction(() => !document.querySelector('[data-drawing-workspace]'), null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  ok(/označeno v modelu/.test(await p.evaluate(() => document.body.innerText)), `${name}: kóta 100 označená v modelu`);
  await shot(p, name + '-05-model');
  ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
  if (!tap) {
    await p.getByText('Kvádr 1', { exact: true }).first().click({ button: 'right' });
    await p.getByText('Ukázat na výkrese', { exact: true }).first().click();
    await settle(p);
    await p.waitForTimeout(1200);
    ok(Number(await p.locator('[data-ann-selection]').getAttribute('data-ann-selection').catch(() => 0)) >= 1, `${name}: prvek modelu našel své kóty na výkrese`);
    await shot(p, name + '-05-zpet');
  }
  });
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [n, o, t] of [['PC', {}, false], ['telefon', PHONE, true]]) {
    if (process.env.ONLY && process.env.ONLY !== n) continue;
    try { await flow(b, n, o, t); } catch (e) { ok(false, `${n}: ${String(e).slice(0, 600)}`); for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: S + n + '-chyba.png' }).catch(() => {}); for (const c of b.contexts()) await c.close(); }
  }
  await b.close();
  console.log(failed() ? `NEPROŠLO ${failed()}` : 'VŠE OK');
})();
