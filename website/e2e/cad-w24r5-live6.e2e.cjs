// Vlna 24, kolo 5 (K13) – živý odkaz L3 „kdo co dělá“ přes skutečný Supabase Realtime, dva prohlížeče:
//   A  Jana – zakladatelka, B  Petr – upravuje (oba počítač 1440×900, WebGL).
//   (1) otevřený formulář / dialog kolegy: u účastníka v panelu ([data-live-doing] „Živý díl, formulář Kvádr · Kvádr 2“),
//       v bublině kolečka a u záložky dokumentu ([data-live-tab-panel] „Petr: formulář …“) – měřené zpoždění; po zavření zmizí.
//   (2) výběr kolegy ve 3D: plocha a hrana, které Petr vybere myší, se u Jany zvýrazní Petrovou barvou (vlastní vrstva pohledu –
//       háček canvas[data-peer-sel] + kontrola pixelů v místě plochy); Esc u Petra → zvýraznění u Jany zmizí.
//   (3) rámeček u řádku kóty výkresu ([data-ann-row]): Petr vybere kótu → čárkovaný rámeček „Petr“ u Jany; klikne do přípony →
//       plný rámeček, píše „H7“ → u rámečku „Petr · Přípona kóty: H7▍“.
// Spuštění: E2E_BASE=http://localhost:3796 node e2e/cad-w24r5-live6.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const sharp = require('sharp');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3796').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COLORS = ['#e03930', '#1f6fd1', '#1f9d55', '#8e44ad', '#f08c00', '#0fa3b1', '#8c564b', '#d63384', '#6b7d00', '#2c3e7a'];

const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'Živý díl', material: 'ocel',
  features: [
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'b2', name: 'Kvádr 2', type: 'box', size: [10, 10, 10], position: [60, 0, 0], centered: false, mode: 'new' },
  ],
};

async function openCad(ctx, url) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mncad && !!window.mncadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
  return { p, errs };
}
async function join(ctx, url, name) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.locator('[data-live-join] input').first().waitFor({ timeout: 300000 });
  await p.locator('[data-live-join] input').first().fill(name);
  await p.locator('[data-live-join] input').first().press('Enter');
  await p.waitForFunction(() => { try { return window.mncadLive?.status() === 'live' && window.mncad.getDocument().features.length === 2; } catch { return false; } }, null, { timeout: 120000 });
  return { p, errs };
}
const run = (p, t) => p.evaluate((t) => window.mncad.run(t).then((x) => String(x)), t);
const idle = (p) => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {});
/** okamžik (Date.now() stránky), kdy se poprvé objeví prvek odpovídající selektoru (a textu) – pozorovatel změn DOM */
const armSeen = (p, key, sel, text) =>
  p.evaluate(([key, sel, text]) => {
    window.__seenAt = window.__seenAt || {};
    window.__seenAt[key] = 0;
    const hit = () => [...document.querySelectorAll(sel)].some((el) => !text || (el.textContent || '').includes(text) || (el.getAttribute('data-live-tab-panel') || '').includes(text));
    if (hit()) { window.__seenAt[key] = Date.now(); return; }
    const mo = new MutationObserver(() => { if (!window.__seenAt[key] && hit()) { window.__seenAt[key] = Date.now(); mo.disconnect(); } });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  }, [key, sel, text || '']);
const seenAt = (p, key, timeout = 15000) => p.waitForFunction((key) => (window.__seenAt || {})[key] || 0, key, { timeout, polling: 10 }).then((h) => h.jsonValue()).catch(() => 0);
const peerSel = (p) => p.evaluate(() => { const c = document.querySelector('main[data-doc-key] canvas[data-peer-sel]'); try { return c ? JSON.parse(c.dataset.peerSel) : []; } catch { return []; } });
/** průměrná barva čtverce 9×9 px kolem bodu (snímek obrazovky) */
async function avgColor(p, pt) {
  const buf = await p.screenshot({ clip: { x: Math.round(pt.x) - 4, y: Math.round(pt.y) - 4, width: 9, height: 9 } });
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const s = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) s[k] += data[i * info.channels + k];
  return s.map((x) => Math.round(x / n));
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
/** podíl barvy kolegy v pixelu: projekce posunu barvy na směr k barvě kolegy (0 = beze změny, 1 = čistá barva kolegy) */
const towards = (before, after, col) => {
  const d = col.map((x, i) => x - before[i]);
  const m = after.map((x, i) => x - before[i]);
  const dd = d.reduce((a, x) => a + x * x, 0) || 1;
  return Math.round((m.reduce((a, x, i) => a + x * d[i], 0) / dd) * 100) / 100;
};

