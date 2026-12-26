// Vlna 25, kolo 6, stopa replay – v prohlížeči (window.mncad.run bez voleb, jako agent) a po znovunačtení stránky
// (= nový proces: stav modulů se nepřenáší, relace se obnoví z automatického uložení):
//  (1) P0: `sdílet výkres` + `výkres qr` (bez adresy) + `předat step` → HOTOVO / NATIVNÍ; po znovunačtení `předat step`
//      totéž (dřív přehrání deníku ✗ op.failed u „výkres qr“ → BLOKOVÁNO / NEOVĚŘENO); deník nese „výkres qr odkaz …“
//  (2) `předat blokováno "…"` → po znovunačtení J verified=0 a `předat step` BLOKOVÁNO s důvodem; `předat odblokovat` → HOTOVO
//  (3) `odkaz ověřit` krátkého odkazu na tomto webu (stránka /s existuje) = ✓
//  (4) R16: průsečnice díra × kužel na náboji – výkres bez ✗ drawing.arc-center, `výkres stav` ji uvede jako nezkontrolovanou
// Sdílení jen proti MÍSTNÍMU php -S (store.php; /cad/share/ přesměrováno), supabase.co / mnastrojarna.cz se ruší.
// Spuštění: E2E_BASE=http://127.0.0.1:3951 node e2e/cad-w25-replay.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-replay').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const info = (m) => console.log('info: ' + m);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3951').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-replay-'));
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
const forward = async (route) => {
  const req = route.request();
  const u = new URL(req.url());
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

const PLATE = [
  'zakázka začít model "Deska R"',
  'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."',
  'nový díl "Deska R"',
  'kvádr 80 50 10',
  'díra 8 skrz v 20 20',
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
  const open = async () => {
    const cont = p.getByText(/Pokračovat v práci/);
    if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
    await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
    await p.waitForTimeout(1000);
    if (await cont.isVisible().catch(() => false)) await cont.click();
    await p.waitForTimeout(1500);
  };
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  // šifrované úložiště prohlížeče zapnuté a odemčené (formát vault.ts, jako cad-import-persist) – bez něj se relace po
  // znovunačtení neobnoví (výchozí režim „neukládat“, ochrana dokumentace)
  await p.evaluate(async () => {
    const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('mnastrojarna-cad'));
    localStorage.setItem('mn-cad-vault-salt-v1', b64(crypto.getRandomValues(new Uint8Array(16))));
    localStorage.setItem('mn-cad-vault-check-v1', `v1.${b64(iv)}.${b64(ct)}`);
    localStorage.setItem('mn-cad-persist-v1', 'encrypted');
    sessionStorage.setItem('mn-cad-vault-key', b64(await crypto.subtle.exportKey('raw', k)));
  });
  await p.reload({ waitUntil: 'networkidle', timeout: 240000 });
  await open();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  // verdikt předání: řádek `= L… state=… origin=…` (protokol full) nebo hlavička protokolu R24 a řádek „Původ:“ (konzole GUI)
  const stateOf = (out) => (/ state=(\S+)/.exec(out) || [])[1] || ({ HOTOVO: 'hotovo', 'BLOKOVÁNO': 'blokovano' })[(/^PROTOKOL PŘEDÁNÍ.*– stav (\S+)/m.exec(out) || [])[1]] || '';
  const originOf = (out) => (/ origin=(\S+)$/m.exec(out.split('\n').filter((l) => /^= /.test(l)).join('\n')) || [])[1] || (/^Původ: .*\((native|imported|undetermined)\)/m.exec(out) || [])[1] || '';
  const verdict = (out) => `${stateOf(out)}/${originOf(out)}`;
  const J = (out) => (out.split('\n').find((l) => l.startsWith('J ')) || '');
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const docName = () => p.evaluate(() => window.mncad.getDocument().name);
  // znovunačtení = nový proces; relace z automatického uložení (stejně jako „Pokračovat v práci“)
  const autosaves = () => p.evaluate(() => window.mncad.perf().filter((e) => e.stage === 'ui.autosave').length);
  const reload = async () => {
    const n0 = await autosaves();
    for (let i = 0; i < 60 && (await autosaves()) <= n0; i++) await p.waitForTimeout(500); // automatické uložení
    await p.waitForTimeout(800);
    await p.reload({ waitUntil: 'networkidle', timeout: 240000 });
    await open();
  };

  // ═══ (1) P0: výkres qr bez adresy, přehrání po znovunačtení ═══
  await step('p0', async () => {
    const out = await run([...PLATE, 'sdílet výkres', 'výkres qr', 'odkaz ověřit', 'předat step'].join('\n'));
    fs.writeFileSync(S + 'p0-a.txt', out);
    ok(verdict(out) === 'hotovo/native', `(1) A: předání HOTOVO, původ NATIVNÍ (${verdict(out)})`);
    ok(/✓ (L\d+ )?odkaz se otevře/.test(out) && !/share\.link-broken/.test(out), '(3) odkaz ověřit na webu se stránkou /s = ✓');
    const rec = await p.evaluate(() => (window.mncad.getDocument().job.journal || []).filter((r) => r.cmd === 'výkres qr').map((r) => r.rec || ''));
    ok(rec.length > 0 && rec.every((r) => /^výkres qr odkaz "http/.test(r)), `(1) deník: výkres qr s adresou listu (${rec.join(' | ').slice(0, 120)})`);
    await reload();
    ok((await docName()) === 'Deska R', `po znovunačtení obnovena relace („${await docName()}“)`);
    const outB = await run('předat step');
    fs.writeFileSync(S + 'p0-b.txt', outB);
    info(J(outB));
    ok(verdict(outB) === 'hotovo/native', `(1) B (nový proces): předání HOTOVO, původ NATIVNÍ (${verdict(outB)})`);
    ok(!/op\.failed|výkres qr/.test(outB.split('\n').filter((l) => /^[✗⚠]/.test(l)).join('\n')), '(1) B: přehrání deníku bez ✗ u výkres qr');
  });

  // ═══ (2) BLOKOVÁNO trvá ═══
  await step('blocked', async () => {
    const out = await run('předat blokováno "čeká na podklad zákazníka"');
    ok(stateOf(out) === 'blokovano', `(2) předat blokováno → BLOKOVÁNO (${verdict(out)})`);
    await reload();
    const s = await run('stav');
    info(J(s));
    ok(/\bverified=0\b/.test(J(s)) && !/\bopen=0\b/.test(J(s)), `(2) další běh (nový proces): J verified=0 open≥1 (${J(s)})`);
    const d = await run('předat step');
    fs.writeFileSync(S + 'blocked-b.txt', d);
    ok(stateOf(d) === 'blokovano' && /BLOKOVÁNO agentem: čeká na podklad zákazníka/.test(d), `(2) předat step dál BLOKOVÁNO s důvodem (${verdict(d)})`);
    const u = await run('předat odblokovat');
    fs.writeFileSync(S + 'blocked-c.txt', u);
    ok(/BLOKOVÁNO zrušeno/.test(u) && verdict(u) === 'hotovo/native', `(2) předat odblokovat → HOTOVO, NATIVNÍ (${verdict(u)})`);
    ok(/\bverified=1\b/.test(J(u)), `(2) J verified=1 po odblokování (${J(u)})`);
  });

  // ═══ (4) R16 průsečnice díra × kužel ═══
  await step('r16', async () => {
    const out = await run(['nový díl "Náboj R"', 'skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít', 'rotovat 360 osa Z', 'díra 8 skrz polárně Ø216 11,25', 'pole kruhové 16', 'výkres A0 pohledy přední,horní,iso', 'výkres dokótovat', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'r16.txt', out);
    ok(!/drawing\.arc-center/.test(out), '(4) náboj: žádné ✗ drawing.arc-center na průsečnici díra × kužel');
    ok(/nezkontrolováno: průsečnice ploch/.test(out), '(4) výkres stav: průsečnice uvedena jako nezkontrolovaná');
    await run('výkres');
    await p.waitForTimeout(3000);
    await p.screenshot({ path: S + 'r16-vykres.png' });
  });

  ok(real.length === 0, `žádný požadavek na skutečné úložiště / produkci (${real.slice(0, 2).join(', ')})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  php.proc.kill();
  fs.rmSync(php.root, { recursive: true, force: true });
})().catch((e) => { console.error(e); try { php && php.proc.kill(); } catch { /* */ } process.exit(1); });
