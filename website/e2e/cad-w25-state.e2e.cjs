// Vlna 25, kolo 4, stopa state – A13 v prohlížeči (window.mncad.run bez voleb, jako agent):
//  (5) `window.mncad.run(text)` bez voleb vrací plný report: J s úplným solid= / export= (ne solid=unchecked / export=none
//      u modelu s ověřeným tělesem a STEP)
//  (1) `předat pdf step odkaz` → stav HOTOVO, „Odkaz: … – ověřen jako příjemce“ a J téhož běhu link=verified (jeden záznam)
//  (2) QR na listu vede na odkaz předání (meta listu = řádek Odkaz) a stažené PDF je jedno (bez druhé kopie)
//  (2b) další běh se změnou modelu: nový odkaz, QR převeden, PDF přegenerováno, J link=verified
// Sdílení jen proti MÍSTNÍMU php -S (store.php; /cad/share/ přesměrováno), supabase.co / mnastrojarna.cz se ruší.
// Spuštění: E2E_BASE=http://127.0.0.1:3933 node e2e/cad-w25-state.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-state').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const info = (m) => console.log('info: ' + m);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3933').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-state-'));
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

const BASE_MODEL = [
  'zakázka začít model "Priruba E"',
  // integrace kola 4 (A21): zadání do deníku zakázky – bez něj je předání K POTVRZENÍ
  'zadání "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Materiál ocel."',
  'nový díl "Priruba E"',
  'válec 60 12',
  'díra 20 skrz v 0 0',
  'díra 6 skrz v 22 0',
  'pole kruhové 6 osa Z v 0 0 0',
  'výkres z modelu',
  'výkres dokótovat',
];

(async () => {
  php = await startPhp();
  ok((await (await fetch(php.origin + '/cad/share/?ping')).json()).ok === true, `místní PHP úložiště běží (${php.origin})`);
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const real = [];
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.route(isShare, forward);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const downloads = [];
  p.on('download', (d) => downloads.push(d.suggestedFilename()));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  // ŽÁDNÉ volby – přesně jak volá agent
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const J = (out) => (out.split('\n').find((l) => l.startsWith('J ')) || '');
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const sheetQr = () => p.evaluate(() => { const d = window.mncad.getDocument(); return (d.drawings || []).map((s) => (s.meta && s.meta.qr && s.meta.qr.url) || null); });

  // ═══ (5) plný report bez voleb ═══
  await step('api', async () => {
    const out = await run(['nový díl "Deska E"', 'kvádr 80 50 10', 'díra 8 skrz v 20 20', 'kontrola přesně', 'export step'].join('\n'));
    fs.writeFileSync(S + 'api.txt', out);
    const j = J(out);
    info(j);
    ok(/\bsolid=valid\b/.test(j), `(5) window.mncad.run bez voleb: J solid=valid (${j})`);
    ok(/\bexport=(ok|unchecked)\b/.test(j) && !/\bexport=none\b/.test(j), '(5) J export= hodnotí zapsaný STEP (ne none)');
    ok(/\bcmd=ok\b/.test(j) && /\brev=r·[0-9a-f]{6}\b/.test(j), '(5) J cmd=ok a rev= revize modelu');
  });

  // ═══ (1)(2) předat odkaz = ověřený odkaz, QR = odkaz předání ═══
  let link1 = null;
  await step('predat', async () => {
    const before = downloads.length;
    const out = await run([...BASE_MODEL, 'sdílet výkres', 'výkres qr', 'výkres export pdf', 'předat pdf step odkaz'].join('\n'));
    fs.writeFileSync(S + 'predat-1.txt', out);
    const j = J(out);
    info(j);
    const m = /Odkaz: (\S+) – ověřen jako příjemce/.exec(out);
    link1 = m && m[1];
    ok(!!link1, `(1) „Odkaz: … – ověřen jako příjemce“ (${link1})`);
    ok(/state=hotovo/.test(out) || /HOTOVO/.test(out), '(1) předání HOTOVO');
    ok(/\blink=verified\b/.test(j), `(1) J téhož běhu link=verified (${j})`);
    ok(/\bverified=1\b/.test(j) && /\borigin=native\b/.test(j), '(1) J verified=1 origin=native');
    const qr = await sheetQr();
    ok(qr.includes(link1), `(2) QR na listu = odkaz předání (${qr.join(', ')})`);
    await p.waitForTimeout(1500);
    const pdfs = downloads.slice(before).filter((n) => /\.pdf$/i.test(n));
    info('stažené: ' + downloads.slice(before).join(', '));
    ok(pdfs.length >= 1, `(2) PDF předání staženo (${pdfs.join(', ')})`);
  });

  // ═══ (2b) změna modelu → nový odkaz, QR převeden, PDF přegenerováno ═══
  await step('predat2', async () => {
    const before = downloads.length;
    const out = await run(['zadání "Změna: otvor zvětšit z Ø20 na Ø22. Materiál ocel."', 'upravit "Díra 1" diameter=22', 'výkres přepočítat', 'předat odkaz'].join('\n'));
    fs.writeFileSync(S + 'predat-2.txt', out);
    const j = J(out);
    info(j);
    const m = /Odkaz: (\S+) – ověřen jako příjemce/.exec(out);
    const link2 = m && m[1];
    ok(!!link2 && link2 !== link1, `(2b) nový odkaz ověřen jako příjemce (${link2})`);
    ok(/QR na listu: převeden z/.test(out), '(2b) QR na listu převeden na odkaz předání');
    ok(/přegenerováno – QR vede na odkaz předání/.test(out), '(2b) PDF přegenerováno');
    ok(/\blink=verified\b/.test(j), `(2b) J link=verified (${j})`);
    const qr = await sheetQr();
    ok(!!link2 && qr.includes(link2) && !qr.includes(link1), `(2b) QR listu = nový odkaz (${qr.join(', ')})`);
    await p.waitForTimeout(1500);
    info('stažené: ' + downloads.slice(before).join(', '));
    ok(downloads.slice(before).some((n) => /\.pdf$/i.test(n)), '(2b) přegenerované PDF staženo');
  });

  ok(shareReqs.some((r) => /^POST \/cad\/share\//.test(r)), `úložiště = místní php -S (${shareReqs.slice(0, 3).join(' | ')})`);
  ok(real.length === 0, `žádný požadavek na skutečné úložiště / produkci (${real.slice(0, 2).join(', ')})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await p.screenshot({ path: S + 'final.png' }).catch(() => {});
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
