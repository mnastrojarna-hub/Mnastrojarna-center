// Vlna 26, stopa vykres – strojařský list klikáním (PC 1500×950 i telefon 390×844), syntetické díly.
//  01 pouzdro Ø28 H7: Výkres → Nový výkres → „Výkres auto“ = TÝŽ list jako příkaz `výkres auto` (volby i poznámky), skóre ≥ 95
//  02 drsnost: „Potvrdit návrhy“ odebere „?“ z „Ra 1,6?“, obecná drsnost výběrem → razítko „Ra 6,3“
//  03 měřítko 1:5 výběrem → hodnocení hlásí ztráty → „Opravit“ vrátí list ≥ 95; 3D náhled tlačítkem
//  04 hřídel se zápichem 1,1 mm: „Výkres auto“ → DETAIL A, měřítko detailu výběrem → popis detailu se změní
//  05 otočení „Bokem“, řez místo pohledu zaškrtnutím
//  08 deska se třemi druhy děr: „Opravit“ u nálezu „řez neukazuje díry“ → lomený řez A–A
//  09 sestava s čepem: panel komponenty „Řez výkresu podél osy“ výběrem → uložená volba, čep v řezu se šrafuje jen s „řezat“
//  10 list sestavy (N22-08): „Připojit výkresy dílů“ převezme list čepu ze záložky, „Náhled jen pro kontrolu“ stáhne označené PDF a vypíše díl bez výkresu
//  11 sestava: „Stejné díly“ (N22-09) najde totéž těleso ve dvou polohách a po potvrzení nechá jeden řádek kusovníku
//  12 2D list: „Zdrojový model“ (N20-10) – po změně dílu štítek „List je starší než model“, potvrzení ho zruší; panel Tisk (N19-20) hlásí prostor modelu a tlačítko přepne na rozvržení
//  Telefon: 01–03, 06–12 dotykem přes spodní list „Panel listu“
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w26-vykres.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-vykres').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const BUSH = ['nový díl "Pouzdro"', 'válec 40 50', 'válec 50 8', 'díra 28 skrz v 0 0', 'funkční "Díra 1" H7', 'materiál 1.2842'].join('\n');
const SHAFT = ['nový díl "Hřídel"', 'skica XZ: čára 0 0 0 10 30 10 30 8.5 31.1 8.5 31.1 12 90 12 90 0 0 0', 'rotovat 360 osa X', 'materiál 1.0503'].join('\n');

const DIE = ['nový díl "Střižnice"', 'kvádr 80 60 25', 'díra 10.1 skrz v 40 30', 'díra 8 skrz v 12 12 v 68 48', 'díra závit M8 skrz v 68 12 v 12 48', 'materiál 1.2379'].join('\n');
const ASM = ['nový díl "Deska S"', 'kvádr 80 60 15', 'díra 16 skrz v 40 30', 'materiál 1.0570', 'nový díl "Čep S"', 'válec 16 60', 'materiál 1.0503', 'nová sestava "Uložení"', 'vložit "Deska S" ukotvit', 'vložit "Čep S" v 40 30 0'].join('\n');

