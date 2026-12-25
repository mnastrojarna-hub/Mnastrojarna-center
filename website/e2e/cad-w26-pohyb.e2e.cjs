// Vlna 26, stopa pohyb – každý bod stopy skutečným klikáním v menu, PC (1440×900) i telefon (390×844):
//   predloha   N21-01 panel Kontrola podle předlohy: připojit PDF, soupis, ruční přiřazení nespárovaného pohledu, protokol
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

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [pre, opts] of [['pc', PC], ['tel', PHONE]]) {
    await step(`${pre}-predloha`, b, opts, (p) => predloha(p, `${pre}-predloha`));
  }
  ok(net.supabase === 0, 'žádný požadavek na Supabase');
  await b.close();
})();
