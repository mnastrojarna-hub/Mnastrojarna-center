// Vlna 24, kolo 2, stopa v – ověření oprav GUI z kola 1 ve skutečném prohlížeči (produkční sestavení):
//  3D / skica / nastavení: QA2-07 (Délka −5 odmítnuta u pole), B51 (značky vazeb skryté), B52 (AV = Nastavení),
//    SETV-018 (osový kříž), SETV-019 (informační štítky), B44 / NFC-03 (chlazení z dílu → nová sestava, díl zůstane)
//  výkres: B37 (PDF hned po Tab v poli Revize), B128 (SVG hned po čísle výkresu), B130 (SVG hned po Skryté hrany),
//    B133 (evidence výstupů s jménem potvrzeným v dialogu)
//  2D: B91 (nabídka uchopení není zakrytá), B132 / 2DHE-001 (vložení dvouřádkového PAT), U68 (PAT ze souboru),
//    E10 (vložení víceřádkového TEXT), E7 (o + dvě souřadnice), U97 (Hladiny výřezu otevře seznam), U102 (Zavřít
//    pravého panelu viditelný), U109 (sdílecí pruh nad 2D editorem)
// Spuštění: E2E_BASE=http://localhost:3711 node e2e/cad-w24r2-v.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const zlib = require('zlib');
const S = (process.argv[2] || '/tmp/e2e-w24r2-v').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
let page0 = null;
const step = async (name, fn) => {
  if (ONLY && !ONLY.has(name)) return;
  try { await fn(); } catch (e) {
    const at = (String(e && e.stack || '').match(/cad-w24r2-v\.e2e\.cjs:(\d+)/) || [])[1];
    ok(false, `${name}: výjimka (ř. ${at}) ${String(e && e.message || e).split('\n')[0]}`);
    if (page0) await page0.screenshot({ path: S + 'chyba-' + name + '.png' }).catch(() => {});
  }
};
/** text PDF včetně rozbalených proudů (FlateDecode) */
const pdfText = (buf) => {
  const s = buf.toString('latin1');
  let out = s;
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(s))) {
    const a = m.index + m[0].length;
    const b = s.indexOf('endstream', a);
    if (b < 0) break;
    try { out += zlib.inflateSync(buf.subarray(a, b)).toString('latin1'); } catch { /* nekomprimovaný */ }
  }
  return out;
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const p = await ctx.newPage();
  page0 = p;
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const dl = []; p.on('download', (d) => dl.push(d));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const run = (t) => p.evaluate((x) => window.mncad.run(x), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const nextDownload = async (n, ms = 120000) => {
    const t0 = Date.now();
    while (dl.length < n && Date.now() - t0 < ms) await p.waitForTimeout(150);
    const d = dl[n - 1];
    if (!d) return null;
    const path = S + n + '-' + d.suggestedFilename();
    await d.saveAs(path);
    return { name: d.suggestedFilename(), data: fs.readFileSync(path) };
  };
  /** Nastavení: karta, přepínače {popisek: stav}, OK */
  const settings = async (tab, toggles) => {
    await blur();
    await p.keyboard.press('Control+,');
    const dlg = p.locator('div').filter({ has: p.getByRole('button', { name: 'OK', exact: true }) }).filter({ hasText: 'Klávesové zkratky' }).last();
    await dlg.waitFor({ timeout: 10000 });
    await dlg.locator('button').filter({ hasText: new RegExp('^' + tab + '$') }).first().click();
    for (const [label, v] of Object.entries(toggles)) {
      const lab = dlg.locator('label').filter({ hasText: label }).first();
      if ((await lab.locator('input[type=checkbox]').isChecked()) !== v) await lab.click();
    }
    await dlg.getByRole('button', { name: 'OK', exact: true }).click();
    await p.waitForTimeout(500);
  };

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await start(p);

  // ═════════════ skica: AV podle Nastavení (B52), značky vazeb (B51), Délka −5 (QA2-07) ═════════════
  await step('sketch', async () => {
    await run('nový díl "Nacrt V"');
    await p.waitForTimeout(800);
    await settings('Skica', { 'Automatické vazby při kreslení': true, 'Zobrazovat značky vazeb': true });
    await p.getByRole('button', { name: 'Tvorba', exact: true }).click();
    await p.getByRole('button', { name: /^Skica/ }).first().click();
    await p.getByRole('button', { name: /Rovina XY/ }).click();
    await p.waitForTimeout(1000);
    const av = p.locator('button[title^="Automatické vazby při kreslení"]').first();
    const avOn = async () => /dcfce7/.test((await av.getAttribute('class')) || '');
    ok(await avOn(), 'B52: Nastavení AV zapnuto → AV na pásu skici zelené');
    // vodorovná úsečka myší → automatická vazba H
    // plátno skici = největší svg na stránce
    const svgBox = await p.evaluate(() => { let best = null; for (const e of document.querySelectorAll('svg')) { const r = e.getBoundingClientRect(); if (!best || r.width * r.height > best.width * best.height) best = { x: r.x, y: r.y, width: r.width, height: r.height }; } return best; });
    const cx = svgBox.x + svgBox.width / 2; const cy = svgBox.y + svgBox.height / 2;
    await p.getByRole('button', { name: 'Úsečka', exact: true }).first().click();
    await p.mouse.move(cx - 150, cy + 60);
    await p.mouse.click(cx - 150, cy + 60); await p.waitForTimeout(150);
    await p.mouse.click(cx + 100, cy + 61); await p.waitForTimeout(150);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await p.waitForTimeout(500);
    await p.screenshot({ path: S + 'sketch-line.png' });
    const marks = () => p.locator('g:has(> title) > rect[rx="3"][width="15"]').count();
    const m1 = await marks();
    ok(m1 >= 1, `B51: se zapnutými značkami je u úsečky značka vazby (${m1})`);
    await settings('Skica', { 'Zobrazovat značky vazeb': false });
    const m2 = await marks();
    ok(m2 === 0, `B51 / SETS-004: Nastavení „Zobrazovat značky vazeb“ vyp → značky skryté (${m2})`);
    await p.screenshot({ path: S + 'b51-bez-znacek.png' });
    await settings('Skica', { 'Zobrazovat značky vazeb': true, 'Automatické vazby při kreslení': false });
    ok(!(await avOn()), 'B52 / SETS-003: Nastavení AV vyp → AV na pásu šedé');
    await av.click(); await p.waitForTimeout(300);
    const st = await p.evaluate(() => window.mncad.settings().autoConstraints);
    ok(st === true && (await avOn()), `B52: klik na AV zapíše volbu do Nastavení (autoConstraints=${st})`);
    // QA2-07: Délka úsečky −5 → chyba u pole, úsečka beze změny
    const len = p.getByLabel(/^Délka/).first();
    // úsečka se přichytí k mřížce – hledat ji několika kliky kolem místa kreslení
    for (const dy of [60, 64, 56, 68, 52, 72, 48]) {
      if (await len.isVisible().catch(() => false)) break;
      await p.mouse.move(cx - 25, cy + dy - 2); await p.mouse.move(cx - 20, cy + dy);
      await p.mouse.click(cx - 20, cy + dy); await p.waitForTimeout(900);
    }
    await p.screenshot({ path: S + 'sketch-sel.png' });
    await len.waitFor({ timeout: 8000 });
    const before = await len.inputValue();
    await len.fill('-5'); await len.press('Tab'); await p.waitForTimeout(600);
    const body = await p.locator('body').innerText();
    ok(/Hodnota -5 je mimo rozsah – musí být alespoň 0[,.]001/.test(body), 'QA2-07: Délka −5 → „Hodnota -5 je mimo rozsah – musí být alespoň 0,001“');
    await p.screenshot({ path: S + 'qa2-07.png' });
    await len.fill(before); await len.press('Tab'); await p.waitForTimeout(400);
    const after = await len.inputValue();
    ok(Math.abs(parseFloat(after.replace(',', '.')) - parseFloat(before.replace(',', '.'))) < 1e-6, `QA2-07: délka nezměněna (${before} → ${after})`);
    await p.getByRole('button', { name: /Dokončit skicu/ }).click().catch(() => {});
    await p.waitForTimeout(800);
    await p.keyboard.press('Escape');
  });

  // ═════════════ Nastavení → Zobrazení: osový kříž (SETV-018), štítky (SETV-019) ═════════════
  await step('view', async () => {
    await run('nový díl "Kvadr V"\nkvádr 40 30 20');
    await p.waitForTimeout(2500);
    await settings('Zobrazení', { 'Osový kříž vlevo dole': false, 'Informační štítky (rozměry, hmotnost)': false });
    const triadHidden = await p.locator('[data-triad]').first().evaluate((e) => e.classList.contains('hidden') || getComputedStyle(e).display === 'none').catch(() => null);
    ok(triadHidden === true, `SETV-018: osový kříž skrytý (${triadHidden})`);
    ok((await p.locator('[data-info-chips]').count()) === 0, 'SETV-019: informační štítky skryté');
    await settings('Zobrazení', { 'Osový kříž vlevo dole': true, 'Informační štítky (rozměry, hmotnost)': true });
    const triadVis = await p.locator('[data-triad]').first().isVisible().catch(() => false);
    ok(triadVis && (await p.locator('[data-info-chips]').count()) === 1, 'SETV-018/019: po zapnutí kříž i štítky zpět');
  });

  // ═════════════ chlazení z dílu → nová sestava (B44 / NFC-03) ═════════════
  await step('cooling', async () => {
    await run('nový díl "Blok V"\nkvádr 120 80 40');
    await p.waitForTimeout(2500);
    await blur();
    await p.getByRole('button', { name: 'Nástroje', exact: true }).first().click();
    await p.getByRole('button', { name: /Formařské nástroje/ }).first().click();
    await p.waitForTimeout(600);
    await p.getByRole('button', { name: 'Chlazení', exact: true }).first().click();
    await p.getByRole('button', { name: 'Vložit do sestavy', exact: true }).first().click();
    await p.waitForTimeout(2500);
    const d = await getDoc();
    ok(d.kind === 'assembly' && (d.components || []).length === 2, `B44: nová sestava se 2 komponentami (${d.kind}, ${(d.components || []).length})`);
    ok((d.components || []).some((c) => c.source && c.source.kind === 'part' && c.source.doc.name === 'Blok V' && c.fixed), 'B44: díl „Blok V“ ukotvený v sestavě');
    const tabs = await p.locator('button[aria-label^="Zavřít "]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
    ok(tabs.some((t) => t === 'Zavřít Blok V'), `B44: záložka dílu „Blok V“ zůstala (${tabs.join(' | ')})`);
    await p.locator('button', { hasText: /^Blok V$/ }).first().click().catch(() => {});
    await p.waitForTimeout(1500);
    const d2 = await getDoc();
    ok(d2.kind !== 'assembly' && d2.name === 'Blok V' && d2.features.length >= 1, `B44: díl „Blok V“ s historií beze změny (${d2.kind}, ${d2.features && d2.features.length})`);
  });

  // ═════════════ výkres: okamžitý export po změně (B37, B128, B130) ═════════════
  await step('drawing', async () => {
    await run('nový díl "Deska V"\nkvádr 100 60 20\ndíra 10 skrz v 50 30 20\nvýkres');
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForTimeout(4000);
    const btn = (t) => p.locator('[data-drawing-workspace] button').filter({ hasText: new RegExp('^' + t + '$') }).first();
    let n = dl.length;
    // B37: Revize → Tab → ihned PDF
    const rev = p.locator('[data-title-field="revision"]');
    await rev.fill('TEST'); await rev.press('Tab'); await p.waitForTimeout(1500);
    await rev.fill('TESTB7'); await rev.press('Tab'); await btn('PDF').click();
    const f1 = await nextDownload(++n);
    const t1 = f1 ? pdfText(f1.data) : '';
    ok(!!f1 && /TESTB7/.test(t1), `B37: PDF hned po Tab v poli Revize nese novou revizi TESTB7 (${f1 && f1.name})`);
    // B128: číslo výkresu → Tab → ihned SVG
    const num = p.locator('[data-title-field="number"]');
    await num.fill('QA-V-R01'); await num.press('Tab'); await btn('SVG').click();
    const f2 = await nextDownload(++n);
    ok(!!f2 && f2.data.toString('utf8').includes('QA-V-R01'), `B128: SVG hned po zadání čísla obsahuje QA-V-R01 (${f2 && f2.name})`);
    // B130: Skryté hrany → ihned SVG
    const dashes = (s) => (s.match(/stroke-dasharray/g) || []).length;
    const hid = p.locator('[data-drawing-workspace] label').filter({ hasText: 'Skryté hrany (čárkovaně)' }).locator('input[type=checkbox]').first();
    if (await hid.isChecked()) { await hid.uncheck(); await p.waitForTimeout(2000); }
    await btn('SVG').click();
    const f3 = await nextDownload(++n);
    await hid.check(); await btn('SVG').click();
    const f4 = await nextDownload(++n);
    const d3 = f3 ? dashes(f3.data.toString('utf8')) : -1; const d4 = f4 ? dashes(f4.data.toString('utf8')) : -1;
    ok(d4 > d3 && d3 >= 0, `B130: SVG hned po zapnutí Skrytých hran má čárkované čáry (${d3} → ${d4})`);
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).click().catch(() => {});
    await p.waitForTimeout(800);
  });

  // ═════════════ evidence výstupů s potvrzeným jménem (B133) – běžný uživatel (bez automatizace → dialog) ═════════════
  await step('b133', async () => {
    const ctxU = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
    await ctxU.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      try { delete window.showSaveFilePicker; } catch { /* */ }
      window.showSaveFilePicker = undefined;
    });
    const u = await ctxU.newPage();
    u.on('pageerror', (e) => errs.push('u: ' + e.message));
    const udl = []; u.on('download', (d) => udl.push(d));
    await u.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
    await start(u);
    await u.evaluate((x) => window.mncad.run(x), 'nový díl "Evidence V"\nkvádr 50 40 10\nvýkres');
    await u.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await u.waitForTimeout(3500);
    await u.locator('[data-drawing-workspace] button').filter({ hasText: /^SVG$/ }).first().click();
    const ask = u.locator('[data-ask-input]');
    await ask.waitFor({ timeout: 15000 });
    await ask.fill('VYDANI_V133.svg'); await u.locator('[data-ask-ok]').click();
    const t0 = Date.now(); while (!udl.length && Date.now() - t0 < 30000) await u.waitForTimeout(150);
    await u.waitForTimeout(800);
    ok(udl.length === 1 && udl[0].suggestedFilename() === 'VYDANI_V133.svg', `B133: stažený soubor má potvrzené jméno (${udl[0] && udl[0].suggestedFilename()})`);
    const outs = await u.evaluate(() => (window.mncad.getDocument().outputs || []).map((o) => o.file));
    ok(outs.includes('VYDANI_V133.svg') && !outs.some((f) => /_vykres\.svg$/.test(f)), `B133: evidence výstupů zapsala potvrzené jméno (${outs.join(', ')})`);
    // zrušený dialog = bez záznamu
    await u.locator('[data-drawing-workspace] button').filter({ hasText: /^SVG$/ }).first().click();
    await ask.waitFor({ timeout: 15000 });
    await u.locator('[data-ask-cancel]').click(); await u.waitForTimeout(800);
    const outs2 = await u.evaluate(() => (window.mncad.getDocument().outputs || []).length);
    ok(outs2 === outs.length, `B133: zrušený dialog nic nezapsal (${outs.length} → ${outs2})`);
    await ctxU.close();
  });

  // ═════════════════════════════ 2D CAD ═════════════════════════════
  const draft = (t) => p.evaluate((x) => window.mncad.draft(x), t);
  const ents = async () => (await getDoc()).draft.entities;
  const input = p.locator('[data-draft-input]');
  const cmd = async (t) => { await input.click(); await input.fill(t); await input.press('Enter'); await p.waitForTimeout(250); };
  const paste = (text) => input.evaluate((el, t) => { el.focus(); const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  const histText = () => p.locator('[data-draft-workspace]').innerText();
  let drafted = false;
  const open2d = async () => {
    if (drafted) return;
    drafted = true;
    await p.keyboard.press('Escape');
    await run('2d nový "Plan V"');
    await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
    await p.waitForTimeout(800);
    await draft('obdélník 0,0 100,50; kružnice 50,25 10; šrafa vzor ANSI31 5,5; zoom okno -30,-60 160,90');
  };

  await step('b91', async () => {
    await open2d();
    await p.locator('[data-snap-menu]').click();
    const list = p.locator('[data-snap-menu-list]');
    await list.waitFor({ timeout: 5000 });
    const b30 = list.locator('button').filter({ hasText: /^30°$/ }).first();
    const box = await b30.boundingBox();
    const top = box && await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('[data-snap-menu-list]') ? 'menu' : e.tagName + '.' + e.className) : null; }, [box.x + box.width / 2, box.y + box.height / 2]);
    ok(top === 'menu', `B91: tlačítko 30° je nahoře (není zakryté) – ${top}`);
    const boxes = await list.locator('input[type=checkbox]').count();
    ok(boxes >= 10 && (await list.isVisible()), `B91: nabídka uchopení je vidět (${boxes} zaškrtávátek)`);
    await p.screenshot({ path: S + 'b91-nabidka.png' });
    await b30.click(); await p.waitForTimeout(300);
    const st = await p.locator('[data-draft-workspace]').innerText();
    ok(/POLÁRNÍ 30°/.test(st), 'B91 / 2DUI-005 / 2DP-022: klik na 30° nastaví POLÁRNÍ 30°');
    await p.mouse.click(5, 5); await p.waitForTimeout(200); // klik mimo nabídku ji zavře
    ok(!(await list.isVisible().catch(() => false)), 'B91: klik mimo nabídku ji zavře');
  });

  await step('b132', async () => {
    await open2d();
    await cmd('upravit-šrafu');
    await p.locator('[data-kw="load"]').click(); await p.waitForTimeout(200);
    await paste('*QAV24,Vodorovne 4 mm\r\n0,0,0,0,4\r\n');
    await p.waitForTimeout(500);
    const t = await histText();
    ok(/načtené vzory: QAV24/.test(t) && !/neobsahuje žádný vzor/.test(t), 'B132 / 2DHE-001: vložený dvouřádkový PAT se načetl (✓ načtené vzory: QAV24)');
    const r = await draft('šrafa vzor QAV24 5,5');
    ok(r.ok, 'B132: vzor QAV24 je použitelný pro šrafu');
  });

  await step('u68', async () => {
    await open2d();
    await cmd('upravit-šrafu');
    await p.locator('[data-kw="load"]').click(); await p.waitForTimeout(200);
    const f = p.locator('[data-prompt-file] input[type=file]');
    ok((await p.locator('[data-prompt-file]').isVisible()), 'U68: výzva Načíst nabízí „Ze souboru…“');
    await f.setInputFiles({ name: 'vzor.pat', mimeType: 'text/plain', buffer: Buffer.from('*QAV24F,Svisle 3 mm\r\n90,0,0,0,3\r\n') });
    await p.waitForTimeout(700);
    ok(/načtené vzory: QAV24F/.test(await histText()), 'U68: vzor ze souboru .pat načten (QAV24F)');
  });

  await step('e10', async () => {
    await open2d();
    const n0 = (await ents()).length;
    await cmd('text'); await cmd('0,-20'); await cmd('5'); await cmd('0');
    await paste('RADEK1\nRADEK2');
    await p.waitForTimeout(400);
    await input.press('Enter'); await p.waitForTimeout(400);
    await p.keyboard.press('Escape');
    const ts = (await ents()).filter((e) => e.type === 'text').map((e) => e.s);
    ok(ts.includes('RADEK1') && ts.includes('RADEK2'), `E10: vložený dvouřádkový text → dva texty (${JSON.stringify(ts)}, ${n0} → ${(await ents()).length})`);
  });

  await step('e7', async () => {
    await open2d();
    await draft('čára 200,200 210,200; čára 300,300 310,300');
    const all = await ents();
    const a = all.find((e) => e.type === 'line' && e.a && e.a[0] === 200);
    const keep = all.find((e) => e.type === 'line' && e.a && e.a[0] === 300);
    await cmd('smazat'); await cmd('o'); await cmd('195,195'); await cmd('215,205');
    await input.press('Enter'); await p.waitForTimeout(500);
    const ids = (await ents()).map((e) => e.id);
    ok(a && keep && !ids.includes(a.id) && ids.includes(keep.id), `E7: smazat → o → dva rohy souřadnicemi vybralo úsečku v okně (${a && a.id} smazána, ${keep && keep.id} zůstala)`);
  });

  await step('u97', async () => {
    await open2d();
    await p.locator('[data-draft-tab="layout"]').click();
    await p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Nové rozvržení' }).first().click();
    await p.locator('[data-cad-menu] button').filter({ hasText: 'A3 s rámečkem a razítkem' }).first().click();
    await p.waitForTimeout(800);
    const lay = ((await getDoc()).draft.layouts || [])[0];
    const vp = lay && lay.entities.find((e) => e.type === 'viewport');
    const close = p.locator('[data-draft-panel-close]');
    if (await close.isVisible().catch(() => false)) await close.click();
    await p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Hladiny výřezu' }).first().click();
    await p.waitForTimeout(600);
    const fr = p.locator(`[data-vp-freeze="${vp && vp.id}:0"]`);
    ok(!!vp && (await fr.isVisible().catch(() => false)), `U97 / 2DR-006: Rozvržení → Hladiny výřezu otevře seznam hladin výřezu ${vp && vp.id}`);
    await p.screenshot({ path: S + 'u97.png' });
    // podruhé při otevřeném panelu a zavřeném seznamu
    await p.locator(`[data-vp-row="${vp.id}"] button`).filter({ hasText: 'Hladiny' }).click();
    await p.waitForTimeout(200);
    const closedNow = !(await fr.isVisible().catch(() => false));
    await p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Hladiny výřezu' }).first().click();
    await p.waitForTimeout(500);
    ok(closedNow && (await fr.isVisible().catch(() => false)), 'U97: při otevřeném panelu Stránka se zavřeným seznamem tlačítko seznam znovu otevře');
  });

  await step('u102', async () => {
    await open2d();
    for (const w of [1280, 1920]) {
      await p.setViewportSize({ width: w, height: 900 });
      await p.waitForTimeout(500);
      if (!(await p.locator('[data-draft-panel]').isVisible().catch(() => false))) await p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Hladiny výřezu' }).first().click();
      await p.waitForTimeout(400);
      const close = p.locator('[data-draft-panel-close]');
      const box = await close.boundingBox();
      const hit = box && await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('[data-draft-panel-close]'); }, [box.x + box.width / 2, box.y + box.height / 2]);
      ok(!!box && box.x >= 0 && box.x + box.width <= w && hit, `U102 / 2DP-012 (${w} px): křížek Zavřít je vidět a trefitelný (${box && Math.round(box.x)})`);
      await close.click(); await p.waitForTimeout(300);
      ok(!(await p.locator('[data-draft-panel]').isVisible().catch(() => false)), `U102 (${w} px): klik na Zavřít panel zavře`);
    }
    await p.setViewportSize({ width: 1500, height: 950 });
  });

  await step('u109', async () => {
    await open2d();
    const sh = await p.evaluate(() => window.mncad.share({ days: 1 }));
    ok(!!sh && !!sh.url, `U109: odkaz na sdílení 2D výkresu (${sh && sh.mode}, ${sh && sh.chars} znaků)`);
    const ctxR = await b.newContext({ viewport: { width: 1500, height: 950 } });
    const r = await ctxR.newPage();
    r.on('pageerror', (e) => errs.push('r: ' + e.message));
    await r.goto(sh.url, { waitUntil: 'networkidle', timeout: 240000 });
    await r.waitForSelector('[data-draft-workspace]', { timeout: 120000 });
    await r.waitForTimeout(1500);
    const ban = r.locator('[role=status]').filter({ hasText: 'Sdílený dokument' }).first();
    const box = await ban.boundingBox().catch(() => null);
    const top = box && await r.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('[role=status]'); }, [box.x + box.width / 2, box.y + box.height / 2]);
    ok(!!box && top, 'U109 / 2DSH-013: pruh „Sdílený dokument“ je nad 2D editorem vidět');
    await r.screenshot({ path: S + 'u109.png' });
    ok(await ban.getByRole('button', { name: /Uložit kopii/ }).isVisible(), 'U109: tlačítko Uložit kopii je vidět');
    await ctxR.close();
  });

  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
