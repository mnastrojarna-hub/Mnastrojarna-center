// Vlna 26, stopa M1 (M26-06, M26-08, N19-04) skutečným klikáním, PC 1440×900 i telefon 390×844:
//   volnosti   tlačítko Stupně volnosti u seznamu vazeb · faze   fáze a střih „když hodnota vazby dosáhne“ v kinematice i dynamice
//   list       ⚠ překryvu kusů pole, celkové rozměry listu sestavy nad 1 m
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w26-m1.e2e.cjs <složka>   (ONLY=tel-faze … jen část)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-m1').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-m1: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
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
const LIS = `nový díl "Deska A"
kvádr 100 100 10
díra 20,2 skrz v 50 50
nový díl "Plech"
kvádr 80 80 1
nový díl "Střižník"
válec 20 40
nový díl "Deska B"
kvádr 100 100 10
nová sestava "Lis"
vložit "Deska A" ukotvit
vložit "Plech" v 10 10 10 ukotvit
vložit "Střižník" v 50 50 20
vložit "Deska B" v 0 0 60
sestava vazba vzdálenost "Střižník" spodní "Deska A" horní hodnota 10 název "ZDVIH"
sestava vazba zámek "Střižník" "Deska B" název "PEVNE"
sestava vazba vzdálenost "Deska B" spodní "Deska A" horní hodnota 50 název "VYSKA"
sestava vazba "VYSKA" potlačit`;
// přehrávací lišta leží přes panel (jde odsunout / zavřít) – prvek se doroluje nad ni jako prstem
const vis = async (p, sel) => { const l = p.locator(sel).first(); await l.waitFor({ state: 'attached', timeout: 30000 }); await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); if (p.phone) await l.evaluate((e) => { let q = e.parentElement; while (q && !(q.scrollHeight > q.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(q).overflowY))) q = q.parentElement; if (q) q.scrollTop += e.getBoundingClientRect().top - q.getBoundingClientRect().top - 40; }); await p.waitForTimeout(200); return l; };

/** bod 2: tlačítko Stupně volnosti u seznamu vazeb */
async function volnosti(p, name) {
  await run(p, LIS);
  if (!(await p.locator('[data-asm-freedom-run]').first().isVisible().catch(() => false)) && p.phone) {
    const open = p.getByRole('button', { name: 'Správce historie', exact: true }).first();
    await open.click().catch(() => {});
    await p.waitForTimeout(500);
  }
  const b = await vis(p, '[data-asm-freedom-run]');
  ok(await reachable(p, '[data-asm-freedom-run]'), `${name}: tlačítko Stupně volnosti je v okně`);
  await b.click();
  await p.locator('[data-asm-freedom-comp]').first().waitFor({ timeout: 60000 });
  const t = await p.locator('[data-asm-freedom]').innerText();
  ok(/Stupně volnosti: 3/.test(t), `${name}: Vzdálenost + zámek nechají 3 volnosti celku (${t.replace(/\n/g, ' ').slice(0, 220)})`);
  ok(/posuv X/.test(t) && /natočení kolem Z/.test(t), `${name}: volnosti jsou vypsané po osách`);
  await p.screenshot({ path: S + name + '.png' });
  await p.locator('[data-asm-freedom-comp="Střižník"]').click();
}

