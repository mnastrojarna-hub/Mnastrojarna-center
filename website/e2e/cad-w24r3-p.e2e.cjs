// Vlna 24, kolo 3, stopa p (R12 / R13 – překreslení 1 : 1: soupis předlohy, kontrolní výkres, protokol, brána exportu) – GUI
// a cesta window.mncad:
//  K2-2a/3/4/7  agent: neutrální DXF (deska 120×80, Ø20 H7, 4× Ø8) → předloha soupis → model s Ø18 (záměrná NESHODA) →
//               předloha kontrolní výkres → předloha protokol: ⚠ pracovní – neověřeno, ≠ P5 Ø20 NESHODA, CHYBÍ tolerance;
//               výrobní list agenta: window.mncad.exportDrawing odmítne (drawing.ref-unverified).
//  K2-5         panel „Kontrola podle předlohy“: stav PRACOVNÍ – NEOVĚŘENO, řádky se stavem, filtr neshod, klik na řádek
//               přepne na kontrolní výkres a vybere kótu, obrázek předlohy (výkres) s místy položek.
//  K2-2b, K2-6  člověk, fotografie: Připojit předlohu… (PNG), ruční položka z nabídky, klik do obrázku = místo, kontrolní
//               výkres, přiřazení kóty z nabídky, protokol → OVĚŘENO; Protokol PDF se stáhne.
// Spuštění: E2E_BASE=http://localhost:3744 node e2e/cad-w24r3-p.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

