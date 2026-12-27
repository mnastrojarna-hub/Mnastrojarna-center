// Vlna 27, doplňky výkresu z modelu 4 jen klikáním (PC 1500×950, telefon 390×844):
//  01 délka oblouku nástrojem, odsazení a desetinná místa; poloměr ↔ zalomený ↔ délka oblouku v okně kóty
//  02 více kót: do jedné řady, řady nad sebou s rozestupem
//  03 úhel a rozteč šraf jednoho řezu, zpět podle listu
//  04 revizní obláček dvěma kliky, písmeno revize
//  06 rozložený pohled sestavy tlačítkem, mezery, směr, zpět
//  05 složený rámeček geometrické tolerance: přidat řádek, společná a vlastní značka, odebrat
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-doplnky4.e2e.cjs <složka>
const { chromium, GL, ok, PHONE, openCad, run, settle, texts, press, calc, at, click, clickText, shot, win, fill, close, failed } = require('./lib/vykres27.cjs');
const DIL = ['nový díl "Segment"', 'skica XZ', 'čára 160 40 160 0 0 0 0 40', 'oblouk 0 40 80 60 160 40', 'vysunout 40', 'materiál 1.0570', 'výkres A3 na šířku měřítko 1:1 řez YZ X=40', 'výkres revize B "změna poloměru"',
  'výkres kóta vodorovná pohled přední 0 0 40 0 odsazení 14', 'výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 22', 'výkres kóta poloměr pohled přední střed 80 -110 r 170 úhel 78'].join('\n');
const ASM = ['nový díl "Deska"', 'kvádr 80 60 20', 'díra 20 skrz v 40 30', 'materiál 1.0570', 'nový díl "Pouzdro"', 'válec 20 26', 'díra 12 skrz v 0 0', 'materiál 1.0570', 'nový díl "Čep"', 'válec 12 50', 'materiál 1.0570',
  'nová sestava "Uložení"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Pouzdro" v 40 30 0', 'vložit "Čep" v 40 30 0', 'výkres A3 na šířku pohledy přední,horní,iso'].join('\n');
