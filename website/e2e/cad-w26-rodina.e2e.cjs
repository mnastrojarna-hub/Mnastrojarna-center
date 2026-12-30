// Vlna 26 (R26) – rodina souborů dílu a sestavy: karty, pruh Model → STEP → Výkres → PDF → DXF, automatický přepis a pojistky.
// PC 1500×950 i telefon 390×844, syntetické díly. Soubory jsou v paměti stránky (w26rodina/lib.cjs), skutečný dialog automatizace neotevře.
//  01 karty dílů stojí za svou sestavou, výkres nemá vlastní kartu, cesta Sestava › Podsestava › Díl
//  02 klik na to, co není, soubor vytvoří; stavy jsou aktuální
//  03 přepnutí model ↔ výkres zachová zvětšení a posun listu
//  04 změna modelu: STEP i PDF se po chvíli samy přepíšou do týchž souborů
//  05 změna výkresu: přepíše se jen PDF, STEP ne
//  06 „Změnit i model?“ z kóty; jen text model nezmění
//  07 povolení odmítnuté: nic se samo nepřepíše, zůstane jedno tlačítko a původní soubor se nezmění
//  08 soubor změněný jinde se bez dotazu nepřepíše
//  09 vydaný výkres se nepřepíše, program nabídne revizi
//  10 vypnutá automatika; příkaz „rodina aktualizovat“
//  11 změna dílu se nabídne sestavě a převezme
//  12 klávesy pro kartu, člena a úroveň výš; zavření s jedním dotazem
//  13 STEP změněný jiným programem se nabídne jako nový tvar, název a výkres zůstanou
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w26-rodina.e2e.cjs <složka> [pc|telefon]
const { chromium } = require('playwright');
const fs = require('fs');
const { GL, PHONE, ASM, openCad, run, settle, state } = require('./w26rodina/lib.cjs');
const S = (process.argv[2] || '/tmp/e2e-w26-rodina').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok: ' : 'FAIL: ') + m + (c || x === undefined ? '' : ` – ${JSON.stringify(x)}`)); if (!c) { fails++; process.exitCode = 1; } };

