// Vlna 25, kolo 4, stopa ux – nálezy cizího agenta (T02–T05) v prohlížeči:
//  1) dialog Sdílet (MÍSTNÍ php -S, store.php) → volba „Umístění: vpravo dole“ → „QR na list výkresu“ → QR v pravém dolním rohu
//  2) konzole: výkres qr vlevo dole (roh listu, souřadnice od levého dolního rohu), výkres qr vpravo = chyba s návodem
//  3) konzole: kóta „?“ (R23) hloubky kapsy → K POTVRZENÍ, ne ✗ drawing.dims-incomplete; předat = K POTVRZENÍ
//  4) konzole: díra polárně Ø216 → roztečná kružnice Ø216; výkres přepočítat vypíše novou hodnotu kóty
//  5) telefon: dialog Sdílet s volbou Umístění se vejde na šířku
// Nic na skutečné úložiště ani produkci (supabase.co / mnastrojarna.cz se ruší). Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3934 node e2e/cad-w25-ux.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-ux').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3934').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-ux-'));
  const docroot = path.join(root, 'www');
  fs.mkdirSync(path.join(docroot, 'cad', 'share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(SHARE, f), path.join(docroot, 'cad', 'share', f));
  const port = await freePort();
  const proc = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', docroot], { stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/cad/share/?ping')).ok) break; } catch { /* start */ } await sleep(50); }
  return { origin, root, proc };
}
const isShare = (url) => new URL(url).pathname.startsWith('/cad/share/');
const shareReqs = [];
const forward = async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  shareReqs.push(req.method() + ' ' + u.pathname);
  const headers = { ...req.headers() };
  for (const h of ['host', 'content-length', 'connection', 'accept-encoding']) delete headers[h];
  if (headers.origin) headers.origin = php.origin;
  try {
    const res = await fetch(php.origin + u.pathname + u.search, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() || undefined });
    const out = {};
    res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) out[k] = v; });
    await route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
  } catch { await route.abort('failed').catch(() => {}); }
};

async function open(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}

