// MO28-02, MO28-85, MO28-93, MO28-94 až MO28-97: kus stavby motoru jen myší a klávesnicí – příruba (rovina ze stromu, lomená čára psanými
// body, rotace kolem X, díry na kružnici od konce −X), ložisko z knihovny, sestava s vazbou, stupně volnosti, kusovník, souosost na kužel,
// pole ve stromu sestavy jako jeden řádek (počet, skrytí, zpět), výkres s řezem.
// Spuštění: E2E_BASE=http://127.0.0.1:8971 node e2e/cad-w28-klikani.e2e.cjs <složka>
const L = require('./lib/klik.cjs');
const { ok, step, S } = L.suite('cad-w28-klikani', process.argv[2]);
const near = (a, b, t = 0.02) => Math.abs(a - b) < t;

/** prvek je celý v okně a na jeho středu leží on sám (nic ho nezakrývá) */
const free = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && !!h && (e.contains(h) || h.contains(e)); });
const typed = async (p, t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };

/** profil příruby r 30–80, délka 40 (X −20…20): protíná osu Y, výchozí osa rotace proto má být X */
async function flange(p, k) {
  if (k === 'tel') await L.press(p, p.getByRole('button', { name: 'Správce historie' }));
  await L.press(p, p.locator('[data-tree-plane="XZ"]').first());
  await p.locator('[data-sketch-canvas]').waitFor();
  ok(true, `${k}: klik na rovinu ve stromu otevřel skicu`);
  await L.ribbon(p, 'polyline');
  if (k === 'pc') {
    await p.mouse.move(800, 600);
    for (const t of ['-20;30', '20;30', '20;80', '-20;80', '-20;30']) await typed(p, t);
  }
  return p.locator(k === 'tel' ? '[data-sketch-finish-narrow]' : '[data-sketch-finish]').first();
}

