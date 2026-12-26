// Vlna 24, kolo 4, stopa vp (předloha R12, přepočet R15, výstupní brána R19–R21) – cesta window.mncad (agent) i GUI (člověk):
//  R21 / REG-2-3   materiál jiné třídy (ČSN 11 423 + třída Nerez) = otevřený bod výstupu: window.mncad.exportDrawing →
//                  stav „pracovní“, v GUI hláška exportu PDF „PRACOVNÍ – otevřené body“.
//  R15d / OPP2-11  `výkres vydat zrušit` po změně modelu nechá stopu: ⚠ „nese rev. A“ v `výkres stav`, výstup PRACOVNÍ
//                  (agent i GUI); stopu nesmaže ani export z výkresového prostředí; `výkres vydat` → rev. B, GUI export HOTOVO.
//  R19 / OPP2-13   soubor připojený přes window.mncad.attach: bílá výplň přes list, CropBox, useknutý konec → ✗ neodpovídá
//                  listu; nepoškozený export = ✓ ověřeno.
//  R20 / OPP2-15   `sdílet odkazem` → `odkaz ověřit` beze změny bez upozornění; po `materiál C45` ⚠ odkaz je starší (materiál).
//  R1/R4 / OPP2-12 logo s osmi řádky „písma“ (window.mncad.attach) → ✗ text není strojařsky heslovitý, logo se nenastaví.
//  R12 / OPP2-5    agent předlohu neodebere (✗), soupis výpis založí soupis.
// Spuštění: E2E_BASE=http://localhost:3801 node e2e/cad-w24r4-vp.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const zlib = require('zlib');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3801').replace(/\/$/, '');

