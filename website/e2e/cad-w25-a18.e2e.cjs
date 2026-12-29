// Vlna 25, stopa a18 (A18) – matice modelovacích příkazů v GUI. Každý scénář ze scripts/cad-a18-lib.mjs se udělá
// v prohlížeči tlačítkem pásu karet a formulářem (myš + klávesnice, čárka v čísle), změří se (objem, obálka, plochy,
// hrany, tělesa, strom prvků) a porovná s referencí textové cesty (testdata/matice/a18-text.json). Zároveň se týž
// kanonický skript pustí přes window.mcad.run (sloupec API). Výsledek: <složka>/a18-gui.json. Jen syntetické díly.
// Spuštění: E2E_BASE=http://localhost:3984 node e2e/cad-w25-a18.e2e.cjs <složka>   (A18_ONLY=id,id… jen vybrané; F6 = kontrola výchozí roviny Rozdělit)
// Kolo 9 (a18b): recepty pro dřívější mezery (závit … sloučit) a zbylá tlačítka karty Tvorba; scénář bez tlačítka (noGui) = „neaplikovatelné“ s důvodem.
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');
const { pick: pickKlik, tab: tabKlik } = require('./lib/klik.cjs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3984').replace(/\/$/, '');
const ONLY = (process.env.A18_ONLY || '').split(',').filter(Boolean);
// A18_DIL=1/2: jen každý druhý scénář (celá matice trvá přes 18 minut, na GitHubu běží po částech); kontroly F6 a FC má díl 1
const [DIL, DILU] = (process.env.A18_DIL || '1/1').split('/').map(Number);
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, '../testdata/matice/a18-text.json'), 'utf8'));

