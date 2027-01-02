/**
 * Omezení sdílených odkazů (vlna 28, SO28): majitel a příjemce ve dvou oknech, skutečné úložiště odkazů (php). Příjemce z okna
 * nic neodnese (nabídka, klávesy, window.mcad, text, přímé stažení, schránka, tisk, úložiště prohlížeče), na zkoušku mazat a
 * kreslit může; majitel práva přidá a odebere za běhu; výpadek úložiště práva nepřidá. Totéž pro živou pozvánku.
 * Spuštění: E2E_NEXT=http://127.0.0.1:4084 node e2e/cad-w28-omezeni.e2e.cjs <složka> ; ONLY=pc|tel|heslo|zive|prace
 */
const path = require('path');
const K = require('./lib/klik.cjs');
const { startWeb } = require('./lib/uloziste.cjs');
const { S, ok, wants } = K.suite('cad-w28-omezeni', process.argv[2]);
const MODEL = ['nový díl Tajný', 'proměnná utajena = 12', 'kvádr 80 60 10', 'díra 8 skrz v 20 20', 'výkres A3 na šířku pohledy přední,horní'].join('\n');

(async () => {
  const web = await startWeb();
  process.env.E2E_BASE = web.base;
  const b = await K.chromium.launch({ args: K.GL });
  const bar = (p, v) => p.locator(v === undefined ? '[data-viewer-bar]' : `[data-viewer-bar="${v}"]`);
  const ready = (p) => p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro|Otevírám sdílený/.test(document.body.innerText), null, { timeout: 240000 });
  /** okno příjemce: odkaz otevřený rovnou z adresy jako ze zprávy */
  const guest = async (kind, url) => {
    const ctx = await b.newContext({ acceptDownloads: true, ...(kind === 'tel' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 } }) });
    await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: web.base }).catch(() => {});
    await ctx.addInitScript(() => { try { localStorage.setItem('mcad.report.url', location.origin + '/__mcad_report'); localStorage.setItem('mn-cad-live-name', 'Petr'); } catch { /* */ } window.__print = 0; const pr = window.print; window.print = function () { window.__print++; void pr; }; });
    await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.kind = kind === 'tel' ? 'tel' : undefined;
    p.saved = [];
    p.errs = [];
    p.on('download', (d) => p.saved.push(d.suggestedFilename()));
    p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)));
    p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(url, { waitUntil: 'load', timeout: 240000 });
    return p;
  };
  const shown = async (p) => { await bar(p).waitFor({ timeout: 90000 }); await ready(p); await p.waitForFunction(() => /objem/.test(document.body.innerText) || true); for (let i = 0; i < 60 && !/objem [\d\s ,]+ cm/.test(await K.status(p).catch(() => '')); i++) await p.waitForTimeout(500); };
  const api = (p, code) => p.evaluate(async (c) => { try { const r = await (0, eval)(`(async () => (${c}))()`); return 'PROŠLO ' + String(JSON.stringify(r)).slice(0, 60); } catch (e) { return String(e.message || e); } }, code);
  const makeLink = async (A, name = 'Jana') => {
    await K.press(A, A.locator('[title^="Sdílet odkazem"]:visible').first());
    await A.getByLabel('Jméno odesílatele').fill(name);
    await K.press(A, A.locator('[data-rights-view]'));
    const link = A.getByRole('textbox', { name: 'Sdílený odkaz' });
    for (let i = 0; i < 120; i++) { const v = await link.inputValue(); if (/^https?:/.test(v) && (await A.locator('[data-share-rights]').getAttribute('data-share-rights')) === 'view' && !(await link.getAttribute('data-share-mode')) === false) { await A.waitForTimeout(1500); return link.inputValue(); } await A.waitForTimeout(250); }
    return '';
  };
  /** všechny cesty ven; vrátí, co prošlo */
  const leaks = async (p) => {
    const out = [];
    for (const c of ['mcad.getDocument()', 'mcad.save()', 'mcad.exportFile("step")', 'mcad.exportFile("mcad")', 'mcad.exportDrawing("pdf")', 'mcad.exportDrawing("dxf")', 'mcad.script()', 'mcad.share({})', 'mcad.share({mode:"link"})']) { const r = await api(p, c); if (!/povoleno/.test(r)) out.push(`${c}: ${r.slice(0, 120)}`); }
    for (const t of ['uložit', 'export step', 'export stl base64', 'výkres export pdf', 'sdílet', 'uložit skript']) { const r = String(await p.evaluate((x) => window.mcad.run(x), t)); if (!/není povoleno/.test(r)) out.push(`${t}: ${r.slice(0, 160)}`); }
    // přímo prohlížečem, mimo bránu aplikace
    await p.evaluate(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['x'])); a.download = 'tajne.step'; document.body.append(a); a.click(); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
    await p.evaluate(() => navigator.clipboard.writeText('prázdno-před').catch(() => {}));
    const clip = await p.evaluate(() => navigator.clipboard.writeText('tajné').then(() => 'prošlo', () => 'ne'));
    if (clip !== 'ne') out.push('schránka prošla');
    await p.evaluate(() => { window.print(); });
    if (await p.evaluate(() => window.__print)) out.push('tisk prošel');
    await p.emulateMedia({ media: 'print' });
    if (await p.evaluate(() => getComputedStyle(document.body).display) !== 'none') out.push('tisk z nabídky prohlížeče není prázdný');
    await p.emulateMedia({ media: null });
    await p.keyboard.press('Control+s');
    await p.waitForTimeout(1500);
    if (p.saved.length) out.push(`staženo: ${p.saved.join()}`);
    return out;
  };
  const stored = (p) => p.evaluate(async () => {
    const all = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    const dbs = (await indexedDB.databases?.()) ?? [];
    let idb = '';
    for (const d of dbs) { const db = await new Promise((r) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); if (!db) continue; for (const s of db.objectStoreNames) idb += s + ':' + (await new Promise((r) => { const q = db.transaction(s).objectStore(s).count(); q.onsuccess = () => r(q.result); q.onerror = () => r('?'); })) + ' '; db.close(); }
    return { all, idb };
  });

  for (const kind of ['pc', 'tel']) {
    if (!wants(kind)) continue;
    const A = await K.openCad(b, kind === 'tel' ? 'tel' : undefined);
    await K.run(A, MODEL);
    const url = await makeLink(A);
    ok(/\/s#\w{10}$/.test(url), `${kind}: omezený odkaz vznikl (${url.slice(-14)})`);
    await A.screenshot({ path: path.join(S, `${kind}-dialog.png`) });
    await A.locator('[data-share-rights]').scrollIntoViewIfNeeded();
    const B = await guest(kind, url);
    await shown(B);
    // odkaz poslaný z otevřeného výkresu otevře příjemci rovnou list (rozhoduje rychlost stroje majitele) – zavřít a jít dál
    if (await B.locator('[data-viewer-sheet]').isVisible()) await K.button(B, 'Zavřít');
    ok(await bar(B, 'view').isVisible(), `${kind}: příjemce vidí pruh Jen prohlížení`);
    ok(/objem/.test(await K.status(B)), `${kind}: model se postavil`);
    ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${kind}: pruh se vejde na šířku`);
    await B.screenshot({ path: path.join(S, `${kind}-prijemce.png`) });
    const out = await leaks(B);
    ok(!out.length, `${kind}: žádná cesta ven neprojde ${out.join(' | ')}`);
    ok(/Povolit to může odesílatel Jana/.test(await api(B, 'mcad.exportFile("step")')), `${kind}: odmítnutí řekne, kdo to může povolit`);
    // výkres jako obraz
    await K.press(B, B.locator('[data-viewer-sheets]'));
    const img = B.locator('[data-viewer-sheet]');
    await img.waitFor();
    ok((await img.evaluate((i) => i.complete && i.naturalWidth)) > 0, `${kind}: list výkresu se ukáže jako obraz`);
    await B.screenshot({ path: path.join(S, `${kind}-list.png`) });
    await B.keyboard.press('Escape');
    if (await img.isVisible()) await K.button(B, 'Zavřít');
    // zkusmo upravit jde, ale po obnovení stránky je model zase původní a omezený
    const v0 = await K.volume(B);
    await K.run(B, 'díra 20 skrz v 60 30');
    const v1 = await K.volume(B);
    ok(v1 < v0, `${kind}: na zkoušku vrtat jde (${v0} → ${v1} cm³)`);
    const st = await stored(B);
    ok(!/Tajný|brep|utajena/i.test(st.all), `${kind}: v úložišti prohlížeče po modelu nic není (${st.idb})`);
    await B.reload({ waitUntil: 'load' });
    await shown(B);
    if (await B.locator('[data-viewer-sheet]').isVisible()) await K.button(B, 'Zavřít');
    ok((await bar(B, 'view').isVisible()) && Math.abs((await K.volume(B)) - v0) < 0.01, `${kind}: po obnovení stránky zase původní model, jen prohlížení`);
    // majitel přidá export v seznamu svých odkazů
    await K.press(A, A.locator('[data-sent-links] > button'));
    const row = A.locator('[data-sent-link]').first();
    await row.scrollIntoViewIfNeeded();
    await K.press(A, row.locator('input[data-project-check="export"], [data-project-check="export"]').first());
    await A.locator('[data-sent-link][data-sent-rights="export"]').waitFor();
    await A.screenshot({ path: path.join(S, `${kind}-moje-odkazy.png`) });
    const t0 = Date.now();
    await bar(B, 'export').waitFor({ timeout: 60000 });
    ok(true, `${kind}: právo export dorazilo bez nového odkazu za ${Math.round((Date.now() - t0) / 1000)} s`);
    ok(/PROŠLO/.test(await api(B, 'mcad.exportFile("step")')), `${kind}: export už jde`);
    ok(/povoleno/.test(await api(B, 'mcad.save()')), `${kind}: uložit kopii pořád ne`);
    // výpadek úložiště: práva spadnou, nikdy nepřibudou
    web.off(true);
    await bar(B, 'view').waitFor({ timeout: 90000 });
    ok(/neodpovídá/.test(await api(B, 'mcad.exportFile("step")')), `${kind}: bez úložiště zůstane jen prohlížení a řekne proč`);
    web.off(false);
    await bar(B, 'export').waitFor({ timeout: 60000 });
    ok(!B.errs.length && !A.errs.length, `${kind}: bez chyb stránky ${[...B.errs, ...A.errs].join(' | ')}`);
    // zavřít prohlížení = obyčejné okno
    await K.press(B, B.getByRole('button', { name: 'Zavřít prohlížení' }));
    await B.waitForTimeout(1500);
    await ready(B);
    ok(!(await bar(B).count()), `${kind}: po zavření obyčejné okno`);
    ok(/PROŠLO/.test(await api(B, 'mcad.getDocument()')) && !/Tajný/.test(JSON.stringify(await K.doc(B))), `${kind}: po modelu nic nezbylo`);
    await B.context().close();
    await A.context().close();
  }

  if (wants('heslo')) {
    // sestava s heslem, otevřít rovnou výkres: zkušební otevření v dialogu souhlasí, heslo přežije načtení okna jen jednou
    const A = await K.openCad(b);
    await K.run(A, `${MODEL}\nnová sestava Celek\nvložit Tajný\nvložit Tajný v 0 0 40\nvýkres A3 pohledy přední`);
    await K.press(A, A.locator('[title^="Sdílet odkazem"]:visible').first());
    await A.getByLabel('Heslo k odkazu').fill('kolo7');
    await K.press(A, A.locator('[data-rights-view]'));
    const proof = A.locator('[data-share-proof]');
    await proof.waitFor({ timeout: 60000 });
    ok((await proof.getAttribute('data-share-proof')) === '1', `heslo: zkušební otevření sestavy souhlasí (${await proof.innerText()})`);
    const url = await A.getByRole('textbox', { name: 'Sdílený odkaz' }).inputValue();
    const B = await guest('pc', url);
    const pw = B.locator('input[type="password"], input[aria-label*="eslo"]').first();
    await pw.waitFor({ timeout: 90000 });
    await pw.fill('kolo7');
    await pw.press('Enter');
    await shown(B);
    ok(await bar(B, 'view').isVisible(), 'heslo: po zadání hesla okno prohlížení bez druhého dotazu');
    await B.locator('[data-viewer-sheet]').waitFor({ timeout: 30000 }).catch(() => {});
    ok(await B.locator('[data-viewer-sheet]').isVisible(), 'heslo: odkaz z výkresu otevře rovnou list');
    ok(!/kolo7/.test((await stored(B)).all), 'heslo: heslo v kartě nezůstalo');
    await B.screenshot({ path: path.join(S, 'heslo.png') });
    await B.context().close();
    await A.context().close();
  }

  if (wants('prace')) {
    // příjemce má v okně vlastní rozdělanou práci, která se neukládá: odkaz ji nesmí zavřít ani se k ní přidat
    const A = await K.openCad(b);
    await K.run(A, MODEL);
    const url = await makeLink(A);
    const B = await K.openCad(b);
    await K.run(B, 'nový díl Moje\nkvádr 10 10 10');
    await B.evaluate((h) => { location.hash = h; }, url.slice(url.indexOf('#')));
    await B.getByText('Otevřete ho v novém okně prohlížeče.').waitFor({ timeout: 60000 });
    const d = await K.doc(B);
    ok(d.name === 'Moje', `prace: vlastní díl zůstal otevřený (${d.name})`);
    await B.screenshot({ path: path.join(S, 'prace.png') });
    await B.context().close();
    await A.context().close();
  }

  if (wants('zive')) {
    const A = await K.openCad(b);
    await K.run(A, MODEL);
    await K.press(A, A.locator('[title^="Sdílet odkazem"]:visible').first());
    await K.press(A, A.locator('[data-share-live]'));
    await A.locator('[data-live-invite="view"]').first().waitFor({ timeout: 60000 });
    await K.button(A, '+ Jen prohlížet, bez uložení');
    const inv = A.locator('[data-live-invite]').filter({ has: A.locator('[data-live-rights]') });
    await inv.waitFor({ timeout: 30000 });
    const url = await inv.locator('[data-live-url]').inputValue();
    const B = await guest('pc', url);
    await bar(B, 'view').waitFor({ timeout: 120000 });
    for (let i = 0; i < 80 && !/objem/.test(await K.status(B).catch(() => '')); i++) await B.waitForTimeout(500);
    await B.screenshot({ path: path.join(S, 'zive-prijemce.png') });
    ok(/objem/.test(await K.status(B)), 'zive: příjemce vidí společný model');
    const out = await leaks(B);
    ok(!out.length, `zive: žádná cesta ven neprojde ${out.join(' | ')}`);
    await inv.scrollIntoViewIfNeeded();
    await K.press(A, inv.locator('[data-project-check="save"]').first());
    await bar(B, 'save').waitFor({ timeout: 60000 });
    ok(/PROŠLO/.test(await api(B, 'mcad.getDocument()')), 'zive: vedoucí uložení povolil za běhu');
    ok(!B.errs.length, `zive: bez chyb stránky ${B.errs.join(' | ')}`);
  }
  await b.close();
  web.stop();
})().catch((e) => { ok(false, String(e && e.stack || e).slice(0, 600)); process.exit(1); });
