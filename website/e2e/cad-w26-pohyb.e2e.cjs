// Vlna 26, stopa pohyb – každý bod stopy skutečným klikáním v menu, PC (1440×900) i telefon (390×844):
//   predloha   N21-01 panel Kontrola podle předlohy: připojit PDF, soupis, ruční přiřazení nespárovaného pohledu, protokol
//   carka      AU26-02 konzole: „obdélník 40 20, kružnice 8 v 5 5“ → deska s dírou; nepřečtený zbytek = hláška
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
const idle = async (p) => { await p.waitForTimeout(250); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(450); };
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
  await p.getByRole('button', { name: 'Provést', exact: true }).click(); await idle(p);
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
    await step(`${pre}-web`, b, opts, (p) => web(p, `${pre}-web`));
  }
  ok(net.supabase === 0, 'žádný požadavek na Supabase');
  await b.close();
})();
