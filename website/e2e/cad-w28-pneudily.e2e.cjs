// Vlna 28 (PN28-01 až 04) – díly pneumatiky klikáním na PC i mobilu: válec z knihovny, zdvih, spojení přípojek, hadice, obnovení, kusovník, němčina.
// Spuštění: E2E_BASE=http://127.0.0.1:8951 node e2e/cad-w28-pneudily.e2e.cjs <složka>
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
const P = '[data-pneu-connect]';
const LIB = 'input[placeholder*="6205"]';
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);
const comps = (p) => p.evaluate(() => (window.mcad.getDocument().components ?? []).map((c) => ({ id: c.id, name: c.name, z: c.placement.position[2], hose: !!c.hose, inside: !!c.inside })));
const until = async (p, n) => { for (let i = 0; i < 90; i++) { if ((await comps(p)).length >= n) break; await p.waitForTimeout(500); } await p.waitForTimeout(700); return comps(p); };
const look = async (p, k) => { await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press(k); await p.waitForTimeout(900); };
/** díl z knihovny oknem: napsat označení a vložit do sestavy */
async function fromLibrary(p, text, tap, shot) {
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press('Control+l');
  await p.waitForSelector(LIB);
  await p.locator(LIB).fill(text);
  await p.waitForTimeout(1500);
  const note = await p.locator('[data-lib-simple]').innerText().catch(() => '');
  if (shot) await p.screenshot({ path: shot });
  const n = (await comps(p)).length;
  await hit(p, 'button:has-text("Vložit do sestavy")', tap);
  await until(p, n + 1);
  return note;
}
async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await p.evaluate(() => window.mcad.run('nová sestava "Jednotka"'));
  await p.waitForTimeout(1000);
  const note = await fromLibrary(p, 'válec ISO 15552 50x100', tap, `${S}${name}-knihovna.png`);
  ok(/Zjednodušeno/.test(note), `${name}: knihovna řekne, co je zjednodušené`);
  let c = await until(p, 2);
  ok(c.length === 2 && c[1].inside, `${name}: válec z okna je těleso a pístnice (${c.map((x) => x.name).join(', ')})`);
  // pístnice se posune jen o zdvih
  const out = (x) => x[1].z - x[0].z;
  await p.evaluate(() => window.mcad.run('sestava komponenta "#2" posun 0 0 500\nsestava vazby přepočítat'));
  await p.waitForTimeout(1500);
  c = await comps(p);
  ok(Math.abs(out(c) - 100) < 0.01, `${name}: pístnice se vysune nejvýš o zdvih (${out(c).toFixed(2)} mm)`);
  await fromLibrary(p, 'vidlice na pístnici M16x1,5', tap);
  await p.evaluate(() => window.mcad.run('normálie rozvodič 5/2 G1/4 na 0 250 20'));
  await until(p, 4);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'pneu', tap);
  await p.waitForSelector(P);
  ok(true, `${name}: okno Pneumatika se v sestavě s přípojkami otevře na kartě Díly`);
  const pick = async (mark, what, v) => { await p.locator(`${P} [data-pneu-${what}="${mark}"]`).selectOption(v); await p.waitForTimeout(250); };
  await pick('a', 'comp', c.length && (await comps(p))[2].id);
  ok(/pístnice/.test(await p.locator(`${P} [data-pneu-comp="b"]`).innerText()), `${name}: k závitu vidlice se nabídne jen pístnice`);
  await p.screenshot({ path: `${S}${name}-spojit.png` });
  ok(await fits(p, P), `${name}: karta se vejde na šířku`);
  await hit(p, `${P} [data-pneu-go] button`, tap);
  await p.waitForTimeout(2500);
  ok((await p.evaluate(() => window.mcad.getDocument().mates.length)) === 3, `${name}: vidlice je spojená s pístnicí`);
  const all = await comps(p);
  await hit(p, `${P} button:has-text("Vést hadici")`, tap);
  for (const [f, t] of [['1', '4'], ['2', '2']]) {
    await pick('a', 'comp', all[0].id); await pick('a', 'port', f);
    await pick('b', 'comp', all[3].id); await pick('b', 'port', t);
    const n = (await comps(p)).length;
    await hit(p, `${P} [data-pneu-go] button`, tap);
    await until(p, n + 3);
  }
  c = await comps(p);
  ok(c.filter((x) => x.hose).length === 2 && c.length === 10, `${name}: dvě hadice i se čtyřmi šroubeními (${c.length} dílů)`);
  ok(!(await p.locator(`${P} [data-pneu-loose]`).count()), `${name}: hadice sedí`);
  await p.evaluate(() => window.mcad.run('sestava komponenta "#4" posun 40 30 0'));
  await p.waitForTimeout(1500);
  const loose = await p.locator(`${P} [data-pneu-loose]`).count();
  ok(loose === 1, `${name}: po posunu okno hlásí, že hadice nesedí`);
  await hit(p, `${P} [data-pneu-redo] button`, tap);
  await p.waitForTimeout(3000);
  ok(!(await p.locator(`${P} [data-pneu-loose]`).count()), `${name}: Obnovit je povede znovu`);
  await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
  await look(p, '0');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${S}${name}-sestava.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
