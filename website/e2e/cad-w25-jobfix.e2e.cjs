// Vlna 25, kolo 8, stopa jobfix (ver7 P3): popisek QR na listu odpovídá tomu, co odkaz skutečně obsahuje.
//  1) model sdílený textem (`sdílet`) → `výkres qr` → „QR · sdílený model“ (dřív chybně „sdílený výkres“)
//  2) výkres sdílený myší (dialog Sdílet → „QR na list výkresu“) → „QR · sdílený výkres“
// Úložiště jen MÍSTNÍ php -S (store.php); supabase.co / mnastrojarna.cz se ruší. Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3983 node e2e/cad-w25-jobfix.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-jobfix').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const info = (m) => console.log('info: ' + m);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3983').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-jobfix-'));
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
  shareReqs.push(req.method() + ' ' + u.pathname + u.search.slice(0, 40));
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

(async () => {
  php = await startPhp();
  ok((await (await fetch(php.origin + '/cad/share/?ping')).json()).ok === true, `místní PHP úložiště běží (${php.origin})`);
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const real = [];
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.route(isShare, forward);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 240000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const confirm = async () => { if (await okBtn().isVisible().catch(() => false)) await okBtn().click(); await p.waitForTimeout(800); await idle(); };
  const clickAt = async (bb) => { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const ribbon = async (id) => { const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first(); await btn.waitFor({ timeout: 20000 }); await clickAt(await btn.boundingBox()); await p.waitForTimeout(900); await idle(); };
  const typeNum = async (label, text, key, scope) => { const inp = (scope || p).getByRole('textbox', { name: label, exact: true }).first(); await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text, { delay: 30 }); if (key) await p.keyboard.press(key); await p.waitForTimeout(700); };
  const shot = async () => { await idle(); const m = await p.evaluate(() => window.mncad.measure('těleso')); const st = await run('stav'); return { V: m && m.volume, solids: Number((/Geometrie: [^·\n]*· (\d+) těles/.exec(st) || [])[1]), valid: (/Geometrie: (\S+)/.exec(st) || [])[1], bbox: (/Rozměry: [^\n]*?\(([^)]*)\)/.exec(st) || [])[1] }; };
  const same = (g, t) => !!g && !!t && !!g.bbox && Number.isFinite(g.V) && Math.abs(g.V - t.V) <= 1e-6 * Math.max(1, Math.abs(t.V)) && g.solids === t.solids && g.bbox === t.bbox;
  const fmt = (r) => `V=${r && r.V && r.V.toFixed(3)} tělesa=${r && r.solids} bbox=${r && r.bbox}`;
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const waitSheet = async () => {
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 180000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(2500);
  };
  const closeDrawing = async () => { await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {}); await p.waitForTimeout(800); };


  // ═══ 1) model sdílený textem → výkres qr: popisek podle obsahu odkazu (dřív vždy „sdílený výkres“) ═══
  await step('model-qr', async () => {
    const log = await run('nový díl "Deska Q"\nkvádr 60 40 10\ndíra 8 skrz v 20 20\nsdílet\nvýkres A4 pohledy přední,horní\nvýkres dokótovat\nvýkres qr');
    fs.writeFileSync(S + 'jobfix-model-qr.txt', log);
    ok(/QR kód odkazu na listu: verze \d+[^\n]*sdílený model/.test(log), `výkres qr po „sdílet“ (model): řádek říká „sdílený model“ (${(/QR kód odkazu na listu[^\n]*/.exec(log) || ['?'])[0].slice(0, 120)})`);
    await waitSheet();
    const html = await p.evaluate(() => document.querySelector('[data-sheet]')?.innerHTML || '');
    ok(/QR · sdílený model/.test(html) && !/QR · sdílený výkres/.test(html), 'na listu popisek „QR · sdílený model“ (odkaz vede na model, ne na výkres)');
    await p.screenshot({ path: S + 'jobfix-list-model-qr.png' }).catch(() => {});
    await closeDrawing();
  });

  // ═══ 2) GUI: dialog Sdílet ve výkresu → „QR na list výkresu“ = „QR · sdílený výkres“ ═══
  await step('gui-vykres-qr', async () => {
    await run('nový díl "Deska V"\nkvádr 50 30 8\nvýkres A4 pohledy přední,horní\nvýkres dokótovat'); await idle();
    await run('výkres'); await waitSheet();
    const sb = p.locator('[data-drawing-workspace] [data-tip-id="share"] button, [data-drawing-workspace] [data-tip-id="share"]').first();
    await sb.waitFor({ timeout: 20000 });
    await clickAt(await sb.boundingBox());
    const box = p.getByRole('textbox', { name: 'Sdílený odkaz' }).first();
    await box.waitFor({ timeout: 120000 });
    await p.waitForFunction(() => { const i = [...document.querySelectorAll('input,textarea')].find((x) => x.getAttribute('aria-label') === 'Sdílený odkaz'); return !!i && /#/.test(i.value); }, null, { timeout: 120000 });
    const link = await box.inputValue();
    ok(link.startsWith(BASE) && link.length < 120, `sdílet myší: krátký odkaz z místního úložiště (${link.length} znaků)`);
    const qrb = p.getByRole('button', { name: 'QR na list výkresu' }).first();
    await qrb.waitFor({ timeout: 20000 });
    await qrb.scrollIntoViewIfNeeded();
    await clickAt(await qrb.boundingBox());
    await p.waitForTimeout(1500); await idle();
    if (!(await p.evaluate(() => !!document.querySelector('[data-drawing-workspace]')))) await run('výkres');
    await waitSheet();
    const d = await getDoc();
    const sh = (d.drawings || [])[(d.drawings || []).length - 1] || {};
    const qr = (sh.meta && sh.meta.qr) || {};
    ok(qr.url === link && qr.view === 'drawing', `QR na listu nese pohled odkazu (view=${qr.view})`);
    const html = await p.evaluate(() => document.querySelector('[data-sheet]')?.innerHTML || '');
    ok(/QR · sdílený výkres/.test(html), 'na listu popisek „QR · sdílený výkres“');
    await p.screenshot({ path: S + 'jobfix-list-vykres-qr.png' }).catch(() => {});
    await closeDrawing();
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
