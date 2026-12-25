// Vlna 26, stopa pohyb – každý bod stopy skutečným klikáním v menu, PC (1440×900) i telefon (390×844):
//   predloha   N21-01 panel Kontrola podle předlohy: připojit PDF, soupis, ruční přiřazení nespárovaného pohledu, protokol
//   carka      AU26-02 konzole: „obdélník 40 20, kružnice 8 v 5 5“ → deska s dírou; nepřečtený zbytek = hláška
//   kolize     N22-03 limit, pokrytí, Pokračovat v kontrole, CSV · pohyb N22-04 skupina, N22-11 diagram kanálů, CSV
//   kresleni   N21-05 šrafa po zrcadlení, N21-04 popisek poloměru, N20-03 tisk a Ověřit PDF
//   pokracovani N20-06 Pokračovat od řádku N · nakup N22-12 připojovací plochy proti modelu dodavatele
//   desetinna  AU26-15 čárka i tečka v polích (prvek, nastavení, výkres, kolize, pohyb, web), AU26-08 klávesy vzorce na telefonu
// Syntetická geometrie, žádný požadavek mimo testovaný server.
// Spuštění: scripts/zkouska.sh env E2E_BASE=http://localhost:3461 node e2e/cad-w26-pohyb.e2e.cjs <složka>   (ONLY=tel-predloha)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-pohyb').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-pohyb: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const PC = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const net = { reports: [], supabase: 0 };
async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => { net.supabase++; return r.abort(); });
  await ctx.route('**/__mncad_report', (r) => { try { net.reports.push(JSON.parse(r.request().postData() || '{}').p_report || {}); } catch { net.reports.push({}); } return r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }); });
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  for (let i = 0; i < 10; i++) {
    const cont = p.getByRole('button', { name: /Pokračovat v práci|Continue working|Weiter arbeiten/ }).first();
    if (!(await cont.isVisible().catch(() => false))) break;
    await cont.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(1200);
  }
  return p;
}
const idle = async (p) => { await p.waitForTimeout(250); await p.waitForFunction(() => !window.mncad?.progress?.(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(450); };
const run = async (p, t) => { const r = String(await p.evaluate((t) => window.mncad.run(t), t)); await idle(p); return r; };
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());
const step = async (name, b, opts, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  const ctx = await ctxOf(b, opts);
  const p = await openCad(ctx);
  p.phone = !!opts.isMobile;
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  try { await fn(p); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n').slice(0, 2).join(' ')}`); }
  await p.screenshot({ path: S + name + '.png' }).catch(() => {});
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
  await ctx.close();
};
/** prvek je celý v okně (dá se na něj klepnout) */
const reachable = async (p, sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); const v = p.viewportSize(); return !!r && r.x >= -1 && r.y >= -1 && r.x + r.width <= v.width + 1 && r.y + r.height <= v.height + 1; };

/** panel listu: na telefonu za tlačítkem „Panel listu“ */
const sheetPanel = async (p) => { if (p.phone && !(await p.locator('[data-ref-open]').first().isVisible().catch(() => false))) await p.getByRole('button', { name: /Panel listu/ }).click(); };

const PART = 'nový díl "Kostka"\nkvádr 100 60 30 v 0 0 0\ndíra průchozí 8 v 25 30\ndíra 30 hloubka 12 v 25 30\ndíra 20 hloubka 18 v 70 30';
let refPdf = null;
async function predloha(p, name) {
  if (!refPdf) {
    await run(p, `${PART}\nvýkres A2 měřítko 1:1 pohledy přední,horní řez XZ odsazení -30\nvýkres dokótovat\nvýkres kóta vodorovně pohled řez 60 12 80 12`);
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), run(p, 'výkres export pdf')]);
    await d.saveAs(S + 'predloha.pdf');
    refPdf = S + 'predloha.pdf';
  }
  // díl delší o 20 mm: přední a horní pohled předlohy se nespárují
  await run(p, PART.replace('100 60 30', '120 60 30').replace('Kostka', 'Delší'));
  await run(p, 'výkres');
  await sheetPanel(p);
  await p.locator('[data-ref-open]').first().click();
  await p.locator('[data-ref-panel]').waitFor();
  await p.locator('[data-ref-file]').setInputFiles(refPdf);
  await p.waitForFunction(() => !!window.mncad.getDocument().reference, null, { timeout: 60000 });
  await idle(p);
  await p.locator('[data-ref-act="inventory"]').click(); await idle(p);
  await p.locator('[data-ref-act="protocol"]').click(); await idle(p);
  const un = await p.locator('[data-ref-row][data-ref-status="unpaired"]').count();
  ok(un >= 1, `${name}: kóty nespárovaných pohledů jsou NESPÁROVÁNO (${un}), ne CHYBÍ`);
  ok(/Nespárované pohledy předlohy/.test(await p.locator('[data-ref-pairs]').innerText()), `${name}: panel nabízí ruční přiřazení`);
  await p.screenshot({ path: S + name + '-nesparovano.png' });
  await p.locator('[data-ref-pair-view]').selectOption('1.1');
  await p.locator('[data-ref-pair-to]').selectOption('přední');
  ok(await reachable(p, '[data-ref-pair-set]'), `${name}: tlačítko Přiřadit je v okně`);
  await p.locator('[data-ref-pair-set]').click(); await idle(p);
  ok(/pohled předlohy 1\.1 = přední/.test(await p.locator('[data-ref-out]').innerText()), `${name}: hláška přiřazení (${(await p.locator('[data-ref-out]').innerText()).slice(0, 110)})`);
  // řez s rovinou z polí
  await p.locator('[data-ref-pair-view]').selectOption('1.2');
  await p.locator('[data-ref-pair-to]').selectOption('řez XZ');
  await p.locator('[data-ref-pair-coord]').fill('30');
  await p.locator('[data-ref-pair-set]').click(); await idle(p);
  ok(/1\.2 = řez XZ \(Y = 30\)/.test(await p.locator('[data-ref-out]').innerText()), `${name}: řez XZ Y=30 přiřazen`);
  const d = await getDoc(p);
  ok(d.reference.pairs && d.reference.pairs['1.1'] && d.reference.pairs['1.2'], `${name}: přiřazení je uložené v dokumentu`);
  await p.locator('[data-ref-act="control"]').click(); await idle(p);
  await p.locator('[data-ref-act="protocol"]').click(); await idle(p);
  const un2 = await p.locator('[data-ref-row][data-ref-status="unpaired"]').count();
  ok(un2 < un, `${name}: po přiřazení ubylo nespárovaných (${un} → ${un2})`);
}

