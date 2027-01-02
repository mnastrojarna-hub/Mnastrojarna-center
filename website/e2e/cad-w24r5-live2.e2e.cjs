// Vlna 24, kolo 5 (K13) – živý odkaz, SPOLEČNÉ ÚPRAVY a ŘÍZENÍ přes skutečný Supabase Realtime, tři prohlížeče:
//   A  Jana – zakladatelka (počítač), B  Petr – upravuje (počítač), C  Eva – upravuje (telefon Pixel 7).
//   L4   totéž pole naráz: vyhraje pozdější, poražený vidí „Petr změnil(a) Kvádr 1 › rozměr X: 21 → 22“ + Vrátit moji
//        (vrácení dorazí všem, druhému se ukáže totéž hlášení); různé složky rozměru naráz = zůstanou obě.
//   L11  Ctrl+Z u A vrátí jen krok A (změna Petra mezitím zůstane), Ctrl+Y ho vrátí zpět – u všech.
//   L3   kdo co upravuje: rámeček se jménem kolem prvku ve stromu; L2 rozpracované psaní („Petr · Délka: 15▍“) – měřené zpoždění.
//   L4   smazání prvku, který kolega právě upravoval → „Petr smazal(a) Kvádr 2…“ + Vrátit prvek (vrátí se na své místo u všech).
//   L5   řízení: A vede → B, C sledují; C vyžádá → A předá → C vede, A i B sledují C; B převezme → vede B;
//        sledování neblokuje úpravy; ukázat prstem Alt+klikem (A) a dlouhým stiskem na dotyku (C) – měřené zpoždění.
//   R15d A změní model → u B (má otevřený výkres) pruh „Model se změnil – Přepočítat výkres“ + hlášení; C i A hlásí přepočet
//        textem (výkres stav); B přepočítá → výkres je aktuální u všech.
//   L9   zakladatelka odebere Evu (C skončí s místní kopií); L6 Petr se odloučí (kopie + klasický odkaz), relace běží dál; konec.
// Spuštění: E2E_BASE=http://localhost:3792 node e2e/cad-w24r5-live2.e2e.cjs <složka>
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const fs = require('fs');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3792').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : NaN; };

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
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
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
  await p.waitForFunction(() => { try { return window.mcadLive?.status() === 'live' && window.mcad.getDocument().features.length === 2; } catch { return false; } }, null, { timeout: 120000 });
  return { p, errs };
}
const run = (p, t) => p.evaluate((t) => window.mcad.run(t).then((x) => String(x)), t);
const idle = (p) => p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {});
const sizeOf = (p, id) => p.evaluate((id) => { try { return window.mcad.getDocument().features.find((f) => f.id === id)?.size ?? null; } catch { return null; } }, id);
const ids = (p) => p.evaluate(() => { try { return window.mcad.getDocument().features.map((f) => f.id).join(','); } catch { return ''; } });
/** čeká, až má prvek `id` rozměr `want` (null = složka libovolná) */
const waitSize = (p, id, want, timeout = 20000) =>
  p.waitForFunction(([id, w]) => { try { const s = window.mcad.getDocument().features.find((f) => f.id === id)?.size; return !!s && w.every((x, i) => x === null || s[i] === x); } catch { return false; } }, [id, want], { timeout, polling: 20 }).then(() => true).catch(() => false);
const myId = (p) => p.evaluate(() => window.mcadLive.peers().find((x) => x.me)?.id ?? null);
/** okamžik (Date.now() stránky), kdy se poprvé objeví prvek odpovídající selektoru (a textu) – pozorovatel změn DOM */
const armSeen = (p, key, sel, text) =>
  p.evaluate(([key, sel, text]) => {
    window.__seenAt = window.__seenAt || {};
    window.__seenAt[key] = 0;
    const hit = () => { const el = document.querySelector(sel); return !!el && (!text || (el.textContent || '').includes(text)); };
    if (hit()) { window.__seenAt[key] = Date.now(); return; }
    const mo = new MutationObserver(() => { if (!window.__seenAt[key] && hit()) { window.__seenAt[key] = Date.now(); mo.disconnect(); } });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  }, [key, sel, text || '']);
