// Vlna 24, kolo 3, stopa o (výstupní brána R18–R21) – cesta window.mncad (agent) i GUI (člověk):
//  R19 / R18c  deska se 12 kótami: `výkres ověřit výstup pdf|dxf` i window.mncad.exportDrawing → zpětné čtení najde kóty 12/12,
//              šipky a Ø; stav HOTOVO. Uměle poškozený DXF (chybí text jedné kóty) připojený přes window.mncad.attach →
//              `výkres ověřit výstup "soubor"` = ✗ s výpisem (kóty: v souboru 11, na listu 12).
//  R18b / R21  kóta rozteče děr uzavře řetězec → ⚠ drawing.dim-chain-closed, stav PRACOVNÍ se seznamem bodů (i v exportDrawing).
//  GUI         panel „Kontrola kót – co chybí“: blok Řetězce a závorky kót s tlačítkem „Udělat pomocnou“ → řetězec vyřešen;
//              export PDF z výkresového prostředí ukáže ověření zpětným čtením a stav HOTOVO.
//  R20         dialog Sdílet: zkopírovaný odkaz → změna modelu → znovu Sdílet = „Odkaz ukazuje starší stav – vytvořit nový?“
//              a „Vytvořit nový odkaz“; text: `sdílet` + změna v témž běhu = ⚠ share.stale.
// Spuštění: E2E_BASE=http://localhost:3745 node e2e/cad-w24r3-o.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

/** DXF bez textové entity s daným obsahem (páry kód / hodnota; entita začíná kódem 0) */
function dropDxfText(dxf, value) {
  const L = dxf.split('\n');
  const out = [];
  let dropped = false;
  for (let i = 0; i < L.length; ) {
    if (L[i].trim() === '0' && L[i + 1] === 'TEXT' && !dropped) {
      let j = i + 2;
      let hit = false;
      while (j < L.length && L[j].trim() !== '0') { if (L[j].trim() === '1' && L[j + 1] === value) hit = true; j += 2; }
      if (hit) dropped = true; else out.push(...L.slice(i, j));
      i = j;
      continue;
    }
    out.push(L[i]);
    if (i + 1 < L.length) out.push(L[i + 1]);
    i += 2;
  }
  return { text: out.join('\n'), dropped };
}