async function german(b) {
  const p = await openCad(b, {}, '/de/cad');
  await p.evaluate(() => window.mcad.run('neue baugruppe "E"\nnormteil Zylinder ISO 21287 32x25\nnormteil Wegeventil 5/2 G1/8 an 0 150 20'));
  await until(p, 3);
  await p.evaluate(() => [...document.querySelectorAll('[data-pas-karty] button')].find((x) => x.innerText.trim() === 'Werkzeuge')?.click());
  await p.waitForTimeout(500);
  await ribbon(p, 'pneu', false);
  await p.waitForSelector(P);
  const t = await p.locator(P).innerText();
  ok(/Anschluss/.test(t) && !/[ěřůčžš]/.test(t), 'němčina: karta je německy');
  await p.screenshot({ path: `${S}de.png` });
  await hit(p, `${P} button:has-text("Schlauch verlegen")`, false);
  await hit(p, `${P} [data-pneu-go] button`, false);
  ok((await until(p, 6)).some((x) => x.hose), 'němčina: hadice se povede');
  await p.context().close();
}
/** obrázky tvarů ke kontrole okem */
async function shapes(b) {
  const p = await openCad(b);
  const list = ['válec ISO 15552 50x100', 'válec ISO 21287 32x25', 'válec ISO 6432 20x50', 'příruba válce 50 MF1', 'patka válce 50', 'vidlice válce 50 MP2', 'oko válce 50', 'ISO 8140 M16x1,5', 'ISO 8139 M16x1,5', 'válec s vedením 32x100', 'bezpístnicový válec 25x500', 'kyvný pohon 25', 'paralelní chapadlo 20x10', 'úhlové chapadlo 20x30', 'snímač polohy pístu', 'rozvodič 5/2 G1/4 24V DC', 'ruční ventil 3/2 G1/8', 'rozvodič ISO 5599-1 velikost 2 5/3', 'rozvodič NAMUR 5/2', 'cívka ventilu 24V DC', 'základová deska ISO 5599-1 velikost 1', 'ventilová lišta ISO 15407-1 26 6 míst', 'filtr s regulátorem G1/4', 'maznice G1/4', 'manometr 50 G1/8', 'tlakový spínač G1/4', 'vzdušník 10 l', 'úhlové šroubení 8 G1/4', 'T šroubení 8 G1/4', 'škrticí ventil 8 G1/8', 'zpětný ventil G1/4', 'tlumič hluku G1/4', 'rychlospojka G1/4', 'vakuový ejektor G1/4', 'přísavka 40 G1/8', 'pneumatická hadice 8 L=200'];
  for (let i = 0; i < list.length; i += 9) {
    const lines = list.slice(i, i + 9).map((t, k) => `normálie ${t} na ${(k % 3) * 220} ${Math.floor(k / 3) * 200} 0`);
    await p.evaluate((t) => window.mcad.run(t), `nová sestava "Tvary ${i / 9}"\n${lines.join('\n')}`);
    await until(p, Math.min(9, list.length - i));
    await p.waitForTimeout(3000);
    await look(p, '0');
    await p.waitForTimeout(1500);
    await p.locator('canvas').first().screenshot({ path: `${S}tvary-${i / 9}.png` });
  }
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    if (process.env.TVARY) await shapes(b);
    else {
      await flow(b, 'pc', {}, false);
      await flow(b, 'mobil', PHONE, true);
      await german(b);
    }
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