async function pc(b) {
  const p = await L.openCad(b, 'pc');
  const name = p.locator('[aria-label="Název dokumentu"]').first();
  await step('pc-priruba', p, async () => {
    await name.click();
    await typed(p, 'Příruba');
    ok((await L.doc(p)).name === 'Příruba', `pc: první klik do názvu ho vybral, psaní ho přepsalo (${(await L.doc(p)).name})`);
    const fin = await flange(p, 'pc');
    ok(await free(fin), 'pc: Dokončit skicu je celé vidět');
    await fin.click();
    await L.idle(p);
    await L.ribbon(p, 'revolve');
    await L.pickSketches(p);
    await L.idle(p);
    const axis = await p.locator('select', { has: p.locator('option', { hasText: 'Osa X skici' }) }).first().inputValue();
    ok(axis === 'sketchX', `pc: profil přes osu Y nabídl osu X (${axis})`);
    await L.okBtn(p);
    const v = await L.volume(p);
    ok(near(v, 691.15), `pc: rotace má objem ${v} cm³ (π·(8²−3²)·4 = 691,15)`);
    await p.screenshot({ path: S + 'pc-priruba.png' });
  });
  await step('pc-diry', p, async () => {
    await L.ribbon(p, 'holeCircle');
    const d = p.locator('[data-bolt-dialog]');
    await d.waitFor();
    ok((await d.locator('[data-bolt="axis"]').inputValue()).toUpperCase() === 'X', 'pc: díry na kružnici nabídly osu dílu X');
    await d.locator('[data-bolt="side"]').selectOption('-');
    for (const [q, v] of [['d', '10'], ['count', '6']]) await d.locator(`[data-bolt="${q}"]`).fill(v);
    await d.getByLabel('Ø roztečné kružnice', { exact: true }).fill('120');
    await d.locator('[data-bolt="through"]').selectOption('0');
    await d.locator('[data-bolt="depth"]').fill('15');
    await p.getByRole('button', { name: /^Vytvořit díry/ }).click();
    await L.idle(p);
    const v = await L.volume(p);
    ok(near(v, 683.61) && (await L.noErrors(p)), `pc: 6 děr Ø10 hloubky 15 s hrotem 118° od konce −X (691,15 − 7,07 − 0,47), objem ${v} cm³`);
    await p.screenshot({ path: S + 'pc-diry.png' });
  });
  await step('pc-lozisko', p, async () => {
    await p.locator('[data-ribbon]').getByText('Normálie', { exact: true }).first().click();
    const q = p.getByRole('dialog').locator('input').first();
    await q.fill('ložisko 6099');
    await p.locator('[data-lib-missing]').waitFor();
    const add = p.getByRole('button', { name: 'Vložit jako nový díl' });
    ok(await add.isDisabled(), 'pc: ložisko, které tabulka nemá, nejde vložit');
    await q.fill('ložisko 6010');
    await p.waitForFunction(() => /6010-2RS \(50×80×16\)/.test(document.body.innerText));
    await add.click();
    await L.idle(p);
    const f = await L.download(p, async () => { await p.getByRole('button', { name: /^STEP/ }).first().click(); });
    await p.waitForTimeout(1500);
    const t = await p.evaluate(() => document.body.innerText);
    ok(f.bytes.length > 3e4 && f.bytes.includes('SPHERICAL_SURFACE') && !/MODEL je přesnou kontrolou neplatný/.test(t), `pc: STEP ložiska 6010 (${f.name}, ${f.bytes.length} B) bez výtky přesné kontroly`);
  });
  await step('pc-sestava', p, async () => {
    await p.getByRole('button', { name: 'Nová sestava', exact: true }).first().click();
    await L.idle(p);
    for (const n of ['Příruba', 'Ložisko 6010-2RS']) {
      await p.locator('[data-ribbon]').getByText(/Vložit díl/).first().click();
      await L.menuItem(p, new RegExp('Otevřený díl: ' + n));
      await L.idle(p);
      if (n === 'Příruba') { await p.locator('aside').getByText(n, { exact: true }).first().click(); await L.idle(p); }
    }
    ok(!/Komponenta · Příruba/.test(await p.evaluate(() => document.body.innerText)), 'pc: po vložení ložiska nezůstala karta příruby');
    const row = p.locator('[data-asm-tree], aside').getByText('Ložisko 6010-2RS', { exact: true }).first();
    const panel = p.locator('[data-supply-select]');
    await row.click();
    await panel.waitFor();
    await row.click();
    await p.waitForTimeout(500);
    ok(await panel.isVisible(), 'pc: druhý klik na vybraný díl ve stromu panel nezavřel');
    ok(/normálie/.test(await panel.locator('option').first().innerText()), `pc: ložisko má druh ${await panel.locator('option').first().innerText()}`);
    const rows = p.locator('[data-face-row]');
    await p.locator('aside').getByRole('button', { name: 'Souosost', exact: true }).last().click();
    await rows.first().click();
    await p.waitForTimeout(700);
    await rows.filter({ hasText: 'válcová' }).first().click();
    await L.idle(p);
    ok(((await L.doc(p)).mates || []).some((m) => m.type === 'concentric'), 'pc: souosost ze seznamu ploch je uložená');
    await p.screenshot({ path: S + 'pc-sestava.png' });
  });
  await step('pc-volnosti-kusovnik', p, async () => {
    await p.locator('[data-asm-freedom-run]').click();
    await p.locator('[data-asm-freedom-comp]').first().waitFor({ timeout: 60000 });
    const t = await p.locator('[data-asm-freedom]').innerText();
    ok(/„[^“]+“: \d/.test(t), `pc: volnosti (${t.replace(/\n/g, ' ').slice(0, 200)})`);
    await p.locator('[data-ribbon]').getByText('Kusovník', { exact: true }).first().click();
    const table = p.locator('[data-bom-row]').first();
    await table.waitFor();
    ok(await table.evaluate((e) => { const w = e.closest('table').parentElement; return w.scrollWidth <= w.clientWidth + 1; }), 'pc: tabulka kusovníku se vejde na šířku okna');
    await p.screenshot({ path: S + 'pc-kusovnik.png' });
  });
  await step('pc-kuzel', p, async () => {
    // náboj: kužel bez jediné válcové plochy (MO28-97), pak čtyřikrát kruhovým polem (MO28-95)
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Nový díl', exact: true }).first().click();
    await L.idle(p);
    await name.click();
    await typed(p, 'Kužel');
    await p.locator('[data-tree-plane="XZ"]').click();
    await p.locator('[data-sketch-canvas]').waitFor();
    await L.ribbon(p, 'polyline');
    await p.mouse.move(800, 600);
    for (const t of ['30;0', '90;0', '90;40', '30;0']) await typed(p, t);
    await p.locator('[data-sketch-finish]').first().click();
    await L.idle(p);
    await L.ribbon(p, 'revolve');
    await L.pickSketches(p);
    await L.idle(p);
    await p.locator('select', { has: p.locator('option', { hasText: 'Osa X skici' }) }).first().selectOption('sketchX');
    await L.okBtn(p);
    const v = await L.volume(p);
    ok(near(v, 100.53), `pc: kužel má objem ${v} cm³ (π·4²·6/3 = 100,53)`);
    await p.getByText('Nová sestava', { exact: true }).first().click();
    await L.idle(p);
    await p.locator('[data-ribbon]').getByText(/Vložit díl/).first().click();
    await L.menuItem(p, /Otevřený díl: Kužel/);
    await L.idle(p);
    await p.locator('aside').getByText('Kužel', { exact: true }).first().click();
    const rows = p.locator('[data-face-row]');
    await p.locator('aside').getByRole('button', { name: 'Souosost', exact: true }).last().click();
    await rows.filter({ hasText: 'kuželová' }).first().click();
    await p.waitForTimeout(700);
    await rows.filter({ hasText: 'válcová' }).first().click();
    await L.idle(p);
    const mates = ((await L.doc(p)).mates || []).filter((m) => m.type === 'concentric');
    ok(mates.length === 2, `pc: souosost kužele s válcem je uložená (${mates.length})`);
    ok(await L.noErrors(p), 'pc: souosost na kužel bez chyby');
    await p.screenshot({ path: S + 'pc-kuzel.png' });
  });
  await step('pc-pole', p, async () => {
    const shown = async () => ((await L.doc(p)).components || []).filter((c) => c.name.startsWith('Kužel') && !c.hidden).length;
    await p.getByText('Kruhové', { exact: true }).first().click();
    await p.getByLabel('Počet', { exact: true }).last().fill('4');
    await p.locator('[data-pattern-create]').click();
    await L.idle(p);
    const row = p.locator('[data-pattern-row]');
    ok((await row.count()) === 1 && /4×/.test(await row.innerText()), `pc: pole je ve stromu jeden řádek (${(await row.first().innerText()).replace(/\n/g, ' ')})`);
    ok((await shown()) === 4, 'pc: pole má 4 kusy');
    await row.hover();
    await row.locator('[data-pattern-hide]').click();
    await L.idle(p);
    ok((await shown()) === 0, 'pc: celé pole skryté jedním klikem');
    await p.keyboard.press('Control+z');
    await L.idle(p);
    ok((await shown()) === 4, 'pc: Zpět pole zase ukázal');
    await row.locator('button[aria-label="Rozbalit pole"]').click();
    await p.locator('aside').getByText('Kužel', { exact: true }).last().click();
    await p.getByLabel('Počet', { exact: true }).last().fill('6');
    await p.locator('[data-pattern-create]').click();
    await L.idle(p);
    ok((await shown()) === 6 && /6×/.test(await row.innerText()), `pc: počet pole změněn na 6 (${await shown()})`);
    await p.screenshot({ path: S + 'pc-pole.png' });
  });
  await step('pc-pocatek', p, async () => {
    // MO28-102: díl kreslený na svém místě jde na počátek sestavy volbou v nabídce, hotová komponenta jedním tlačítkem
    const last = async () => (await L.doc(p)).components.slice(-1)[0];
    const insert = async (own) => {
      await p.locator('[data-ribbon]').getByText(/Vložit díl/).first().click();
      const sw = p.locator('[data-cad-menu]').getByRole('menuitemcheckbox', { name: /Vkládat na počátek sestavy/ });
      if (((await sw.getAttribute('aria-checked')) === 'true') !== own) await sw.click();
      await L.menuItem(p, /Otevřený díl: Příruba/);
      await L.idle(p);
      return (await last()).placement.position;
    };
    const beside = await insert(false);
    ok(beside[0] !== 0, `pc: bez volby se díl odloží vedle (X ${beside[0]})`);
    await p.locator('[data-comp-origin]').click();
    await L.idle(p);
    ok((await last()).placement.position.every((v) => v === 0), 'pc: tlačítko Na počátek sestavy polohu vynulovalo');
    const own = await insert(true);
    ok(own.every((v) => v === 0), `pc: s volbou jde díl rovnou na počátek (${own})`);
    ok(await p.locator('[data-comp-origin]').isDisabled(), 'pc: díl na počátku už tlačítko nenabízí');
    await insert(false);
    await p.screenshot({ path: S + 'pc-pocatek.png' });
  });
  await step('pc-vykres', p, async () => {
    // dutá příruba: krok Výkres jí dá řez sám, bez „Výkres auto“
    await p.getByText('Příruba', { exact: true }).first().click();
    await L.idle(p);
    await p.getByTitle(/^Výkres zatím není/).first().click();
    const sheet = async () => ((await L.doc(p)).drawings || [])[0]?.options || {};
    for (let i = 0; i < 60 && !(await sheet()).section; i++) await p.waitForTimeout(500);
    await L.idle(p);
    const o = await sheet();
    ok(o.section?.plane === 'XZ' && o.sectionIn === 'front', `pc: nový výkres duté příruby má nárys v řezu (${JSON.stringify(o.section)} ${o.sectionIn})`);
    await p.screenshot({ path: S + 'pc-vykres.png' });
  });
  ok(!p.errs.length, 'pc: bez chyb stránky ' + p.errs.join(' | '));
  await p.context().close();
}