const PLATE = [
  'nový díl "Deska E"', 'kvádr 100 60 20', 'díra 8 skrz v 20 15 20', 'díra 8 skrz v 80 45 20',
  'výkres A3 na šířku pohledy přední,horní', 'výkres nepředepsané ISO 2768-mK', 'výkres smazat vše',
  'výkres kóta vodorovně pohled horní 0 0 100 0', 'výkres kóta svisle pohled horní 0 0 0 60', 'výkres kóta svisle pohled přední 0 0 0 20',
  'výkres kóta vodorovně pohled horní 0 15 20 15', 'výkres kóta svisle pohled horní 20 0 20 15',
  'výkres kóta vodorovně pohled horní 0 45 80 45', 'výkres kóta svisle pohled horní 80 0 80 45',
  'výkres kóta průměr pohled horní střed 20 15 r 4', 'výkres kóta průměr pohled horní střed 80 45 r 4',
  'výkres kóta vodorovně pohled přední 0 0 100 0', 'výkres kóta vodorovně pohled přední 0 20 20 20', 'výkres kóta vodorovně pohled přední 0 20 80 20',
  // Stejné délky v nárysu jsou pomocné, aby neduplikovaly určující kóty v půdorysu (R18d).
  'výkres upravit a10 pomocná=ano', 'výkres upravit a11 pomocná=ano', 'výkres upravit a12 pomocná=ano',
  'výkres ověřit výstup pdf', 'výkres ověřit výstup dxf',
].join('\n');

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.addInitScript(() => { window.showSaveFilePicker = undefined; });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 60000 }).catch(() => {});
  const exp = (f) => p.evaluate(async (f) => { try { const r = await window.mncad.exportDrawing(f); return { ok: true, ...r }; } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; } }, f);

  // ── R19 / R18c: 12 kót, zpětné čtení PDF a DXF ──
  let log = String(await run(PLATE));
  await idle();
  ok(/PDF ověřeno zpětným čtením: kóty 12\/12 · šipky 22\/22 · Ø 2\/2/.test(log), 'R19: `výkres ověřit výstup pdf` – kóty 12/12, šipky 22/22 (10 délkových po 2, 2× Ø po 1), Ø 2/2');
  ok(/DXF ověřeno zpětným čtením: kóty 12\/12 · šipky 22\/22/.test(log), 'R19: `výkres ověřit výstup dxf` – kóty 12/12, šipky 22/22');
  ok(/HOTOVO pro výrobu/.test(log) && !/PRACOVNÍ/.test(log) && !/^\s*✗/m.test(log), `R21: list bez nálezů = HOTOVO pro výrobu, bez ✗ (${log.split('\n').filter((l) => /^\s*✗|PRACOVNÍ/.test(l)).join(' | ').slice(0, 300)})`);
  const pdf = await exp('pdf');
  ok(pdf.ok && pdf.check && pdf.check.state === 'ok' && /^PDF ověřeno zpětným čtením: kóty 12\/12 · šipky 22\/22/.test(pdf.check.line) && pdf.state && pdf.state.state === 'hotovo', `window.mncad.exportDrawing("pdf"): check ${pdf.check && pdf.check.line} · stav ${pdf.state && pdf.state.state}`);
  const dxf = await exp('dxf');
  ok(dxf.ok && dxf.check && dxf.check.state === 'ok' && /kóty 12\/12/.test(dxf.check.line) && dxf.state.state === 'hotovo', `window.mncad.exportDrawing("dxf"): ${dxf.check && dxf.check.line}`);

  // ── R19: uměle poškozený export → ✗ ──
  const cut = dropDxfText(Buffer.from(dxf.base64 || '', 'base64').toString('utf8'), '100');
  ok(cut.dropped, 'poškozený DXF: odebrán text kóty „100“');
  await p.evaluate((t) => window.mncad.attach({ name: 'poskozeny.dxf', text: t }), cut.text);
  log = String(await run('výkres ověřit výstup "poskozeny.dxf"'));
  ok(/^\s*✗/m.test(log) && /neodpovídá listu/.test(log) && /kóty: v souboru 11, na listu 12/.test(log), `R19: poškozený DXF → ✗ s výpisem (${(/neodpovídá listu[^\n]*/.exec(log) || [''])[0].slice(0, 160)})`);
  await p.evaluate((t) => window.mncad.attach({ name: 'dobry.dxf', text: t }), Buffer.from(dxf.base64, 'base64').toString('utf8'));
  log = String(await run('výkres ověřit výstup "dobry.dxf"'));
  ok(/DXF ověřeno zpětným čtením: kóty 12\/12/.test(log) && !/^\s*✗/m.test(log), `R19: nepoškozený soubor z exportu = ✓ ověřeno (${log.split('\n').filter((l) => /dobry|^\s*[✗⚠]/.test(l)).join(' | ').slice(0, 400)})`);

  // ── R18b / R21: uzavřený řetězec → ⚠ a stav PRACOVNÍ se seznamem ──
  log = String(await run('výkres kóta vodorovně pohled horní 20 15 80 15\nvýkres ověřit výstup pdf'));
  await idle();
  ok(/⚠[^\n]*uzavřený řetězec kót bez pomocné kóty v závorce \(R18b\)[^\n]*výkres upravit a13 pomocná=ano/.test(log), 'R18b: text navrhne rozteč a13 jako pomocnou a zachová kóty polohy od základny');
  ok(/PRACOVNÍ – otevřené body \(1\): 1\) uzavřený řetězec/.test(log), 'R21: stav PRACOVNÍ se seznamem otevřených bodů');
  const pw = await exp('pdf');
  ok(pw.ok && pw.state.state === 'pracovní' && pw.state.open.length === 1 && /uzavřený řetězec/.test(pw.state.open[0]) && pw.check.state === 'ok', `exportDrawing: stav pracovní, ${pw.state && pw.state.open.length} bod, soubor ověřen i s razítkem (${pw.check && pw.check.line})`);
  ok(/kóty 13\/13 · šipky 24\/24/.test(pw.check.line), 'R19: 13 kót a 24 šipek po přidání kóty rozteče');

  // ── GUI: Kontrola kót → Řetězce a závorky kót → Udělat pomocnou ──
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  await p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first().click().catch(() => {});
  const rules = p.locator('[data-dim-rules]').first();
  await rules.waitFor({ timeout: 30000 }).catch(() => {});
  ok((await rules.getAttribute('data-dim-rules').catch(() => '')) === '1' && (await p.locator('[data-dim-rule="drawing.dim-chain-closed"]').count()) === 1, 'GUI: blok Řetězce a závorky kót – 1 nález (uzavřený řetězec)');
  const fix = p.locator('[data-dim-rule-fix]').first();
  ok(/Udělat pomocnou: a13 do závorky/.test(await fix.innerText().catch(() => '')), `GUI: správná kóta rozteče v tlačítku „${await fix.innerText().catch(() => '')}“`);
  await p.screenshot({ path: S + 'o-dim-rules.png' });
  await fix.click().catch(() => {});
  await p.waitForFunction(() => document.querySelector('[data-dim-rules]')?.getAttribute('data-dim-rules') === '0', null, { timeout: 15000 }).catch(() => {});
  ok((await rules.getAttribute('data-dim-rules').catch(() => '')) === '0', 'GUI: po klepnutí řetězec vyřešen (kóta v závorce)');
  await p.waitForTimeout(1500);
  // export PDF z výkresového prostředí: hláška u uložení s ověřením a stavem
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), p.getByRole('button', { name: 'PDF', exact: true }).first().click()]);
  ok(!!dl, `GUI: PDF stažen (${dl ? dl.suggestedFilename() : 'nic'})`);
  await p.waitForFunction(() => /ověřeno zpětným čtením/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  const body = await p.locator('body').innerText();
  ok(/✓ PDF ověřeno zpětným čtením: kóty 13\/13/.test(body) && /HOTOVO pro výrobu/.test(body), `GUI: hláška exportu – ověřeno zpětným čtením a HOTOVO (${(/PDF ověřeno[^\n]*/.exec(body) || [''])[0].slice(0, 140)})`);
  await p.screenshot({ path: S + 'o-gui-export.png' });
  log = String(await run('výkres ověřit výstup pdf'));
  ok(/HOTOVO pro výrobu/.test(log) && !/uzavřený řetězec/.test(log), 'po opravě v GUI: `výkres ověřit výstup` = HOTOVO');

  // ── R20: dialog Sdílet – starší stav odkazu ──
  const dlg = p.locator('div.fixed.z-\\[70\\]');
  const linkOf = async (prev) => {
    await p.waitForFunction((prev) => { const t = document.querySelector('[aria-label="Sdílený odkaz"]'); return !!t && t.value.startsWith('http') && t.value !== prev; }, prev ?? null, { timeout: 120000 }).catch(() => {});
    return p.locator('[aria-label="Sdílený odkaz"]').inputValue().catch(() => '');
  };
  await p.locator('[data-share-cta]').first().click();
  const url1 = await linkOf();
  ok(url1.startsWith('http'), `Sdílet: odkaz vytvořen (${url1.length} znaků)`);
  ok((await p.locator('[data-share-stale]').count()) === 0, 'Sdílet: nový odkaz bez upozornění');
  await dlg.getByRole('button', { name: 'Kopírovat odkaz' }).click();
  await p.waitForTimeout(500);
  await dlg.getByRole('button', { name: 'Zavřít', exact: true }).last().click();
  await p.waitForTimeout(400);
  await run('díra 5 skrz v 50 52 20');
  await p.waitForTimeout(1500); await idle();
  await p.locator('[data-share-cta]').first().click();
  const stale = p.locator('[data-share-stale]');
  await stale.waitFor({ timeout: 15000 }).catch(() => {});
  const st = await stale.innerText().catch(() => '');
  ok(/Odkaz ukazuje starší stav – vytvořit nový\?/.test(st) && /model r·\w+ → r·\w+/.test(st), `R20: dialog Sdílet – „Odkaz ukazuje starší stav – vytvořit nový?“ (${st.replace(/\s+/g, ' ').slice(0, 160)})`);
  ok(/Odkaz se vytvoří po potvrzení výše/.test(await p.locator('[aria-label="Sdílený odkaz"]').inputValue().catch(() => '')), 'R20: nový odkaz čeká na potvrzení (pole odkazu)');
  await p.screenshot({ path: S + 'o-share-stale.png' });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  const bb = await p.getByRole('button', { name: 'Vytvořit nový odkaz' }).boundingBox().catch(() => null);
  ok(!!bb && bb.height >= 36 && bb.x >= 0 && bb.x + bb.width <= 390 && bb.y + bb.height <= 844, `mobil: tlačítko „Vytvořit nový odkaz“ v okně bez posunu a dost velké (${bb ? Math.round(bb.width) + '×' + Math.round(bb.height) + ' @' + Math.round(bb.y) : '–'})`);
  await p.screenshot({ path: S + 'o-share-stale-mobile.png' });
  await p.setViewportSize({ width: 1500, height: 950 });
  await p.getByRole('button', { name: 'Vytvořit nový odkaz' }).click();
  const url2 = await linkOf(url1);
  ok(url2.startsWith('http') && url2 !== url1 && (await p.locator('[data-share-stale]').count()) === 0, 'R20: „Vytvořit nový odkaz“ → nový odkaz, upozornění zmizí');
  await dlg.getByRole('button', { name: 'Zavřít', exact: true }).last().click().catch(() => {});

  // ── R20 textem: `sdílet` a pak změna v témž běhu → ⚠ share.stale ──
  log = String(await run('sdílet\ndíra 4 skrz v 50 8 20'));
  await idle();
  ok(/odkaz ukazuje starší stav – dokument „Deska E“ se od sdílení změnil \(model r·\w+ → r·\w+/.test(log), `R20: ⚠ share.stale na konci běhu (${(/odkaz ukazuje starší stav[^\n]*/.exec(log) || [''])[0].slice(0, 140)})`);

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
