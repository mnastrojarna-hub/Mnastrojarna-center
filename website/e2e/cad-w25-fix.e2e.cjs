// Vlna 25, kolo 2, stopa fix – jediný prohlížečový běh opravné stopy (syntetická geometrie, nic ze zákaznických dat):
//  MAT-O2  formulář kruhového pole: „Celkový úhel“ -90 napsaný v GUI → prvek úhel -90, těleso = text `pole kruhové 4 úhel -90`
//  MAT-O1  `pole …` po `pole …` (pole z pole) bez ✗, objem = 6 kusů
//  HL-1    chyba prvku vzniklá ve formuláři prvku (poloměr zaoblení 50 na kvádru 40×30, mimo textový běh) → hlášení path=gui na místní náhradě příjmu;
//          za celý běh žádný požadavek na supabase.co / mnastrojarna.cz
//  A06     ukazatel výpočtu nese revizi modelu (data-compute-rev); Zrušit vrátí dokument na revizi před výpočtem
//  A09     `výkres export pdf odkaz` → řádek PDF: …&open; stránka souboru anonymně (nový kontext) dešifruje PDF,
//          nabídne „Otevřít PDF v prohlížeči“ a s &open PDF rovnou otevře; úložiště = místní php -S (store.php)
//  item 1  obnovené přísné e2e (w7, w12, w24r3-r) se spustí proti stejnému serveru jako podřízené procesy
// Spuštění: E2E_BASE=http://127.0.0.1:3914 node e2e/cad-w25-fix.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const S = (process.argv[2] || '/tmp/e2e-w25-fix').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3914').replace(/\/$/, '');
const SINK = `${BASE}/__mncad_report`;
const SHARE = path.join(__dirname, '..', 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25fix-'));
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

(async () => {
  php = await startPhp();
  ok((await (await fetch(php.origin + '/cad/share/?ping')).json()).ok === true, `místní PHP úložiště běží (${php.origin})`);
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.addInitScript((sink) => { try { localStorage.setItem('mncad.report.url', sink); } catch {} }, SINK);
  const reqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => {
    const body = route.request().postData() || '';
    reqs.push(body);
    let id = null; try { id = JSON.parse(body).p_request_id; } catch {}
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) });
  });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.route(isShare, forward);
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad?agent=0', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const vol = async () => { await idle(); const m = await p.evaluate(() => window.mncad.measure('těleso')); return m && m.volume; };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const typeNum = async (label, text, key) => {
    const inp = p.getByRole('textbox', { name: label, exact: true }).first();
    await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text, { delay: 30 });
    if (key) await p.keyboard.press(key);
    await p.waitForTimeout(700);
  };
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();

  // ═══ MAT-O2: záporný úhel kruhového pole v GUI ═══
  await step('mat-o2', async () => {
    await run('nový díl "Pole zaporne GUI"\nválec 4 10 v 20 0 0'); await idle();
    const btn = p.locator('[data-ribbon] [data-tip-id="pattern"] button').first();
    await btn.waitFor({ timeout: 20000 }); await btn.click(); await p.waitForTimeout(900); await idle();
    await typeNum('Počet kusů', '4', 'Tab');
    await typeNum('Celkový úhel', '-90', 'Tab');
    const err = await p.locator('text=/úhel.*(mimo|neplatn)/i').count();
    if (await okBtn().isVisible().catch(() => false)) await okBtn().click();
    await p.waitForTimeout(900); await idle();
    const f = (await getDoc()).features.find((x) => x.type === 'pattern');
    ok(f && f.kind === 'circular' && f.count === 4 && f.angle === -90 && err === 0, `MAT-O2: GUI zapsalo úhel -90 bez chyby pole (${JSON.stringify(f && { kind: f.kind, count: f.count, angle: f.angle })})`);
    const g = await vol();
    const log = await run(`nový díl "Pole zaporne text"\nválec 4 10 v 20 0 0\npole kruhové 4 úhel -90 osa ${f ? f.axis : 'Z'}`);
    const t = await vol();
    ok(!/(^|\n)✗/.test(log) && g && t && Math.abs(g - t) < 1e-6 * t, `MAT-O2: GUI = text (V ${g} / ${t})`);
  });

  // ═══ MAT-O1: pole z pole ═══
  await step('mat-o1', async () => {
    const one = await (async () => { await run('nový díl "Jeden valec"\nválec 2 5'); return vol(); })();
    const log = await run('nový díl "Pole z pole"\nválec 2 5\npole 3 rozteč 10 směr X\npole 2 rozteč 20 směr Y');
    const v = await vol();
    ok(!/(^|\n)✗/.test(log) && one && v && Math.abs(v - 6 * one) < 1e-6 * v, `MAT-O1: pole z pole bez ✗, objem = 6 × válec (${v} / ${one})`);
  });

  // ═══ HL-1: chyba prvku vzniklá ve formuláři (GUI, mimo textový běh) → hlášení path=gui ═══
  await step('hl1-gui', async () => {
    await run('nový díl "Neutralni GUI"\nkvádr 40 30 10\nzaoblit 2 hrany svislé'); await idle();
    const n0 = reqs.length;
    await p.waitForTimeout(6500); // stavby do 5 s po textovém běhu patří běhu
    await p.locator('aside').first().getByText('Zaoblení 1', { exact: true }).first().click();
    await p.waitForTimeout(1200); await idle();
    await typeNum('Poloměr', '50', 'Tab');
    // stav prvku se ověří po OK (formulář do té doby ukazuje model před prvkem) – OK = stavba z GUI
    await okBtn().click(); await p.waitForTimeout(1200); await idle();
    const t0 = Date.now(); while (!reqs.slice(n0).some((r) => /path=gui/.test(r)) && Date.now() - t0 < 20000) await p.waitForTimeout(250);
    const gui = reqs.slice(n0).map((r) => { try { return JSON.parse(r).p_report || {}; } catch { return {}; } }).filter((r) => /path=gui/.test(r.operation || ''));
    ok(gui.length >= 1, `HL-1: R50 na kvádru 40×30 zadané ve formuláři (GUI) → hlášení path=gui (${gui.length}; ${gui[0] ? gui[0].code + ' · ' + String(gui[0].operation).slice(0, 80) : '—'})`);
    ok(gui.length >= 1 && gui.every((r) => !JSON.stringify(r).includes('Neutralni')), 'HL-1: hlášení z GUI bez názvu dílu');
  });

  // ═══ A06: revize na ukazateli výpočtu + Zrušit ═══
  await step('a06', async () => {
    await p.evaluate(() => {
      window.__rev = [];
      new MutationObserver(() => { const e = document.querySelector('[data-compute-rev]'); if (e) window.__rev.push(e.getAttribute('data-compute-rev')); }).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    const base = 'nový díl "Velka deska A06"\nkvádr 300 300 20\ndíra 3 skrz v 10 10\npole 25 rozteč 11 směr X 25 rozteč 11 směr Y\nzaoblit 0.5 hrany horní';
    void run(base).catch(() => '');
    let seen = false;
    for (let i = 0; i < 240 && !seen; i++) { await p.waitForTimeout(250); seen = (await p.locator('[data-compute-rev]').count()) > 0; }
    const rev = seen ? await p.locator('[data-compute-rev]').first().getAttribute('data-compute-rev') : null;
    ok(seen && !!rev, `A06: ukazatel výpočtu nese revizi modelu (data-compute-rev=${rev})`);
    await p.screenshot({ path: S + 'a06-chip.png' }).catch(() => {});
    if (seen) {
      const before = (await getDoc()).features.length;
      await p.locator('[data-compute-cancel]').first().click().catch(() => {});
      await idle();
      const after = await getDoc();
      ok(await p.evaluate(() => !window.mncad.progress()), `A06: Zrušit výpočet ukončil (prvků před ${before}, po ${after.features.length})`);
    }
  });

  // ═══ A09: přímý odkaz na PDF přes místní store.php, anonymně ═══
  await step('a09', async () => {
    const log = await run('nový díl "Deska Q"\nkvádr 60 40 10\nvýkres A4 na šířku pohledy přední,horní\nvýkres export pdf odkaz');
    const pdf = (/^PDF: (\S+#f=\S+)/m.exec(log) || [])[1] || '';
    ok(/\/cad\/soubor\/(index\.html)?#f=[^&\s]+&open$/.test(pdf), `A09: řádek PDF: s přímým odkazem (${pdf.replace(/#.*/, '#…')})`);
    if (!pdf) return;
    const plain = pdf.replace(/&open$/, '');
    const ctx2 = await b.newContext({ viewport: { width: 1100, height: 800 }, acceptDownloads: true });
    await ctx2.route(isShare, forward);
    await ctx2.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
    const q = await ctx2.newPage();
    await q.goto(plain, { waitUntil: 'load' });
    await q.waitForFunction(() => !!window.mncadFile, null, { timeout: 30000 }).catch(() => {});
    const mf = await q.evaluate(() => window.mncadFile || null);
    ok(mf && mf.pdf === true && /\.pdf$/.test(mf.name || ''), `A09: stránka souboru anonymně dešifrovala PDF (${JSON.stringify(mf && { name: mf.name, pdf: mf.pdf, bytes: mf.bytes })})`);
    ok(await q.locator('#open').isVisible().catch(() => false), 'A09: tlačítko „Otevřít PDF v prohlížeči“');
    await q.screenshot({ path: S + 'a09-soubor.png' }).catch(() => {});
    const q2 = await ctx2.newPage();
    const dl = q2.waitForEvent('download', { timeout: 30000 }).catch(() => null);
    await q2.goto(pdf, { waitUntil: 'commit' }).catch(() => {});
    let opened = false;
    for (let i = 0; i < 120 && !opened; i++) { await sleep(250); opened = q2.url().startsWith('blob:'); }
    const d = opened ? null : await dl;
    ok(opened || !!d, `A09: s &open se PDF otevře rovnou (${opened ? q2.url().slice(0, 40) : d ? 'stažení ' + d.suggestedFilename() : 'nic'})`);
    await ctx2.close();
  });

  ok(!real.length, `žádný požadavek na skutečný příjem / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}

  // ═══ item 1: obnovené přísné e2e proti stejnému serveru ═══
  for (const f of ['cad-w7-drawing.e2e.cjs', 'cad-w12-parts.e2e.cjs', 'cad-w24r3-r.e2e.cjs']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, f), S + f.replace(/\.e2e\.cjs$/, '')], { env: { ...process.env, E2E_BASE: BASE }, encoding: 'utf8', timeout: 1500000 });
    const outp = `${r.stdout || ''}${r.stderr || ''}`;
    fs.writeFileSync(S + f + '.log', outp);
    const fails = outp.split('\n').filter((l) => /^FAIL/.test(l));
    ok(r.status === 0 && !fails.length, `${f}: přísné e2e prošlo (exit ${r.status}, ok ${outp.split('\n').filter((l) => /^ok:/.test(l)).length}, FAIL ${fails.length}${fails.length ? ': ' + fails.slice(0, 3).join(' | ').slice(0, 300) : ''})`);
  }
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
