// Vlna 28 (3T28-01) – okno 3D tisk klikáním na PC i mobilu: poloha, podpory na modelu, podložka s kusy, mez podložky, přídavek, soubor, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-tisk.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-tisk').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}, path = '/cad') {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
const P = '[data-print-panel]';
/** výpočet doběhl: okno se po změně přepne na „počítám“ a zpět */
const settled = async (p) => { await p.waitForTimeout(500); await p.waitForFunction((s) => { const q = document.querySelector(s)?.getAttribute('data-print-state'); return !!q && q !== 'busy'; }, P, { timeout: 120000 }); return p.getAttribute(P, 'data-print-state'); };
const verdict = (p) => p.locator('[data-print-verdict]').innerText();
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const set = async (p, label, v) => { const f = p.locator(`${P} label:has(span:text-is("${label}")) input`).first(); await f.scrollIntoViewIfNeeded(); await f.fill(String(v)); await f.press('Tab'); };
/** kolik je v plátně výrazně červených bodů (místa pro podpory) */
const red = async (p, file) => {
  const b = await p.locator('canvas').first().screenshot(file ? { path: file } : {});
  return p.evaluate(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); [c.width, c.height] = [i.width, i.height]; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 110 && d[k] > 1.9 * d[k + 1] && d[k] > 1.9 * d[k + 2]) n++; return n; }, b.toString('base64'));
};
const look = async (p, k) => { await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press(k); await p.waitForTimeout(900); };
/** T: rameno 40 × 40 na sloupku 10 × 40; díra Ø 1 je na tisk malá */
const PART = 'nový díl "Téčko"\nkvádr 10 40 40\nkvádr 40 40 5 v 0 0 40\ndíra 8 skrz v 25 20\ndíra 1 skrz v 35 5';

async function flow(b, name, opts, tap) {
  const p = await openCad(b, { acceptDownloads: true, ...opts });
  await p.evaluate((t) => window.mcad.run(t), PART);
  await p.waitForTimeout(1500);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'print3d', tap);
  await p.waitForSelector(P);
  ok((await settled(p)) === 'warn' && /VYHOVUJE S VÝHRADOU[\s\S]*malé díry: 1/.test(await verdict(p)), `${name}: díl se posoudí hned po otevření`);
  const text = () => p.locator(P).innerText();
  ok(/nejsou potřeba/.test(await text()), `${name}: nejlepší poloha T je bez podpor`);
  await p.screenshot({ path: `${S}${name}-nejlepsi.png` });
  await p.locator(`${P} [data-print-pose]`).selectOption('model');
  await settled(p);
  ok(/potřebuje podporu/.test(await text()) && /prostoru pod/.test(await text()), `${name}: jak je nakreslený potřebuje podpory`);
  await look(p, '5'); // spodní pohled
  await p.waitForTimeout(1200);
  const seen = await red(p, `${S}${name}-podpory.png`);
  ok(seen > 1500, `${name}: místa pro podpory jsou na modelu červená (${seen} bodů)`);
  await hit(p, `${P} [data-print-show="off"]`, tap);
  await p.waitForTimeout(800);
  const gone = await red(p);
  ok(gone < seen / 5, `${name}: skrytí barev vrátí model (${gone} bodů)`);
  await set(p, 'Kusů', 4);
  await settled(p);
  ok((await p.getAttribute(P, 'data-print-copies')) === '4', `${name}: čtyři kusy na podložce`);
  await hit(p, `${P} [data-print-show="plate"]`, tap);
  await look(p, '0');
  await hit(p, `${P} [data-print-show="plate"]`, tap);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${S}${name}-podlozka.png` });
  await hit(p, `${P} [data-print-small]`, tap);
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${S}${name}-dira.png` });
  await p.locator(`${P} [data-print-save="3mf"] button`).scrollIntoViewIfNeeded();
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), hit(p, `${P} [data-print-save="3mf"] button`, tap)]);
  const file = `${S}${name}.3mf`;
  await d.saveAs(file);
  ok(/3mf$/.test(d.suggestedFilename()) && fs.statSync(file).size > 1500, `${name}: soubor ${d.suggestedFilename()} se uložil`);
  await set(p, 'Podložka X', 30);
  ok((await settled(p)) === 'bad' && /nevejde se|jen \d+ z 4/.test(await verdict(p)), `${name}: na malou podložku se nevejde a okno řekne proč`);
  await p.locator('[data-print-verdict]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-nevejde.png` });
  await hit(p, `${P} summary:has-text("Nastavení tisku")`, tap);
  await hit(p, `${P} button:has-text("Výchozí hodnoty")`, tap);
  await settled(p);
  await hit(p, `${P} button:has-text("Obvyklý přídavek")`, tap);
  await settled(p);
  ok(/Průměr 2 děr je v souboru/.test(await text()), `${name}: přídavek rozšíří díry v souboru`);
  await hit(p, `${P} summary:has-text("Porovnání poloh")`, tap);
  ok((await p.locator(`${P} [data-print-poses] tbody tr`).count()) > 1, `${name}: tabulka poloh`);
  await p.locator(`${P} [data-print-poses]`).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-polohy.png` });
  for (const t of ['resin', 'powder']) { await p.locator(`${P} [data-print-tech]`).selectOption(t); ok((await settled(p)) !== 'error', `${name}: ${t} se spočítá`); }
  ok(/nejsou potřeba, díl drží okolní prášek/.test(await text()), `${name}: prášek podpory nechce`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await hit(p, `${P} button:has-text("Zapsat do protokolu")`, tap);
  await p.waitForTimeout(3000);
  ok(await p.locator(`${P} button:has-text("Zapsáno do protokolu")`).count(), `${name}: výpočet šel do protokolu`);
  await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
  await p.waitForTimeout(600);
  ok(!(await p.locator(P).count()) && (await red(p)) < seen / 5, `${name}: okno se zavře a barvy zmizí`);
  await ribbon(p, 'print3d', tap);
  await p.waitForSelector(P);
  ok((await p.locator(`${P} [data-print-tech]`).inputValue()) === 'powder', `${name}: okno si pamatuje technologii`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** vlákno výpočtu mluví jazykem stránky */
async function german(b) {
  const p = await openCad(b, {}, '/de/cad');
  await p.evaluate(() => window.mcad.run('neues teil "T"\nquader 40 30 10'));
  await p.waitForTimeout(1200);
  await p.evaluate(() => [...document.querySelectorAll('[data-pas-karty] button')].find((x) => x.innerText.trim() === 'Werkzeuge')?.click());
  await p.waitForTimeout(500);
  await ribbon(p, 'print3d', false);
  await p.waitForSelector(P);
  ok((await settled(p)) === 'ok', 'němčina: díl se posoudí');
  const t = await p.locator(P).innerText();
  ok(/Druckplatte|Platte/.test(t) && !/[ěřů]/.test(t), 'němčina: okno i výsledek z vlákna jsou německy');
  await p.screenshot({ path: `${S}de.png` });
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
    await german(b);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
