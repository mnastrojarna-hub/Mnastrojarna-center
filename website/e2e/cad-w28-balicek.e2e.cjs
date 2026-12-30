// Vlna 28 (BD28-09) – balíček pro dílnu: jen klikáním, PC i mobil.
//  01 okno „Bez výkresu“ → Balíček pro dílnu = dva soubory (STEP a legenda PDF)
//  02 Balíček s odkazem do mobilu = úložiště odkazů (místní PHP), příjemce otevře odkaz v mobilu
//  03 příjemce klepne na plochu a vidí její toleranci; bez výběru vidí, co má udělat
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-balicek.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w28-balicek').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PART = ['nový díl "Deska"', 'kvádr 80 50 20', 'díra 10 skrz v 15 15 20', 'díra 10 skrz v 65 35 20', 'tolerance plocha "Díra 1" H7', 'tolerance plocha "Díra 2" H7', 'tolerance plocha horní dosedací', 'tolerance obecná ISO 2768-mK Ra 3,2', 'barvy podle tolerancí'].join('\n');

let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w28-balicek-'));
  const www = path.join(root, 'www');
  fs.mkdirSync(path.join(www, 'cad', 'share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(__dirname, '..', 'public', 'cad', 'share', f), path.join(www, 'cad', 'share', f));
  const port = await new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const proc = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', www], { stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/cad/share/?ping')).ok) break; } catch { /* startuje */ } await sleep(50); }
  return { origin, proc };
}
const forward = async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  const headers = { ...req.headers() };
  for (const h of ['host', 'content-length', 'connection', 'accept-encoding']) delete headers[h];
  if (headers.origin) headers.origin = php.origin;
  try {
    const res = await fetch(php.origin + u.pathname + u.search, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
    const out = {};
    res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) out[k] = v; });
    await route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
  } catch { await route.abort('failed').catch(() => {}); }
};

async function openCad(b, opts, url) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => u.pathname.startsWith('/cad/share/'), forward);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(url || BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  if (!url) {
    const cont = p.getByText(/Pokračovat v práci/).first();
    if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  }
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.keyboard.press('Escape').catch(() => {});
  return { ctx, p };
}
const run = (p, text) => p.evaluate(async (t) => { const r = await window.mcad.run(t); return typeof r === 'string' ? r : JSON.stringify(r); }, text);
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(500); };
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
const files = async (p, n, act) => {
  const got = [];
  const on = (d) => got.push(d);
  p.on('download', on);
  await act();
  for (let i = 0; i < 120 && got.length < n; i++) await p.waitForTimeout(500);
  p.off('download', on);
  return got;
};

(async () => {
  php = await startPhp();
  const b = await chromium.launch({ args: GL });
  try {
    for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
      if (process.env.ONLY && process.env.ONLY !== name) continue;
      const { ctx, p } = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl s tolerancemi vznikl`);
      await p.waitForTimeout(1500);
      ok(await p.locator('[data-mbd-key]').count() === 1, `${name} 00: legenda je vidět přímo ve 3D okně`);
      const hides = await p.evaluate(() => { const k = document.querySelector('[data-mbd-key]').getBoundingClientRect(); return [...document.querySelectorAll('button')].filter((b) => { if (b.closest('[data-mbd-key]')) return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top && document.elementFromPoint(Math.max(k.left, r.left) + 4, Math.max(k.top, r.top) + 4)?.closest('[data-mbd-key]'); }).map((b) => b.title || b.textContent || b.outerHTML.slice(0, 80)); });
      ok(!hides.length, `${name} 00: legenda nezakrývá žádné tlačítko ${hides.join(' | ')}`);
      await p.screenshot({ path: `${S}${name}-00-legenda.png` });
      await tab(p, 'Nástroje');
      await ribbon(p, 'mbd', !!opts.isMobile);
      await p.waitForSelector('[data-mbd-panel]');
      const pack = p.locator('[data-mbd-pack]');
      await pack.waitFor();
      await p.waitForFunction(() => !document.querySelector('[data-mbd-pack]')?.disabled, null, { timeout: 30000 });
      ok(await p.locator('[data-mbd-key]').count() === 0, `${name} 00: v okně údajů legendu nezdvojuje`);
      const one = await files(p, 1, () => pack.click());
      await p.waitForTimeout(1500);
      ok(one.length === 1 && /\.step$/.test(one[0].suggestedFilename()), `${name} 01: balíček je jen STEP, žádný papír (${one.map((d) => d.suggestedFilename()).join(', ')})`);
      const two = await files(p, 2, () => p.locator('[data-mbd-pack-pdf]').click());
      const names = two.map((d) => d.suggestedFilename()).sort();
      ok(names.length === 2 && names.some((n) => /\.step$/.test(n)) && names.some((n) => /legenda\.pdf$/.test(n)), `${name} 01: na vyžádání STEP a legenda PDF (${names.join(', ')})`);
      for (const d of two) if (/pdf$/.test(d.suggestedFilename())) await d.saveAs(`${S}${name}-legenda.pdf`);
      const link = await files(p, 1, () => p.locator('[data-mbd-pack-link]').click());
      ok(link.length === 1, `${name} 02: s odkazem vznikl jen STEP`);
      const out = await p.locator('[data-mbd-link]').inputValue({ timeout: 10000 }).catch(() => '');
      ok(!!out, `${name} 02: odkaz je v okně k zkopírování`);
      await p.screenshot({ path: `${S}${name}-01-okno.png` });
      ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
      await ctx.close();
      if (!out) continue;
      const code = out.split('#')[1];
      const r = await openCad(b, PHONE, `${BASE}/cad#${code}`);
      const card = r.p.locator('[data-mbd-reader]');
      await card.waitFor({ timeout: 60000 });
      await r.p.waitForFunction(() => /Klepněte na plochu/.test(document.querySelector('[data-mbd-reader]')?.textContent || ''), null, { timeout: 30000 });
      ok(await r.p.locator('[data-mbd-key]').count() === 1, `${name} 03: příjemce má legendu barev přímo u modelu`);
      ok(/ISO 2768-mK/.test(await card.innerText()), `${name} 03: příjemce vidí pokyn a obecnou toleranci`);
      await r.p.waitForTimeout(2500);
      // horní plocha dílu: hledá se klepnutím kolem středu 3D okna
      let fact = '';
      for (const [x, y] of [[200, 525], [190, 505], [220, 550], [200, 480]]) {
        await r.p.touchscreen.tap(x, y);
        await r.p.waitForTimeout(700);
        fact = await card.innerText();
        if (/dosedací/.test(fact)) break;
      }
      ok(/dosedací/.test(fact), `${name} 03: klepnutí na plochu ukáže její údaj (${fact.replace(/\n/g, ' · ')})`);
      ok((await r.p.locator('[data-body-row]').count()) === 0, `${name} 03: lišta úprav nezakrývá čtený model`);
      ok(await r.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} 03: kartička se vejde na šířku`);
      await r.p.screenshot({ path: `${S}${name}-03-prijemce.png` });
      ok(!r.p.errs.length, `${name} 03: bez chyb stránky ${r.p.errs.join(' | ')}`);
      await r.ctx.close();
    }
  } finally {
    await b.close();
    php.proc.kill();
  }
  console.log(fails ? `CHYB: ${fails}` : 'VŠE V POŘÁDKU');
})();