/** neutrální PNG (bílý obdélník s rámečkem) – „fotografie předlohy“ */
function png(w, h) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = x < 3 || y < 3 || x >= w - 3 || y >= h - 3 || (y > h / 2 - 2 && y < h / 2 + 2) ? 0 : 255;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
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
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const exportPdf = () => p.evaluate(async () => { try { const r = await window.mncad.exportDrawing('pdf'); return { ok: true, name: r.name, warnings: r.warnings || [] }; } catch (e) { return { ok: false, msg: String(e && e.message || e) }; } });
  const panel = () => p.locator('[data-ref-panel]').first();

  // ── agent: neutrální DXF → soupis → model (Ø18 místo Ø20) → kontrolní výkres → protokol ──
  const dxf = fs.readFileSync(path.join(__dirname, '..', 'src', 'cad', 'reference', '__fixtures__', 'deska-predloha.dxf')).toString('base64');
  let log = String(await run([
    'nový díl "Deska P"', 'kvádr 120 80 20', 'díra 18 skrz v 60 40', 'díra 8 skrz v 15 15', 'díra 8 skrz v 105 15', 'díra 8 skrz v 15 65', 'díra 8 skrz v 105 65',
    `předloha "deska.dxf" data:application/dxf;base64,${dxf}`,
    'předloha soupis', 'předloha kontrolní výkres', 'předloha protokol',
  ].join('\n')));
  await idle();
  ok(/✓ soupis předlohy „deska\.dxf“: 1\d položek/.test(log), `K2-2a: soupis z DXF (${(log.match(/soupis předlohy „deska\.dxf“: [^\n]*/) || [''])[0].slice(0, 120)})`);
  ok(/✓ kontrolní výkres „Kontrolní výkres“: \d+ z \d+ kót soupisu/.test(log), 'K2-3: kontrolní výkres s kótami na místech předlohy');
  ok(/⚠ protokol 1 : 1 předloha „deska\.dxf“ .*→ pracovní – neověřeno/.test(log), 'K2-4: protokol – pracovní, neověřeno');
  ok(/≠ P\d+ kóta Ø20 – NESHODA: výkres Ø18/.test(log), 'K2-4: záměrná NESHODA Ø20 × model Ø18');
  ok(/≠ P\d+ tolerance H7 – CHYBÍ/.test(log), 'K2-4: tolerance H7 na výkresu CHYBÍ');
  let d = await getDoc();
  const inv = d.refList;
  ok(inv && inv.protocol && inv.protocol.counts.mismatch >= 1 && inv.protocol.counts.missing >= 1, `K2-1: soupis a protokol uložené v dokumentu (${inv ? JSON.stringify(inv.protocol && inv.protocol.counts) : '—'})`);
  const ctlId = inv && inv.sheet;
  log = String(await run('výkres nový "Výrobní"\nvýkres doplnit kóty'));
  await idle();
  let ex = await exportPdf();
  ok(!ex.ok && /předlohy není ověřený protokolem 1 : 1/.test(ex.msg || ''), `K2-7: export výrobního listu agenta odmítnut (${(ex.msg || ex.name || '').slice(0, 140)})`);

  // ── člověk: panel Kontrola podle předlohy ──
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  await p.locator('[data-ref-open]').first().click();
  await panel().waitFor({ timeout: 20000 });
  ok((await panel().getAttribute('data-ref-state')) === 'work', 'K2-5: panel – stav PRACOVNÍ – NEOVĚŘENO');
  ok(/PRACOVNÍ – NEOVĚŘENO/.test(await p.locator('[data-ref-badge]').innerText()), 'K2-5: odznak pracovní – neověřeno');
  const rows = p.locator('[data-ref-row]');
  const nAll = await rows.count();
  ok(nAll >= 12, `K2-5: tabulka položek (${nAll})`);
  ok((await p.locator('[data-ref-row][data-ref-status="mismatch"]').count()) >= 1, 'K2-5: řádek NESHODA');
  ok(await p.locator('[data-ref-img="drawing"] canvas').isVisible().catch(() => false), 'K2-5: obrázek předlohy (výkres) vedle tabulky');
  await p.screenshot({ path: S + 'p-panel.png' });
  await p.locator('[data-ref-filter-opt="bad"]').click();
  const nBad = await rows.count();
  const sts = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-ref-status')));
  ok(nBad > 0 && nBad < nAll && sts.every((s) => s === 'mismatch' || s === 'missing'), `K2-5: filtr neshod (${nBad} z ${nAll})`);
  await p.locator('[data-ref-filter-opt="all"]').click();
  // klik na řádek s kótou → kontrolní výkres a kóta vybraná
  const withAnn = p.locator('[data-ref-row][data-ref-ann][data-ref-status="match"]').first();
  const annId = await withAnn.getAttribute('data-ref-ann');
  await withAnn.click();
  await p.waitForTimeout(2500); await idle();
  ok(await p.locator(`[data-ann-row="${annId}"][data-ann-selected="1"]`).count() === 1, `K2-5: klik na řádek zvýraznil kótu ${annId} na kontrolním výkresu`);
  d = await getDoc();
  ok(!!ctlId && d.drawings.some((s) => s.id === ctlId), 'K2-5: kontrolní výkres je v dokumentu');
  ok(await p.locator('[data-ref-sel]').isVisible(), 'K2-5: detail vybrané položky');
  await p.screenshot({ path: S + 'p-row-selected.png' });
  // protokol PDF z panelu (vodoznak – stažení)
  const dl = p.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await p.locator('[data-ref-act="pdf"]').click();
  const f = await dl;
  ok(!!f && /protokol_1-1\.pdf$/.test(f.suggestedFilename()), `K2-6: Protokol PDF se stáhne (${f ? f.suggestedFilename() : '—'})`);
  await idle();
  await p.locator('[data-ref-panel] button[aria-label="Zavřít"]').click();

  // ── člověk: fotografie předlohy, ruční soupis, kontrolní výkres, přiřazení kóty, protokol → OVĚŘENO ──
  await run('nový díl "Deska F"\nkvádr 120 80 20');
  await idle();
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  await p.locator('[data-ref-open]').first().click();
  await panel().waitFor({ timeout: 20000 });
  ok((await panel().getAttribute('data-ref-state')) === 'none', 'K2-2b: díl bez předlohy – panel bez stavu');
  await p.locator('[data-ref-file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png(240, 160) });
  await p.locator('[data-ref-img="photo"] img').waitFor({ timeout: 20000 });
  ok(true, 'K2-2b: fotografie předlohy v panelu');
  await p.locator('[data-ref-kind]').selectOption('dim');
  await p.locator('[data-ref-val]').fill('120');
  await p.locator('[data-ref-add-btn]').click();
  await p.locator('[data-ref-row="P1"]').waitFor({ timeout: 20000 });
  ok(true, 'K2-2b: ruční položka P1 kóta 120 z nabídky');
  await p.locator('[data-ref-row="P1"]').click();
  const img = p.locator('[data-ref-img="photo"] img');
  const bb = await img.boundingBox();
  await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.25);
  await p.locator('[data-ref-marker="P1"]').waitFor({ timeout: 20000 }).catch(() => {});
  d = await getDoc();
  const it1 = d.refList && d.refList.items.find((x) => x.id === 'P1');
  ok(!!it1 && it1.atRel && Math.abs(it1.at[0] - 0.5) < 0.05 && Math.abs(it1.at[1] - 0.25) < 0.05, `K2-2b: klik do obrázku = místo položky (${it1 ? JSON.stringify(it1.at) : '—'})`);
  ok(d.refList && d.refList.image && d.refList.image.w === 240, 'K2-2b: obrázek uložený u soupisu (240 px)');
  await p.locator('[data-ref-act="control"]').click();
  await p.waitForTimeout(2500); await idle();
  d = await getDoc();
  ok(!!(d.refList && d.refList.sheet), 'K2-3: kontrolní výkres z panelu');
  // kóta na kontrolní výkres (text) a přiřazení položce v panelu (nabídka)
  await run('výkres kóta vodorovně pohled horní 0 0 120 0');
  await p.waitForTimeout(2000); await idle();
  await p.locator('[data-ref-row="P1"]').click();
  await p.locator('[data-ref-bind]').selectOption('a1');
  await p.waitForTimeout(1500); await idle();
  d = await getDoc();
  ok(!!d.refList.items[0].bind, 'K2-2b: kóta a1 přiřazená položce P1 z nabídky');
  await p.locator('[data-ref-act="protocol"]').click();
  await p.waitForTimeout(2500); await idle();
  await p.waitForFunction(() => document.querySelector('[data-ref-panel]')?.getAttribute('data-ref-state') === 'ok', null, { timeout: 20000 }).catch(() => {});
  ok((await panel().getAttribute('data-ref-state')) === 'ok', `K2-4: protokol z panelu – OVĚŘENO (${await p.locator('[data-ref-out]').innerText().catch(() => '')})`);
  ok((await p.locator('[data-ref-row="P1"]').getAttribute('data-ref-status')) === 'match', 'K2-4: P1 SHODA (hodnota z modelu)');
  await p.screenshot({ path: S + 'p-photo-ok.png' });
  // čitelnost jedním klikem
  await p.locator('[data-ref-kind]').selectOption('text');
  await p.locator('[data-ref-val]').fill('Odjehlit');
  await p.locator('[data-ref-add-btn]').click();
  await p.locator('[data-ref-row="P2"]').waitFor({ timeout: 20000 });
  ok((await panel().getAttribute('data-ref-state')) === 'work', 'K2-7: nová položka soupisu zneplatní protokol (pracovní)');
  await p.locator('[data-ref-row="P2"]').click();
  await p.locator('[data-ref-read="illegible"]').click();
  await p.waitForTimeout(1500); await idle();
  await p.locator('[data-ref-act="protocol"]').click();
  await p.waitForFunction(() => document.querySelector('[data-ref-panel]')?.getAttribute('data-ref-state') === 'ok', null, { timeout: 20000 }).catch(() => {});
  ok((await p.locator('[data-ref-row="P2"]').getAttribute('data-ref-status')) === 'illegible' && (await panel().getAttribute('data-ref-state')) === 'ok', 'K2-4: NEČITELNÉ V PŘEDLOZE nebrání ověření');

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