/* ── PNG bez knihoven (neutrální vstupy) ── */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'latin1'), Buffer.from(data)]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
function png(w, h, ink) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.fill(ink(x, y) ? 0 : 255, y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const FOTO = png(200, 150, () => false);
const NOTES = png(340, 260, (x, y) => { const band = Math.floor((y - 20) / 28); return y >= 20 && band < 8 && (y - 20) % 28 < 10 && x >= 20 && Math.floor((x - 20) / 25) < 12 && (x - 20) % 25 < 15; });

/* ── přírůstková aktualizace PDF (jako cizí nástroj): nová verze stránky ── */
function update(src, objs) {
  const prev = Number(/startxref\s+(\d+)/.exec(src.slice(-64))[1]);
  const trl = src.slice(src.lastIndexOf('trailer'));
  const root = /\/Root\s+(\d+)\s+0\s+R/.exec(trl)[1];
  const size = Math.max(Number(/\/Size\s+(\d+)/.exec(trl)[1]), ...Object.keys(objs).map((n) => Number(n) + 1));
  let out = src.endsWith('\n') ? src : src + '\n';
  const offs = [];
  for (const [n, body] of Object.entries(objs)) { offs.push([Number(n), out.length]); out += `${n} 0 obj\n${body}\nendobj\n`; }
  const xref = out.length;
  out += 'xref\n';
  for (const [n, o] of offs) out += `${n} 1\n${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${size} /Root ${root} 0 R /Prev ${prev} >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}
function patchPage(src, opt) {
  const m = /(\d+) 0 obj\s*(<<\s*\/Type\s*\/Page\b[\s\S]*?>>)\s*endobj/.exec(src);
  const contents = /\/Contents\s+(\d+\s+0\s+R|\[[^\]]*\])/.exec(m[2])[1];
  let next = Number(/\/Size\s+(\d+)/.exec(src.slice(src.lastIndexOf('trailer')))[1]);
  const objs = {};
  const refs = [contents.replace(/^\[|\]$/g, '')];
  if (opt.after !== undefined) { objs[next] = `<< /Length ${opt.after.length} >>\nstream\n${opt.after}\nendstream`; refs.push(`${next++} 0 R`); }
  let dict = m[2].replace(/\/Contents\s+(\d+\s+0\s+R|\[[^\]]*\])/, `/Contents [${refs.join(' ')}]`);
  if (opt.extra) dict = dict.replace(/>>\s*$/, `${opt.extra}\n>>`);
  objs[Number(m[1])] = dict;
  return update(src, objs);
}

const PLATE = [
  'nový díl "Deska G"', 'kvádr 100 60 10', 'díra 10 skrz v 50 30', 'materiál ČSN 11 423', 'materiál nerez',
  'výkres A3 na šířku pohledy přední,horní', 'výkres nepředepsané ISO 2768-mK', 'výkres dokótovat', 'výkres vydat A',
  'upravit "Díra 1" diameter=12', 'výkres přepočítat', 'výkres vydat zrušit', 'výkres stav',
].join('\n');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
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
  const attach = (name, buf) => p.evaluate(([n, b64]) => window.mncad.attach({ name: n, base64: b64 }), [name, Buffer.from(buf).toString('base64')]);
  const lines = (log, re) => log.split('\n').filter((l) => re.test(l)).join(' | ').slice(0, 400);

  // ── R21 + R15d: materiál jiné třídy a stopa zrušeného vydání (agent) ──
  let log = String(await run(PLATE));
  await idle();
  ok(/nese rev\. A, která byla vydána z modelu/.test(log) && /⚠/.test(log), `R15d: \`výkres vydat zrušit\` po změně modelu – ⚠ list nese rev. A s jiným obsahem (${lines(log, /nese rev\. A/).slice(0, 200)})`);
  let pdf = await exp('pdf');
  const open = (pdf.state && pdf.state.open) || [];
  ok(pdf.ok && pdf.state.state === 'pracovní' && open.length === 2 && open.some((o) => /ČSN 11 423/.test(o)) && open.some((o) => /rev\. A/.test(o)), `R21/REG-2-3/OPP2-11: exportDrawing – stav ${pdf.state && pdf.state.state}, otevřené body ${open.length}: ${open.map((o) => o.slice(0, 60)).join(' | ')}`);
  ok(pdf.check && pdf.check.state === 'ok', `R19: vlastní export ověřen zpětným čtením i s razítkem PRACOVNÍ (${pdf.check && pdf.check.line})`);

  // ── R19: soubor upravený cizím nástrojem → ✗ ──
  const src = Buffer.from(pdf.base64 || '', 'base64').toString('latin1');
  const W = 1190.55, H = 841.89;
  await attach('dobry.pdf', Buffer.from(src, 'latin1'));
  await attach('bily.pdf', Buffer.from(patchPage(src, { after: `q 1 g 0 0 ${W} ${H} re f Q` }), 'latin1'));
  await attach('orez.pdf', Buffer.from(patchPage(src, { extra: `/CropBox [0 0 ${W / 2} ${H / 2}]` }), 'latin1'));
  await attach('useknuty.pdf', Buffer.from(src.slice(0, src.length - 16), 'latin1'));
  log = String(await run('výkres ověřit výstup "dobry.pdf"'));
  ok(/ověřeno zpětným čtením/.test(log) && !/^\s*✗/m.test(log), `R19: nepoškozený export = ✓ ověřeno (${lines(log, /ověřeno|✗/).slice(0, 200)})`);
  for (const [f, re, what] of [['bily.pdf', /neodpovídá listu/, 'bílá výplň přes list'], ['orez.pdf', /neodpovídá listu/, 'CropBox čtvrtiny listu'], ['useknuty.pdf', /useknut/, 'useknutý konec']]) {
    log = String(await run(`výkres ověřit výstup "${f}"`));
    ok(/^\s*✗/m.test(log) && re.test(log), `R19/OPP2-13: ${what} → ✗ (${lines(log, /^\s*✗/).slice(0, 180)})`);
  }

  // ── GUI: export PDF z výkresového prostředí – PRACOVNÍ s body; stopa vydání zůstane ──
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  const pdfBtn = p.getByRole('button', { name: 'PDF', exact: true }).first();
  await pdfBtn.waitFor({ timeout: 60000 }).catch(() => {});
  let [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), pdfBtn.click()]);
  ok(!!dl, `GUI: PDF stažen (${dl ? dl.suggestedFilename() : 'nic'})`);
  await p.waitForFunction(() => /PRACOVNÍ – otevřené body|HOTOVO pro výrobu/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  let body = await p.locator('body').innerText();
  const note = (/PRACOVNÍ – otevřené body[^\n]*/.exec(body) || [''])[0];
  ok(/PRACOVNÍ – otevřené body 2/.test(note) && /ČSN 11 423/.test(note) && /rev\. A/.test(note) && !/HOTOVO pro výrobu/.test(body), `GUI R21/OPP2-11: hláška exportu PRACOVNÍ – materiál a zrušené vydání (${note.slice(0, 220)})`);
  await p.screenshot({ path: S + 'vp-gui-working.png' });
  log = String(await run('výkres stav'));
  ok(/nese rev\. A, která byla vydána z modelu/.test(log), 'GUI R15d: po exportu z výkresového prostředí `výkres stav` stopu zrušeného vydání drží');

  // ── oprava: třída materiálu + nová revize → GUI export HOTOVO ──
  log = String(await run('materiál ocel\nvýkres vydat'));
  await idle(); await p.waitForTimeout(2500);
  ok(/rev\. B/.test(log), `R15d: \`výkres vydat\` bez písmene po stopě = rev. B (${lines(log, /rev\. B/).slice(0, 160)})`);
  await p.waitForFunction(() => !/PRACOVNÍ – otevřené body/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), pdfBtn.click()]);
  await p.waitForFunction(() => /HOTOVO pro výrobu|PRACOVNÍ – otevřené body/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  body = await p.locator('body').innerText();
  ok(!!dl && /HOTOVO pro výrobu/.test(body) && !/PRACOVNÍ – otevřené body/.test(body), `GUI: po opravě export PDF = HOTOVO (${(/(HOTOVO pro výrobu|PRACOVNÍ – otevřené body)[^\n]*/.exec(body) || [''])[0].slice(0, 160)})`);
  await p.screenshot({ path: S + 'vp-gui-ready.png' });
  pdf = await exp('pdf');
  ok(pdf.ok && pdf.state.state === 'hotovo', `exportDrawing po opravě: ${pdf.state && pdf.state.state}`);

  // ── R20: sdílený odkaz – údaje dokumentu ──
  log = String(await run('sdílet odkazem\nodkaz ověřit'));
  await idle();
  ok(!/se od sdílení změnil/.test(log) && !/^\s*✗/m.test(log), `R20: \`odkaz ověřit\` hned po sdílení – bez upozornění (${lines(log, /odkaz|✗/).slice(0, 200)})`);
  log = String(await run('materiál C45\nodkaz ověřit'));
  await idle();
  ok(/se od sdílení změnil/.test(log) && /materiál/.test(lines(log, /se od sdílení změnil/)), `R20/OPP2-15: po změně materiálu \`odkaz ověřit\` = ⚠ starší odkaz (${lines(log, /se od sdílení změnil/).slice(0, 220)})`);

  // ── R1/R4: logo s řádky textu ──
  await attach('pozn.png', NOTES);
  log = String(await run('výkres razítko logo="pozn.png"'));
  ok(/^\s*✗/m.test(log) && /logo „pozn\.png“ nese \d+ řádků textu/.test(log), `OPP2-12: logo s 8 řádky písma → ✗ (${lines(log, /^\s*✗/).slice(0, 200)})`);

  // ── R12: předloha – soupis výpis, agent předlohu neodebere ──
  await attach('foto.png', FOTO);
  log = String(await run(['nový díl "Deska Q"', 'kvádr 100 60 10', 'předloha "foto.png"', 'předloha položka kóta "100"', 'předloha položka kóta "60"', 'předloha soupis výpis', 'předloha odebrat'].join('\n')));
  await idle();
  fs.writeFileSync(S + 'vp-r12.log', log);
  ok(/P1/.test(log) && /P2/.test(log) && /100/.test(log), `OPP2-22: \`předloha soupis výpis\` vypíše položky (${lines(log, /P1|P2/).slice(0, 200)})`);
  ok(/agent předlohu neodebere/.test(log) && /^\s*✗/m.test(log), `OPP2-5: \`předloha odebrat\` agentovi ✗ (${lines(log, /agent předlohu neodebere/).slice(0, 400)})`);

  // mobil: hláška exportu se vejde
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 392, `mobil: bez vodorovného posunu (${sw})`);
  await p.screenshot({ path: S + 'vp-mobile.png' });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
