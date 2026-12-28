// Vlna 27, doplňky výkresu z modelu 6 jen klikáním (PC 1500×950, telefon 390×844):
//  01 vlastní kóta nahradí vygenerovanou kótu téhož rozměru, po smazání se vygenerovaná vrátí
//  02 odsazená řada kót: půdorys uhne (okno kóty, na PC i tažením); když není místo, hláška řekne proč
//  03 hodnota kóty podél čáry a tlačítko Volné místo
//  04 pájený spoj: druh, metoda, pájka
//  05 rozmístění pohledů po ploše listu
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-doplnky6.e2e.cjs <složka>
const { chromium, GL, ok, PHONE, openCad, run, settle, press, calc, at, click, clickText, views, shot, win, fill, close, failed } = require('./lib/vykres27.cjs');
const DIL = ['nový díl "Lišta"', 'kvádr 160 40 40', 'díra 12 skrz v 40 0 20 směr 0 1 0', 'díra 12 skrz v 120 0 20 směr 0 1 0', 'materiál 1.0570', 'výkres A3 na šířku měřítko 1:1 pohledy přední,horní,iso'].join('\n');
const gap = async (p) => { const v = await views(p); return v.find((x) => x.key === 'top').py - v.find((x) => x.key === 'front').py; };
/** hláška, která po chvíli zmizí */
const said = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.body.innerText), re.source, { timeout: 20000 }).then(() => true, () => false);
const textX = (p, s) => p.evaluate((q) => { const t = [...document.querySelectorAll('[data-sheet] div > svg text')].find((x) => x.textContent.trim() === q); return t ? t.getBoundingClientRect().left : null; }, s);