(async () => {
  php = await startPhp();
  ok((await (await fetch(php.origin + '/cad/share/?ping')).json()).ok === true, `místní PHP úložiště běží (${php.origin})`);
  const b = await chromium.launch({ args: ARGS });
  const real = [];
  const errs = [];
  const mkCtx = async (o) => {
    const ctx = await b.newContext(o);
    await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
    await ctx.route(isShare, forward);
    return ctx;
  };
  const ctx = await mkCtx({ viewport: { width: 1500, height: 950 } });
  const p = await open(ctx);
  p.on('pageerror', (e) => errs.push(e.message));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 240000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const lastQr = async () => { const d = await getDoc(); const sh = (d.drawings || [])[(d.drawings || []).length - 1] || {}; return (sh.meta && sh.meta.qr) || null; };
  const clickAt = async (bb) => { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const waitSheet = async () => {
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 180000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(2000);
  };
  const closeDrawing = async () => { await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {}); await p.waitForTimeout(800); };

  // ═══ 1) dialog Sdílet → Umístění vpravo dole → QR na list ═══
  let link = '';
  await step('qr-dialog', async () => {
    await run('nový díl "Deska Q"\nkvádr 50 50 5\ndíra 10 skrz v 25 25\nvýkres z modelu A4'); await idle();
    await run('výkres'); await waitSheet();
    const sb = p.locator('[data-drawing-workspace] [data-tip-id="share"] button, [data-drawing-workspace] [data-tip-id="share"]').first();
    await sb.waitFor({ timeout: 20000 });
    await clickAt(await sb.boundingBox());
    const box = p.getByRole('textbox', { name: 'Sdílený odkaz' }).first();
    await box.waitFor({ timeout: 120000 });
    await p.waitForFunction(() => { const i = [...document.querySelectorAll('input,textarea')].find((x) => x.getAttribute('aria-label') === 'Sdílený odkaz'); return !!i && /#/.test(i.value); }, null, { timeout: 120000 });
    link = await box.inputValue();
    ok(link.startsWith(BASE) && shareReqs.some((r) => /^POST \/cad\/share\//.test(r)), `sdílet myší: krátký odkaz z místního úložiště (${link.replace(/#.*/, '#…')})`);
    const sel = p.getByTestId('qr-sheet-pos');
    await sel.waitFor({ timeout: 20000 });
    await sel.scrollIntoViewIfNeeded();
    const opts = await sel.locator('option').allInnerTexts();
    ok(opts.length === 5 && opts.includes('vpravo dole'), `volba Umístění: ${opts.join(' | ')}`);
    await sel.selectOption('vpravo dole');
    await p.screenshot({ path: S + 'ux-sdilet-umisteni.png' }).catch(() => {});
    const qrb = p.getByRole('button', { name: 'QR na list výkresu' }).first();
    await clickAt(await qrb.boundingBox());
    await p.waitForTimeout(1500); await idle();
    const qr = await lastQr();
    ok(qr && qr.url === link && qr.pos === 'bottom-right', `QR na list s volbou vpravo dole: ${JSON.stringify(qr && { pos: qr.pos, same: qr.url === link })}`);
    if (!(await p.evaluate(() => !!document.querySelector('[data-drawing-workspace]')))) await run('výkres');
    await waitSheet();
    await p.screenshot({ path: S + 'ux-list-qr-vpravo-dole.png' }).catch(() => {});
  });

  // ═══ 2) konzole: roh listu, souřadnice, chyba s návodem ═══
  await step('qr-konzole', async () => {
    const r = await run('výkres qr vlevo dole');
    fs.writeFileSync(S + 'ux-qr-vlevo-dole.txt', r);
    ok(/roh listu vlevo dole/.test(r) && /mm od levého dolního rohu listu, jako výkres stav/.test(r), 'výkres qr vlevo dole: roh listu + souřadnice od levého dolního rohu');
    const qr = await lastQr();
    ok(qr && qr.pos === 'bottom-left' && qr.url === link, `QR přesunut, odkaz zůstal (${qr && qr.pos})`);
    const bad = await run('výkres qr vpravo');
    ok(/poloha potřebuje vodorovně i svisle/.test(bad) && (await lastQr()).pos === 'bottom-left', 'výkres qr vpravo = chyba s návodem, QR beze změny');
    const pdf = await run('výkres export pdf');
    fs.writeFileSync(S + 'ux-pdf.txt', pdf);
    ok(/PDF ověřeno zpětným čtením/.test(pdf), 'PDF s QR v rohu: ověřeno zpětným čtením');
    await closeDrawing();
  });

  // ═══ 3) R23 × R8: K POTVRZENÍ ═══
  await step('r23', async () => {
    const r = await run(['nový díl "Deska K"', 'zakázka začít model "Deska K"', 'kvádr 80 50 12', 'díra 6 skrz v 10 10 v 70 10 v 10 40 v 70 40', 'skica XY odsazení 12: obdélník 20 15 roh 30 15', 'vysunout 4 odebrat směr -Z', 'výkres z modelu A4', 'výkres nepředepsané ISO 2768-mK', 'výkres dokótovat', 'kóta a9 doplní zákazník', 'výkres stav', 'výkres export pdf', 'předat pdf step'].join('\n'));
    fs.writeFileSync(S + 'ux-r23.txt', r);
    ok(/a9 ↧4\? – rozměr dodá zákazník/.test(r), 'kóta a9 ↧4? doplní zákazník');
    ok(!/dims-incomplete|chybí (poloha|velikost)/.test(r.split('PROTOKOL PŘEDÁNÍ')[1] || r) && /K POTVRZENÍ – jediné otevřené body jsou kóty „\?“/.test(r), 'výstup K POTVRZENÍ (ne ✗ dims-incomplete)');
    ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav K POTVRZENÍ/.test(r), 'předat = K POTVRZENÍ');
    await closeDrawing();
  });

  // ═══ 4) díra polárně, přepočet s novou hodnotou ═══
  await step('polar', async () => {
    const r = await run('nový díl "Kolo P"\nválec 240 20\ndíra 8 skrz polárně Ø216 11,25\nkruhové pole 16 osa Z\nvýkres z modelu A3\nvýkres stav');
    // integrace kola 5 (A21 pcd-angle): natočené pole nese u roztečné kružnice úhel první díry
    ok(/Ø216 \/ 11,25° \(horní\)/.test(r) && !/216,00\d/.test(r), 'díra polárně Ø216 → roztečná kružnice Ø216 / 11,25°');
    await closeDrawing();
    const c = await run('nový díl "Kotouc"\nválec 100 15\ndíra 30 skrz v 0 0\nvýkres z modelu A4\nupravit "Díra 1" diameter=32\nvýkres přepočítat\nkóta a3 změna "Ø30→Ø32 H7, zákazník zvětšil díru, uživatel"');
    fs.writeFileSync(S + 'ux-zmena.txt', c);
    ok(/kóty s novou hodnotou 1: a3 Ø30 skrz → Ø32 skrz/.test(c) && /ZÁMĚRNÁ ZMĚNA 30 → 32/.test(c), 'přepočet vypíše novou hodnotu; změna „Ø30→Ø32 H7“ přijata');
    await closeDrawing();
  });

  // ═══ 5) telefon: dialog Sdílet s volbou Umístění ═══
  await step('telefon', async () => {
    const mctx = await mkCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const m = await open(mctx);
    m.on('pageerror', (e) => errs.push('telefon: ' + e.message));
    await m.evaluate(() => window.mncad.run('nový díl "Deska T"\nkvádr 50 50 5\nvýkres z modelu A4\nvýkres'));
    await m.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await m.waitForTimeout(2500);
    const sb = m.locator('[data-drawing-workspace] [data-tip-id="share"] button, [data-drawing-workspace] [data-tip-id="share"]').first();
    if (await sb.isVisible().catch(() => false)) {
      await sb.click();
      const sel = m.getByTestId('qr-sheet-pos');
      await sel.waitFor({ timeout: 120000 });
      await sel.scrollIntoViewIfNeeded();
      const bb = await sel.boundingBox();
      ok(bb && bb.x >= 0 && bb.x + bb.width <= 390, `telefon: volba Umístění v šířce obrazovky (${bb && Math.round(bb.x)}…${bb && Math.round(bb.x + bb.width)})`);
      const sw = await m.evaluate(() => document.documentElement.scrollWidth);
      ok(sw <= 392, `telefon: bez vodorovného posunu stránky (${sw})`);
      await m.screenshot({ path: S + 'ux-telefon-sdilet.png' }).catch(() => {});
    } else ok(false, 'telefon: tlačítko Sdílet ve výkresu nenalezeno');
    await mctx.close();
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