const until = async (p, fn, arg, ms = 40000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const member = (p, id, st, ms) => until(p, ([i, s]) => document.querySelector(`[data-member="${i}"]`)?.dataset.state === s, [id, st], ms);
const writes = (p) => p.evaluate(() => [...window.__writes]);
const clear = (p) => p.evaluate(() => { window.__writes.length = 0; });
const perm = (p, v) => p.evaluate((x) => { window.__perm = x; }, v);
const sheetBox = (p) => p.evaluate(() => { const r = document.querySelector('[data-sheet] svg').getBoundingClientRect(); return [r.x, r.y, r.width].map((v) => Math.round(v)); });
const near = (a, b, d = 3) => a.every((v, i) => Math.abs(v - b[i]) <= d);

async function suite(b, name, opts) {
  const tap = !!opts.hasTouch;
  const p = await openCad(b, BASE, { fs: true, ...opts });
  const hit = async (l) => { const e = typeof l === 'string' ? p.locator(l).first() : l; await e.scrollIntoViewIfNeeded(); if (tap) await e.tap(); else await e.click(); };
  const answer = async (re) => { const d = p.getByRole('button', { name: re }).last(); await d.waitFor({ state: 'visible', timeout: 15000 }); await hit(d); await p.waitForTimeout(400); };
  const N = (m) => `${name}: ${m}`;
  const log = await run(p, ASM);
  ok(!/^✗/m.test(log), N('syntetická sestava postavena'), log.match(/^✗.*/m)?.[0]);

  ok(/auto=off/.test(await run(p, 'rodina', 'json')) || !/auto=on/.test(await run(p, 'rodina')), N('00 automatický přepis je výchozí vypnutý'));
  await run(p, 'rodina automatika zapnout'); // výchozí je vypnuto (BD28-16), tahle zkouška hlídá zapnutou automatiku

  // 01
  await run(p, 'záložka "Deska"\nvýkres A4');
  if (!(await p.locator('[data-drawing-workspace]').count())) await hit('[data-member="drawing"]');
  await settle(p);
  let s = await state(p);
  if (!tap) {
    const names = s.cards.map((c) => c[0]);
    ok(names[0] === 'Přípravek' && names.indexOf('Deska') > names.indexOf('Spodek') && !names.some((n) => /Výkres/.test(n)), N('01 karty dílů stojí za svou sestavou, výkres nemá vlastní kartu'), s.cards);
    ok(s.cards.filter((c) => c[2]).length === 1 && s.cards.find((c) => c[2])[0] === 'Deska', N('01 aktivní je právě jedna karta'), s.cards);
    ok(s.path.join('>') === 'Přípravek>Spodek', N('01 cesta Sestava › Podsestava'), s.path);
  } else {
    const h = await p.evaluate(() => ({ strip: document.querySelector('[data-family-phone]').getBoundingClientRect().height, small: [...document.querySelectorAll('[data-family-phone] button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && Math.min(r.height, r.width) < 43.5; }).map((e) => e.getAttribute('aria-label') || e.textContent), wide: document.documentElement.scrollWidth }));
    ok(h.strip <= 60, N('01 pruh nebere víc než jeden řádek'), h);
    ok(!h.small.length && h.wide <= 391, N('01 cíle mají aspoň 44 px a stránka se neposouvá do strany'), h);
  }
  ok(s.view === 'drawing' && s.members.pdf === 'none', N('01 pruh ukazuje výkres a chybějící PDF'), s);

  // 02
  await hit('[data-member="pdf"]');
  ok(await member(p, 'pdf', 'current'), N('02 klik na PDF soubor vytvořil'));
  await hit('[data-member="step"]');
  ok(await member(p, 'step', 'current'), N('02 klik na STEP soubor vytvořil'));
  const made = await p.evaluate(() => Object.fromEntries(Object.entries(window.__files).map(([k, v]) => [k, v.data.size])));
  ok(made['Deska.step'] > 1000 && made['Deska_vykres.pdf'] > 1000, N('02 soubory mají obsah'), made);
  ok((await state(p)).members.drawing === 'current', N('02 export výkresu nehlásí jako zastaralý'));

  // 03
  if (!tap) {
    const box = await p.locator('[data-sheet]').boundingBox();
    await p.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(120); }
    await p.waitForTimeout(500);
  }
  const b0 = await sheetBox(p);
  await hit('[data-member="model"]');
  await p.waitForTimeout(900);
  ok(!(await p.locator('[data-drawing-workspace]').count()) && (await state(p)).view === 'model', N('03 klik na Model přešel na model'));
  await hit('[data-member="drawing"]');
  await settle(p);
  const b1 = await sheetBox(p);
  ok(near(b0, b1), N('03 návrat na výkres zachoval zvětšení a posun'), [b0, b1]);

  // 04
  await hit('[data-member="model"]');
  await clear(p);
  await run(p, 'kvádr 20 20 30 v 0 0 0');
  ok(await until(p, () => window.__writes.includes('Deska.step') && window.__writes.includes('Deska_vykres.pdf'), undefined, 90000), N('04 po změně modelu se STEP i PDF samy přepsaly do týchž souborů'), await writes(p));
  ok((await member(p, 'step', 'current')) && (await member(p, 'pdf', 'current')), N('04 po přepisu jsou soubory aktuální'), await state(p));

  ok(!(await p.locator('[data-export-list]').count()), N('04 samotný přepis neotevře seznam exportů přes model'));
  if (tap) { const low = await p.evaluate(() => [...document.querySelectorAll('[data-family-phone] button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && Math.min(r.height, r.width) < 43.5; }).map((e) => e.textContent)); ok(!low.length, N('04 i tlačítka po exportu mají aspoň 44 px'), low); }

  // 05
  await clear(p);
  await run(p, 'výkres poznámka "Srazit hrany"');
  ok(await until(p, () => window.__writes.includes('Deska_vykres.pdf'), undefined, 90000), N('05 po změně výkresu se přepsalo PDF'), await writes(p));
  await p.waitForTimeout(1500);
  ok(!(await writes(p)).includes('Deska.step') && (await state(p)).members.step === 'current', N('05 změna výkresu nesáhla na STEP'), await writes(p));

  // 06
  if (!tap) {
    if (!(await p.locator('[data-drawing-workspace]').count())) await hit('[data-member="drawing"]');
    await settle(p);
    const vol = () => p.evaluate(() => JSON.stringify(window.mcad.getDocument().features.map((f) => f.size || null)));
    const v0 = await vol();
    const open80 = async () => {
      const ids = await p.evaluate(() => [...document.querySelectorAll('[data-dim-value-open]')].map((e) => [e.dataset.dimValueOpen, e.closest('li,div')?.innerText || '']));
      for (const [id] of ids) {
        const l = p.locator(`[data-dim-value-open="${id}"]`);
        await l.scrollIntoViewIfNeeded(); await l.click(); await p.waitForTimeout(200);
        if ((await p.locator('[data-dim-value-input]').inputValue()) === '80') return true;
        await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      }
      return false;
    };
    ok(await open80(), N('06 u kóty 80 se otevře „Změnit i model?“'));
    await p.screenshot({ path: `${S}${name}-06-dotaz.png` });
    if (await p.locator('[data-dim-value]').count()) {
      await p.locator('[data-dim-value-input]').fill('82,5');
      await p.locator('[data-dim-value-text]').click(); await p.waitForTimeout(500);
      ok((await vol()) === v0, N('06 „Jen text na výkrese“ model nezměnil'), await vol());
      await p.keyboard.press('Control+z'); await p.waitForTimeout(800);
      ok(await open80(), N('06 po Zpět má kóta zase hodnotu modelu'));
      await p.locator('[data-dim-value-input]').fill('82,5');
      await p.locator('[data-dim-value-model]').click();
      ok(await until(p, () => window.mcad.getDocument().features.some((f) => JSON.stringify(f.size || '').includes('82.5'))), N('06 „Změnit i model“ změnil rozměr v modelu, čárka platí'), await vol());
      await settle(p);
      ok(await until(p, () => [...document.querySelectorAll('[data-sheet] svg text')].some((t) => /^82[,.]5$/.test(t.textContent.trim()))), N('06 výkres ukazuje nový rozměr'));
    }
    ok((await member(p, 'step', 'current', 90000)) && (await member(p, 'pdf', 'current', 90000)), N('06 soubory se po změně z výkresu dorovnaly'), await state(p));
  }

  // 07
  await perm(p, 'denied');
  await clear(p);
  await run(p, 'kvádr 10 10 40 v 60 40 0');
  await p.waitForTimeout(9000);
  ok(!(await writes(p)).length && (await state(p)).members.step === 'stale' && (await state(p)).members.pdf === 'stale', N('07 bez povolení se nic nepřepsalo a soubory jsou zastaralé'), await state(p));
  await p.screenshot({ path: `${S}${name}-07-zastarale.png` });
  if (!tap) ok(/\(3\)/.test(await p.locator('[data-family-update]').innerText()), N('07 jedno tlačítko „Aktualizovat vše (3)“: výkres, STEP a PDF'));
  await perm(p, 'granted');

  // 08
  await p.evaluate(() => window.__touch('Deska_vykres.pdf', 'jiny program'));
  await clear(p);
  await run(p, 'materiál 1.2842');
  ok(await until(p, () => window.__writes.includes('Deska.step'), undefined, 90000), N('08 po povolení se STEP dorovnal sám'), await writes(p));
  await p.waitForTimeout(5000);
  ok(!(await writes(p)).includes('Deska_vykres.pdf') && (await p.evaluate(() => window.__files['Deska_vykres.pdf'].data.text())) === 'jiny program', N('08 PDF změněné jiným programem zůstalo netknuté'), await writes(p));
  await run(p, 'rodina aktualizovat');
  await answer(/^Nepřepisovat$/);
  await p.waitForTimeout(1500);
  ok((await p.evaluate(() => window.__files['Deska_vykres.pdf'].data.text())) === 'jiny program', N('08 po „Nepřepisovat“ zůstal cizí obsah'));
  await run(p, 'rodina aktualizovat');
  await answer(/^Přepsat$/);
  ok(await member(p, 'pdf', 'current', 90000), N('08 po „Přepsat“ je PDF aktuální'), await state(p));

  // 09
  await run(p, 'výkres dokótovat\nvýkres vydat A');
  await run(p, 'rodina aktualizovat');
  await member(p, 'pdf', 'current', 90000);
  const issued = await p.evaluate(() => window.mcad.getDocument().drawings[0].issued?.rev);
  ok(issued === 'A', N('09 výkres vydaný jako rev. A'), issued);
  await clear(p);
  await run(p, 'válec 8 60 v 10 10 0');
  ok(await until(p, () => window.__writes.includes('Deska.step'), undefined, 90000), N('09 STEP se po změně modelu přepsal'), await writes(p));
  await p.waitForTimeout(4000);
  ok(!(await writes(p)).includes('Deska_vykres.pdf'), N('09 PDF vydaného výkresu se samo nepřepsalo'), await writes(p));
  ok((await state(p)).members.pdf === 'revision' || (await state(p)).members.drawing === 'revision', N('09 pruh nabízí novou revizi'), await state(p));
  await p.screenshot({ path: `${S}${name}-09-revize.png` });
  if (!tap) {
    await hit('[data-family-update]');
    await p.waitForSelector('[data-link-dialog="ready"] [data-link-row]', { timeout: 60000 });
    await answer(/^Teď ne$/);
    ok((await p.evaluate(() => window.mcad.getDocument().drawings[0].issued.rev)) === 'A' && !(await writes(p)).includes('Deska_vykres.pdf'), N('09 bez souhlasu zůstala vydaná revize i soubor'));
  }

  // 10
  await run(p, 'rodina automatika vypnout');
  await clear(p);
  await run(p, 'kvádr 5 5 50 v 30 50 0');
  await p.waitForTimeout(8000);
  ok(!(await writes(p)).length && (await state(p)).members.step === 'stale', N('10 vypnutá automatika nic nepřepsala'), await writes(p));
  await run(p, 'rodina automatika zapnout');
  ok(await until(p, () => window.__writes.includes('Deska.step'), undefined, 90000), N('10 po zapnutí se soubor dorovnal'), await writes(p));

  // 11
  await run(p, 'rodina přejít nahoru');
  await p.waitForTimeout(1500);
  const offer = p.locator('[data-family-take]');
  if (tap && !(await offer.count())) { await run(p, 'sestava obnovit vše'); } else {
    ok((await offer.count()) === 1, N('11 sestava nabízí převzít změny dílu'));
    if (await offer.count()) await hit(offer.first());
  }
  await p.waitForTimeout(3500);
  ok(await p.evaluate(() => window.mcad.getDocument().components.some((c) => c.source.doc && c.source.doc.features.length > 4)), N('11 sestava převzala změněný díl'));
  ok(!(await p.locator('[data-family-take]').count()), N('11 po převzetí nabídka zmizela'));

  // 13 – STEP změněný jiným programem = nový tvar dílu (tady tvar jiného dílu zapsaný přes jeho soubor)
  if (!tap) {
    await run(p, 'záložka "Kolík"\nvýkres A4');
    await run(p, 'rodina přejít model');
    const f0 = await p.evaluate(() => Object.keys(window.__files));
    await hit('[data-member="step"]');
    ok(await member(p, 'step', 'current', 60000), N('13 STEP druhého dílu vytvořen'));
    const own = await p.evaluate((o) => Object.keys(window.__files).find((k) => !o.includes(k)), f0);
    await run(p, 'záložka "Pouzdro"');
    const f1 = await p.evaluate(() => Object.keys(window.__files));
    await hit('[data-member="step"]');
    await member(p, 'step', 'current', 60000);
    const other = await p.evaluate((o) => Object.keys(window.__files).find((k) => !o.includes(k)), f1);
    await run(p, 'záložka "Kolík"');
    await p.evaluate(async ([a, c]) => { window.__touch(a, await window.__files[c].data.text()); window.dispatchEvent(new Event('focus')); }, [own, other]);
    await answer(/^Načíst nový tvar$/);
    ok(await until(p, () => { const d = window.mcad.getDocument(); return d.name === 'Kolík' && d.features.length === 1 && d.features[0].type === 'import' && d.drawings?.length === 1; }), N('13 nový tvar načtený, název a výkres dílu zůstaly'), await p.evaluate(() => { const d = window.mcad.getDocument(); return [d.name, d.features.map((x) => x.type), d.drawings?.length]; }));
    ok(await member(p, 'step', 'current', 30000), N('13 soubor po načtení odpovídá modelu'), await state(p));
    ok(/25/.test((await run(p, 'stav')).match(/Rozměry:.*/)?.[0] || ''), N('13 rozměry jsou z načteného souboru'));
  }

  // 12 – posun karet na úzkém okně zůstane, kam ho člověk dal (šipky ‹ › ho nevracejí)
  if (!tap) {
    const size = p.viewportSize();
    await p.setViewportSize({ width: 1000, height: size.height }); await p.waitForTimeout(500);
    await run(p, 'záložka "Přípravek"'); await p.waitForTimeout(500);
    const row = p.locator('[role=tablist]').first();
    await row.evaluate((e) => { e.scrollLeft = e.scrollWidth; }); await p.waitForTimeout(700);
    const r = await row.evaluate((e) => [Math.round(e.scrollLeft), e.scrollWidth - e.clientWidth]);
    ok(r[1] > 20 && r[0] >= r[1] - 25, N('12 posunuté karty zůstaly posunuté'), r);
    // dlouhý stav v horní liště kartám místo nevezme a lišta nepřeteče
    const fit = await p.evaluate(() => { const h = document.querySelector('header'); return [document.querySelector('[role=tablist]').clientWidth, h.scrollWidth - h.clientWidth]; });
    ok(fit[0] >= 80 && fit[1] <= 1, N('12 karty mají v liště místo'), fit);
    await p.setViewportSize(size); await p.waitForTimeout(500);

    const act = async () => (await state(p)).cards.find((c) => c[2])[0];
    const a0 = await act();
    await p.keyboard.press('Alt+PageDown'); await p.waitForTimeout(1200);
    const a1 = await act();
    await p.keyboard.press('Alt+PageUp'); await p.waitForTimeout(1200);
    ok(a0 !== a1 && (await act()) === a0, N('12 Alt+Page Down / Up přepíná karty'), [a0, a1]);
    await run(p, 'záložka "Deska"'); await p.waitForTimeout(800);
    const v0 = (await state(p)).view;
    await p.keyboard.press('Alt+Shift+PageDown'); await p.waitForTimeout(2500);
    ok((await state(p)).view !== v0, N('12 Alt+Shift+Page Down přepíná model a výkres'));
    await p.keyboard.press('Alt+Home'); await p.waitForTimeout(1200);
    ok((await act()) !== 'Deska', N('12 Alt+Home jde o úroveň výš'), await act());
    const n = (await state(p)).cards.length;
    const card = p.locator('[data-card="Deska"]').first();
    await card.scrollIntoViewIfNeeded(); await card.click({ button: 'middle' });
    await answer(/^Zavřít bez uložení$/);
    ok((await state(p)).cards.length === n - 1 && !(await state(p)).cards.some((c) => c[0] === 'Deska'), N('12 zavření karty zavřelo díl i s výkresem po jednom dotazu'), (await state(p)).cards);
  }
  await p.screenshot({ path: `${S}${name}-konec.png` });
  ok(!p.errs.length, N('stránka bez chyb'), p.errs);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  const only = process.argv[3];
  for (const [n, o] of [['pc', {}], ['telefon', PHONE]]) {
    if (only && only !== n) continue;
    try { await suite(b, n, o); } catch (e) { ok(false, `${n}: ${String(e).slice(0, 400)}`); }
  }
  await b.close();
  console.log(fails ? `NEPROŠLO: ${fails}` : 'VŠE PROŠLO');
})();
