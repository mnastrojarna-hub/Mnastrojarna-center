// Vlna 28 (RZ28-02, 04, 05) – vlastní razítko: jen klikáním, PC i mobil.
//  01 okno Vzhled razítka: začít prázdným, sloučit, údaj, vlastní text, vlastní údaj, obrázek, písmo, rámečky, Zpět
//  02 tažení hranice sloupce, uložení jako výchozí firemní šablona, razítko na listu, vlastní údaj v panelu
//  03 vývoz do souboru, vestavěné razítko zpět, dovoz ze souboru
//  04 2D výkres: tatáž šablona v panelu Vzhled stránky
//  06 Nastavení: uložená šablona jde upravit a nová založit bez otevřeného výkresu
//  05 zapnutá placená verze bez účtu: na výkresu pevné razítko MCAD software, okno to řekne a návrh zůstane
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-razitko.e2e.cjs <složka>
const fs = require('fs');
const { chromium, S, GL, ok, PHONE, openCad, run, settle, texts, newDrawing, DIL, press, calc, shot, failed } = require('./lib/vykres27.cjs');
const LOGO = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect x="5" y="5" width="50" height="50" fill="#e03930"/><circle cx="90" cy="30" r="24" fill="#272425"/></svg>');

const cell = async (p, n, tap) => { const l = p.locator(`[data-tl-cell="${n}"]`); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(150); };
const act = (p, id, tap) => press(p, `[data-tl-act="${id}"]`, tap);
const set = async (p, f, v) => { const l = p.locator(`[data-tl-field="${f}"]`); await l.scrollIntoViewIfNeeded(); if ((await l.evaluate((e) => e.tagName)) === 'SELECT') await l.selectOption(v); else { await l.fill(v); if (['size', 'w', 'h'].includes(f)) await l.press('Enter'); } await p.waitForTimeout(200); };
const cells = (p) => p.evaluate(() => [...document.querySelectorAll('[data-tl-cell]')].map((e) => e.getAttribute('aria-label')));
const stamp = (p) => p.evaluate(() => [...document.querySelectorAll('[data-tl-stage] svg text')].map((t) => t.textContent));
const openPanel = async (p, tap) => {
  if (tap && !(await p.locator('[data-title-panel]').isVisible().catch(() => false))) await p.locator('[data-drawing-panel-open], [data-panel-open]').first().tap();
  await p.waitForSelector('[data-title-panel]');
  await p.locator('[data-title-design="sheet"]').scrollIntoViewIfNeeded();
};
const openWin = async (p, tap, mark = 'sheet') => { await press(p, `[data-title-design="${mark}"]`, tap); await p.waitForSelector('[data-title-designer]', { timeout: 30000 }); await p.waitForTimeout(400); };

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await run(p, DIL);
  await newDrawing(p, tap);
  await openPanel(p, tap);
  await openWin(p, tap);
  ok((await cells(p)).length > 10, `${name} 01: okno začne dnešním razítkem`);
  const fit = await p.evaluate(() => { const d = document.querySelector('[role="dialog"]').getBoundingClientRect(); return d.left >= -1 && d.right <= innerWidth + 1 && d.top >= -1 && d.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  ok(fit, `${name} 01: okno se vejde na obrazovku`);
  await shot(p, `${name}-01-zacatek`);
  await p.locator('[data-tl-start]').selectOption('blank');
  await p.waitForTimeout(200);
  ok((await cells(p)).length === 12, `${name} 01: prázdné razítko má 4 × 3 políčka`);
  // sloučení dvou políček: na telefonu tlačítkem Vybrat víc, na počítači tažením
  if (tap) { await cell(p, 'A1', tap); await act(p, 'many', tap); await cell(p, 'B2', tap); } else {
    const [a, c] = [await p.locator('[data-tl-cell="A1"]').boundingBox(), await p.locator('[data-tl-cell="B2"]').boundingBox()];
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 6 }); await p.mouse.up();
  }
  await act(p, 'merge', tap);
  if (tap) await act(p, 'many', tap);
  ok((await cells(p)).length === 9, `${name} 01: čtyři políčka sloučena do jednoho`);
  await cell(p, 'A1', tap);
  await set(p, 'k', 'image');
  await p.locator('[data-tl-image]').setInputFiles({ name: 'znacka.svg', mimeType: 'image/svg+xml', buffer: LOGO });
  await p.waitForSelector('[data-tl-img]', { timeout: 15000 });
  ok(await p.locator('[data-tl-stage] svg image, [data-tl-stage] svg svg').count() > 0, `${name} 01: obrázek je v razítku`);
  await cell(p, 'C1', tap);
  await set(p, 'k', 'number');
  await set(p, 'size', '5');
  await p.locator('[data-tl-field="bold"]').check();
  await set(p, 'font', 'condensed');
  await cell(p, 'D1', tap);
  await set(p, 'k', 'own');
  await set(p, 'own', 'Číslo zakázky');
  await set(p, 'own-value', 'Z-26-118');
  await cell(p, 'C2', tap);
  await set(p, 'k', 'name');
  await cell(p, 'D3', tap);
  await set(p, 'k', 'text');
  await set(p, 'text', 'Kopie jen se souhlasem');
  await p.locator('[data-tl-field="line"]').selectOption('1');
  await press(p, '[data-tl-side="t"]', tap);
  let t = await stamp(p);
  ok(t.includes('0001') && t.includes('Držák') && t.includes('Z-26-118') && t.includes('Číslo zakázky') && t.some((x) => x.includes('Kopie jen')), `${name} 01: náhled ukazuje vlastní údaj i text`);
  ok(/ISO 7200/.test(await p.locator('[data-tl-missing]').innerText()), `${name} 01: okno řekne, které údaje ještě chybí`);
  ok(!/tarif|placen|MCAD software/i.test(await p.locator('[role="dialog"]').innerText()), `${name} 01: bez zapnuté placené verze ani slovo o placení`);
  const n1 = (await cells(p)).length;
  await act(p, 'row+', tap);
  const n2 = (await cells(p)).length;
  await act(p, 'undo', tap);
  ok(n2 > n1 && (await cells(p)).length === n1, `${name} 01: přidaný řádek vrátí Zpět (${n1} → ${n2} → ${n1})`);
  // 02 tažení hranice sloupce úchytem v pravítku
  const w0 = await p.locator('[data-tl-cell="C1"]').evaluate((e) => e.offsetWidth);
  const g = p.locator('[data-tl-grip="c3"]');
  await g.scrollIntoViewIfNeeded();
  const q = await g.boundingBox();
  const [gx, gy] = [q.x + q.width / 2, q.y + q.height / 2];
  if (tap) {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gx, y: gy }] });
    for (const d of [8, 16, 24, 32]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: gx - d, y: gy }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else { await p.mouse.move(gx, gy); await p.mouse.down(); await p.mouse.move(gx - 40, gy, { steps: 8 }); await p.mouse.up(); }
  await p.waitForTimeout(250);
  const w1 = await p.locator('[data-tl-cell="C1"]').evaluate((e) => e.offsetWidth);
  ok(w1 < w0 - 20, `${name} 02: tažením se sloupec zúžil (${w0} → ${w1} px)`);
  await shot(p, `${name}-02-hotovo`);
  await act(p, 'undo', tap);
  ok(Math.abs((await p.locator('[data-tl-cell="C1"]').evaluate((e) => e.offsetWidth)) - w0) < 2, `${name} 02: celé tažení je jeden krok Zpět`);
  await act(p, 'redo', tap);
  const down = p.waitForEvent('download');
  await act(p, 'export', tap);
  const d = await down;
  const file = `${S}${name}-razitko.json`;
  await d.saveAs(file);
  ok(/\.razitko\.json$/.test(d.suggestedFilename()) && JSON.parse(fs.readFileSync(file, 'utf8')).layout.cells.length === n1, `${name} 03: soubor ${d.suggestedFilename()}`);
  await p.locator('[data-tl-name]').fill('Vzorová firma');
  await p.locator('[data-tl-def]').check();
  await press(p, '[data-tl-save] button', tap);
  await p.waitForSelector('[data-title-designer]', { state: 'detached' });
  await calc(p);
  t = await texts(p);
  ok(t.includes('Z-26-118') && t.includes('Kopie jen se souhlasem'), `${name} 02: razítko je na listu`);
  ok((await p.locator('[data-title-template]').inputValue()) === 'own', `${name} 02: panel ukazuje vlastní razítko`);
  await p.locator('[data-title-field="own:Číslo zakázky"]').fill('Z-26-200');
  await calc(p);
  ok((await texts(p)).includes('Z-26-200'), `${name} 02: vlastní údaj jde vyplnit v panelu`);
  if (tap) await p.locator('[data-drawing-panel] .cad-okno-btn, [data-drawing-panel] [data-sheet-close]').first().tap().catch(() => {});
  await shot(p, `${name}-02-list`);
  // 03 zpět vestavěné a dovoz souboru
  await openPanel(p, tap);
  await openWin(p, tap);
  await act(p, 'builtin', tap);
  await calc(p);
  ok(!(await texts(p)).includes('Z-26-200'), `${name} 03: vestavěné razítko zpět`);
  await openWin(p, tap);
  await p.locator('[data-tl-file]').setInputFiles(file);
  await p.waitForFunction((n) => document.querySelectorAll('[data-tl-cell]').length === n, n1, { timeout: 15000 });
  await press(p, '[data-tl-apply] button', tap);
  await calc(p);
  ok((await texts(p)).includes('Kopie jen se souhlasem'), `${name} 03: razítko ze souboru je na listu`);
  // Esc s neuloženou změnou se zeptá
  await openWin(p, tap);
  await act(p, 'col+', tap);
  await p.keyboard.press('Escape');
  ok(await p.locator('[data-tl-ask]').isVisible(), `${name} 03: zavření s rozdělanou změnou se zeptá`);
  await press(p, '[data-tl-ask] button >> nth=1', tap);
  ok(!(await p.locator('[data-title-designer]').count()), `${name} 03: zahozeno`);
  // 04 2D výkres převezme výchozí razítko, stejné okno
  await run(p, '2d nový "Deska 2D"\n2d obdélník 0,0 80,50\n2d rozvržení nové A4\n2d rozvržení nastavit A4');
  const info = await run(p, '2d rozvržení razítko');
  ok(/Vzorová firma/.test(info), `${name} 04: 2D list má výchozí firemní razítko (${info.replace(/\s+/g, ' ').slice(-90)})`);
  if (!tap) {
    await run(p, '2d rozvržení nastavit Rozvržení1');
    await p.locator('[data-draft-workspace] button', { hasText: /^Rozvržení$/ }).first().click();
    await p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Vzhled stránky' }).first().click();
    await p.waitForSelector('[data-pagesetup-panel]');
    await openWin(p, tap, 'draft');
    ok((await cells(p)).some((x) => /Číslo zakázky/.test(x)), `${name} 04: okno 2D výkresu ukazuje totéž razítko`);
    await cell(p, 'D1', tap);
    await set(p, 'own-value', 'Z-2D-7');
    await press(p, '[data-tl-apply] button', tap);
    await p.waitForTimeout(800);
    ok(/Z-2D-7/.test(await p.evaluate(() => JSON.stringify(window.mcad.getDocument()))), `${name} 04: údaj je ve 2D razítku`);
    await shot(p, `${name}-04-2d`);
  }
  await p.keyboard.press('Control+,');
  await p.locator('[role="dialog"] button', { hasText: /^Výkres$/ }).first().click();
  await p.locator('[data-settings-title-tpls]').scrollIntoViewIfNeeded();
  ok(await p.locator('[data-settings-title-tpl="Vzorová firma"]').isVisible(), `${name} 06: Nastavení zná uloženou šablonu`);
  await openWin(p, tap, 'edit');
  ok((await stamp(p)).some((x) => x.includes('Kopie jen')), `${name} 06: šablona z Nastavení jde upravit`);
  await p.keyboard.press('Escape');
  ok(!(await p.locator('[data-title-designer]').count()) && await p.locator('[data-settings-title-tpls]').isVisible(), `${name} 06: Esc zavře jen okno razítka`);
  await openWin(p, tap, 'new');
  await p.locator('[data-tl-name]').fill('Druhá firma');
  await press(p, '[data-tl-save] button', tap);
  ok(await p.locator('[data-settings-title-tpl="Druhá firma"]').isVisible(), `${name} 06: nová šablona je v seznamu`);
  await shot(p, `${name}-06-nastaveni`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

/** zapnutý hlavní vypínač, nikdo přihlášený */
async function free(b) {
  const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
  const on = { init: async (ctx) => { await ctx.addInitScript((u) => { window.__mcadBilling = u; }, BASE); await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: /cad_billing_on/.test(r.request().url()) ? 'true' : 'null' })); } };
  const nc = b.newContext.bind(b);
  b.newContext = async (o) => { const c = await nc(o); await on.init(c); return c; };
  const p = await openCad(b);
  b.newContext = nc;
  await run(p, DIL);
  await newDrawing(p);
  await openPanel(p);
  await openWin(p);
  ok(/součást placeného tarifu/.test(await p.locator('[data-tl-right="fixed"]').innerText()), 'zdarma 05: okno řekne, že vlastní razítko je v placeném tarifu');
  await p.locator('[data-tl-start]').selectOption('blank');
  await cell(p, 'A1');
  await set(p, 'k', 'text');
  await set(p, 'text', 'Moje razítko');
  await press(p, '[data-tl-apply] button');
  await calc(p);
  const t = await texts(p);
  ok(t.includes('MCAD software') && !t.includes('Moje razítko'), 'zdarma 05: na výkresu je pevné razítko MCAD software');
  await openWin(p);
  ok((await stamp(p)).includes('Moje razítko'), 'zdarma 05: návrh v dokumentu zůstal');
  await shot(p, 'zdarma-05');
  ok(!p.errs.length, `zdarma: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  const only = process.env.ONLY;
  for (const [n, o, tap] of [['pc', {}, false], ['mobil', PHONE, true]]) {
    if (only && only !== n) continue;
    try { await flow(b, n, o, tap); } catch (e) {
      ok(false, `${n}: ${String(e).slice(0, 500)}`);
      for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: `${S}${n}-chyba.png` }).catch(() => {});
    }
  }
  if (!only || only === 'zdarma') await free(b).catch((e) => ok(false, `zdarma: ${String(e).slice(0, 500)}`));
  await b.close();
  console.log(failed() ? `✗ ${failed()} chyb` : '✓ vlastní razítko v pořádku');
})();