async function flow(b, name, o, tap) {
  const p = await openCad(b, o);
  await run(p, DIL);
  await settle(p);
  const part = async (id, fn) => {
    try { await fn(); } catch (e) {
      ok(false, `${name} ${id}: ${String(e).slice(0, 400)}`);
      await shot(p, `${name}-6${id}-chyba`);
      await close(p, tap).catch(() => {});
    }
  };
  // jen kresba listu – na telefonu je uvnitř i okno značky s náhledem
  const count = (s) => p.evaluate((q) => [...document.querySelectorAll('[data-sheet] div > svg text')].filter((t) => t.textContent.trim() === q && !t.closest('[data-dw-win]')).length, s);
  await part('01', async () => {
    ok((await count('160')) === 1, `${name}: vygenerovaná kóta 160 je na listu jednou`);
    await press(p, '[data-ann-tool="dim"]', tap);
    await click(p, 'front', 0, 1, tap); await click(p, 'front', 1, 1, tap); await click(p, 'front', 0.5, 1.45, tap); await calc(p);
    await p.keyboard.press('Enter'); // malé okno vložené kóty
    ok((await count('160')) === 1, `${name}: vlastní kóta 160 nahradila vygenerovanou`);
    await shot(p, name + '-61-jednou');
    await press(p, '[data-ann-tool="dim"]', tap).catch(() => {});
    if (await p.locator('[data-ann-tool="dim"][aria-pressed="true"]').count()) await press(p, '[data-ann-tool="dim"]', tap);
    await clickText(p, /^160$/, tap);
    ok(await win(p, 'dim'), `${name}: okno kóty`);
    await press(p, '[data-dw-win="dim"] [data-dw-act="delete"]', tap); await calc(p);
    ok((await count('160')) === 1, `${name}: po smazání se vygenerovaná kóta 160 vrátila`);
  });
  await part('02', async () => {
    const g0 = await gap(p);
    await clickText(p, /^160$/, tap);
    await fill(p, '[data-dw-num="offset"]', '42,5'); await calc(p); await p.waitForTimeout(1200); await calc(p);
    const g1 = await gap(p);
    ok(g1 > g0 + 3, `${name}: půdorys uhnul řadě kót (${g0.toFixed(1)} → ${g1.toFixed(1)} mm)`);
    await shot(p, name + '-62-rada');
    await fill(p, '[data-dw-num="offset"]', '190');
    ok(await said(p, /list pro ni nemá místo/), `${name}: řada bez místa – hláška řekne proč`);
    await calc(p);
    await shot(p, name + '-62-nejde');
    await fill(p, '[data-dw-num="offset"]', '21'); await calc(p); await p.waitForTimeout(1200); await calc(p);
    ok(Math.abs((await gap(p)) - g0) < 3, `${name}: řada zpět u pohledu – půdorys se vrátil`);
    await close(p, tap);
    if (!tap) {
      const c = await p.evaluate(() => { const t = [...document.querySelectorAll('[data-sheet] div > svg text')].find((x) => x.textContent.trim() === '160').getBoundingClientRect(); return [t.left + t.width / 2, t.top + t.height / 2]; });
      const t = await at(p, 'top', 0.5, 0.6);
      await p.mouse.move(c[0], c[1]); await p.mouse.down(); await p.mouse.move(c[0], (c[1] + t[1]) / 2, { steps: 6 }); await p.mouse.move(c[0], t[1], { steps: 6 }); await p.mouse.up();
      await p.waitForTimeout(1200); await calc(p);
      const y = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] div > svg text')].find((x) => x.textContent.trim() === '160').getBoundingClientRect().bottom);
      ok(y < (await at(p, 'top', 0.5, 0))[1], `${name}: řada přetažená do půdorysu – půdorys uhnul`);
      await shot(p, name + '-62-tazeni');
      await close(p, tap);
    }
  });
  await part('03', async () => {
    await clickText(p, /^80$/, tap);
    const x0 = await textX(p, '80');
    await fill(p, '[data-dw-num="slide"]', '15,5'); await calc(p);
    const x1 = await textX(p, '80');
    ok(x1 > x0 + 8, `${name}: hodnota posunutá podél čáry vpravo`);
    ok(/15[,.]5/.test(await p.locator('[data-dw-num="slide"]').inputValue()), `${name}: posun s desetinnou čárkou`);
    await shot(p, name + '-63-posun');
    await press(p, '[data-dw-act="slide-auto"]', tap); await calc(p);
    ok((await textX(p, '80')) < x1 - 8, `${name}: Volné místo vrátilo hodnotu ke středu`);
    await close(p, tap);
  });
  await part('04', async () => {
    await press(p, '[data-ann-tool="weld"]', tap);
    await click(p, 'front', 1, 0.3, tap); await click(p, 'front', 1.12, -0.25, tap); await calc(p);
    ok(await win(p, 'weld'), `${name}: okno svaru`);
    await press(p, '[data-dw-volba="weld-kind"] [data-v="surface"]', tap); await calc(p);
    ok((await count('912')) === 1, `${name}: pájený plošný spoj s metodou 912`);
    await press(p, '[data-dw-volba="weld-braze"] [data-v="916"]', tap); await calc(p);
    await fill(p, '[aria-label="Pájka"]', 'Ag 156'); await calc(p);
    ok((await count('916/Ag 156')) === 1, `${name}: metoda a pájka ve vidličce`);
    await shot(p, name + '-64-pajeny');
    await press(p, '[data-dw-volba="weld-kind"] [data-v="fillet"]', tap); await calc(p);
    ok((await count('a5')) === 1 && !(await count('916/Ag 156')), `${name}: zpět koutový svar s velikostí`);
    await press(p, '[data-dw-win="weld"] [data-dw-act="delete"]', tap); await calc(p);
  });
  await part('05', async () => {
    if (await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) await press(p, '[data-drawing-panel-open]', tap);
    const x = async () => (await views(p)).find((q) => q.key === 'front').px;
    const x1 = await x();
    await press(p, '[data-balance]', tap); await calc(p);
    const x0 = await x();
    ok(x0 < x1 - 3, `${name}: bez vyvážení stojí pohledy vlevo (${x1.toFixed(1)} → ${x0.toFixed(1)} mm)`);
    await press(p, '[data-balance]', tap); await calc(p);
    ok(Math.abs((await x()) - x1) < 0.5, `${name}: vyvážené rozmístění zpět`);
    await shot(p, name + '-65-rozmisteni');
  });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  const only = process.env.ONLY;
  if (only !== 'tel') await flow(b, 'PC', {}, false);
  if (only !== 'pc') await flow(b, 'telefon', PHONE, true);
  await b.close();
  console.log(failed() ? 'NEPROŠLO' : 'VŠE OK');
})();