const SAME = ['nový díl "Kostka A"', 'kvádr 40 20 10', 'díra 6 skrz v 10 10', 'nový díl "Kostka B"', 'kvádr 20 40 10', 'díra 6 skrz v 10 10', 'nová sestava "Dvojice"', 'vložit "Kostka A" ukotvit', 'vložit "Kostka B" v 80 0 0'].join('\n');
const FLAT = ['nový díl "Příložka"', 'kvádr 60 40 10 v 0 0 0', '2d nový "Příložka – list"', '2d obdélník 0,0 60,40', '2d rozvržení nové Hlavni A3'].join('\n');

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1000); return l; };
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
/** týž obsah bez ohledu na pořadí klíčů (řez nového listu se do voleb zapíše dřív než ostatní) */
const sorted = (j) => JSON.stringify(JSON.parse(j), (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const sheetOf = (p) => p.evaluate(() => { const d = window.mcad.getDocument(); const s = d.drawings[d.drawings.length - 1]; const strip = (a) => { const { id, by, no, ...r } = a; return r; }; /* id, kdo kótu vložil (člověk / agent) a pořadí se liší vždy */ const { smartGen, ...o } = s.options; /* otisk kót z náhodných id prvků – v každé aplikaci jiný */ return JSON.stringify({ o, a: s.annotations.map(strip) }, (k, v) => (k === 'id' || k === 'issued' ? undefined : v)); });

async function newDrawing(p, tap) {
  await p.evaluate(() => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => /^Výkres$/.test(x.innerText.trim())).click(); });
  await p.waitForTimeout(400);
  const btn = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
  if (tap) await btn.tap(); else await btn.click();
  await settle(p);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbonAny(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (!(await p.locator(sel).count())) {
    const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
    const o = p.locator(`[data-variants-open="${key}"]`).first();
    await o.scrollIntoViewIfNeeded();
    if (tap) await o.tap(); else await o.click();
    const v = p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first();
    await v.scrollIntoViewIfNeeded();
    if (tap) await v.tap(); else await v.click();
    return;
  }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
/** klepnutí na prvek panelu listu (na telefonu se nejdřív otevře spodní list) */
async function press(p, sel, tap) {
  if (tap && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
const done = (p) => p.waitForFunction(() => { const b = document.querySelector('[data-drawing-auto]'); return b && !b.disabled; }, null, { timeout: 180000 }).then(() => settle(p));
const score = (p) => p.locator('[data-w26-score]').getAttribute('data-w26-score').then(Number);

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
    const tap = name === 'telefon';
    let page = null; // při pádu kroku se uloží obrázek a text stránky
    try {
      const p = (page = await openCad(b, opts));
      ok(!/^✗/m.test(await run(p, BUSH)), `${name}: díl vznikl`);
      await newDrawing(p, tap);
      await press(p, '[data-drawing-auto]', tap);
      await done(p);
      const sc = await score(p);
      ok(sc >= 95, `${name} 01: Výkres auto z menu – skóre ${sc}`);
      await p.screenshot({ path: S + name + '-01.png' });
      const t1 = await texts(p);
      const gui = await sheetOf(p);
      // jediný pohled kreslený rovnou v řezu osou (sectionIn) popis A–A ani čáru řezu nemá – není v čem ji nakreslit
      ok(JSON.parse(gui).o.sectionIn === 'front' && t1.some((x) => /^Ra 1,6\?$/.test(x)) && t1.some((x) => /H7/.test(x)), `${name} 01: hlavní pohled v řezu, H7 a navržená drsnost na listu`);
      ok(t1.filter((x) => x === '?').length >= 2, `${name} 01: nevyplněné číslo výkresu a kreslil jsou v razítku „?“`);
      // táž sada příkazem v čisté aplikaci
      // vlastní prohlížeč: dvě okna CADu v jednom sdílejí grafický proces (bez karty softwarový) a první po zavření druhého i 20–30 s stálo
      const b2 = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
      const q = await openCad(b2, {});
      await run(q, BUSH + '\nvýkres auto');
      await settle(q);
      const cmd = await sheetOf(q);
      ok(sorted(gui) === sorted(cmd), `${name} 01: list z menu = list z příkazu výkres auto`);
      if (gui !== cmd) { fs.writeFileSync(S + name + '-gui.json', gui); fs.writeFileSync(S + name + '-cmd.json', cmd); }
      await b2.close();
      // samotné okno nesmí zamrznout: změří se, za jak dlouho stránka odpoví na dva snímky
      const wait = await p.evaluate(() => new Promise((r) => { const t = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => r(Math.round(performance.now() - t)))); }));
      ok(wait < 5000, `${name} 01: okno výkresu odpovídá (${wait} ms)`);

      await press(p, '[data-w26-confirm]', tap);
      await done(p);
      ok(!(await texts(p)).some((x) => /Ra .*\?/.test(x)) && (await p.locator('[data-w26-proposals]').count()) === 0, `${name} 02: Potvrdit návrhy – „?“ zmizel`);
      await p.locator('[data-w26-ra]').selectOption('6,3');
      await done(p);
      ok((await texts(p)).some((x) => /Ra 6,3/.test(x)), `${name} 02: obecná drsnost výběrem je v razítku`);

      // 06: číselná tolerance s důvodem (N22-06), počty tolerancí (N22-05), vyplnění „?“ v razítku (V26-06)
      const tol = p.locator('[data-fit-open][data-tol-current=""]').first();
      await tol.scrollIntoViewIfNeeded();
      if (tap) await tol.tap(); else await tol.click();
      await press(p, '[data-tol-kind="sym"]', tap);
      await p.locator('[data-tol-a1]').fill('0,02');
      await p.locator('[data-tol-why]').fill('průstřih');
      await press(p, '[data-fit-apply]', tap);
      await settle(p);
      const whyOf = () => p.evaluate(() => window.mcad.getDocument().drawings.at(-1).annotations.filter((a) => a.tolWhy).map((a) => `${a.tolerance?.kind}:${a.tolWhy}`).join('|'));
      await p.waitForTimeout(800);
      ok((await whyOf()) === 'sym:průstřih', `${name} 06: tolerance ±0,02 s důvodem z okna tolerance („${await whyOf()}“)`);
      await press(p, 'button:has-text("Kontrola kót – co chybí")', tap);
      const cnt = await p.locator('[data-tol-check]').innerText({ timeout: 30000 }).catch(() => '');
      ok(/tolerované kóty na listu 2/.test(cnt), `${name} 06: počty tolerancí v panelu kontroly (${cnt.split('\n').pop()})`);
      const num = p.locator('[data-title-field="number"]').first();
      await num.scrollIntoViewIfNeeded();
      const q0 = (await texts(p)).filter((x) => x === '?').length;
      await num.fill('E2E-001');
      await num.blur();
      await settle(p);
      const tt = await texts(p);
      ok(tt.includes('E2E-001') && tt.filter((x) => x === '?').length === q0 - 1, `${name} 06: číslo výkresu v razítku nahradí „?“`);
      await p.screenshot({ path: S + name + '-06.png' });

      // 03: pokažený list (řez vypnutý, náhled pryč) → hodnocení → Opravit
      await p.locator('[data-view-toggle="iso"]').first().scrollIntoViewIfNeeded();
      await p.locator('[data-view-toggle="iso"]').first().uncheck();
      await settle(p);
      await press(p, '[data-w26-score-run]', tap);
      await done(p);
      const low = await score(p);
      const losses = await p.locator('[data-w26-loss]').count();
      ok(low < 100 && losses > 0, `${name} 03: bez náhledu hodnocení klesne (${low}, nálezů ${losses})`);
      await press(p, '[data-w26-fix="výkres náhled auto"]', tap);
      await done(p);
      const back = await score(p);
      ok(back > low && back >= 95, `${name} 03: Opravit jedním klepnutím – ${low} → ${back}`);
      ok((await texts(p)).filter((x) => /^1:[25]$|^1:1$/.test(x)).length > 0, `${name} 03: menší 3D náhled má popis měřítka`);
      const sh0 = JSON.parse(await sheetOf(p)).o.viewShift?.[0] ?? 0;
      await press(p, '[data-w26-shift="5 0"]', tap);
      await settle(p);
      ok(JSON.parse(await sheetOf(p)).o.viewShift?.[0] === sh0 + 5, `${name} 07: posun všech pohledů šipkou o 5 mm`);
      await press(p, '[data-w26-shift="-5 0"]', tap);
      await settle(p);
      ok((JSON.parse(await sheetOf(p)).o.viewShift?.[0] ?? 0) === sh0, `${name} 07: šipka zpět vrátí list`);
      if (tap) {
        const over = await p.evaluate(() => { const r = document.querySelector('[data-w26-auto]').getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; });
        ok(over, 'telefon: panel se vejde na šířku obrazovky');
      }
      await p.screenshot({ path: S + name + '-03.png' });

      // 08 lomený řez jedním klepnutím z nálezu hodnocení
      await run(p, DIE);
      await newDrawing(p, tap);
      await press(p, '[data-drawing-auto]', tap);
      await done(p);
      await press(p, '[data-w26-fix="výkres auto lomený řez"]', tap);
      await done(p);
      const cuts = JSON.parse(await sheetOf(p)).o.cuts ?? [];
      ok(cuts.length === 1 && cuts[0].kind === 'stepped' && (await p.locator('[data-w26-fix="výkres auto lomený řez"]').count()) === 0, `${name} 08: Opravit → lomený řez A–A, nález zmizel (skóre ${await score(p)})`);
      await p.screenshot({ path: S + name + '-08.png' });

      // 09 čep v podélném řezu – ruční volba v panelu komponenty
      await run(p, ASM);
      await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^(Zavřít|Zpět na model|Model)$/.test(x.innerText.trim()) && x.offsetParent)?.click());
      await p.waitForTimeout(1500);
      await p.screenshot({ path: S + name + '-09a.png' });
      // telefon: strom je schovaný za tlačítkem; stejné jméno má i záložka dokumentu, proto řádek stromu
      if (tap) { await p.getByRole('button', { name: 'Správce historie' }).locator('visible=true').first().tap().catch(() => {}); await p.waitForTimeout(700); }
      const pin = p.locator('aside').getByText('Čep S', { exact: true }).locator('visible=true').first();
      if (tap) await pin.tap(); else await pin.click();
      await p.waitForTimeout(1200);
      if (tap) { await p.locator('[data-low-toggle]').tap(); await p.waitForTimeout(300); } // okno dílu začíná na telefonu nízko (OK27-02)
      const cs = p.locator('[data-comp-section]').first();
      await cs.scrollIntoViewIfNeeded();
      const c0 = await cs.inputValue();
      await cs.selectOption('cut');
      await p.waitForTimeout(800);
      const sec = await p.evaluate(() => JSON.stringify(window.mcad.getDocument().assembly?.components?.map((c) => c.section) ?? window.mcad.getDocument().components?.map((c) => c.section)));
      ok(c0 === 'auto' && /cut/.test(sec), `${name} 09: volba řezu čepu z panelu komponenty (${c0} → ${sec})`);

      // 10 výkresy dílů u sestavy a kontrolní náhled
      await run(p, 'výkres auto\nzáložka "Čep S"\nvýkres auto\nzáložka "Uložení"');
      await run(p, 'výkres přepočítat');
      await settle(p);
      const partSheets = () => p.evaluate(() => window.mcad.getDocument().components.map((c) => c.source.doc.drawings?.length ?? 0).join('|'));
      const ps0 = await partSheets();
      await press(p, '[data-w26-attach]', tap);
      await done(p);
      ok(ps0 === '0|0' && (await partSheets()) === '0|1' && /Čep S/.test(await p.locator('[data-w26-info]').innerText()), `${name} 10: list čepu připojen k sestavě (${ps0} → ${await partSheets()})`);
      const dl = p.waitForEvent('download', { timeout: 60000 });
      await press(p, '[data-w26-preview]', tap);
      const pdf = (await dl).suggestedFilename();
      await done(p);
      const inf = await p.locator('[data-w26-info]').innerText();
      ok(/JEN-PRO-KONTROLU\.pdf$/.test(pdf) && /Deska S – výkres chybí/.test(inf), `${name} 10: kontrolní náhled ${pdf} vyjmenuje díl bez výkresu`);
      await p.screenshot({ path: S + name + '-10.png' });

      // 11 stejné díly ve více polohách
      await run(p, SAME);
      await p.waitForFunction(() => window.mcad.getDocument().components?.length === 2, null, { timeout: 60000 });
      const names = () => p.evaluate(() => [...new Set(window.mcad.getDocument().components.map((c) => c.source.doc.name))].join('|'));
      const n0 = await names();
      await ribbonAny(p, 'sameParts', tap);
      await p.locator('[data-ask-ok]').waitFor({ timeout: 120000 });
      const ask = await p.locator('[data-ask-body]').innerText();
      if (tap) await p.locator('[data-ask-ok]').tap(); else await p.locator('[data-ask-ok]').click();
      await p.waitForFunction(() => new Set(window.mcad.getDocument().components.map((c) => c.source.doc.name)).size === 1, null, { timeout: 180000 }).catch(() => {});
      await p.waitForFunction(() => /✓/.test(document.querySelector('[data-ask-body]')?.innerText || ''), null, { timeout: 60000 }).catch(() => {});
      ok(n0 === 'Kostka A|Kostka B' && (await names()).split('|').length === 1, `${name} 11: Stejné díly – dva díly na jeden (${n0} → ${await names()}; „${ask.split('\n')[0]}“)`);
      await p.screenshot({ path: S + name + '-11.png' });
      await p.locator('[data-ask-ok]').click().catch(() => {});

      // 12 zdrojový model 2D listu a nesoulad tisku
      await run(p, FLAT);
      await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
      const tab2d = async (t) => { const l = p.locator(`[data-draft-tab="${t}"]`); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(300); };
      const btn2d = async (t) => { const l = p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: t }).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(500); };
      const hit = async (q) => { const l = p.locator(q).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(600); };
      await tab2d('output');
      await btn2d('Zdrojový model');
      await p.locator('[data-draft-source-pick]').selectOption('Příložka');
      await hit('[data-draft-source-link]');
      ok((await p.locator('[data-draft-source]').getAttribute('data-draft-source')) === 'ok' && !(await p.locator('[data-draft-outdated]').count()), `${name} 12: list podle modelu Příložka`);
      await run(p, 'záložka "Příložka"\ndíra 8 skrz v 30 20 10\nzáložka "Příložka – list"');
      await p.waitForSelector('[data-draft-outdated]', { timeout: 60000 });
      await hit('[data-draft-outdated]');
      await p.screenshot({ path: S + name + '-12-starsi.png' });
      ok((await p.locator('[data-draft-source]').getAttribute('data-draft-source')) === 'outdated', `${name} 12: po změně dílu „List je starší než model“`);
      await hit('[data-draft-source-confirm]');
      ok(!(await p.locator('[data-draft-outdated]').count()), `${name} 12: potvrzení štítek zruší`);
      await tab2d('output');
      await btn2d('Tisk / PDF');
      const target = p.locator('[data-plot="target"]');
      await target.selectOption('model');
      await p.waitForSelector('[data-plot-space="model"]', { timeout: 15000 });
      await p.screenshot({ path: S + name + '-12-tisk.png' });
      await hit('[data-plot-use-layout]');
      ok(!(await p.locator('[data-plot-space="model"]').count()), `${name} 12: panel Tisk hlásí prostor modelu, tlačítko přepne na rozvržení`);

      if (!tap) {
        // 04 detail
        await run(p, SHAFT);
        await newDrawing(p, false);
        await press(p, '[data-drawing-auto]', false);
        await done(p);
        const d = (await texts(p)).find((x) => /^DETAIL A/.test(x));
        ok(/DETAIL A \(\d+:1\)/.test(d || ''), `PC 04: zápich 1,1 mm v detailu („${d}“), skóre ${await score(p)}`);
        const sel = p.locator('section', { hasText: 'Detailní pohledy' }).locator('select').first();
        await sel.scrollIntoViewIfNeeded();
        const v0 = await sel.inputValue();
        await sel.selectOption(v0 === '2' ? '5' : '2');
        await settle(p);
        const d2 = (await texts(p)).find((x) => /^DETAIL A/.test(x));
        ok(d2 && d2 !== d, `PC 04: měřítko detailu výběrem – „${d2}“`);
        await p.screenshot({ path: S + 'PC-04.png' });
        // 05 otočení bokem
        await p.getByRole('button', { name: 'Bokem', exact: true }).click();
        await settle(p);
        const o = JSON.parse(await sheetOf(p)).o;
        ok(o.rotation === 1000, 'PC 05: otočení Bokem z menu');
      }
      ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await p.context().close();
    } catch (e) {
      ok(false, `${name}: ${String(e).slice(0, 400)}`);
      if (page && !page.isClosed()) {
        await page.screenshot({ path: S + name + '-pad.png' }).catch(() => {});
        fs.writeFileSync(S + name + '-pad.txt', await page.evaluate(() => { const d = window.mcad?.getDocument(); return `${location.href}\n${JSON.stringify(d?.drawings)}\n${document.body.innerText}`; }).catch(String));
      }
    }
  }
  await b.close();
  setTimeout(() => process.exit(), 1000).unref(); // okno srovnání může po pádu kroku zůstat otevřené
  console.log(fails ? `\nCHYBY: ${fails}` : '\nVšechny kontroly prošly');
})();
