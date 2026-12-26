// Vlna 25, kolo 17e – krátký odkaz VŽDY (majitel: „odkaz musí být super krátký, vejít se na řádek, sdílet se přes QR a
// vždy se načíst bez ohledu na velikost; právě u velkých dílů a sestav to má největší výhodu“).
// Vedle Next serveru běží skutečné PHP (`php -S` s public/cad/share/index.php + store.php); požadavky prohlížeče na
// /cad/share/ se přesměrují na něj (page.route → fetch, jako reverzní proxy – nic neodchází mimo tento stroj).
// Ověří: velká sestava (importovaný STEP) v dialogu „Sdílet odkazem“, režim „krátký odkaz (automaticky)“, platnost
// „bez omezení“ → krátký odkaz <web>/s#<KÓD 10> (ne #s= s celým dokumentem), uložený TRVALE (meta perm, exp 0), QR kód
// s tímto odkazem, dialog „bez omezení platnosti“; otevření v novém kontextu (jiný prohlížeč) načte stejnou sestavu;
// telefon 390 px: odkaz na jednom řádku celý vidět, stránka bez vodorovného posuvníku; starší store.php (bez trvalého
// uložení) → krátký odkaz na 90 dní s pravdivou poznámkou.
// Spuštění: E2E_BASE=http://localhost:3417 node e2e/cad-w25-kolo17e-share.e2e.cjs <složka pro snímky>
//   (next start nad produkčním sestavením – kvůli přesměrování /s → /cad; potřebuje php ≥ 5.6)
const { chromium } = require('./lib/ribbon.cjs');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const S = (process.argv[2] || '/tmp/e2e-w25-kolo17e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3417').replace(/\/$/, '');
const CAD = BASE + '/cad';
const WEB = path.join(__dirname, '..');
const SCRIPT = path.join(WEB, 'public', 'cad', 'share', 'index.php');
const PHP = process.env.MN_SHARE_PHP || 'php';
const GEN = path.join(WEB, 'scripts', 'gen-big-step.mjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const phps = [];
async function startPhp(env = {}, store = null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-17e-e2e-'));
  const docroot = path.join(root, 'www');
  fs.mkdirSync(path.join(docroot, 'cad', 'share'), { recursive: true });
  fs.copyFileSync(SCRIPT, path.join(docroot, 'cad', 'share', 'index.php'));
  if (store) fs.writeFileSync(path.join(docroot, 'cad', 'share', 'store.php'), store);
  else fs.copyFileSync(path.join(path.dirname(SCRIPT), 'store.php'), path.join(docroot, 'cad', 'share', 'store.php'));
  const port = await freePort();
  const proc = spawn(PHP, ['-S', `127.0.0.1:${port}`, '-t', docroot], { env: { ...process.env, ...env }, stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/cad/share/?ping')).ok) break; } catch { /* start */ } await sleep(50); }
  const srv = { origin, root, data: path.join(root, 'cad-share-data'), proc };
  phps.push(srv);
  return srv;
}
const isShare = (url) => new URL(url).pathname.startsWith('/cad/share/');
/** nový kontext: nic mimo testovaný server (Supabase, hlášení, písma…) – požadavky ven se zahodí; /cad/share/ → PHP */
const newCtx = async (b, php, opts = {}) => {
  const c = await b.newContext({ viewport: { width: 1400, height: 850 }, ...opts });
  await c.route((u) => !String(u).startsWith(BASE), (r) => r.abort());
  await c.route(isShare, forward(php));
  return c;
};
/** požadavky prohlížeče na /cad/share/ → PHP server (Origin přepíše na adresu PHP, jako reverzní proxy se stejným Host) */
const forward = (php) => async (route) => {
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
  } catch {
    await route.abort('failed').catch(() => {});
  }
};
const metas = (php) => (fs.existsSync(php.data) ? fs.readdirSync(php.data).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(php.data, f), 'utf8'))) : []);
const CODE = '[1-9A-HJ-NP-Za-km-z]{10}';
const SHORT_RE = new RegExp('^' + BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/s#' + CODE + '$');
function bigStep(mb) {
  const file = path.join(process.env.E2E_BIG_DIR || os.tmpdir(), `mn-big-${mb}.step`);
  if (!fs.existsSync(file) || fs.statSync(file).size < 1000) execFileSync(process.execPath, [GEN, '--mb', String(mb), '--out', file], { stdio: 'ignore', timeout: 600000 });
  return file;
}
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro/.test(document.body.innerText), null, { timeout: 240000 });
const ready = async (page) => {
  const c = page.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(page);
  await page.waitForTimeout(800);
  if (await c.isVisible({ timeout: 1500 }).catch(() => false)) await c.click().catch(() => page.keyboard.press('Escape'));
};
const dlgOf = (page) => page.locator('div.fixed.z-\\[70\\]');
const linkValue = async (page, notEqual) => {
  await page.waitForFunction((prev) => {
    const t = document.querySelector('[aria-label="Sdílený odkaz"]');
    return !!t && t.value.startsWith('http') && t.value !== prev;
  }, notEqual ?? null, { timeout: 180000 });
  return page.locator('[aria-label="Sdílený odkaz"]').inputValue();
};
const openShare = async (page) => {
  await page.getByRole('button', { name: 'Sdílet odkazem', exact: true }).first().click();
  return dlgOf(page);
};
const asmLine = (page) => page.evaluate(() => window.mncad.status()).then((s) => /Sestava: [^\n]*/.exec(String(s))?.[0] ?? '');

