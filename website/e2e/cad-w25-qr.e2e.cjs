// Vlna 25, kolo 7, stopa qr – v prohlížeči (MÍSTNÍ php -S úložiště, nic na skutečné úložiště ani produkci):
//  1) poctivá cesta: sdílet výkres + výkres qr + předat → QR na listu dekódován a ověřen jako příjemce, bez handover.qr-mismatch
//  2) cizí adresa v QR (example.invalid) → předat BLOKOVÁNO, ✗ handover.qr-mismatch
//  3) výkres stav: výchozí drsnost / hrany z Nastavení firmy označené „výchozí z Nastavení firmy – k potvrzení“; výslovná hodnota značku odebere
//  4) výkres dokótovat: legenda „+ = doplnil výkres dokótovat (ne uživatel)“, ne „vlastní kóta uživatele“
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3972 node e2e/cad-w25-qr.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-qr').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3972').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-qr-'));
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
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.route(isShare, forward);
  const p = await open(ctx);
  p.on('pageerror', (e) => errs.push(e.message));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const PART = ['kvádr 80 50 10', 'díra 8 skrz v 20 20', 'výkres z modelu'];

  await step('qr-poctive', async () => {
    const r = await run(['nový díl "Deska QA"', 'zakázka začít model "Deska QA"', ...PART, 'sdílet výkres', 'výkres qr', 'předat'].join('\n'));
    fs.writeFileSync(S + 'qr-poctive.txt', r);
    ok(shareReqs.some((x) => /^POST \/cad\/share\//.test(x)), 'sdílet výkres: zápis do místního úložiště');
    ok(/QR na listu „[^“]+“: dekódováno \S+ – ověřeno jako příjemce/.test(r), 'předat: QR dekódován a ověřen jako příjemce');
    ok(!/handover\.qr-mismatch/.test(r) && !/stav BLOKOVÁNO/.test(r), 'poctivá cesta: bez handover.qr-mismatch, ne BLOKOVÁNO');
  });

  await step('qr-cizi', async () => {
    const r = await run(['zakázka konec', 'nový díl "Deska QB"', 'zakázka začít model "Deska QB"', ...PART, 'výkres qr odkaz "https://example.invalid/s#AAAAAAAAAA"', 'předat'].join('\n'));
    fs.writeFileSync(S + 'qr-cizi.txt', r);
    ok(/QR na listu „[^“]+“: NEOVĚŘEN – https:\/\/example\.invalid\/s#AAAAAAAAAA/.test(r), 'cizí QR: NEOVĚŘEN');
    ok(/handover\.qr-mismatch/.test(r) && /PROTOKOL PŘEDÁNÍ \(R24\) · \S+ – stav BLOKOVÁNO/.test(r), 'cizí QR: předat BLOKOVÁNO (handover.qr-mismatch)');
  });

  await step('razitko', async () => {
    const r = await run(['nový díl "Deska QC"', ...PART, 'výkres stav vše'].join('\n'));
    fs.writeFileSync(S + 'razitko.txt', r);
    ok(/drsnost „Ra 3,2“ \(výchozí z Nastavení firmy – k potvrzení\)/.test(r), 'výkres stav: drsnost výchozí – k potvrzení');
    const c = await run('výkres drsnost Ra 3,2\nvýkres hrany ISO 13715 -0,3\nvýkres stav vše');
    const last = c.slice(c.lastIndexOf('Údaje razítka (technické'));
    ok(/drsnost „Ra 3,2“/.test(last) && !/výchozí z Nastavení firmy/.test(last), 'výslovná hodnota značku odebere');
  });

  await step('dokotovat', async () => {
    const r = await run(['nový díl "Deska QD"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'výkres A3 na šířku pohledy přední,horní', 'kótovat nic', 'výkres dokótovat', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'dokotovat.txt', r);
    ok(/\(\+ = doplnil výkres dokótovat \(ne uživatel\)\)/.test(r) && !/vlastní kóta uživatele/.test(r), 'dokótovat: legenda „+“, ne vlastní kóta uživatele');
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