/** body 3 a 4: fáze platí i v dynamice, střih začne podle vazby, kterou motor nepohání */
async function faze(p, name) {
  await run(p, LIS);
  await run(p, 'pohyb motor lineární vazba "ZDVIH" 10..-15 kroky 10 čas 0,5');
  await run(p, 'pohyb'); // otevře / obnoví panel studie
  if (!(await p.locator('[data-motion-panel]').isVisible().catch(() => false))) {
    await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
    await p.locator('button', { hasText: 'Pohybová studie' }).first().click();
  }
  await p.locator('[data-motion-panel]').waitFor({ timeout: 30000 });
  await (await vis(p, '[data-phase-new]')).click();
  await p.locator('[data-phase-name]').fill('Nájezd');
  await (await vis(p, '[data-phase-save]')).click();
  ok((await p.locator('[data-phase-row]').count()) === 1, `${name}: fáze vložená z panelu`);
  // operace Střih: začátek „když hodnota vazby dosáhne“ VYSKA ≤ 45
  await (await vis(p, '[data-process-tool]')).selectOption({ label: 'Střižník' });
  await p.locator('[data-process-target]').selectOption({ label: 'Plech' });
  await p.locator('[data-process-start]').selectOption('mate');
  const sel = await vis(p, '[data-process-cond-mate]');
  const label = await sel.locator('option').filter({ hasText: 'VYSKA' }).first().innerText();
  await sel.selectOption({ label });
  await p.locator('[data-process-cond-op]').selectOption('<=');
  const num = p.locator('[data-process-settings] input').last();
  await num.click(); await num.press('Control+a'); await num.pressSequentially('45,0'); await num.press('Enter');
  ok(await reachable(p, '[data-process-add]'), `${name}: tlačítko Přidat operaci je v okně`);
  await (await vis(p, '[data-process-add]')).click(); await p.waitForTimeout(400);
  const op = (await getDoc(p)).motion?.process?.[0];
  ok(op && op.at && op.at.op === '<=' && op.at.value === 45, `${name}: operace nese podmínku vazby (${JSON.stringify(op && op.at)})`);
  for (const mode of ['kinematika', 'dynamika']) {
    if (mode === 'dynamika') { await (await vis(p, '[data-motion-mode-btn="dyn"]')).click(); await p.waitForTimeout(400); }
    ok((await p.locator('[data-phase-row]').count()) === 1, `${name} ${mode}: fáze jsou v panelu`);
    await (await vis(p, '[data-motion-run]')).click();
    await p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).catch(() => {});
    await idle(p);
    ok((await p.locator('[data-motion-panel]').getAttribute('data-motion-state')) === 'ok' && !(await p.locator('[data-motion-error]').count()), `${name} ${mode}: studie spočtena`);
    // konec studie: posuvník na poslední krok, stav procesu říká odebraný objem
    const sc = p.locator('[data-motion-scrub]').first(); await sc.focus(); await sc.press('End'); await p.waitForTimeout(500);
    const s = await p.locator('[data-motion-panel]').innerText();
    ok(/314[,.]1/.test(s), `${name} ${mode}: střih odebral 314,16 mm³ (${(s.match(/[^\n]*odebr[^\n]*/) || [''])[0].slice(0, 200)})`);
    await p.screenshot({ path: S + name + '-' + mode + '.png' });
  }
}

/** A15 a N19-04: ⚠ překryvu kusů pole ve stromu; list sestavy nad 1 m má celkové rozměry a jde exportovat */
async function list(p, name) {
  const o = await run(p, 'nový díl "Kolo"\nválec 60 10\ndíra 10 skrz v 15 0\npole kruhové 16');
  ok(/sousední kusy pole se překrývají \(30 %/.test(o), `${name}: překryv kusů pole se hlásí`);
  await run(p, 'nový díl "Nosník"\nkvádr 3225,25 1501,93 200\nmateriál 1.0577\nvýkres A1 pohledy přední,horní\nvýkres dokótovat\nvýkres razítko číslo="N-1"\nnová sestava "Vana"\nvložit "Nosník" ukotvit');
  const l = await run(p, 'výkres A1 na šířku pohledy přední,horní,levý\nvýkres kontrola kót');
  ok(/celkové rozměry 3\/3/.test(l), `${name}: list sestavy 3,2 m má celkové rozměry 3/3 (${(l.match(/celkové rozměry[^·]*/) || [''])[0]})`);
  await p.screenshot({ path: S + name + '.png' });
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [pre, opts] of [['pc', PC], ['tel', PHONE]]) {
    await step(`${pre}-volnosti`, b, opts, (p) => volnosti(p, `${pre}-volnosti`));
    await step(`${pre}-faze`, b, opts, (p) => faze(p, `${pre}-faze`));
    await step(`${pre}-list`, b, opts, (p) => list(p, `${pre}-list`));
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