let browser = null;
(async () => {
  const php = await startPhp({ MN_SHARE_CHUNK: '1048576', MN_SHARE_RATE: '1000' });
  const ping = await (await fetch(php.origin + '/cad/share/?ping')).json();
  ok(ping.v === 3 && ping.perm === true && ping.max_bytes === 200 * 1024 * 1024, `PHP úložiště: ?ping v ${ping.v}, perm ${ping.perm}, max ${(ping.max_bytes / 1048576).toFixed(0)} MB`);

  const b = (browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }));
  const ctx = await newCtx(b, php);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(CAD, { waitUntil: 'networkidle', timeout: 240000 }); await ready(p);

  // ── velká sestava: importovaný STEP (3,4 MB) ──
  const stepFile = bigStep(3);
  const b64 = fs.readFileSync(stepFile).toString('base64');
  const imp = await p.evaluate(async (base64) => { try { return await window.mncad.importFile({ name: 'sestava-velka.step', base64 }, { as: 'tab' }); } catch (e) { return 'ERR ' + e.message; } }, b64);
  ok(!/^ERR/.test(imp), `import STEP ${(fs.statSync(stepFile).size / 1048576).toFixed(1)} MB do záložky`);
  await p.waitForTimeout(2500);
  const senderAsm = await asmLine(p);
  ok(!!senderAsm, `odesílatel: ${senderAsm.slice(0, 100)}`);

  // ── dialog: krátký odkaz (automaticky) + bez omezení ──
  const posts = [];
  p.on('request', (q) => { if (isShare(q.url()) && q.method() === 'POST') posts.push(q.url()); });
  const dlg = await openShare(p);
  const url10 = await linkValue(p);
  ok(SHORT_RE.test(url10), `výchozí platnost: krátký odkaz ${url10}`);
  await dlg.getByRole('button', { name: 'bez omezení', exact: true }).click();
  const url = await linkValue(p, url10);
  const field = p.locator('[aria-label="Sdílený odkaz"]');
  const prodLen = 'https://mnastrojarna.cz/s#'.length + 10;
  ok(SHORT_RE.test(url) && !url.includes('#s=') && url.length <= 40, `bez omezení: krátký odkaz ${url} (${url.length} znaků; na produkci ${prodLen})`);
  ok((await field.getAttribute('data-share-mode')) === 'self' && (await field.getAttribute('data-share-short')) === '1', 'režim self (vlastní úložiště na webu), jednořádkové pole');
  const lastPost = posts.filter((u) => /[?&]days=/.test(u)).pop() || '';
  ok(new URL(lastPost).searchParams.get('days') === '0', `nahráno s days=0 (trvale): ${lastPost.replace(/^.*\?/, '?')}`);
  const perm = metas(php).filter((m) => m.perm === true && m.exp === 0 && m.done);
  ok(perm.length >= 1, `na serveru trvalý záznam (perm, exp 0; ${perm.length}×, ${(perm[0]?.total / 1048576).toFixed(2)} MB)`);
  const t = await dlg.innerText();
  ok(/zašifrováno v úložišti bez omezení platnosti/.test(t) && /Bez omezení: dokument zůstane v úložišti/.test(t) && !/Bez omezení platnosti nemůže/.test(t), 'dialog: „zašifrováno v úložišti bez omezení platnosti“, stará hláška pryč');
  ok((await dlg.locator('[data-share-note]').count()) === 0, 'bez poznámky (krátký odkaz bez výhrad)');
  const qr = dlg.locator('canvas[data-qr-text]');
  const qrText = await qr.getAttribute('data-qr-text').catch(() => null);
  const qrVer = Number(await dlg.locator('[data-share-qr]').first().getAttribute('data-share-qr').catch(() => 0));
  ok(qrText === url && qrVer >= 1 && qrVer <= 3 && (await dlg.locator('[data-share-qr="too-long"]').count()) === 0, `QR kód zobrazen s krátkým odkazem (verze ${qrVer})`);
  await p.screenshot({ path: S + 'k17e-dialog.png' });
  await dlg.getByRole('button', { name: 'Kopírovat odkaz' }).click().catch(() => {}); // odkaz „použit“ – při zavření se nesmaže
  await p.waitForTimeout(400);
  await dlg.getByRole('button', { name: 'Zavřít', exact: true }).last().click();

  // ── příjemce: nový kontext ──
  const ctx2 = await newCtx(b, php);
  const r = await ctx2.newPage();
  const errs2 = []; r.on('pageerror', (e) => errs2.push(e.message));
  await r.goto(url, { waitUntil: 'networkidle', timeout: 240000 });
  await coreReady(r);
  let recvAsm = '';
  for (let i = 0; i < 60; i++) {
    recvAsm = await asmLine(r);
    if (recvAsm === senderAsm) break;
    await r.waitForTimeout(3000);
  }
  ok(recvAsm === senderAsm, `příjemce (nový kontext): stejná sestava (${recvAsm.slice(0, 90)})`);
  ok(!/Data importovaných souborů chybí|nelze otevřít/.test(await r.locator('body').innerText()), 'příjemci nic nechybí');
  await r.screenshot({ path: S + 'k17e-recipient.png' });
  await ctx2.close();

  // ── telefon 390 px: odkaz na jednom řádku ──
  const ctxM = await newCtx(b, php, { viewport: { width: 390, height: 844 } });
  const m = await ctxM.newPage();
  await m.goto(url, { waitUntil: 'networkidle', timeout: 240000 });
  // (na telefonu stavový řádek s „OCCT“ není vidět – čeká se na pruh sdíleného dokumentu)
  await m.locator('[role=status]').first().waitFor({ timeout: 240000 }).catch(() => {});
  await m.waitForFunction(() => !!window.mncad && !/Načítám jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await m.waitForTimeout(3000);
  const dlgM = await openShare(m);
  const uM0 = await linkValue(m);
  await dlgM.getByRole('button', { name: 'bez omezení', exact: true }).click();
  const urlM = await linkValue(m, uM0);
  const fM = m.locator('[aria-label="Sdílený odkaz"]');
  const geo = await fM.evaluate((e) => {
    const cs = getComputedStyle(e);
    return { sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ch: e.clientHeight, lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.375, ws: cs.whiteSpace, fs: cs.fontSize };
  });
  const over = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(SHORT_RE.test(urlM) && geo.sw <= geo.cw + 1 && geo.sh <= geo.ch + 1 && geo.ws === 'nowrap' && !over, `telefon 390 px: odkaz ${urlM.length} znaků na jednom řádku celý vidět (šířka ${geo.sw}/${geo.cw} px, písmo ${geo.fs}, ${geo.ws}); stránka bez posuvníku`);
  // produkční tvar (https://mnastrojarna.cz/s#<10> = 36 znaků) i 40 znaků (EN/DE /en/s, /de/s) se do pole vejdou: šířka textu
  // ve skutečném písmu pole proti vnitřní šířce pole
  const fitProd = await fM.evaluate((e, code) => {
    const cs = getComputedStyle(e);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const inner = e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { inner: Math.round(inner), w36: Math.round(ctx.measureText('https://mnastrojarna.cz/s#' + code).width), w40: Math.round(ctx.measureText('https://mnastrojarna.cz/en/s#' + code + 'x').width) };
  }, urlM.slice(-10));
  ok(fitProd.w36 <= fitProd.inner && fitProd.w40 <= fitProd.inner, `telefon: produkční odkaz 36 znaků (${fitProd.w36} px) i 40 znaků (${fitProd.w40} px) se vejdou do pole (${fitProd.inner} px)`);
  ok((await dlgM.locator('canvas[data-qr-text]').getAttribute('data-qr-text')) === urlM, 'telefon: QR s krátkým odkazem');
  await fM.scrollIntoViewIfNeeded();
  await m.screenshot({ path: S + 'k17e-phone.png' });
  await ctxM.close();

  // ── starší store.php na webu (před kolem 17e, bez trvalého uložení) → krátký odkaz na 90 dní + poznámka ──
  let oldStore = null;
  try { oldStore = execFileSync('git', ['show', 'c53a859a:website/public/cad/share/store.php'], { cwd: WEB, maxBuffer: 1 << 23 }); } catch { /* bez historie */ }
  if (oldStore) {
    const phpOld = await startPhp({ MN_SHARE_RATE: '1000' }, oldStore);
    const ctx3 = await newCtx(b, phpOld);
    const o = await ctx3.newPage();
    await o.goto(CAD, { waitUntil: 'networkidle', timeout: 240000 }); await ready(o);
    await o.evaluate(() => window.mncad.run('nový díl "Deska"\nkvádr 40 30 10'));
    await o.waitForTimeout(1500);
    const d3 = await openShare(o);
    const u0 = await linkValue(o);
    await d3.getByRole('button', { name: 'bez omezení', exact: true }).click();
    const u3 = await linkValue(o, u0);
    await o.waitForTimeout(500);
    const note = await d3.locator('[data-share-note]').innerText().catch(() => '');
    const t3 = await d3.innerText();
    ok(SHORT_RE.test(u3) && /starší verze a trvalé uložení neumí – odkaz platí 90 dní/.test(note), `starší store.php: krátký odkaz ${u3} + poznámka „${note}“`);
    ok(/Platí do:/.test(t3) && !/Platí do:\s*bez omezení/.test(t3), 'starší store.php: dialog ukazuje skutečné datum platnosti (ne „bez omezení“)');
    await o.screenshot({ path: S + 'k17e-old-store.png' });
    await ctx3.close();
  } else ok(true, 'starší store.php z gitu není k dispozici – část přeskočena');

  ok(errs.length === 0 && errs2.length === 0, 'bez JS chyb ' + [...errs, ...errs2].join(' | '));
  await b.close();
  browser = null;
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close().catch(() => {});
  for (const s of phps) { s.proc.kill(); fs.rmSync(s.root, { recursive: true, force: true }); }
});