(async () => {
  const b = await chromium.launch({ args: GL });
  // ── A: zakladatelka – díl se dvěma kvádry a výkres s kótou, Sdílet → Živě ──
  const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: A, errs: errA } = await openCad(ctxA, BASE + '/cad');
  await A.evaluate(() => localStorage.setItem('mn-cad-live-name', 'Jana'));
  await A.evaluate((d) => window.mncad.run(JSON.stringify(d)), DOC);
  await A.waitForFunction(() => window.mncad.getDocument().features.length === 2, null, { timeout: 60000 });
  await idle(A);
  await run(A, 'výkres A3 na šířku pohledy přední,horní');
  await idle(A);
  const kl = await run(A, 'výkres kóta vodorovně pohled přední 0 0 40 0');
  await idle(A);
  ok(/✓|kót/i.test(kl), `A: výkres s kótou (${kl.split('\n')[0].slice(0, 100)})`);
  const partTab = await A.evaluate(() => window.mncad.tabs().find((t) => t.kind !== 'drawing')?.id);
  await A.evaluate((id) => window.mncad.activateTab(id), partTab);
  await A.waitForFunction(() => !document.querySelector('[data-drawing-workspace]'), null, { timeout: 20000 }).catch(() => {});
  await idle(A);
  await A.locator('[data-share-cta]').first().click();
  await A.locator('[data-share-live]').click();
  await A.locator('[data-live-invite="edit"] [data-live-url]').waitFor({ timeout: 30000 });
  const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
  await A.keyboard.press('Escape').catch(() => {});
  if (await A.locator('[data-live-pop="invite"]').isVisible().catch(() => false)) await A.locator('[data-live-btn="invite"]').click();
  ok(await A.evaluate(() => window.mncadLive.status() === 'live'), `A: živá relace (${editUrl})`);

  // ── B (Petr) se připojí k úpravám ──
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: B, errs: errB } = await join(ctxB, editUrl, 'Petr');
  await A.waitForFunction(() => window.mncadLive.peers().length === 2, null, { timeout: 30000 });
  const petr = await A.evaluate(() => window.mncadLive.peers().find((x) => x.name === 'Petr'));
  const petrCol = COLORS[petr.color % COLORS.length];
  // B na téže záložce dílu jako A
  await B.evaluate(() => { const t = window.mncad.tabs().find((x) => x.kind !== 'drawing'); if (t) window.mncad.activateTab(t.id); });
  await idle(B);
  const sameTab = await A.waitForFunction(() => { const ps = window.mncadLive.peers(); return ps.length === 2 && ps[0].tab && ps[0].tab === ps[1].tab; }, null, { timeout: 15000 }).then(() => true).catch(() => false);
  ok(sameTab, `A i B na téže záložce dílu (Petr má barvu ${petrCol})`);

  // ── (1) otevřený formulář / dialog kolegy ──
  if (!(await A.locator('[data-live-pop="peers"]').isVisible().catch(() => false))) await A.locator('[data-live-btn="peers"]').click();
  await armSeen(A, 'form', '[data-live-doing="Petr"]', 'formulář');
  await armSeen(A, 'formTab', '[data-live-tab-panel]', 'Petr: formulář');
  const t0 = await B.evaluate(() => Date.now());
  await B.locator('[data-feature-row="b2"]').click();
  const [tF, tT] = [await seenAt(A, 'form'), await seenAt(A, 'formTab')];
  const doing = await A.locator('[data-live-doing="Petr"]').innerText().catch(() => '');
  ok(tF > 0 && /formulář/.test(doing) && /Kvádr 2/.test(doing) && /Živý díl/.test(doing), `L3: Petr otevře formulář Kvádru 2 → u Jany v účastnících „Petr: ${doing.trim()}“ (${tF ? tF - t0 : '–'} ms)`);
  const tabLbl = await A.locator('[data-live-tab-panel]').first().innerText().catch(() => '');
  ok(tT > 0 && /Petr: formulář/.test(tabLbl), `L3: u záložky dokumentu „${tabLbl.trim()}“ (${tT ? tT - t0 : '–'} ms)`);
  const avTitle = await A.locator('[data-live-btn="peers"] span[title^="Petr"]').first().getAttribute('title').catch(() => '');
  ok(/Petr – .*formulář/.test(avTitle || ''), `L3: bublina kolečka Petra v liště „${avTitle}“`);
  await A.screenshot({ path: S + 'l3-panel-form.png' });
  await B.keyboard.press('Escape');
  await sleep(300);
  if (await B.locator('aside [data-sheet-grip]').isVisible().catch(() => false)) await B.keyboard.press('Escape');
  const formGone = await A.waitForFunction(() => !/formulář/.test(document.querySelector('[data-live-doing="Petr"]')?.textContent || '') && !document.querySelector('[data-live-tab-panel]'), null, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(formGone, 'L3: Petr formulář zavře → u Jany „formulář“ zmizí (účastník i záložka)');
  // dialog: Hmotnost (pás karet)
  await armSeen(A, 'dlg', '[data-live-doing="Petr"]', 'dialog');
  const t1 = await B.evaluate(() => Date.now());
  // pás karet: karta Nástroje → Hmotnost (dialog Hmotnostní vlastnosti)
  await B.getByRole('button', { name: 'Nástroje', exact: true }).first().click();
  await sleep(250);
  const opened = await B.evaluate(() => { const bt = [...document.querySelectorAll('[data-ribbon] button')].find((x) => (x.getAttribute('aria-label') || x.innerText).replace('▼', '').trim() === 'Hmotnost'); if (!bt) return false; bt.click(); return true; });
  if (!opened) console.log('# tlačítko Hmotnost nenalezeno');
  const tD = await seenAt(A, 'dlg');
  const doingD = await A.locator('[data-live-doing="Petr"]').innerText().catch(() => '');
  ok(tD > 0 && /dialog Hmotnostní vlastnosti/.test(doingD), `L3: Petr otevře dialog Hmotnost → u Jany „${doingD.trim()}“ (${tD ? tD - t1 : '–'} ms)`);
  const tabD = await A.locator('[data-live-tab-panel]').first().getAttribute('data-live-tab-panel').catch(() => '');
  ok(/Petr: dialog Hmotnostní vlastnosti/.test(tabD || ''), `L3: u záložky „${tabD}“`);
  await A.screenshot({ path: S + 'l3-panel-dialog.png' });
  await B.keyboard.press('Escape');
  ok(await A.waitForFunction(() => !/dialog/.test(document.querySelector('[data-live-doing="Petr"]')?.textContent || ''), null, { timeout: 10000 }).then(() => true).catch(() => false), 'L3: Petr dialog zavře → u Jany zmizí');
  if (await A.locator('[data-live-pop="peers"]').isVisible().catch(() => false)) await A.locator('[data-live-btn="peers"]').click();

  // ── (2) výběr kolegy ve 3D jeho barvou ──
  await Promise.all([idle(A), idle(B)]);
  await B.mouse.move(5, 300);
  await A.mouse.move(5, 300);
  await sleep(600);
  let face = -1;
  let ptA = null;
  let ptB = null;
  for (let i = 0; i < 12 && face < 0; i++) {
    const [a, bb] = [await A.evaluate((i) => window.mncadTest.screenOf(null, 'face', i), i), await B.evaluate((i) => window.mncadTest.screenOf(null, 'face', i), i)];
    if (a && bb) [face, ptA, ptB] = [i, a, bb];
  }
  ok(face >= 0, `plocha F${face + 1} je vidět u Jany i Petra`);
  const before = await avgColor(A, ptA);
  ok((await peerSel(A)).length === 0, 'před výběrem u Jany žádné zvýraznění kolegy');
  await A.evaluate(() => {
    window.__seenAt = window.__seenAt || {};
    window.__seenAt.sel = 0;
    const c = document.querySelector('main[data-doc-key] canvas');
    const mo = new MutationObserver(() => { if (!window.__seenAt.sel && c.dataset.peerSel && /"f":[1-9]/.test(c.dataset.peerSel)) { window.__seenAt.sel = Date.now(); mo.disconnect(); } });
    mo.observe(c, { attributes: true });
  });
  const t2 = await B.evaluate(() => Date.now());
  await B.mouse.click(ptB.x, ptB.y);
  const tS = await seenAt(A, 'sel');
  const ps = await peerSel(A);
  ok(tS > 0 && ps.length === 1 && ps[0].c === petrCol && ps[0].f >= 1, `L3: Petr klikne na plochu F${face + 1} → u Jany vrstva výběru kolegy ${JSON.stringify(ps)} (${tS ? tS - t2 : '–'} ms)`);
  await sleep(400);
  const after = await avgColor(A, ptA);
  const tw = towards(before, after, hex(petrCol));
  ok(tw > 0.25 && dist(after, hex(petrCol)) < dist(before, hex(petrCol)), `L3: pixely plochy u Jany se zbarví Petrovou barvou (před ${before}, po ${after}, ${petrCol}; podíl ${tw})`);
  const lbl = await A.locator('[data-live-sel-label="Petr"]').first().innerText().catch(() => '');
  const lblPos = await A.evaluate((pt) => { const r = document.querySelector('[data-live-sel-label="Petr"]')?.getBoundingClientRect(); return r ? Math.hypot(r.left - pt.x, r.bottom - pt.y) : -1; }, ptA);
  ok(/Petr/.test(lbl) && lblPos >= 0 && lblPos < 40, `L3: u vybrané plochy jmenovka „${lbl.trim()}“ (${Math.round(lblPos)} px od bodu)`);
  await A.screenshot({ path: S + 'l3-peer-face.png' });
  // hrana přidaná k výběru (Ctrl+klik)
  let edge = -1;
  let eB = null;
  for (let i = 0; i < 24 && edge < 0; i++) {
    const [ea, eb] = [await A.evaluate((i) => window.mncadTest.screenOf(null, 'edge', i), i), await B.evaluate((i) => window.mncadTest.screenOf(null, 'edge', i), i)];
    if (ea && eb) [edge, eB] = [i, eb];
  }
  if (edge >= 0) {
    await B.keyboard.down('Control');
    await B.mouse.click(eB.x, eB.y);
    await B.keyboard.up('Control');
    const eOk = await A.waitForFunction(() => { const c = document.querySelector('main[data-doc-key] canvas[data-peer-sel]'); return !!c && /"e":[1-9]/.test(c.dataset.peerSel); }, null, { timeout: 10000 }).then(() => true).catch(() => false);
    ok(eOk, `L3: Petr přidá hranu E${edge + 1} → u Jany i hrana jeho barvou ${JSON.stringify(await peerSel(A))}`);
  } else ok(false, 'hrana viditelná u obou nenalezena');
  // vlastní výběr Jany zůstal prázdný (vrstva kolegy výběr nemění)
  ok(await A.evaluate(() => !(window.mncadLive.eph().find((x) => x.me)?.s3 || []).length), 'L3: výběr Jany se tím nezměnil (vrstva kolegy je jen zobrazení)');
  await B.mouse.move(5, 300);
  await B.keyboard.press('Escape');
  const selGone = await A.waitForFunction(() => !document.querySelector('main[data-doc-key] canvas[data-peer-sel]'), null, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(selGone, 'L3: Petr zruší výběr (Esc) → zvýraznění u Jany zmizí');

  // ── (3) rámeček u řádku kóty výkresu ──
  for (const P of [A, B]) {
    await idle(P);
    await run(P, 'výkres');
    await P.locator('[data-ann-row]').first().waitFor({ timeout: 60000 }).catch(() => {});
  }
  // L3 u záložky: oba na výkrese – A vidí Petra na téže záložce
  ok(await A.waitForFunction(() => { const ps = window.mncadLive.peers(); return ps.length === 2 && ps[0].tab && ps[0].tab === ps[1].tab; }, null, { timeout: 15000 }).then(() => true).catch(() => false), 'oba na záložce výkresu');
  const annId = await B.evaluate(() => document.querySelector('[data-ann-row]')?.getAttribute('data-ann-row') || '');
  ok(!!annId && (await A.locator(`[data-ann-row="${annId}"]`).count()) === 1, `oba mají otevřený výkres s kótou ${annId}`);
  if (annId) {
    await armSeen(A, 'annSel', `[data-live-mark="Petr"][data-live-mark-target="a:${annId}"][data-live-mark-kind="sel"]`);
    const t3 = await B.evaluate(() => Date.now());
    await B.locator(`[data-ann-row="${annId}"] span.cursor-pointer`).nth(1).click();
    const tA = await seenAt(A, 'annSel');
    ok(tA > 0, `L3: Petr vybere kótu v seznamu → u Jany čárkovaný rámeček „Petr“ kolem řádku kóty (${tA ? tA - t3 : '–'} ms)`);
    // rámeček opravdu obepíná řádek
    const geo = await A.evaluate((id) => {
      const r = document.querySelector(`[data-ann-row="${id}"]`).getBoundingClientRect();
      const m = document.querySelector(`[data-live-mark="Petr"][data-live-mark-target="a:${id}"]`)?.getBoundingClientRect();
      return m ? Math.abs(m.left - r.left + 2) < 3 && Math.abs(m.top - r.top + 1) < 3 && Math.abs(m.width - r.width - 4) < 3 : false;
    }, annId);
    ok(geo, 'L3: rámeček sedí na řádku kóty (poloha i šířka)');
    await armSeen(A, 'annEdit', `[data-live-mark="Petr"][data-live-mark-target="a:${annId}"][data-live-mark-kind="edit"]`);
    const inp = B.locator(`[data-ann-row="${annId}"] input`).first();
    await inp.click();
    const tE = await seenAt(A, 'annEdit');
    ok(tE > 0, 'L3: Petr klikne do přípony kóty → u Jany plný rámeček (upravuje)');
    await armSeen(A, 'annTyp', '[data-live-typing="Petr"]', 'H7');
    const t4 = await B.evaluate(() => Date.now());
    await B.keyboard.type('H7');
    const tY = await seenAt(A, 'annTyp');
    const typ = await A.locator('[data-live-typing="Petr"]').first().innerText().catch(() => '');
    ok(tY > 0, `L3: rozepsaná přípona u rámečku kóty: „Petr${typ.trim()}“ (${tY ? tY - t4 : '–'} ms)`);
    await A.screenshot({ path: S + 'l3-ann-row.png' });
    await B.keyboard.press('Tab');
    await B.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    ok(await A.waitForFunction((id) => !document.querySelector(`[data-live-mark="Petr"][data-live-mark-target="a:${id}"][data-live-mark-kind="edit"]`), annId, { timeout: 10000 }).then(() => true).catch(() => false), 'L3: Petr opustí pole → plný rámeček u Jany zmizí');
  }

  const errs = [...errA.map((e) => 'A: ' + e), ...errB.map((e) => 'B: ' + e)].filter((e) => !/ResizeObserver|AbortError/.test(e));
  ok(!errs.length, `bez chyb stránky ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
})().catch((e) => {
  console.log('FAIL: výjimka ' + (e && e.stack ? e.stack : e));
  process.exitCode = 1;
  process.exit(1);
});
