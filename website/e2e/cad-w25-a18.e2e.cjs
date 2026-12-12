// Vlna 25, stopa a18 (A18) – matice modelovacích příkazů v GUI. Každý scénář ze scripts/cad-a18-lib.mjs se udělá
// v prohlížeči tlačítkem pásu karet a formulářem (myš + klávesnice, čárka v čísle), změří se (objem, obálka, plochy,
// hrany, tělesa, strom prvků) a porovná s referencí textové cesty (testdata/matice/a18-text.json). Zároveň se týž
// kanonický skript pustí přes window.mncad.run (sloupec API). Výsledek: <složka>/a18-gui.json. Jen syntetické díly.
// Spuštění: E2E_BASE=http://localhost:3984 node e2e/cad-w25-a18.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3984').replace(/\/$/, '');
const ONLY = (process.env.A18_ONLY || '').split(',').filter(Boolean);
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
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const click = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bb = await loc.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(450); };
  /** metriky aktivního dílu stejnou cestou jako text/CLI: měřit těleso + stav → parseMetrics */
  const shot = async () => { await idle(); return lib.parseMetrics(await run('měřit těleso\nstav')); };
  const ribbon = async (id) => {
    const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
    await btn.waitFor({ timeout: 20000 });
    const bb = await btn.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120);
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(900); await idle();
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

  // ── recepty GUI (klíč = id scénáře v scripts/cad-a18-lib.mjs) ──
  const RECIPES = {
    'kvadr': async () => { await ribbon('box'); await typeVec('Rozměry (X × Y × Z)', ['40', '30', '10']); await typeExact('Poloha', ['5', '0', '0']); await confirm(); },
    'valec': async () => { await ribbon('cylinder'); await typeNum('Průměr', '20'); await typeNum('Výška', '30'); await typeExact('Poloha podstavy', ['10', '10', '0']); await confirm(); },
    'koule': async () => { await ribbon('sphere'); await typeNum('Průměr', '20'); await typeExact('Střed', ['0', '0', '10']); await confirm(); },
    'kuzel': async () => { await ribbon('cone'); await typeNum('Ø dole', '30'); await typeNum('Ø nahoře', '10'); await typeNum('Výška', '20'); await typeExact('Poloha podstavy', ['0', '0', '0']); await confirm(); },
    'trubka': async () => { await ribbon('tube'); await typeNum('Ø vnější', '30'); await typeNum('Ø vnitřní', '20'); await typeNum('Délka', '40'); await typeExact('Poloha podstavy', ['0', '0', '0']); await confirm(); },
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
    'odebrat': async () => { await ribbon('extrude'); await typeNum('Vzdálenost', '4'); await check('Opačný směr', true); await seg('Operace', 'Odebrat'); await confirm(); },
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
  };

  const results = [];
  let n = 0;
  for (const s of lib.SCENARIOS) {
    n++;
    if (ONLY.length && !ONLY.includes(s.id)) continue;
    const ref = (REF.scenarios.find((x) => x.id === s.id) || {}).ref;
    // API: kanonický skript přes window.mncad.run
    try {
      const log = await run(`nový díl "Zkouska API ${n}" nový\n${lib.scriptFor(s, s.cmd.cs)}`);
      const m = lib.parseMetrics(log);
      const c = lib.sameMetrics(m, ref);
      ok(c.ok && !m.errors.length, `${s.id}: API window.mncad.run = text (${c.ok ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ')})`);
      results.push({ id: s.id, path: 'API (window.mncad)', status: c.ok && !m.errors.length ? 'prošlo' : 'selhalo', detail: c.ok ? lib.fmtMetrics(m) : [...m.errors, ...c.diff].join(' | ') });
    } catch (e) {
      ok(false, `${s.id}: API výjimka ${String(e && e.message).slice(0, 200)}`);
      results.push({ id: s.id, path: 'API (window.mncad)', status: 'selhalo', detail: String(e && e.message).slice(0, 200) });
    }
    // GUI
    const recipe = RECIPES[s.id];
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