(async () => {
  const lib = await import(path.join(__dirname, '../scripts/cad-a18-lib.mjs'));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  const run = (t) => p.evaluate((t) => window.mcad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mcad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const click = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bb = await loc.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(450); };
  /** metriky aktivního dílu stejnou cestou jako text/CLI: měřit těleso + stav → parseMetrics */
  // + `měřit pomocné` (kolo 9): poloha osy / bodu / souřadného systému – bez tělesa by se porovnal jen typ ve stromu
  const shot = async () => { await idle(); return lib.parseMetrics(await run('měřit pomocné\nměřit těleso\nstav')); };
  const ribbon = async (id) => {
    if (id.startsWith('body.')) await tabKlik(p, 'Tělesa'); // karta Tělesa (vlna 27)
    const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
    await btn.waitFor({ timeout: 20000 });
    await btn.scrollIntoViewIfNeeded().catch(() => {}); // pás po skicáři může zůstat odrolovaný (kolo 9)
    // pás se může dorolovávat plynule – klikat až na ustálenou polohu (jinak klik trefí sousední tlačítko)
    let bb = await btn.boundingBox();
    for (let i = 0; i < 10; i++) { await p.waitForTimeout(80); const b2 = await btn.boundingBox(); if (Math.abs(b2.x - bb.x) < 0.5 && Math.abs(b2.y - bb.y) < 0.5) break; bb = b2; }
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120);
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(900); await idle();
    if (/^(extrude|extrudeCut|revolve|sweep|loft|rib)$/.test(id)) await require('./lib/klik.cjs').pickSketches(p); // skicu vybírá uživatel (OP28)
  };
  /** pole Num (aria-label = popisek) v kořeni `root`: klik, vybrat vše, psát, klávesa */
  const typeIn = async (root, label, text, key) => {
    // Num má aria-label = popisek; NumIn (Ukončení) je <label> s jednotkou → jméno „Vzdálenost mm“
    let inp = root.getByRole('textbox', { name: label, exact: true }).first();
    if (!(await inp.count())) inp = root.getByRole('textbox', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`) }).first();
    await inp.scrollIntoViewIfNeeded().catch(() => {});
    await inp.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.type(text, { delay: 25 });
    if (key) await p.keyboard.press(key);
    await p.waitForTimeout(600);
  };
  const typeNum = (label, text, key = 'Tab') => typeIn(p, label, text, key);
  /** složka X/Y/Z pole Vec s popiskem `label` */
  const vecRoot = (label) => p.locator('div', { has: p.locator(`> p[data-vec-label]:text-is("${label}")`) }).first();
  const typeVec = async (label, xyz) => { const r = vecRoot(label); for (let i = 0; i < xyz.length; i++) if (xyz[i] != null) await typeIn(r, 'XYZ'[i], xyz[i], 'Tab'); };
  /** sbalené „Přesně… (souřadnice)“ rozbalit a zapsat složky */
  const typeExact = async (label, xyz) => {
    const det = p.locator('details[data-exact-xyz]', { has: p.locator(`p[data-vec-label]:text-is("${label}")`) }).first();
    if ((await det.getAttribute('open')) === null) await click(det.locator('summary'));
    await typeVec(label, xyz);
  };
  const seg = async (label, option) => click(p.locator('div', { has: p.locator(`> p:text-is("${label}")`) }).getByRole('button', option instanceof RegExp ? { name: option } : { name: option, exact: true }).first());
  const check = async (label, on) => {
    const cb = p.getByRole('checkbox', { name: label, exact: true }).first();
    if ((await cb.isChecked()) !== on) await click(cb);
  };
  const selectIn = async (label, value) => {
    const sel = p.locator(`label:has(> span:text-is("${label}")) select`).first();
    if (await sel.count()) return sel.selectOption(value);
    return p.getByRole('combobox', { name: label, exact: true }).first().selectOption(value);
  };
  /** výběr ploch / hran pravidlem („Ze seznamu / pravidlem…“) */
  const pickRule = async (rule) => {
    await click(p.locator('[data-pick-list]').first());
    const inp = p.locator('[data-entity-rule]').first();
    await inp.click(); await p.keyboard.type(rule, { delay: 25 }); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    await click(p.getByRole('button', { name: 'Hotovo', exact: true }).first());
  };
  const confirm = async () => { if (await okBtn().isVisible().catch(() => false)) await click(okBtn()); await p.waitForTimeout(800); await idle(); };
  const lastFeature = async (type) => (await getDoc()).features.filter((f) => f.type === type).pop();
  // ── kolo 9 (a18b): pomocníci receptů nových scénářů ──
  /** tlačítko formuláře / dialogu podle přesného textu (Vystoupit, V rovině skici, Závit…) */
  const btn = async (name) => click(p.getByRole('button', { name, exact: true }).filter({ visible: true }).and(p.locator(':not([data-ribbon] *)')).first());
  /** sbalené „Přesně… (souřadnice)“ bez popisku Vec (střed textu): rozbalit první viditelné a zapsat složky */
  const typeExactAny = async (xyz) => {
    const det = p.locator('details[data-exact-xyz]').filter({ visible: true }).first();
    if ((await det.getAttribute('open')) === null) await click(det.locator('summary'));
    for (let i = 0; i < xyz.length; i++) if (xyz[i] != null) await typeIn(det, 'XYZ'[i], xyz[i], 'Tab');
  };
  /** textové pole Field bez aria-label (<label><span>Text</span><input/></label>) */
  const typeField = async (label, text) => {
    const inp = p.locator(`label:has(> span:text-is("${label}")) input`).filter({ visible: true }).first();
    await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text, { delay: 25 }); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  };
  /** výběr ve viditelném <select> s volbou `value` (pole bez popisku: skica žebra, prvek nástroje…) */
  const selectHaving = async (value, byLabel) => {
    const sel = p.locator(`select:has(option${byLabel ? `:text-is("${value}")` : `[value="${value}"]`})`).filter({ visible: true }).first();
    await sel.selectOption(byLabel ? { label: value } : value); await p.waitForTimeout(500);
  };
  /** řádek tabulky průvodce (pružina, ozubení): vstup v řádku, jehož popisek začíná `re` */
  const tableRow = async (re, val) => {
    const found = await p.evaluate((src) => {
      const r = new RegExp(src, 'i');
      document.querySelectorAll('[data-a18-row]').forEach((x) => x.removeAttribute('data-a18-row'));
      for (const inp of document.querySelectorAll('input')) {
        if (!(inp.offsetWidth || inp.offsetHeight)) continue;
        let el = inp.parentElement;
        for (let k = 0; k < 4 && el; k++, el = el.parentElement) if (r.test(((el.innerText || '').trim().split('\n')[0]) || '')) { inp.setAttribute('data-a18-row', '1'); return true; }
      }
      return false;
    }, re.source);
    if (!found) throw new Error(`řádek ${re} nenalezen`);
    const inp = p.locator('[data-a18-row]').first();
    await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(val, { delay: 25 }); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  };
  /** výběr ve 3D stejně jako klik (vyber F1 / V1 = window.mcad.select) – pak formulář „⋯ › Použít aktuální výběr“ */
  const pickSelection = async () => {
    await click(p.getByRole('button', { name: '⋯', exact: true }).filter({ visible: true }).last());
    await click(p.getByRole('menuitem', { name: /Použít aktuální výběr/ }).or(p.getByRole('button', { name: /Použít aktuální výběr/ })).first());
  };
  /** skica v GUI: položka nabídky Skica ▼, obdélník rohem a rozměrem, Dokončit, Vysunout */
  const sketchRect = async (menuItem, corner, size, dist, ask) => {
    await ribbon('sketch');
    await click(p.getByRole('button', { name: menuItem }).or(p.getByRole('menuitem', { name: menuItem })).first());
    if (ask !== undefined) { await p.keyboard.press('Control+A'); await p.keyboard.type(ask, { delay: 25 }); await p.keyboard.press('Enter'); await p.waitForTimeout(600); }
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 });
    await p.keyboard.press('r'); await p.waitForTimeout(150);
    for (const t of [corner, size]) { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(200); }
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await click(p.getByRole('button', { name: /Dokončit skicu/ }).first());
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 15000 }).catch(() => {});
    await idle();
    if (!(await lastFeature('extrude'))) await ribbon('extrude');
    await typeNum('Vzdálenost', dist); await confirm();
  };

  // ── recepty GUI (klíč = id scénáře v scripts/cad-a18-lib.mjs) ──
  const RECIPES = {
    'kvadr': async () => { await ribbon('box'); await typeVec('Rozměry (X × Y × Z)', ['40', '30', '10']); await typeExact('Poloha', ['5', '0', '0']); await confirm(); },
    'valec': async () => { await ribbon('cylinder'); await typeNum('Průměr', '20'); await typeNum('Výška', '30'); await typeExact('Poloha podstavy', ['10', '10', '0']); await confirm(); },
    'koule': async () => { await ribbon('sphere'); await typeNum('Průměr', '20'); await typeExact('Střed', ['0', '0', '10']); await confirm(); },
    'kuzel': async () => { await ribbon('cone'); await typeNum('Ø dole', '30'); await typeNum('Ø nahoře', '10'); await typeNum('Výška', '20'); await typeExact('Poloha podstavy', ['0', '0', '0']); await confirm(); },
    'trubka': async () => { await ribbon('tube'); await typeNum('Ø vnější', '30'); await typeNum('Ø vnitřní', '20'); await typeNum('Délka', '40'); await typeExact('Poloha podstavy', ['0', '0', '0']); await confirm(); },
    'nhranol': async () => { await ribbon('prim.prism'); await typeNum('Počet hran', '6'); await typeNum('Přes plochy (klíč)', '18'); await typeNum('Výška', '7,5'); await confirm(); },
    'jehlan': async () => { await ribbon('prim.pyramid'); await typeNum('Počet hran', '4'); await typeNum('Rozměr dole', '30'); await typeNum('Rozměr nahoře (0 = špička)', '10'); await typeNum('Výška', '20'); await confirm(); },
    'klin': async () => { await ribbon('prim.wedge'); await typeNum('Délka dole', '40'); await typeNum('Délka nahoře (0 = ostrá hrana)', '10'); await typeNum('Šířka', '20'); await typeNum('Výška', '15'); await confirm(); },
    'prstenec': async () => { await ribbon('prim.torus'); await typeNum('Vnější průměr', '40'); await typeNum('Průměr průřezu', '5'); await confirm(); },
    'trubka-ohybana': async () => { await ribbon('tube.bent'); await typeNum('Vnější průměr', '30'); await typeNum('Vnitřní průměr', '26'); await typeNum('Poloměr ohybu', '50'); await p.locator('[data-tube-form] summary').filter({ hasText: 'Vložit body jako text' }).click(); await typeNum('Body dráhy', '0 0 0; 0 0 200; 150 0 200; 150 120 200'); await confirm(); },
    'skica-vysunout': async () => {
      await ribbon('sketch');
      await p.getByRole('button', { name: /Rovina XY/ }).first().click({ timeout: 4000 }).catch(() => {});
      await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 });
      await p.keyboard.press('r'); await p.waitForTimeout(150);
      for (const t of ['-20;-10', '40;20']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(200); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await click(p.getByRole('button', { name: /Dokončit skicu/ }).first());
      await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 15000 }).catch(() => {});
      await idle();
      if (!(await lastFeature('extrude'))) await ribbon('extrude');
      await typeNum('Vzdálenost', '12,5'); await confirm();
    },
    'odebrat': async () => { await ribbon('extrudeCut'); await typeNum('Vzdálenost', '4'); await check('Opačný směr', true); await confirm(); },
    'rotovat': async () => {
      await ribbon('revolve'); await typeNum('Úhel', '270,0');
      await selectIn('Osa rotace', 'global'); await p.waitForTimeout(400);
      await click(p.locator('div.flex.gap-1').getByRole('button', { name: 'Z', exact: true }).first());
      await confirm();
    },
    'dira': async () => {
      await ribbon('hole'); await typeNum('Průměr', '8');
      await selectIn('Ukončení', 'blind'); await p.waitForTimeout(400);
      await typeNum('Vzdálenost', '6');
      await typeExact('Bod na povrchu', ['20', '15', '10']); await confirm();
    },
    'zaoblit': async () => { await ribbon('fillet'); await typeNum('Poloměr', '2'); await seg('Hrany', 'Všechny'); await confirm(); },
    'srazit': async () => { await ribbon('chamfer'); await typeNum('Velikost sražení', '1,5'); await seg('Hrany', 'Všechny'); await confirm(); },
    'skorepina': async () => { await ribbon('shell'); await typeNum('Tloušťka stěny', '2'); await pickRule('horní'); await confirm(); },
    'pole-linearni': async () => { await ribbon('pattern'); await seg('Druh pole', 'Lineární'); await typeNum('Počet kusů', '3'); await typeNum('Rozteč', '12,5'); await confirm(); },
    'pole-kruhove': async () => {
      await ribbon('pattern'); await seg('Druh pole', 'Kruhové'); await typeNum('Počet kusů', '4');
      await click(p.locator('[data-pattern-axis-ref] + div').getByRole('button', { name: 'Z', exact: true }).first());
      await typeNum('Celkový úhel', '180,0'); await confirm();
    },
    'pole-krivka': async () => {
      await ribbon('pattern'); await seg('Druh pole', 'Po křivce'); await typeNum('Počet kusů', '3');
      await seg('Natočení kopií', 'Pevné (jen posun)'); await confirm();
    },
    'zrcadlit': async () => { await ribbon('mirror'); await seg('Základní rovina', 'YZ'); await typeNum('Poloha roviny (X)', '0'); await confirm(); },
    'otocit': async () => { await ribbon('transform'); await typeNum('Otočení', '90'); await seg('Globální osa otočení', 'X'); await confirm(); },
    'posunout': async () => { await ribbon('transform'); await typeVec('Posunutí', ['10', '0', '-5']); await confirm(); },
    'kopie': async () => { await ribbon('copyBody'); await typeVec('Posunutí kopie', ['30', '0', '0']); await confirm(); },
    'rozdelit': async () => { await ribbon('splitBodies'); await seg('Základní rovina', /^YZ/); await typeNum('Poloha roviny (X)', '15'); await confirm(); },
    'sablonovat': async () => { await ribbon('loft'); await confirm(); },
    'tazeni': async () => { await ribbon('sweep'); await confirm(); },
    // ── kolo 9 (a18b): dřívější mezery (závit … sloučit) a zbylá tlačítka karty Tvorba ──
    'zavit': async () => { await ribbon('thread'); await typeNum('Délka závitu', '20'); await confirm(); },
    'dira-zavit': async () => {
      await ribbon('hole'); await btn('Závit'); await selectHaving('M8');
      await selectIn('Ukončení', 'blind'); await p.waitForTimeout(400); await typeNum('Vzdálenost', '12');
      await typeExact('Bod na povrchu', ['20', '15', '20']); await confirm();
    },
    'zaoblit-elipticke': async () => { await ribbon('filletConic'); await typeNum('D1 (první plocha)', '4'); await typeNum('D2 (druhá plocha)', '2'); await pickRule('horní'); await confirm(); },
    'ukos': async () => { await ribbon('draft'); await typeNum('Úhel úkosu', '3'); await pickRule('boční'); await confirm(); },
    'zrcadlit-plocha': async () => { await run('vyber F1'); await ribbon('mirror'); await selectIn('Rovina zrcadlení', 'face'); await pickSelection(); await confirm(); },
    'text': async () => {
      await ribbon('text'); await typeField('Text', 'AB'); await typeNum('Výška písma', '10'); await typeNum('Hloubka', '1'); await btn('Vystoupit');
      await typeNum('Odsazení', '5'); await typeExactAny(['5', '5']); await confirm();
    },
    'teleso': async () => { await ribbon('fillet'); await selectIn('Těleso', 'Těleso 2').catch(() => p.getByRole('combobox', { name: /^Těleso, na kterém/ }).first().selectOption('Těleso 2')); await typeNum('Poloměr', '1'); await pickRule('svislé'); await confirm(); },
    'slouceni': async () => { await ribbon('combine'); await selectIn('Nástrojové těleso', 'Těleso 2'); await click(p.locator('[data-combine-op="add"]').first()); await confirm(); },
    'umistit': async () => { await ribbon('body.place'); await p.locator('[data-place-form]').waitFor(); await pickKlik(p, 'face', 1); await pickKlik(p, 'face', 8); await confirm(); },
    'odecist': async () => { await ribbon('body.cut'); await selectIn('Cílové těleso', 'Těleso 1'); await selectIn('Nástrojové těleso', 'Těleso 2'); await typeNum('Vůle na každou stranu', '0,1'); await confirm(); },
    'pole-celeho': async () => { await ribbon('body.pattern'); await typeNum('Počet kusů', '3'); await typeNum('Rozteč', '20'); await confirm(); },
    'smazat-teleso': async () => { await ribbon('body.delete'); await selectIn('Které těleso smazat', 'Těleso 1'); await confirm(); },
    'rozriznout': async () => { await ribbon('split'); await click(p.getByRole('button', { name: /^YZ/ }).filter({ visible: true }).first()); await typeNum('Poloha roviny (X)', '15'); await btn('Stranu −X'); await confirm(); },
    'zebro': async () => { await ribbon('rib'); await typeNum('Tloušťka', '4'); await btn('V rovině skici'); await confirm(); },
    'pruzina': async () => { await ribbon('spring'); await tableRow(/^průměr drátu d/, '2'); await tableRow(/^vnější průměr De/, '20'); await tableRow(/^volná délka L0/, '50'); await tableRow(/^činné závity n/, '8'); await btn('Vytvořit'); await idle(); },
    'zaoblit-setback': async () => { await ribbon('filletSetback'); await typeNum('Poloměr', '3'); await typeNum('Setback (od vrcholu podél hran)', '5'); await seg('Hrany', 'Všechny').catch(() => btn('Všechny')); await confirm(); },
    'ukos-delici': async () => { await ribbon('draftParting'); await typeNum('Úhel úkosu', '3'); await selectHaving('Skica 1', true); await pickRule('boční'); await confirm(); },
    'pushpull': async () => { await ribbon('pushPull'); await typeNum('Vzdálenost', '5'); await pickRule('horní'); await confirm(); },
    'offsetface': async () => { await ribbon('offsetFace'); await typeNum('Odsazení', '0,5'); await pickRule('válcové'); await confirm(); },
    'deleteface': async () => { await ribbon('deleteFace'); await pickRule('válcové'); await confirm(); },
    'thicken': async () => { await ribbon('thicken'); await typeNum('Tloušťka', '2'); await pickRule('horní'); await confirm(); },
    'smazat': async () => {
      await click(p.getByText('Válec 1', { exact: true }).first()); await ribbon('delete'); await p.waitForTimeout(600);
      const dlg = p.getByRole('button', { name: /^(Smazat|Odstranit)$/ }).filter({ visible: true }).and(p.locator(':not([data-ribbon] *)'));
      if (await dlg.count()) await click(dlg.first());
      await idle();
    },
    'datum': async () => { await ribbon('datum'); await confirm(); await sketchRect('Rovina 1', '-5;-5', '10;10', '5'); },
    'osa': async () => { await ribbon('datumAxis'); await selectIn('Definice osy', 'global').catch(() => selectHaving('global')); await click(p.getByRole('button', { name: 'Z', exact: true }).filter({ visible: true }).first()); await typeNum('Délka zobrazení', '100'); await confirm(); },
    'bod': async () => { await run('vyber V1'); await ribbon('datumPoint'); await pickSelection(); await confirm(); },
    'csys': async () => { await ribbon('csys'); await typeNum('Velikost zobrazení', '50'); await confirm(); },
    'normalie': async () => {
      await ribbon('library');
      const q = p.getByPlaceholder(/Napište, co potřebujete/).first();
      await q.click(); await p.keyboard.type('M8x30', { delay: 30 }); await p.waitForTimeout(800); await p.keyboard.press('Enter');
      await p.waitForTimeout(1500); await idle();
    },
    'skica-xz': async () => sketchRect(/Rovina XZ/, '-20;-10', '40;20', '10'),
    'skica-yz': async () => sketchRect(/Rovina YZ/, '-20;-10', '40;20', '10'),
    'skica-xyo': async () => sketchRect(/XY s odsazením/, '-20;-10', '40;20', '10', '20'),
    'skica-xzo': async () => sketchRect(/XZ s odsazením/, '-20;-10', '40;20', '10', '20'),
    'skica-yzo': async () => sketchRect(/YZ s odsazením/, '-20;-10', '40;20', '10', '20'),
    'skica-plocha': async () => {
      await run('zobraz shora'); await idle();
      await ribbon('sketch'); await click(p.getByRole('button', { name: /Na rovinné ploše modelu/ }).or(p.getByRole('menuitem', { name: /Na rovinné ploše modelu/ })).first());
      const cv = p.locator('canvas').first(); const bb = await cv.boundingBox();
      await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(1200);
      await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 });
      await p.keyboard.press('r'); await p.waitForTimeout(150);
      for (const t of ['-5;-5', '10;10']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(200); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await click(p.getByRole('button', { name: /Dokončit skicu/ }).first());
      await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 15000 }).catch(() => {});
      await idle(); if (!(await lastFeature('extrude'))) await ribbon('extrude');
      await typeNum('Vzdálenost', '5'); await confirm();
    },
    'skica-plocha-odsazeni': async () => { await run('vyber F6'); await sketchRect(/Rovnoběžně s vybranou plochou/, '-5;-5', '10;10', '5', '10'); },
    'skica-stredni': async () => { await run('vyber F6 F5'); await sketchRect(/Střední rovina mezi 2 plochami/, '-30;-5', '60;10', '5'); },
    'adv-chainfillet': async () => { await ribbon('adv.chainFillet'); await pickRule('horní'); await typeNum('Poloměr / velikost', '2'); await confirm(); },
    'adv-partingdraft': async () => { await ribbon('adv.partingDraft'); await typeNum('Úhel úkosu', '2'); await btn('XY'); await confirm(); },
    'adv-mirrorfeatures': async () => { await ribbon('adv.mirrorFeatures'); await check('Všechny dosavadní prvky', true); await btn('YZ'); await confirm(); },
    'adv-scaleabout': async () => {
      await ribbon('adv.scaleAbout');
      // plný běh: první klik po zrcadlení prvků občas formulář neotevře (pás se překreslí) – jeden opakovaný klik
      if (!(await p.getByRole('textbox', { name: 'Měřítko', exact: true }).count())) { await p.keyboard.press('Escape'); await ribbon('adv.scaleAbout'); }
      await typeNum('Měřítko', '1,5'); await confirm();
    },
    'adv-combinetool': async () => { await ribbon('adv.combineTool'); await selectHaving('Válec 1', true); await btn('Odebrat'); await confirm(); },
    'adv-twist': async () => { await ribbon('adv.twist'); await selectHaving('Skica 1', true); await typeNum('Výška', '30'); await typeNum('Úhel zkrutu', '45'); await confirm(); },
    'adv-dome': async () => { await ribbon('adv.dome'); await pickRule('horní'); await typeNum('Výška kopule', '8'); await confirm(); },
    'adv-textoncyl': async () => { await ribbon('adv.textOnCyl'); await pickRule('válcové'); await typeField('Text', 'A1'); await typeNum('Výška písma', '5'); await confirm(); },
    'adv-lipgroove': async () => { await ribbon('adv.lipGroove'); await pickRule('horní'); await btn('Drážka (odebrat)'); await typeNum('Šířka', '3'); await confirm(); },
    'gear-spur': async () => {
      await ribbon('gear.wizard'); await click(p.getByRole('button', { name: /Čelní kolo s přímými zuby/ }).first());
      const row = async (key, val) => { const inp = p.locator(`[data-gear-row="${key}"] input`).first(); await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(val, { delay: 25 }); await p.keyboard.press('Tab'); await p.waitForTimeout(400); };
      await row('m', '2'); await row('z', '24'); await row('b', '20');
      const body = p.locator('[data-gear-group="body"] > button').first();
      if ((await body.getAttribute('aria-expanded')) !== 'true') await click(body);
      await row('bore', '20');
      await btn('Vytvořit'); await idle();
    },
  };

  const results = [];
  // F6 (kolo 9, a18b): formulář Rozdělit na tělesa / Rozříznout na dílu od Z = 0 otevře rovinu středem obálky, ne chybou
  if (ONLY.length ? ONLY.includes('F6') : DIL === 1) for (const id of ['splitBodies', 'split']) {
    try {
      await run(`nový díl "Zkouska F6 ${id}" nový\nkvádr 40 20 10`); await idle();
      await ribbon(id); await p.waitForTimeout(1500); await idle();
      const val = await p.getByRole('textbox', { name: 'Poloha roviny (Z)', exact: true }).first().inputValue();
      const bad = await p.getByText(/nerozdělí|neprochází/).filter({ visible: true }).count();
      ok(val === '5' && !bad, `F6 ${id}: výchozí rovina XY v Z = 5 (střed obálky), bez chyby (pole „${val}“, chyb ${bad})`);
      results.push({ id: `F6-${id}`, path: 'GUI', status: val === '5' && !bad ? 'prošlo' : 'selhalo', detail: `výchozí Poloha roviny (Z) = ${val}, chybových hlášek ${bad}` });
      await p.keyboard.press('Escape').catch(() => {}); await idle();
    } catch (e) { ok(false, `F6 ${id}: výjimka ${String(e && e.message).split('\n')[0]}`); await p.keyboard.press('Escape').catch(() => {}); }
  }
  // FC (kolo 9, a18b): Barva plochy ▼ (faceColor, menu:faceColor/*, reset) – jen vzhled, v CLI app-only (host.app-only),
  // proto mimo matici: GUI (výběr F1 + položka nabídky) = window.mcad.run `barva plochy F1 #e03930` / `… výchozí` (doc.faceColors)
  if (ONLY.length ? ONLY.includes('FC') : DIL === 1) {
    try {
      const menuItem = (re) => p.getByRole('menuitem', { name: re }).or(p.getByRole('button', { name: re })).filter({ visible: true }).and(p.locator(':not([data-ribbon] *)')).first();
      await run('nový díl "Zkouska FC GUI" nový\nkvádr 20 10 10'); await idle();
      await run('vyber F1'); await ribbon('faceColor'); await click(menuItem(/Červená/)); await idle();
      const g1 = JSON.stringify((await getDoc()).faceColors || {});
      await run('vyber F1'); await ribbon('faceColor'); await click(menuItem(/Výchozí barva/)); await idle();
      const g2 = JSON.stringify((await getDoc()).faceColors || {});
      await run('nový díl "Zkouska FC API" nový\nkvádr 20 10 10\nbarva plochy F1 #e03930'); await idle();
      const a1 = JSON.stringify((await getDoc()).faceColors || {});
      await run('barva plochy F1 výchozí'); await idle();
      const a2 = JSON.stringify((await getDoc()).faceColors || {});
      const good1 = g1 === a1 && g1 !== '{}';
      const good2 = g2 === a2;
      ok(good1, `FC barva plochy: GUI (F1, ● Červená) = window.mcad (${g1} vs ${a1})`);
      ok(good2, `FC výchozí barva: GUI = window.mcad (${g2} vs ${a2})`);
      results.push({ id: 'FC', path: 'GUI', status: good1 ? 'prošlo' : 'selhalo', detail: `faceColor + menu:faceColor/* · doc.faceColors ${g1} = ${a1}` });
      results.push({ id: 'FC-reset', path: 'GUI', status: good2 ? 'prošlo' : 'selhalo', detail: `menu:faceColor/reset · doc.faceColors ${g2} = ${a2}` });
    } catch (e) { ok(false, `FC: výjimka ${String(e && e.message).split('\n')[0]}`); results.push({ id: 'FC', path: 'GUI', status: 'selhalo', detail: String(e && e.message).split('\n')[0] }); await p.keyboard.press('Escape').catch(() => {}); }
  }
  let n = 0;
  for (const s of lib.SCENARIOS) {
    n++;
    if (ONLY.length ? !ONLY.includes(s.id) : (n - 1) % DILU !== DIL - 1) continue;
    const ref = (REF.scenarios.find((x) => x.id === s.id) || {}).ref;
    // API: kanonický skript přes window.mcad.run
    try {
      const log = await run(`nový díl "Zkouska API ${n}" nový\n${lib.scriptFor(s, s.cmd.cs)}`);
      const m = lib.parseMetrics(log);
      const c = lib.sameMetrics(m, ref);
      ok(c.ok && !m.errors.length, `${s.id}: API window.mcad.run = text (${c.ok ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ')})`);
      results.push({ id: s.id, path: 'API (window.mcad)', status: c.ok && !m.errors.length ? 'prošlo' : 'selhalo', detail: c.ok ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ') });
    } catch (e) {
      ok(false, `${s.id}: API výjimka ${String(e && e.message).slice(0, 200)}`);
      results.push({ id: s.id, path: 'API (window.mcad)', status: 'selhalo', detail: String(e && e.message).slice(0, 200) });
    }
    // GUI
    const recipe = RECIPES[s.id];
    // kolo 9 (a18b): příkaz bez tlačítka karty Tvorba (nástroj skicáře, nápověda prvku) – důvod ve scénáři (noGui)
    if (!recipe && s.noGui) { results.push({ id: s.id, path: 'GUI', status: 'neaplikovatelné', detail: s.noGui }); continue; }
    if (!recipe) { results.push({ id: s.id, path: 'GUI', status: 'nezkoušeno', detail: 'bez receptu' }); continue; }
    try {
      await run(`nový díl "Zkouska GUI ${n}" nový${s.setup ? `\n${s.setup}` : ''}`);
      await idle();
      await recipe();
      await p.keyboard.press('Escape').catch(() => {}); await idle();
      await p.screenshot({ path: S + `gui-${s.id}.png` }).catch(() => {});
      const m = await shot();
      const c = lib.sameMetrics(m, ref);
      const good = c.ok && !m.errors.length;
      const fe = (await getDoc()).features.map((f) => f.type).join(',');
      ok(good, `${s.id}: GUI (${s.gui}) = text (${good ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ')}) [strom ${fe}]`);
      results.push({ id: s.id, path: 'GUI', status: good ? 'prošlo' : 'selhalo', detail: good ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ') });
    } catch (e) {
      const msg = String((e && e.message) || e).split('\n')[0].slice(0, 300);
      ok(false, `${s.id}: GUI výjimka ${msg}`);
      results.push({ id: s.id, path: 'GUI', status: 'selhalo', detail: msg });
      await p.screenshot({ path: S + `err-${s.id}.png` }).catch(() => {});
      await p.keyboard.press('Escape').catch(() => {}); await p.keyboard.press('Escape').catch(() => {});
    }
  }
  fs.writeFileSync(S + 'a18-gui.json', JSON.stringify({ generated: 'node e2e/cad-w25-a18.e2e.cjs', base: 'next start (produkční build)', results }, null, 1) + '\n');
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