/** příkaz vepsaný do konzole a tlačítko Provést (cesta člověka, ne API) */
async function konzole(p, text) {
  await p.evaluate(() => window.mncad.openConsole()); await p.waitForTimeout(400);
  const ta = p.getByLabel('Textové příkazy nebo JSON', { exact: true });
  await ta.fill(text);
  const before = await p.locator('[data-agent-output]').innerText();
  await p.getByRole('button', { name: 'Provést', exact: true }).click();
  // protokol běhu (ne úvodní text ani „Probíhá běh…“) – na vytíženém stroji začne běh až za chvíli
  await p.waitForFunction((b) => { const t = document.querySelector('[data-agent-output]')?.innerText ?? ''; return t !== b && !/Probíhá běh|čeká ve frontě/.test(t); }, before, { timeout: 120000 }).catch(() => {});
  await idle(p);
  return p.locator('[data-agent-output]').innerText();
}
async function carka(p, name) {
  await run(p, 'nový díl "Deska"');
  const out = await konzole(p, 'skica XY: obdélník 40 20, kružnice 8 v 5 5');
  const sk = (await getDoc(p)).features.filter((f) => f.type === 'sketch').pop();
  ok(sk && sk.entities.map((e) => e.type).join() === 'rect,circle', `${name}: čárka mezi entitami = obě entity (${sk && sk.entities.map((e) => e.type).join()})`);
  ok(!/^\s*✗/m.test(out), `${name}: bez chyby (${out.split("\n").filter((l) => l.includes("✗")).join(" ").slice(0, 300)})`);
  const o2 = await konzole(p, 'skica XY: obdélník 40 20 zaoblit rohy 5 5');
  ok(/nepřečtený zbytek|✗|⚠/.test(o2), `${name}: nepřečtený zbytek se hlásí (${o2.slice(-160).replace(/\n/g, ' ')})`);
}