async function tel(b) {
  const p = await L.openCad(b, 'tel');
  await step('tel-skica', p, async () => {
    const fin = await flange(p, 'tel');
    ok(await free(fin), 'tel: Dokončit skicu je celé vidět');
    await p.screenshot({ path: S + 'tel-skica.png' });
  });
  await step('tel-sablona', p, async () => {
    // tři skici jsou jen příprava; zkouší se výběr profilů v panelu nad telefonem
    await L.escAll(p);
    const fin = p.locator('[data-sketch-finish-narrow]').first();
    if (await fin.isVisible().catch(() => false)) { await L.press(p, fin); await L.idle(p); }
    await L.run(p, 'nový díl "Hubice"\nskica XY odsazení 0: obdélník 60 40\nskica XY odsazení 60: kružnice 15\nskica XY odsazení 30: obdélník 40 30');
    await L.ribbon(p, 'loft');
    await L.idle(p);
    const all = p.locator('[data-profile-order]');
    if (await all.count()) {
      await all.scrollIntoViewIfNeeded();
      ok(await free(all), 'tel: Vybrat všechny podle polohy je celé vidět');
      await L.press(p, all);
      await L.idle(p);
    }
    const names = await p.locator('[data-profile-item][aria-pressed="true"]').allInnerTexts();
    ok(names.length === 3 && /^2\. Skica 3/.test(names.find((n) => /Skica 3/.test(n)) || ''), `tel: profily jdou podle výšky (${names.join(', ')})`);
    await p.screenshot({ path: S + 'tel-sablona.png' });
    await L.okBtn(p);
    const v = await L.volume(p);
    ok(v > 50 && v < 110 && (await L.noErrors(p)), `tel: šablonování má objem ${v} cm³`);
  });
  await step('tel-pole', p, async () => {
    const insert = async () => { await L.ribbon(p, 'ins'); const sw = p.locator('[data-cad-menu]').getByRole('menuitemcheckbox', { name: /Vkládat na počátek sestavy/ }); if ((await sw.getAttribute('aria-checked')) !== 'true') await L.press(p, sw); await L.menuItem(p, /Otevřený díl: Hubice/); await L.idle(p); };
    await L.press(p, p.getByRole('button', { name: 'Soubor', exact: true }).first());
    await L.menuItem(p, /^Nová sestava$/);
    await L.idle(p);
    await insert();
    await insert();
    const at = (await L.doc(p)).components.map((c) => c.placement.position.join());
    ok(at.length === 2 && at.every((q) => q === '0,0,0'), `tel: oba díly jsou na počátku sestavy (${at.join(' | ')})`);
    await L.peek(p, false);
    const more = p.locator('[data-low-toggle][aria-expanded="false"]').first();
    if (await more.isVisible().catch(() => false)) await L.press(p, more);
    const x = p.getByLabel('X', { exact: true }).first();
    await x.scrollIntoViewIfNeeded();
    await x.fill('80');
    await x.press('Enter');
    await L.idle(p);
    await L.press(p, p.getByText('Kruhové', { exact: true }).first());
    const n = p.getByLabel('Počet', { exact: true }).last();
    await n.scrollIntoViewIfNeeded();
    await n.fill('5');
    const make = p.locator('[data-pattern-create]');
    await make.scrollIntoViewIfNeeded();
    ok(await free(make), 'tel: Vytvořit pole je celé vidět');
    await L.press(p, make);
    await L.idle(p);
    await p.screenshot({ path: S + 'tel-pole-panel.png' });
    const row = p.locator('[data-pattern-row]').first();
    if (!(await row.isVisible().catch(() => false))) await L.press(p, p.getByRole('button', { name: 'Správce historie' }));
    await row.waitFor();
    ok((await p.locator('[data-pattern-row]').count()) === 1 && /5×/.test(await row.innerText()), `tel: pole je jeden řádek (${(await row.innerText()).replace(/\n/g, ' ')})`);
    const hide = row.locator('[data-pattern-hide]');
    ok(await free(hide), 'tel: skrytí pole je vidět bez najetí myší');
    await p.screenshot({ path: S + 'tel-pole.png' });
    await L.press(p, hide);
    await L.idle(p);
    ok((await L.doc(p)).components.filter((c) => c.hidden).length === 5, 'tel: celé pole skryté jedním klepnutím');
  });
  await step('tel-rez', p, async () => {
    await L.run(p, 'nový díl "Trubka"\nskica XZ: čára -20 30 20 30 20 80 -20 80 uzavřít\nrotovat osa X');
    const bars = p.locator('[data-lista-vse]').first(); // schovaná hlavička: šipka dolů ukáže všechny lišty
    if (await bars.isVisible().catch(() => false)) await L.press(p, bars);
    await L.press(p, p.getByTitle(/^Výkres zatím není/).first());
    const sheet = async () => ((await L.doc(p)).drawings || [])[0]?.options || {};
    for (let i = 0; i < 60 && !(await sheet()).section; i++) await p.waitForTimeout(500);
    await L.idle(p);
    ok((await sheet()).section?.plane === 'XZ', 'tel: nový výkres dutého dílu má řez');
    await p.waitForTimeout(1500);
    await p.screenshot({ path: S + 'tel-rez.png' });
  });
  ok(!p.errs.length, 'tel: bez chyb stránky ' + p.errs.join(' | '));
  await p.context().close();
}

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  await pc(b);
  await tel(b);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + e.message); process.exitCode = 1; process.exit(1); });
