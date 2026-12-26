// Vlna 25, kolo 9, stopa msg – předávací zpráva v prohlížeči (window.mncad.run = konzole Textové příkazy; MÍSTNÍ php -S
// úložiště, nic na skutečné úložiště ani produkci):
//  1) BLOKOVÁNO se sdíleným odkazem a QR: zpráva uvede skutečný odkaz („k předání neuvolněn (stav BLOKOVÁNO)“), J open =
//     „Otevřené body (N)“, export=none (jen BLOKOVÁNO bez výrobního výstupu)
//  2) HOTOVO: výchozí razítko z Nastavení firmy ve zprávě výslovně (řádek „Razítko: … – výchozí hodnoty z Nastavení firmy“)
//  3) zástupná hloubka s `kóta aN doplní zákazník` je ve zprávě jen jednou (otázka), ne i „doplněno agentem“
// Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3963 node e2e/cad-w25-msg.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-msg').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3963').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-msg-'));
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
  const msgOf = (r) => { const i = r.lastIndexOf('MNCAD – předávací zpráva'); return i < 0 ? '' : r.slice(i); };
  const openN = (m) => { const a = /^Otevřené body \((\d+)\):/m.exec(m); return a ? a[1] : /^Otevřené body: žádné/m.test(m) ? '0' : '?'; };
  const jOf = (m) => (/^J [^\n]*/m.exec(m) || [''])[0];
  const PART = ['kvádr 80 50 10', 'díra 8 skrz v 40 25', 'výkres z modelu'];

  await step('blokovano', async () => {
    const r = await run(['nový díl "Deska MA"', 'zakázka začít model "Deska MA"', 'zadání "Deska 80 × 50 × 10, otvor Ø8 skrz ve středu. Materiál ocel."', ...PART, 'sdílet výkres dní 14', 'výkres qr vpravo dole', 'odkaz ověřit', 'předat blokováno "pevnostní výpočet chybí"'].join('\n'));
    fs.writeFileSync(S + 'blokovano.txt', r);
    const m = msgOf(r);
    ok(!!m, 'zpráva předání je na konci běhu');
    ok(/^Stav: BLOKOVÁNO/m.test(m), 'stav BLOKOVÁNO');
    ok(/^Odkaz: https?:\/\/\S+ – ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)$/m.test(m) && !/^Odkaz: žádný/m.test(m), 'BLOKOVÁNO: zpráva uvádí skutečný odkaz a proč se nepředává');
    const j = jOf(m);
    ok((/\bopen=(\d+)/.exec(j) || [])[1] === openN(m), `J open = Otevřené body (${j} × ${openN(m)})`);
    ok(/\bexport=none\b/.test(j), 'J export=none bez výrobního výstupu');
  });

  await step('hotovo-razitko', async () => {
    const r = await run(['zakázka konec', 'nový díl "Deska MB"', 'zakázka začít model "Deska MB"', 'zadání "Deska 80 × 50 × 10, otvor Ø8 skrz v 40;25. Materiál ocel."', ...PART, 'výkres dokótovat', 'výkres nepředepsané ISO 2768-mK', 'předat pdf'].join('\n'));
    fs.writeFileSync(S + 'hotovo-razitko.txt', r);
    const m = msgOf(r);
    ok(/^Razítko: drsnost „[^“]+“ · hrany „[^“]+“ – výchozí hodnoty z Nastavení firmy \(zadání je neuvádí\)$/m.test(m), 'zpráva vypíše výchozí razítko výslovně');
    const j = jOf(m);
    ok((/\bopen=(\d+)/.exec(j) || [])[1] === openN(m), `J open = Otevřené body (${j} × ${openN(m)})`);
  });

  await step('zastupna-hloubka', async () => {
    const r = await run(['zakázka konec', 'nový díl "Deska MC"', 'zakázka začít model "Deska MC"', 'zadání "Deska 100 × 60 × 10. Uprostřed horní plochy kapsa 30 × 20, hloubka kapsy chybí. Materiál ocel."', 'kvádr 100 60 10', 'skica XY odsazení 10: obdélník 30 20 v 50 30', 'vysunout 5 odebrat obráceně', 'výkres z modelu A4', 'výkres dokótovat', 'výkres stav vše'].join('\n'));
    const id = (/\b(a\d+) ↧5\b/.exec(r) || [])[1];
    ok(!!id, `kóta hloubky kapsy ${id}`);
    const r2 = await run([`kóta ${id} doplní zákazník`, 'předat pdf'].join('\n'));
    fs.writeFileSync(S + 'zastupna-hloubka.txt', r + '\n-----\n' + r2);
    const m = msgOf(r2);
    // kolo 11 (msg3, Z8, záměrná změna): celá kóta od zákazníka = „↧?“ bez zástupné hodnoty 5
    ok(/^Stav: K POTVRZENÍ/m.test(m) && /kóta a\d+ „↧\?“ – jaká je správná hodnota\?/.test(m) && !/↧5\?“ – jaká/.test(m), 'otázka na hloubku ve zprávě');
    ok(!/doplněno agentem/.test(m), 'hloubka není znovu jako „doplněno agentem“');
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