/** otisk kresby listu */
const paths = (p) => p.evaluate(() => { let h = 0; for (const c of document.querySelector('[data-sheet] div > svg').innerHTML.replace(/class="[^"]*"/g, '')) h = (h * 31 + c.charCodeAt(0)) | 0; return h; });
const dimsY = (p, re) => p.evaluate((s) => [...document.querySelectorAll('[data-sheet] div > svg text')].filter((t) => new RegExp(s).test(t.textContent.trim())).map((t) => Math.round(t.getBoundingClientRect().top)), re);

async function flow(b, name, o, tap) {
  const p = await openCad(b, o);
  await run(p, DIL);

  await settle(p);
  const part = async (id, fn) => {
    try { await fn(); } catch (e) {
      ok(false, `${name} ${id}: ${String(e).slice(0, 400)}`);
      await shot(p, `${name}-4${id}-chyba`);
      await close(p, tap).catch(() => {});
    }
  };
  const has = async (re) => (await texts(p)).some((t) => re.test(t));
  await part('01', async () => {
    await press(p, '[data-ann-tool="arclen"]', tap);
    // vrchol oblouku = horní okraj pohledu uprostřed
    await click(p, 'front', 0.5, 0.004, tap); await calc(p);
    ok(await has(/^166[,.]59$/) && await win(p, 'arclen'), `${name}: délka oblouku jedním klikem a její okno`);
    await fill(p, '[data-dw-num="arc-offset"]', '12,5'); await calc(p);
    ok(/12[,.]5/.test(await p.locator('[data-dw-num="arc-offset"]').inputValue()), `${name}: odsazení s desetinnou čárkou`);
    await press(p, '[data-dw-volba="places"] [data-v="1"]', tap); await calc(p);
    ok(await has(/^166[,.]6$/), `${name}: jedno desetinné místo`);
    await shot(p, name + '-41-oblouk');
    await press(p, '[data-dw-win="arclen"] [data-dw-act="delete"]', tap); await calc(p);
    ok(!(await has(/^166/)), `${name}: kóta oblouku smazaná`);
    await clickText(p, /^R170/, tap);
    const n = await paths(p);
    await press(p, '[data-dw-volba="rad-form"] [data-v="bend"]', tap); await calc(p);
    ok((await paths(p)) !== n && await has(/^R170/), `${name}: zalomený poloměr`);
    await shot(p, name + '-41-zalomeny');
    await press(p, '[data-dw-volba="rad-form"] [data-v="arclen"]', tap); await calc(p);
    ok(await has(/^166[,.]59$/) && !(await has(/^R170/)), `${name}: poloměr přepnutý na délku oblouku`);
    await close(p, tap);
  });
  await part('02', async () => {
    if (tap) {
      // telefon: podržet prst a táhnout rámeček přes obě kóty
      const a = await at(p, 'front', 0.85, 1.43); const c = await at(p, 'front', 0.03, 1.19); // zprava doleva = i protnuté
      const cdp = await p.context().newCDPSession(p);
      const f = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: q[0], y: q[1] }] });
      await f('touchStart', a); await p.waitForTimeout(800);
      for (let i = 1; i <= 15; i++) { await f('touchMove', [a[0] + ((c[0] - a[0]) * i) / 15, a[1] + ((c[1] - a[1]) * i) / 15]); await p.waitForTimeout(16); }
      await f('touchEnd'); await p.waitForTimeout(500);
    } else {
      await clickText(p, /^40$/, tap); await close(p, tap);
      const box = async (re) => p.evaluate((s) => { const t = [...document.querySelectorAll('[data-sheet] div > svg text')].filter((x) => new RegExp(s).test(x.textContent.trim())).map((x) => x.getBoundingClientRect()); const v = JSON.parse(document.querySelector('[data-sheet]').dataset.views); void v; return t.map((r) => [r.x + r.width / 2, r.y + r.height / 2]); }, re);
      const a0 = await at(p, 'front', 0, 1);
      const low = (l) => l.filter((q) => q[1] > a0[1] && q[0] > a0[0]).sort((x, y) => x[1] - y[1])[0];
      const q1 = low(await box('^40$')); const q2 = low(await box('^80$'));
      await p.mouse.click(q1[0], q1[1]); await p.waitForTimeout(300);
      await p.keyboard.down('Control'); await p.mouse.click(q2[0], q2[1]); await p.keyboard.up('Control'); await p.waitForTimeout(400);
    }
    ok(await win(p, 'multi'), `${name}: okno více vybraných kót`);
    const y0 = Math.max(...(await dimsY(p, '^80$'))) - Math.max(...(await dimsY(p, '^40$')));
    await shot(p, name + '-42-vyber');
    await press(p, '[data-dw-volba="dims-align"] [data-v="row"]', tap); await calc(p);
    const low = async (re) => (await dimsY(p, re));
    const same = async () => { const [a, c] = [await low('^40$'), await low('^80$')]; return a.some((x) => c.some((y) => Math.abs(x - y) <= 1)); };
    ok(await same(), `${name}: kóty 40 a 80 v jedné řadě (předtím rozdíl ${y0})`);
    await fill(p, '[data-dw-num="dims-step"]', '9,5');
    await press(p, '[data-dw-volba="dims-align"] [data-v="spread"]', tap); await calc(p);
    await shot(p, name + '-42-rady');
    ok(await win(p, 'multi'), `${name}: řady nad sebou, výběr zůstal`);
    await close(p, tap);
  });
  await part('03', async () => {
    await click(p, 'section', 0.5, 0.5, tap);
    ok(await win(p, 'section'), `${name}: okno řezu`);
    const n0 = await paths(p);
    await fill(p, '[data-dw-num="hatch-angle"]', '30'); await calc(p);
    await fill(p, '[data-dw-num="hatch-step"]', '4,5'); await calc(p);
    ok(/4[,.]5/.test(await p.locator('[data-dw-num="hatch-step"]').inputValue()) && (await paths(p)) !== n0, `${name}: šrafy 30° po 4,5 mm`);
    await shot(p, name + '-43-srafy');
    await press(p, '[data-dw-act="hatch-auto"]', tap); await calc(p);
    ok((await paths(p)) === n0, `${name}: šrafy zpět podle listu`);
    await close(p, tap);
  });
  await part('04', async () => {
    await press(p, '[data-ann-tool="cloud"]', tap);
    await click(p, 'front', 0.6, 0.45, tap); await click(p, 'front', 0.9, 0.85, tap); await calc(p);
    ok(await win(p, 'cloud') && await p.locator('[data-dw-text="cloud-rev"], [data-dw-pole="cloud-rev"], [aria-label="Písmeno revize"]').first().inputValue() === 'B', `${name}: obláček s písmenem poslední revize B`);
    await fill(p, '[aria-label="Písmeno revize"]', 'c'); await calc(p);
    ok(await has(/^C$/), `${name}: písmeno revize změněné na C`);
    await shot(p, name + '-44-oblacek');
    await close(p, tap);
  });
  await part('05', async () => {
    await run(p, 'výkres značka tolerance poloha Ø0,2 A B pohled přední v 80 60 umístit 200 270'.replace(/ umístit.*/, ''));
    await clickText(p, /^Ø0[,.]2$/, tap);
    ok(await win(p, 'gdt'), `${name}: okno tolerance`);
    await press(p, '[data-dw-act="gdt-row-add"]', tap); await calc(p);
    ok(await has(/^Ø0[,.]1$/), `${name}: druhý řádek s poloviční hodnotou`);
    ok(await p.locator('[data-dw-check="gdt-same"]').isChecked(), `${name}: druhý řádek má společnou značku`);
    await shot(p, name + '-45-slozeny');
    await press(p, '[data-dw-check="gdt-same"]', tap); await calc(p);
    ok(await p.locator('[data-dw-volba="gdt-sym"]').isVisible(), `${name}: druhý řádek s vlastní značkou`);
    await press(p, '[data-dw-act="gdt-row1"]', tap);
    await press(p, '[data-dw-act="gdt-row2"]', tap);
    await press(p, '[data-dw-act="gdt-row-del"]', tap); await calc(p);
    ok(!(await has(/^Ø0[,.]1$/)), `${name}: řádek odebraný`);
    await close(p, tap);
  });
  await part('06', async () => {
    await press(p, '[data-drawing-workspace] header button:has-text("Zavřít")', tap); await p.waitForTimeout(500);
    await run(p, ASM);

    await settle(p);
    const h0 = await paths(p);
    await press(p, '[data-dw="explode"]', tap); await calc(p); await p.waitForTimeout(800); await calc(p);
    ok(await win(p, 'iso') && (await paths(p)) !== h0, `${name}: rozložený pohled jedním tlačítkem a okno pohledu`);
    ok((await texts(p)).filter((t) => /^[123]$/.test(t)).length >= 6, `${name}: pozice 1–3 v kusovníku i u dílů`);
    await fill(p, '[data-dw-num="explode"]', '62,5'); await calc(p);
    ok(/62[,.]5/.test(await p.locator('[data-dw-num="explode"]').inputValue()), `${name}: mezery 62,5 %`);
    const h1 = await paths(p);
    await press(p, '[data-dw-volba="explode-axis"] [data-v="X"]', tap); await calc(p);
    ok((await paths(p)) !== h1, `${name}: rozložení po ose X`);
    await press(p, '[data-dw-volba="explode-axis"] [data-v="auto"]', tap); await calc(p);
    await shot(p, name + '-46-rozlozeny');
    await press(p, '[data-dw-volba="explode"] [data-v="off"]', tap); await calc(p);
    ok(!(await p.locator('[data-dw-num="explode"]').count()), `${name}: zpět složená sestava`);
    await close(p, tap);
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