const seenAt = (p, key, timeout = 15000) => p.waitForFunction((key) => (window.__seenAt || {})[key] || 0, key, { timeout, polling: 10 }).then((h) => h.jsonValue()).catch(() => 0);
const viewPop = async (p, sel) => {
  if (!(await p.locator('[data-live-pop="view"]').isVisible().catch(() => false))) await p.locator('[data-live-btn="view"]').click();
  await p.locator(sel).first().click();
  if (await p.locator('[data-live-pop="view"]').isVisible().catch(() => false)) await p.locator('[data-live-btn="view"]').click().catch(() => {});
};
const camNear = (a, c) => !!a && !!c && Math.abs(c.height - a.height) < 1e-6 * Math.max(1, a.height) + 1e-3 && c.dir.every((x, i) => Math.abs(x - a.dir[i]) < 1e-4);
const canvasCenter = async (p) => { const b = await p.locator('main[data-doc-key] canvas').first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

(async () => {
  const b = mistniSit(await chromium.launch({ args: GL }));
  // ── A: zakladatelka – díl se dvěma kvádry a výkresem, Sdílet → Živě ──
  const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: A, errs: errA } = await openCad(ctxA, BASE + '/cad');
  await A.evaluate(() => localStorage.setItem('mn-cad-live-name', 'Jana'));
  await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), DOC);
  await A.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
  await idle(A);
  const dlog = await run(A, 'výkres A3 na šířku pohledy přední,horní');
  await idle(A);
  ok(((await A.evaluate(() => window.mcad.getDocument().drawings?.length)) || 0) >= 1, `A: díl má výkres (${dlog.split('\n').find((l) => /✓|✗/.test(l)) || dlog.split('\n')[0]})`);
  await A.locator('[data-share-cta]').first().click();
  await A.locator('[data-share-live]').click();
  await A.locator('[data-live-invite="edit"] [data-live-url]').waitFor({ timeout: 30000 });
  const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
  await A.keyboard.press('Escape').catch(() => {});
  if (await A.locator('[data-live-pop="invite"]').isVisible().catch(() => false)) await A.locator('[data-live-btn="invite"]').click();
  ok(await A.evaluate(() => window.mcadLive.status() === 'live'), `A: živá relace (${editUrl})`);

  // ── B (počítač) a C (telefon) se připojí k úpravám ──
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: B, errs: errB } = await join(ctxB, editUrl, 'Petr');
  const ctxC = await b.newContext({ ...devices['Pixel 7'] });
  const { p: C, errs: errC } = await join(ctxC, editUrl, 'Eva');
  await A.waitForFunction(() => window.mcadLive.peers().length === 3, null, { timeout: 30000 });
  ok((await B.evaluate(() => window.mcadLive.role())) === 'edit' && (await C.evaluate(() => window.mcadLive.role())) === 'edit', 'B (Petr) i C (Eva, telefon) připojeni k úpravám');
  const [idA, idB, idC] = [await myId(A), await myId(B), await myId(C)];
  const all = [A, B, C];

  // ── L4: totéž pole naráz – dvě kola (napřed A, pak B o 40 ms později a naopak) ──
  const agree = async (id, k, vals) => {
    for (let i = 0; i < 100; i++) {
      const v = await Promise.all(all.map((p) => sizeOf(p, id).then((s) => (s ? s[k] : null))));
      if (v.every((x) => x === v[0]) && vals.includes(v[0])) return v[0];
      await sleep(100);
    }
    return null;
  };
  const diag = async (why) => { for (const [n, P] of [['A', A], ['B', B], ['C', C]]) console.log('# diag', why, n, JSON.stringify(await P.evaluate(() => ({ conf: window.mcadLive.conflicts(), dom: document.querySelectorAll('[data-live-conflict]').length, ch: window.mcadLive.changes().slice(-4).map((c) => ({ by: c.name, me: c.me, items: c.items.map((x) => x.k + ' ' + x.p.split('\u001f').slice(-2).join('/')) })) })))); };
  let mine = 0;
  for (const [first, vA, vB] of [['A', 21, 22], ['B', 23, 24]]) {
    await Promise.all(all.map(idle));
    // oba příkazy doběhnou (run vrátí až po zápisu), druhý začne o 40 ms později – dřív, než k němu dorazí změna prvního
    const fa = () => run(A, `upravit "Kvádr 1" size.0=${vA}`);
    const fb = () => run(B, `upravit "Kvádr 1" size.0=${vB}`);
    await (first === 'A' ? Promise.all([fa(), sleep(40).then(fb)]) : Promise.all([fb(), sleep(40).then(fa)]));
    await sleep(1500);
    const win = await agree('b1', 0, [vA, vB]);
    ok(win !== null, `L4 (${first} první): po souběžném zápisu do téhož pole se všichni shodnou (rozměr X = ${win})`);
    const loser = win === vB ? A : B;
    const winner = win === vB ? B : A;
    const [lName, wName] = win === vB ? ['Jana', 'Petr'] : ['Petr', 'Jana'];
    const banner = loser.locator('[data-live-conflict="set"]').first();
    const bOk = await banner.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    const bText = bOk ? await banner.innerText() : '';
    const clean = (await winner.locator('[data-live-conflict]').count()) === 0 && (await C.locator('[data-live-conflict]').count()) === 0;
    if (!bOk || !clean || process.env.E2E_DIAG) await diag('kolo ' + first);
    ok(bOk && bText.includes(wName) && /Kvádr 1 › rozměr X: \d+ → \d+/.test(bText), `L4: přepsaná strana (${lName}) vidí „${bText.split('\n')[0]}“`);
    ok(clean, 'L4: vítěz ani nezúčastněná C hlášení nemají');
    if (first === 'A') await loser.screenshot({ path: S + 'l4-conflict.png' });
    if (!bOk) break;
    await banner.locator('[data-live-revert]').click();
    mine = win === vB ? vA : vB;
    const reverted = await agree('b1', 0, [mine]);
    ok(reverted === mine, `L4: „Vrátit moji“ – u všech zase ${mine}`);
    const wb = winner.locator('[data-live-conflict="set"]').first();
    const wbOk = await wb.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    ok(wbOk && (await wb.innerText()).includes(lName), `L4: druhé straně se vrácení ohlásí stejně („${wbOk ? (await wb.innerText()).split('\n')[0] : ''}“)`);
    if (wbOk) await wb.getByRole('button', { name: 'Zavřít' }).click();
    ok((await winner.locator('[data-live-conflict]').count()) === 0, 'L4: hlášení jde zavřít ×');
  }

  // různé složky téhož rozměru naráz → zůstanou obě
  await Promise.all(all.map(idle));
  await Promise.all([run(A, 'upravit "Kvádr 1" size.1=31'), sleep(40).then(() => run(B, 'upravit "Kvádr 1" size.2=12'))]);
  const both = (await Promise.all(all.map((p) => waitSize(p, 'b1', [mine, 31, 12])))).every(Boolean);
  ok(both, 'L4: souběžně Y u A a Z u B – u všech zůstanou obě změny (rozměr po složkách)');
  ok((await A.locator('[data-live-conflict]').count()) + (await B.locator('[data-live-conflict]').count()) === 0, 'L4: různé složky nejsou konflikt (bez hlášení)');

  // ── L11: Zpět jen mých kroků ──
  await idle(A);
  await run(A, 'upravit "Kvádr 1" size.1=33');
  ok(await waitSize(B, 'b1', [null, 33, null]) && await waitSize(C, 'b1', [null, 33, null]), 'L11: A změní Y na 33 – vidí všichni');
  await idle(B);
  await run(B, 'upravit "Kvádr 2" size.0=15');
  ok(await waitSize(A, 'b2', [15, null, null]), 'L11: mezitím Petr změní Kvádr 2 na 15');
  await idle(A);
  await A.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await A.keyboard.press('Control+z');
  const undoOk = (await Promise.all(all.map((p) => waitSize(p, 'b1', [mine, 31, 12])))).every(Boolean);
  const keptB = (await Promise.all(all.map((p) => sizeOf(p, 'b2')))).every((s) => s && s[0] === 15);
  ok(undoOk && keptB, 'L11: Ctrl+Z u A vrátí jen krok A (Y 33 → 31 u všech), změna Petra (Kvádr 2 = 15) zůstala');
  await A.keyboard.press('Control+y');
  ok((await Promise.all(all.map((p) => waitSize(p, 'b1', [null, 33, null])))).every(Boolean) && (await sizeOf(A, 'b2'))[0] === 15, 'L11: Ctrl+Y vrátí krok A zpět (Y = 33 u všech)');
  // B: Zpět vrátí krok Petra, ne krok Jany
  await idle(B);
  await B.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await B.keyboard.press('Control+z');
  ok((await Promise.all(all.map((p) => waitSize(p, 'b2', [10, null, null])))).every(Boolean) && (await sizeOf(B, 'b1'))[1] === 33, 'L11: Ctrl+Z u Petra vrátí jeho Kvádr 2 (15 → 10), krok Jany (Y = 33) zůstal');
  await B.keyboard.press('Control+y');
  ok((await Promise.all(all.map((p) => waitSize(p, 'b2', [15, null, null])))).every(Boolean), 'L11: Ctrl+Y u Petra – Kvádr 2 zase 15 u všech');

  // ── L3 kdo co upravuje + L2 psaní ──
  await idle(B);
  await armSeen(A, 'mark', '[data-live-mark="Petr"][data-live-mark-target="f:b2"][data-live-mark-kind="edit"]');
  const tClick = await B.evaluate(() => Date.now());
  await B.locator('[data-feature-row="b2"]').click();
  const tMark = await seenAt(A, 'mark');
  ok(tMark > 0, `L3: Petr otevře Kvádr 2 → u A rámeček „Petr“ kolem Kvádru 2 ve stromu (${tMark ? tMark - tClick : '–'} ms od kliku)`);
  // pole s hodnotou 15 ve formuláři Petra
  const fld = await B.evaluate(() => {
    const ins = [...document.querySelectorAll('aside input')].filter((i) => i.offsetParent && i.type !== 'checkbox' && String(i.value).replace(',', '.') === '15');
    ins.forEach((i, k) => i.setAttribute('data-e2e-typing', String(k)));
    return ins.length;
  });
  const typLat = [];
  if (fld) {
    const inp = B.locator('[data-e2e-typing="0"]');
    await inp.click();
    await inp.press('Control+a');
    await B.evaluate(() => { window.__inAt = 0; document.addEventListener('input', () => { window.__inAt = Date.now(); }, true); });
    for (const [v, ch] of [['1', '1'], ['15', '5']]) {
      await A.evaluate(([k, v]) => { window.__seenAt = window.__seenAt || {}; window.__seenAt[k] = 0; const hit = () => [...document.querySelectorAll('[data-live-typing="Petr"]')].some((e) => new RegExp(': ' + v + '▍|· ' + v + '▍').test(e.textContent || '')); const mo = new MutationObserver(() => { if (!window.__seenAt[k] && hit()) { window.__seenAt[k] = Date.now(); mo.disconnect(); } }); mo.observe(document.body, { subtree: true, childList: true, characterData: true }); }, ['typ' + v, v]);
      await B.keyboard.type(ch);
      const at = await seenAt(A, 'typ' + v, 8000);
      const sent = await B.evaluate(() => window.__inAt);
      if (at) typLat.push(at - sent);
      await sleep(250);
    }
    const tt = await A.locator('[data-live-typing="Petr"]').first().innerText().catch(() => '');
    ok(typLat.length === 2, `L2: rozepsané psaní Petra je u A u rámečku („${tt.trim()}“) – zpoždění ${typLat.join(', ')} ms`);
    await A.screenshot({ path: S + 'l3-mark-typing.png' });
  } else ok(false, 'L2: ve formuláři Petra nenalezeno pole s hodnotou 15');
  await B.keyboard.press('Escape');
  await sleep(300);
  if (await B.locator('aside [data-sheet-grip]').isVisible().catch(() => false)) await B.keyboard.press('Escape');
  const gone = await A.waitForFunction(() => !document.querySelector('[data-live-mark="Petr"][data-live-mark-kind="edit"]'), null, { timeout: 8000 }).then(() => true).catch(() => false);
  ok(gone, 'L3: po zavření formuláře rámeček u A zmizí');
  ok((await Promise.all(all.map((p) => waitSize(p, 'b2', [15, null, null])))).every(Boolean), 'L2: psaní bez potvrzení model nezměnilo (Kvádr 2 = 15 u všech)');

  // ── L4: smazání prvku, který kolega právě upravoval ──
  await idle(A);
  await run(A, 'upravit "Kvádr 2" size.1=14');
  ok(await waitSize(B, 'b2', [15, 14, null]), 'A upraví Kvádr 2 (Y = 14)');
  await idle(B);
  await run(B, 'smazat "Kvádr 2"');
  const delOk = (await Promise.all(all.map((p) => p.waitForFunction(() => window.mcad.getDocument().features.length === 1, null, { timeout: 20000 }).then(() => true).catch(() => false)))).every(Boolean);
  ok(delOk, 'Petr smaže Kvádr 2 – zmizí u všech');
  const db = A.locator('[data-live-conflict="del"]').first();
  const dbOk = await db.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  ok(dbOk && /Petr smazal\(a\) Kvádr 2/.test(await db.innerText()) && /Vrátit prvek/.test(await db.locator('[data-live-revert]').innerText()), `L4: A vidí „${dbOk ? (await db.innerText()).split('\n')[0] : ''}“ s tlačítkem Vrátit prvek`);
  await A.screenshot({ path: S + 'l4-deleted.png' });
  await db.locator('[data-live-revert]').click();
  const back = (await Promise.all(all.map((p) => p.waitForFunction(() => window.mcad.getDocument().features.map((f) => f.id).join(',') === 'b1,b2', null, { timeout: 20000 }).then(() => true).catch(() => false)))).every(Boolean);
  ok(back && (await sizeOf(C, 'b2'))?.[1] === 14, `L4: Vrátit prvek – Kvádr 2 je zpět na svém místě u všech, i s úpravou A (pořadí ${await ids(C)})`);
  const bConf = await B.locator('[data-live-conflict]').count();
  if (bConf) await diag('vrácení prvku');
  ok(bConf === 0, 'L4: Petrovi se vrácení prvku nehlásí jako přepsání');

  // kdo co změnil (log) v panelu účastníků
  await A.locator('[data-live-btn="peers"]').click();
  const logN = Number(await A.locator('[data-live-log]').getAttribute('data-live-log').catch(() => '0'));
  ok(logN >= 4 && (await A.locator('[data-live-log-by="Petr"]').count()) > 0 && (await A.locator('[data-live-log-by="me"]').count()) > 0, `L11: panel Účastníci – „Kdo co změnil“ (${logN} záznamů, Petr i vy)`);
  await A.screenshot({ path: S + 'l11-log.png' });
  await A.locator('[data-live-btn="peers"]').click();

  // ── L5: řízení – A vede, B a C sledují ──
  await viewPop(A, '[data-live-view="lead"]');
  for (const P of [B, C]) {
    await P.locator('[data-live-offer]').waitFor({ timeout: 15000 });
    await P.locator('[data-live-offer]').getByRole('button', { name: 'Sledovat' }).click();
  }
  ok((await B.evaluate(() => window.mcadLive.follow())) === idA && (await C.evaluate(() => window.mcadLive.follow())) === idA, 'L5: Jana vede – Petr i Eva (telefon) sledují');
  const cA = await canvasCenter(A);
  await A.mouse.move(cA.x, cA.y);
  for (let i = 0; i < 3; i++) { await A.mouse.wheel(0, -240); await A.waitForTimeout(60); }
  await A.waitForTimeout(300);
  const camA = await A.evaluate(() => window.mcadLive.camera());
  const fB = await B.waitForFunction((a) => { const c = window.mcadLive.camera(); return !!a && !!c && Math.abs(c.height - a.height) < 1e-6 * Math.max(1, a.height) + 1e-3 && c.dir.every((x, i) => Math.abs(x - a.dir[i]) < 1e-4); }, camA, { timeout: 10000 }).then(() => true).catch(() => false);
  const fC = await C.waitForFunction((a) => { const c = window.mcadLive.camera(); return !!a && !!c && Math.abs(c.height - a.height) < 1e-6 * Math.max(1, a.height) + 1e-3 && c.dir.every((x, i) => Math.abs(x - a.dir[i]) < 1e-4); }, camA, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(fB && fC, 'L5: pohled Petra i Evy následuje Janu');
  // C vyžádá řízení → A předá
  await viewPop(C, '[data-live-ask-lead]');
  const ask = A.locator('[data-live-ask="Eva"]');
  ok(await ask.waitFor({ timeout: 10000 }).then(() => true).catch(() => false), 'L5: Eva požádá o řízení → u Jany „Eva žádá o řízení pohledu“ [Předat] [Ne]');
  await A.screenshot({ path: S + 'l5-ask.png' });
  await ask.getByRole('button', { name: 'Předat' }).click();
  const cLead = await C.waitForFunction(() => window.mcadLive.lead(), null, { timeout: 10000 }).then(() => true).catch(() => false);
  const aF = await A.waitForFunction((id) => window.mcadLive.follow() === id, idC, { timeout: 10000 }).then(() => true).catch(() => false);
  const bF = await B.waitForFunction((id) => window.mcadLive.follow() === id, idC, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(cLead && aF && bF && !(await A.evaluate(() => window.mcadLive.lead())), 'L5: Předat jedním klikem – Eva vede, Jana i Petr sledují Evu');
  await C.screenshot({ path: S + 'l5-c-leads.png' });
  // sledování neblokuje úpravy: Petr (sleduje) mění model
  await idle(B);
  await run(B, 'upravit "Kvádr 1" size.2=13');
  ok((await Promise.all(all.map((p) => waitSize(p, 'b1', [null, null, 13])))).every(Boolean) && (await B.evaluate(() => window.mcadLive.follow())) === idC, 'L5: sledování neblokuje úpravy – Petr při sledování změní Z na 13, dál sleduje Evu');
  // B převezme řízení
  await viewPop(B, '[data-live-take]');
  const bLead = await B.waitForFunction(() => window.mcadLive.lead(), null, { timeout: 10000 }).then(() => true).catch(() => false);
  const cF = await C.waitForFunction((id) => window.mcadLive.follow() === id && !window.mcadLive.lead(), idB, { timeout: 10000 }).then(() => true).catch(() => false);
  const aF2 = await A.waitForFunction((id) => window.mcadLive.follow() === id, idB, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(bLead && cF && aF2, 'L5: Převzít – Petr vede hned (bez potvrzení), Eva i Jana sledují Petra');
  const cB = await canvasCenter(B);
  await B.mouse.move(cB.x, cB.y);
  for (let i = 0; i < 3; i++) { await B.mouse.wheel(0, 240); await B.waitForTimeout(60); }
  await B.waitForTimeout(300);
  const camB = await B.evaluate(() => window.mcadLive.camera());
  const fA2 = await A.waitForFunction((a) => { const c = window.mcadLive.camera(); return !!a && !!c && Math.abs(c.height - a.height) < 1e-6 * Math.max(1, a.height) + 1e-3 && c.dir.every((x, i) => Math.abs(x - a.dir[i]) < 1e-4); }, camB, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(fA2 && camNear(camB, await C.evaluate(() => window.mcadLive.camera())), 'L5: pohled Jany i Evy následuje Petra');

  // ukázat prstem: Alt+klik u A → kroužek „Jana“ u B a C
  const pingLat = [];
  await armSeen(B, 'pingA', '[data-live-ping="Jana"]');
  await armSeen(C, 'pingA', '[data-live-ping="Jana"]');
  const menus0A = await A.locator('.fixed.z-\\[60\\]').count();
  const cA2 = await canvasCenter(A);
  await A.mouse.move(cA2.x + 40, cA2.y + 20);
  await A.keyboard.down('Alt');
  const tP = await A.evaluate(() => Date.now());
  await A.mouse.click(cA2.x + 40, cA2.y + 20);
  await A.keyboard.up('Alt');
  const [pb, pc] = [await seenAt(B, 'pingA'), await seenAt(C, 'pingA')];
  if (pb) pingLat.push(pb - tP);
  ok(pb > 0 && pc > 0, `L5: Alt+klik u Jany = „tady“ se jménem u Petra (${pb ? pb - tP : '–'} ms) i Evy (${pc ? pc - tP : '–'} ms)`);
  ok((await A.locator('.fixed.z-\\[60\\]').count()) === menus0A, 'L5: Alt+klik neotevře nabídku plochy');
  await B.screenshot({ path: S + 'l5-ping.png' });
  // dlouhý stisk na dotyku u C
  await armSeen(A, 'pingC', '[data-live-ping="Eva"]');
  const menus0C = await C.locator('.fixed.z-\\[60\\]').count();
  const cdp = await ctxC.newCDPSession(C);
  const cC = await canvasCenter(C);
  const tL = await C.evaluate(() => Date.now());
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cC.x, y: cC.y }] });
  await sleep(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const pa = await seenAt(A, 'pingC');
  ok(pa > 0, `L5: dlouhý stisk na telefonu u Evy = „tady“ u Jany (${pa ? pa - tL : '–'} ms od začátku stisku, stisk 550 ms)`);
  await sleep(300);
  ok((await C.locator('.fixed.z-\\[60\\]').count()) === menus0C, 'L5: dlouhý stisk neotevřel kontextovou nabídku plochy');
  // zpět „Každý sám“
  for (const P of [B, A, C]) await viewPop(P, '[data-live-view="self"]');
  ok((await Promise.all(all.map((p) => p.evaluate(() => !window.mcadLive.follow() && !window.mcadLive.lead())))).every(Boolean), 'L5: Každý sám – nikdo nevede ani nesleduje');

  // ── R15d: kolega změní model → výkres zastaralý všem ──
  // výkres vznikl na začátku – po dosavadních změnách modelu ho Jana nejdřív přepočítá (textem), pak ho Petr otevře
  await idle(A);
  const rcA = await run(A, 'výkres přepočítat');
  await idle(A);
  let cur = false;
  let stB0 = '';
  for (let i = 0; i < 40 && !cur; i++) { stB0 = await run(B, 'výkres stav'); cur = !/Přepočet: /.test(stB0); if (!cur) await sleep(250); }
  if (!cur) {
    const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
    const [dA, dB] = [await A.evaluate(() => window.mcad.getDocument()), await B.evaluate(() => window.mcad.getDocument())];
    const keys = [...new Set([...Object.keys(dA), ...Object.keys(dB)])].filter((k) => canon(dA[k]) !== canon(dB[k]));
    console.log('# diag R15d A:', rcA.split('\n')[0].slice(0, 200));
    console.log('# diag R15d B:', (stB0.split('\n').find((l) => /Přepočet: /.test(l)) || '').slice(0, 200));
    console.log('# diag R15d A stav:', ((await run(A, 'výkres stav')).split('\n').find((l) => /Přepočet: /.test(l)) || 'bez Přepočet').slice(0, 200));
    console.log('# diag R15d rozdíl A/B v klíčích:', keys.join(', '), keys.slice(0, 2).map((k) => `${k}: A=${canon(dA[k]).slice(0, 300)} B=${canon(dB[k]).slice(0, 300)}`).join(' | '));
  }
  ok(cur, 'R15d: Jana přepočítala výkres – u Petra aktuální');
  await idle(B);
  await run(B, 'výkres');
  await B.waitForTimeout(2500); await idle(B);
  ok((await B.locator('[data-drawing-outdated]').count()) === 0, 'R15d: Petr má otevřený výkres – aktuální (bez pruhu)');
  await idle(A);
  const tM = Date.now();
  await run(A, 'upravit "Kvádr 1" size.0=44');
  const flashB = B.waitForFunction(() => document.body.innerText.includes('změnil(a) model'), null, { timeout: 20000, polling: 50 }).then(() => true).catch(() => false);
  const outB = await B.locator('[data-drawing-outdated]').first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
  ok(outB, `R15d: Jana změní model → u Petra nad výkresem pruh „Model se změnil – Přepočítat výkres“ (${Date.now() - tM} ms)`);
  ok(await flashB, 'R15d: Petr dostane hlášení „Jana změnil(a) model – výkres je zastaralý…“');
  await B.screenshot({ path: S + 'r15d-outdated.png' });
  const stC = await run(C, 'výkres stav');
  const stA = await run(A, 'výkres stav');
  ok(/Přepočet: /.test(stC) && /Přepočet: /.test(stA), `R15d: výkres je zastaralý i u Evy a Jany (výkres stav u Evy: „${(stC.split('\\n').find((l) => /Přepočet: /.test(l)) || '').trim().slice(0, 90)}…“)`);
  await B.locator('[data-drawing-recompute="sheet"]').first().click();
  await B.waitForTimeout(2500); await idle(B);
  ok((await B.locator('[data-drawing-outdated]').count()) === 0, 'R15d: Petr přepočítá – pruh zmizí');
  let fresh = false;
  for (let i = 0; i < 40 && !fresh; i++) {
    const [a, c] = [await run(A, 'výkres stav'), await run(C, 'výkres stav')];
    fresh = !/Přepočet: /.test(a) && !/Přepočet: /.test(c);
    if (!fresh) await sleep(500);
  }
  ok(fresh, 'R15d: přepočet od Petra platí všem – u Jany i Evy výkres aktuální');

  for (const [n, P] of [['A', A], ['B', B], ['C', C]]) {
    const cf = await P.evaluate(() => window.mcadLive.conflicts().map((c) => `${c.kind} ${c.by}: ${String(c.path).split('\u001f').slice(-4).join('/')} ${JSON.stringify(c.mine)?.slice(0, 40)} → ${JSON.stringify(c.theirs)?.slice(0, 40)}`));
    if (cf.length) console.log('# hlášení po R15d', n, cf.join(' | '));
  }
  // ── L9: zakladatelka odebere Evu ──
  await A.locator('[data-live-btn="peers"]').click();
  await A.locator('[data-live-remove="Eva"]').click();
  await A.locator('[data-live-remove-yes="Eva"]').click();
  const cEnd = await C.waitForFunction(() => window.mcadLive.status() === 'ended', null, { timeout: 20000 }).then(() => true).catch(() => false);
  ok(cEnd && (await C.evaluate(() => window.mcad.getDocument().features.length)) === 2, 'L9: Odebrat – Eva odpojena, dokument jí zůstal jako místní kopie');
  ok(await C.waitForFunction(() => document.body.innerText.includes('odebral'), null, { timeout: 5000 }).then(() => true).catch(() => false), 'L9: Eva vidí „Zakladatel vás odebral z živé relace…“');
  await C.screenshot({ path: S + 'l9-removed.png' });
  ok(await A.waitForFunction(() => window.mcadLive.peers().length === 2, null, { timeout: 15000 }).then(() => true).catch(() => false), 'L9: Eva zmizela z účastníků');
  if (await A.locator('[data-live-pop="peers"]').isVisible().catch(() => false)) await A.locator('[data-live-btn="peers"]').click();

  // ── L6: Petr se odloučí ──
  await B.locator('[data-live-btn="end"]').click();
  await B.getByRole('button', { name: 'Odloučit', exact: true }).last().click();
  await B.waitForFunction(() => window.mcadLive.status() === 'off', null, { timeout: 20000 });
  ok(await B.locator('[data-share-kind]').waitFor({ timeout: 20000 }).then(() => true).catch(() => false), 'L6: Odloučit – Petr má vlastní kopii a otevře se mu klasický sdílený odkaz');
  await B.keyboard.press('Escape').catch(() => {});
  ok(await A.waitForFunction(() => window.mcadLive.status() === 'live' && window.mcadLive.peers().length === 1, null, { timeout: 15000 }).then(() => true).catch(() => false), 'L6: relace u Jany běží dál');
  await run(A, 'upravit "Kvádr 1" size.0=55');
  await sleep(1500);
  ok((await sizeOf(B, 'b1'))?.[0] === 44, 'L6: změny relace k odloučenému Petrovi už nechodí');
  await A.locator('[data-live-btn="end"]').click();
  await A.getByRole('button', { name: 'Ukončit pro všechny' }).click();
  await A.getByRole('button', { name: 'Ano, ukončit pro všechny' }).click();
  ok(await A.waitForFunction(() => window.mcadLive.status() !== 'live', null, { timeout: 15000 }).then(() => true).catch(() => false), 'Ukončit pro všechny – relace skončila');

  console.log(`# zpoždění: rámeček „kdo upravuje“ ${tMark ? tMark - tClick : '–'} ms; psaní ${typLat.join(', ')} ms; ukázat prstem ${pingLat.join(', ')} ms`);
  const errs = [...errA, ...errB, ...errC].filter((e) => !/ResizeObserver|WebGL|Failed to fetch/.test(e));
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  console.log('done');
})().catch((e) => { console.error('FAIL: výjimka', e); process.exit(1); });