/** napíše text po znacích z klávesnice a vrátí, co bylo v poli po „23,“ / „23.“ */
async function pis(p, f, text) {
  await f.click(); await f.press('Control+a');
  await f.pressSequentially(text.slice(0, 3), { delay: 25 });
  const half = await f.inputValue();
  await f.pressSequentially(text.slice(3), { delay: 25 });
  await f.press('Enter'); await p.waitForTimeout(700);
  return half;
}
/** obě podoby čísla v poli dají stejný výsledek `read()` = 23,5 a nedopsané „23,“ zůstane */
async function obe(p, name, f, read, want = 23.5) {
  await f.scrollIntoViewIfNeeded();
  for (const t of ['23,5', '23.5']) {
    await pis(p, f, '71').catch(() => {});
    const half = await pis(p, f, t);
    await idle(p);
    const v = await read();
    ok(half === t.slice(0, 3) && Math.abs(v - want) < 1e-9, `${name}: „${t}“ → ${v} (po třech znacích v poli „${half}“)`);
  }
}
const mark = (p, sel, value, tag) => p.evaluate(([sel, value, tag]) => {
  document.querySelectorAll(`[data-e2e="${tag}"]`).forEach((e) => e.removeAttribute('data-e2e'));
  const el = [...document.querySelectorAll(sel)].find((x) => (value === null || x.value === value) && x.getBoundingClientRect().width > 0);
  if (el) el.setAttribute('data-e2e', tag);
  return !!el;
}, [sel, value, tag]);
async function desetinna(p, name) {
  // prvek ve stromu
  await run(p, 'nový díl "Deska"\nkvádr 100 60 10');
  const box = (await getDoc(p)).features.find((f) => f.type === 'box');
  const row = p.locator(`[data-feature-row="${box.id}"]`).first();
  if (!(await row.isVisible().catch(() => false))) { await p.getByRole('button', { name: 'Správce historie', exact: true }).first().click(); await p.waitForTimeout(500); }
  await row.click(); await p.waitForTimeout(800);
  if (!(await mark(p, 'input', '100', 'len'))) { await row.click({ button: 'right' }); await p.getByRole('button', { name: /^Upravit/ }).first().click(); await p.waitForTimeout(800); await mark(p, 'input', '100', 'len'); }
  const len = p.locator('[data-e2e="len"]');
  await obe(p, `${name} prvek (kvádr)`, len, async () => { const s = JSON.stringify((await getDoc(p)).features.find((f) => f.id === box.id)); return /23\.5/.test(s) ? 23.5 : s; });
  if (p.phone) {
    // AU26-08: klávesy + − × ÷ ( ) nad klávesnicí telefonu
    await len.tap(); await len.press('Control+a'); await len.pressSequentially('50');
    ok(await reachable(p, '[data-num-keys]'), `${name}: lišta kláves pro vzorec je v okně`);
    const h = await p.locator('[data-num-key="*"]').boundingBox();
    ok(h.height >= 44 && h.width >= 44, `${name}: klávesy jsou velké (${Math.round(h.width)}×${Math.round(h.height)} px)`);
    await p.locator('[data-num-key="*"]').tap();
    await len.pressSequentially('2');
    ok((await len.inputValue()) === '50*2', `${name}: klávesa × vepsala operátor („${await len.inputValue()}“)`);
    await p.locator('[data-num-key="-"]').tap(); await len.pressSequentially('10'); await len.press('Enter'); await idle(p);
    ok(/[[:,]90[,}\]]/.test(JSON.stringify((await getDoc(p)).features.find((f) => f.id === box.id))), `${name}: vzorec z telefonu 50*2-10 → ${await len.inputValue()}`);
  }
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  // výkres: mezera přerušení
  await run(p, 'nový díl "Hřídel"\nválec 20 80\nvýkres z modelu A4\nvýkres');
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 }); await p.waitForTimeout(2500);
  if (p.phone) { await p.getByRole('button', { name: /Panel listu/ }).click(); await p.waitForTimeout(500); }
  await p.locator('[data-drawing-workspace] [data-view-tool="break"]').first().click(); await p.waitForTimeout(500);
  await mark(p, '[data-drawing-workspace] [data-num-field]', null, 'drw');
  const drw = p.locator('[data-e2e="drw"]');
  await obe(p, `${name} výkres (mezera přerušení)`, drw, async () => Number((await drw.inputValue()).replace(',', '.')));
  await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
  await p.waitForTimeout(500);
  // sestava: pohybová studie a tolerance kolizí
  await run(p, ['nový díl "Blok"', 'kvádr 40 40 20', 'nový díl "Čep"', 'válec 8 30', 'nová sestava "Celek"', 'vložit "Blok" v 0 0 0 ukotvit', 'vložit "Čep" v 20 20 20', 'kolize'].join('\n'));
  await p.waitForSelector('[data-clash-panel]', { timeout: 60000 });
  await p.locator('[data-clash-rules] summary').first().click(); await p.waitForTimeout(300);
  await obe(p, `${name} kolize (tolerance dotyku)`, p.locator('[data-clash-tol]'), async () => (await getDoc(p)).clashTol);
}
/** uloží stažený soubor po kliknutí a vrátí jeho text */
async function stahni(p, sel, name) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.locator(sel).first().click()]);
  const f = S + name + '-' + d.suggestedFilename(); await d.saveAs(f);
  return fs.readFileSync(f, 'utf8');
}
/** N22-03: časový limit z konzole → panel Kolize ukáže pokrytí, Pokračovat dopočítá zbytek, tabulka CSV */
async function kolize(p, name) {
  const rows = ['nový díl "Kolo"', 'kolo čelní m 2 z 24 b 10 díra 12', 'nová sestava "Mnoho kol"'];
  for (let i = 0; i < 8; i++) rows.push(`vložit "Kolo" v ${i * 9} ${(i % 3) * 7} ${(i % 4) * 3}${i ? '' : ' ukotvit'}`);
  await run(p, rows.join('\n'));
  const out = await konzole(p, 'kolize limit 1');
  ok(/zkontrolovány jen z/.test(out), `${name}: limit = ⚠ neúplná kontrola (${out.split('\n').filter((l) => /⚠/.test(l)).join(' ').slice(0, 160)})`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  if (!(await p.locator('[data-clash-panel]').first().isVisible().catch(() => false))) await p.getByRole('button', { name: /Kolize/ }).first().click();
  await p.locator('[data-clash-coverage]').waitFor();
  const n0 = Number(await p.locator('[data-clash-coverage]').getAttribute('data-clash-open'));
  ok(n0 > 0 && /není „bez kolizí“/.test(await p.locator('[data-clash-coverage]').innerText()), `${name}: panel hlásí ${n0} dvojic bez výsledku`);
  ok(await reachable(p, '[data-clash-resume]'), `${name}: tlačítko Pokračovat v kontrole je v okně`);
  await p.screenshot({ path: S + name + '-neuplna.png' });
  await p.locator('[data-clash-resume]').click();
  await p.waitForFunction(() => { const e = document.querySelector('[data-clash-coverage]'); return e && e.getAttribute('data-clash-open') === '0'; }, null, { timeout: 300000 });
  await idle(p);
  ok(/100/.test(await p.locator('[data-clash-coverage]').getAttribute('data-clash-coverage')), `${name}: po Pokračovat pokrytí 100 %`);
  const csv = await stahni(p, '[data-clash-csv]', name);
  ok(csv.split('\n').filter((l) => /Kolo/.test(l)).length >= 5, `${name}: tabulka CSV má řádky dvojic (${csv.split('\n').length} řádků)`);
}
/** N22-04, N22-11, N22-03: skupina dílů, studie, diagram kanálů, tabulka kolizí studie */
async function pohyb(p, name) {
  await run(p, ['nový díl "Deska"', 'kvádr 200 80 10', 'nový díl "Čep"', 'válec 10 30', 'nový díl "Rameno"', 'kvádr 60 12 6 v -6 -6 0', 'díra 10 skrz v 0 0', 'nová sestava "Mechanismus"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Čep" v 100 40 10 ukotvit', 'vložit "Rameno" v 100 40 12',
    'sestava vazba souosost "Rameno" Ø10 "Čep" Ø10', 'sestava vazba vzdálenost "Rameno" -Z "Deska" +Z hodnota=2', 'pohyb motor rotační "Rameno" 0..400 kroky 20', 'pohyb kolize'].join('\n'));
  await run(p, 'pohyb');
  await p.locator('[data-motion-panel]').waitFor();
  const g = p.locator('[data-motion-group-on]');
  if (!(await g.isVisible().catch(() => false))) { const c = p.locator('[data-motion-collisions]').first(); await c.scrollIntoViewIfNeeded(); if (await c.evaluate((e) => e.type === 'checkbox' && !e.checked)) await c.click(); }
  await g.scrollIntoViewIfNeeded(); await g.click();
  await p.locator('[data-motion-group-comp="Rameno"]').click();
  ok(/Deska|Čep|mimo skupinu/.test((await p.locator('[data-motion-group]').innerText())), `${name}: skupina vypíše doplněné díly a co je mimo`);
  await p.locator('[data-motion-run]').first().click(); await idle(p);
  await p.locator('[data-motion-result]').first().waitFor({ timeout: 120000 });
  const d = p.locator('[data-motion-diagram]'); await d.scrollIntoViewIfNeeded();
  if (!(await p.locator('[data-diagram-channel]').first().isVisible().catch(() => false))) await d.locator('summary, button').first().click();
  await p.waitForTimeout(300);
  const chans = await p.locator('[data-diagram-channel]').evaluateAll((els) => els.map((e) => e.getAttribute('data-diagram-channel')));
  ok(chans.length > 0, `${name}: seznam kanálů diagramu (${chans.slice(0, 5).join(' · ')})`);
  if (!(await p.locator('[data-diagram-plot] svg, svg[data-diagram-plot]').first().isVisible().catch(() => false))) await p.locator('[data-diagram-channel]').first().click();
  ok(await p.locator('[data-diagram-plot]').first().isVisible(), `${name}: diagram je nakreslený`);
  await p.locator('[data-diagram-plot]').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: S + name + '-diagram.png' });
  const svg = await stahni(p, '[data-diagram-svg]', name);
  ok(/<svg/.test(svg) && /<(polyline|path)/.test(svg), `${name}: SVG diagramu staženo (${svg.length} B)`);
  const csv = await stahni(p, '[data-motion-clash-csv]', name);
  ok(csv.length > 20, `${name}: CSV kolizí studie staženo (${csv.split('\n')[0].slice(0, 80)})`);
}
/** N21-05 šrafa po zrcadlení myší / dotykem · N21-04 popisek poloměru · N20-03 tisk a Ověřit PDF */
async function kresleni(p, name) {
  await run(p, '2d nový "Řez" mm\n2d obdélník 0,0 60,20\n2d šrafa vzor ANSI31 měřítko 1 10,10');
  await p.locator('[data-draft-canvas]').waitFor(); await p.waitForTimeout(800);
  await run(p, '2d zoom okno -20,-40 80,40');
  const ents = async () => (await getDoc(p)).draft.entities;
  const h0 = (await ents()).find((e) => /HATCH/i.test(e.type));
  ok(!!h0, `${name}: šrafa založená (${(await ents()).map((e) => e.type).join()})`);
  await run(p, '2d vyber vše');
  await p.locator('[data-draft-tab]', { hasText: /^Úpravy$/ }).click();
  const btn = p.locator('[data-draft-workspace]').getByRole('button', { name: /^Zrcadlit/ }).first();
  await btn.scrollIntoViewIfNeeded(); await btn.click();
  await p.waitForTimeout(400);
  const box = await p.locator('[data-draft-canvas]').boundingBox();
  const scr = async (X, Y) => { const v = JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view')); return [box.x + (X - v.cx) * v.scale + v.w / 2, box.y + v.h / 2 - (Y - v.cy) * v.scale]; };
  for (const [X, Y] of [[0, 0], [60, 0]]) { const [x, y] = await scr(X, Y); if (p.phone) await p.touchscreen.tap(x, y); else { await p.mouse.move(x - 3, y + 3); await p.mouse.move(x, y); await p.mouse.click(x, y); } await p.waitForTimeout(500); }
  const ne = p.locator('[data-draft-choices] button', { hasText: /^Ne/ }).first();
  if (await ne.isVisible().catch(() => false)) await ne.click(); else await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  const hs = (await ents()).filter((e) => /HATCH/i.test(e.type));
  ok(hs.length === 2, `${name}: po zrcadlení dvě šrafy (${hs.length}; ${await p.locator('[data-draft-prompt]').first().innerText().catch(() => '')})`);
  await p.screenshot({ path: S + name + '-zrcadlo.png' });
  const pl = [];
  for (const h of hs) pl.push((((await run(p, `2d výpis ${h.id}`)).match(/Plocha:\s*([\d.,]+)/) || [])[1] || '?').replace(',', '.'));
  ok(pl.length === 2 && pl.every((x) => Math.abs(Number(x) - 1200) < 0.01) && /-20/.test(JSON.stringify(hs[1])), `${name}: obě šrafy 1200 mm², zrcadlená leží pod osou (${pl.join(' · ')})`);
  // popisek poloměru, který nesedí k oblouku
  const o = await konzole(p, '2d kružnice 40,60 10\n2d odkaz 50,60 70,75 "R12"');
  ok(/R12|poloměr/i.test(o) && /⚠/.test(o), `${name}: popisek R12 na kružnici R10 = ⚠ (${o.split('\n').filter((l) => /⚠/.test(l)).join(' ').slice(0, 160)})`);
  for (const z of (await p.getByRole('button', { name: 'Zavřít', exact: true }).all()).reverse()) if (await p.locator('#agent-input').isVisible()) await z.click({ timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(400); ok(!(await p.locator('#agent-input').isVisible()), `${name}: konzole se zavře tlačítkem Zavřít`);
  // tisk a ověření PDF z panelu
  await run(p, '2d nový "Příruba" mm\n2d kružnice 0,0 40\n2d text 0,50 5 0 "Příruba Ø80 – čelo"');
  await p.locator('[data-draft-canvas]').waitFor(); await p.waitForTimeout(500);
  if (p.phone) { const t = p.getByRole('button', { name: /Tisk/ }); let done = false; for (let i = 0; i < (await t.count()); i++) if (await t.nth(i).isVisible()) { await t.nth(i).click(); done = true; break; } if (!done) await p.keyboard.press('Control+p'); } else await p.keyboard.press('Control+p');
  await p.locator('[data-plot-panel]').first().waitFor();
  ok(await reachable(p, '[data-plot-verify]'), `${name}: tlačítko Ověřit PDF je v okně`);
  await p.locator('[data-plot-verify]').click();
  await p.locator('[data-plot-verified]').waitFor({ timeout: 120000 });
  const v = await p.locator('[data-plot-verified]').innerText();
  ok(/ověřeno zpětným čtením/.test(v) && /textů 1/.test(v) && /diakritika v pořádku/.test(v), `${name}: Ověřit PDF (${v.slice(0, 160).replace(/\n/g, ' ')})`);
}
/** N20-06: chyba ve skriptu → oprava řádku → Pokračovat od řádku N */
async function pokracovani(p, name) {
  const o = await konzole(p, 'nový díl "Deska"\nkvádr 100 60 12\ndíra 10 skrs v 20 20\nzaoblit 3 hrany svislé');
  ok(/✗ řádek 3/.test(o), `${name}: chyba na řádku 3 (${o.split('\n').filter((l) => /✗/.test(l))[0]?.slice(0, 120)})`);
  const c = p.locator('[data-run-continue]');
  await c.waitFor({ timeout: 30000 });
  const n = Number(await c.getAttribute('data-run-continue'));
  const tabs = await p.evaluate(() => (window.mncad.documents ? window.mncad.documents().length : -1));
  const ta = p.getByLabel('Textové příkazy nebo JSON', { exact: true });
  await ta.fill((await ta.inputValue()).replace('skrs', 'skrz'));
  ok(await reachable(p, '[data-run-continue]'), `${name}: tlačítko Pokračovat od řádku ${n} je v okně`);
  await p.screenshot({ path: S + name + '-tlacitko.png' });
  await c.click(); await p.waitForFunction(() => { const t = document.querySelector('[data-agent-output]')?.innerText ?? ''; return !/Probíhá běh/.test(t) && !document.querySelector('[data-run-continue]'); }, null, { timeout: 60000 }); await idle(p);
  const o2 = await p.locator('[data-agent-output]').innerText();
  { const bad = o2.split('\n').filter((l) => /^\s*✗/.test(l)); ok(!bad.length && /Díra 1/.test(o2), `${name}: pokračování bez chyby (${(bad.join(' ') || o2.split('\n').filter((l) => l.includes('✗')).join(' ') || o2.slice(0, 120)).slice(0, 300).replace(/\n/g, ' ')})`); };
  const f = (await getDoc(p)).features.map((x) => x.type);
  ok(f.join() === 'box,hole,fillet', `${name}: řádky před chybou se neopakovaly (${f.join()})`);
  ok(tabs < 0 || (await p.evaluate(() => window.mncad.documents().length)) === tabs, `${name}: žádná záložka navíc`);
}
/** N22-12: nakupovaný díl – druh, revize a odkaz v poli, připojovací plochy v Porovnat s referencí */
async function nakup(p, name) {
  await run(p, 'nový díl "Motor"\nkvádr 60 60 40\ndíra 6 skrz v 10 10\ndíra 6 skrz v 50 50');
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), run(p, 'export step')]);
  const f = S + name + '-ref.step'; await d.saveAs(f);
  // model s jednou dírou jinde
  await run(p, 'nový díl "Motor B"\nkvádr 60 60 40\ndíra 6 skrz v 10 10\ndíra 6 skrz v 45 50\ndruh nakupovaný katalog "M-60"');
  const dlg = p.locator('[data-compare-dialog]');
  await p.getByRole('button', { name: 'Nástroje', exact: true }).first().click();
  const cb = p.getByRole('button', { name: /Porovnat s referencí/ }).first();
  await cb.scrollIntoViewIfNeeded(); await cb.click();
  await dlg.waitFor();
  await p.locator('[data-compare-file]').setInputFiles(f).catch(async () => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-compare-file]').click()]); await fc.setFiles(f); });
  await p.waitForTimeout(1500); await idle(p);
  await p.locator('[data-compare-run]').first().click();
  await p.locator('[data-compare-attach]').waitFor({ timeout: 120000 });
  const a = p.locator('[data-compare-attach]'); await a.scrollIntoViewIfNeeded();
  ok((await a.getAttribute('data-compare-attach')) === 'bad' && /Ø6 osa Z v \[X 50; Y 50\]/.test(await a.innerText()), `${name}: posunutá připojovací díra je vidět (${(await a.innerText()).slice(0, 200).replace(/\n/g, ' ')})`);
}
async function web(p, name) {
  await p.goto(BASE + '/strojovy-park', { waitUntil: 'networkidle', timeout: 180000 });
  const f = p.locator('input[inputmode="decimal"]').first();
  await obe(p, `${name} web „Vejde se váš díl?“`, f, async () => { const t = decodeURIComponent((await p.locator('a[href^="mailto:"][href*="23"]').first().getAttribute('href').catch(() => '')) || ''); return /23[.,]5/.test(t) ? 23.5 : t.slice(0, 200) || 'odkaz bez hodnoty'; });
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [pre, opts] of [['pc', PC], ['tel', PHONE]]) {
    await step(`${pre}-predloha`, b, opts, (p) => predloha(p, `${pre}-predloha`));
    await step(`${pre}-carka`, b, opts, (p) => carka(p, `${pre}-carka`));
    await step(`${pre}-desetinna`, b, opts, (p) => desetinna(p, `${pre}-desetinna`));
    await step(`${pre}-kolize`, b, opts, (p) => kolize(p, `${pre}-kolize`));
    await step(`${pre}-pohyb`, b, opts, (p) => pohyb(p, `${pre}-pohyb`));
    await step(`${pre}-kresleni`, b, opts, (p) => kresleni(p, `${pre}-kresleni`));
    await step(`${pre}-pokracovani`, b, opts, (p) => pokracovani(p, `${pre}-pokracovani`));
    await step(`${pre}-nakup`, b, opts, (p) => nakup(p, `${pre}-nakup`));
    await step(`${pre}-web`, b, opts, (p) => web(p, `${pre}-web`));
  }
  ok(net.supabase === 0, 'žádný požadavek na Supabase');
  await b.close();
})();
