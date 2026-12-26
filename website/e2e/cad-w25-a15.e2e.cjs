// Vlna 25, stopa a15:
//  A) A15 myší – syntetické kolo (náboj, hladká lopatka loftem, pole 16 lopatek) přes dialogy pásu (Rotovat, Šablonovat,
//     Pole); skici textem. Objem, počet těles a obálka se musí shodovat s textovou cestou (src/cad/w25a15/kolo-text.txt).
//  B) 4a.6 č. 3 – syntetická chyba v CLI, API (mncad serve) a GUI → hlášení na místním podvrženém příjmu do minuty,
//     bez názvů dílů a souborů; GUI s cestou path=gui. Nic na skutečný příjem (supabase.co / mnastrojarna.cz).
// Spuštění: E2E_BASE=http://127.0.0.1:3915 node e2e/cad-w25-a15.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const S = (process.argv[2] || '/tmp/e2e-w25-a15').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
// otisky z minulého běhu (fronta v --out) by stejnou chybu podruhé neposlaly – uklidit vlastní podsložky
for (const d of ['cli-out', 'serve-out']) fs.rmSync(S + d, { recursive: true, force: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3915').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SECRET = ['Tajny', 'Zakaznik', 'Omega', '.step', '.mncad', '://', '/home/'];
const clean = (body) => !SECRET.some((s) => body.includes(s));

// ── místní podvržený příjem hlášení (Node HTTP na 127.0.0.1) ──
const recv = [];
const sink = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { recv.push({ at: Date.now(), body: b }); let id = null; try { id = JSON.parse(b).p_request_id; } catch {} r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ id })); }); });
const rep = (x) => { try { return JSON.parse(x.body).p_report || {}; } catch { return {}; } };
const cliEnv = (port) => ({ ...process.env, MNCAD_REPORT_URL: `http://127.0.0.1:${port}/__mncad_report`, MNCAD_E2E: '', VITEST: '', NODE_ENV: 'production', CI: '' });
const runCli = (args, env) => new Promise((res) => { const p = spawn(process.execPath, [path.join(WEB, 'scripts/cad-cli-build.mjs'), '--if-stale', '--run', ...args], { cwd: WEB, env }); let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('exit', (code) => res({ code, out })); });
const waitFor = async (pred, ms) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 200)); return pred(); };

(async () => {
  await new Promise((r) => sink.listen(0, '127.0.0.1', r));
  const PORT = sink.address().port;

  // ═══ B1) CLI ═══
  const bad = path.join(S, 'chyba.txt');
  fs.writeFileSync(bad, 'nový díl "Tajny Zakaznik Omega"\nkvádr 40 30 10\nzaoblit 50 hrany svislé\n');
  let t0 = Date.now();
  const c = await runCli(['run', bad, '--out', path.join(S, 'cli-out'), '--formats', 'step'], cliEnv(PORT));
  await waitFor(() => recv.some((x) => rep(x).source === 'cli'), 60000);
  const cr = recv.find((x) => rep(x).source === 'cli');
  ok(!!cr && cr.at - t0 < 60000, `B CLI: chyba → hlášení na místním příjmu za ${cr ? cr.at - t0 : '-'} ms (kód ${c.code})`);
  if (cr) {
    const r = rep(cr);
    ok(r.code === 'feature.failed' && /path=cli/.test(r.operation || '') && /^zaoblit 50 hrany svislé/.test(r.operation || ''), `B CLI: ${r.kind} ${r.code} „${r.operation}“`);
    ok(clean(cr.body), 'B CLI: tělo bez názvu dílu, souboru a odkazu');
  }
  ok(!/odesláno hlášení: 0/.test(c.out) || recv.length > 0, 'B CLI: běh hlásí odeslání');

  // ═══ B2) API (mncad serve) ═══
  const tokFile = path.join(S, 'token');
  const token = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(tokFile, token, { mode: 0o600 });
  const sv = spawn(process.execPath, [path.join(WEB, 'scripts/cad-cli-build.mjs'), '--if-stale', '--run', 'serve', '--port', '0', '--token-file', tokFile, '--out', path.join(S, 'serve-out')], { cwd: WEB, env: cliEnv(PORT), detached: true });
  let sOut = '';
  sv.stdout.on('data', (d) => (sOut += d)); sv.stderr.on('data', () => {});
  await waitFor(() => sOut.includes('\n'), 120000);
  let sPort = 0; try { sPort = JSON.parse(sOut.split('\n')[0]).port; } catch {}
  ok(sPort > 0, `B API: serve naslouchá (port ${sPort})`);
  if (sPort) {
    const before = recv.length;
    t0 = Date.now();
    const body = JSON.stringify({ script: 'nový díl "Omega Tajny"\nkvádr 20 20 5\nzaoblit 40 hrany svislé\n' });
    const status = await new Promise((res) => { const q = http.request({ host: '127.0.0.1', port: sPort, method: 'POST', path: '/run', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (r) => { r.resume(); r.on('end', () => res(r.statusCode)); }); q.on('error', () => res(0)); q.end(body); });
    await waitFor(() => recv.slice(before).some((x) => rep(x).source === 'serve' || /path=serve/.test(rep(x).operation || '')), 60000);
    const ar = recv.slice(before).find((x) => rep(x).source === 'serve' || /path=serve/.test(rep(x).operation || ''));
    ok(!!ar && ar.at - t0 < 60000, `B API: POST /run (${status}) → hlášení za ${ar ? ar.at - t0 : '-'} ms (${ar ? rep(ar).source + ' ' + rep(ar).code + ' „' + rep(ar).operation + '“' : 'nic'})`);
    if (ar) ok(clean(ar.body) && rep(ar).source === 'http', `B API: tělo bez názvu dílu, souboru a odkazu (source=${rep(ar).source})`);
  }
  try { process.kill(-sv.pid, 'SIGINT'); } catch {}

  // ═══ prohlížeč ═══
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const greqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => { greqs.push({ at: Date.now(), body: route.request().postData() || '' }); let id = null; try { id = JSON.parse(route.request().postData()).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const confirm = async () => { if (await okBtn().isVisible().catch(() => false)) await okBtn().click(); await p.waitForTimeout(800); await idle(); };
  const ribbon = async (id) => { const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first(); await btn.waitFor({ timeout: 20000 }); const bb = await btn.boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(900); await idle(); };
  const typeNum = async (label, text, key) => { const inp = p.getByRole('textbox', { name: label, exact: true }).first(); await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text, { delay: 30 }); if (key) await p.keyboard.press(key); await p.waitForTimeout(700); };
  const shot = async () => { await idle(); const m = await p.evaluate(() => window.mncad.measure('těleso')); const st = await run('stav'); return { V: m && m.volume, solids: Number((/Geometrie: [^·\n]*· (\d+) těles/.exec(st) || [])[1]), valid: (/Geometrie: (\S+)/.exec(st) || [])[1], bbox: (/Rozměry: [^\n]*?\(([^)]*)\)/.exec(st) || [])[1] }; };
  const same = (g, t) => !!g && !!t && !!g.bbox && Number.isFinite(g.V) && Math.abs(g.V - t.V) <= 1e-6 * Math.max(1, Math.abs(t.V)) && g.solids === t.solids && g.bbox === t.bbox;
  const fmt = (r) => `V=${r && r.V && r.V.toFixed(3)} tělesa=${r && r.solids} bbox=${r && r.bbox} valid=${r && r.valid}`;
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };

  const kolo = fs.readFileSync(path.join(WEB, 'src/cad/w25a15/kolo-text.txt'), 'utf8').split('\n');
  const line = (re) => kolo.find((l) => re.test(l));
  const HUB = line(/^skica XZ: čára 20 0 120/);
  const BLADES = kolo.filter((l) => /^skica počátek \d+ 0 0 normála 1 0 0/.test(l));

  // ═══ A) kolo myší ═══
  await step('kolo-mys', async () => {
    ok(!!HUB && BLADES.length === 4, `A: z textového skriptu převzat profil náboje a 4 řezy lopatky (${BLADES.length})`);
    await run(`nový díl "Kolo GUI"\n${HUB}`); await idle();
    await ribbon('revolve');
    await typeNum('Úhel', '360', 'Tab');
    await p.locator('label:has(> span:text-is("Osa rotace")) select').first().selectOption('global'); await p.waitForTimeout(400);
    await p.locator('div.flex.gap-1').getByRole('button', { name: 'Z', exact: true }).first().click(); await p.waitForTimeout(500);
    await confirm();
    const g1 = await shot();
    const t1 = await (async () => { await run(`nový díl "Kolo text 1"\n${HUB}\nrotovat 360`); return shot(); })();
    ok(same(g1, t1), `A náboj: Rotovat myší = text (${fmt(g1)} · ${fmt(t1)})`);
    await run('záložka "Kolo GUI"'); await idle();
    await run(BLADES.join('\n')); await idle();
    await ribbon('loft');
    for (const [k, nm] of [[1, 'Skica 2'], [2, 'Skica 3']]) await p.getByRole('combobox', { name: `Profil ${k}`, exact: true }).first().selectOption({ label: nm });
    for (const nm of ['Skica 4', 'Skica 5']) { await p.getByRole('combobox', { name: '+ Přidat profil', exact: true }).first().selectOption({ label: nm }); await p.waitForTimeout(300); }
    await p.screenshot({ path: S + 'a15-loft.png' }).catch(() => {});
    await confirm();
    const lf = (await getDoc()).features.find((f) => f.type === 'loft');
    ok(lf && lf.sketchIds.length === 4, `A lopatka: Šablonování ze 4 profilů vybraných v dialogu (${lf && lf.sketchIds.length})`);
    await ribbon('pattern');
    await typeNum('Počet kusů', '16', 'Tab');
    const zb = p.locator('[data-pattern-axis-ref] + div').getByRole('button', { name: 'Z', exact: true }).first();
    if (await zb.isVisible().catch(() => false)) { await zb.click(); await p.waitForTimeout(500); }
    await p.screenshot({ path: S + 'a15-pole.png' }).catch(() => {});
    await confirm();
    const g3 = await shot();
    await p.screenshot({ path: S + 'a15-kolo-gui.png' }).catch(() => {});
    const t3 = await (async () => { await run(`nový díl "Kolo text 3"\n${HUB}\nrotovat 360\n${BLADES.join('\n')}\n${line(/^šablonovat /)}\n${line(/^pole kruhové 16 osa Z/)}`); return shot(); })();
    ok(same(g3, t3), `A náboj + 16 lopatek: myš = text (${fmt(g3)} · ${fmt(t3)})`);
    ok(g3.solids === 1 && g3.valid !== '0' && !/neplatn/.test(String(g3.valid)), `A: platné jedno těleso (${fmt(g3)})`);
  });

  // ═══ B3) GUI: prvek upravený myší selže → hlášení path=gui ═══
  await step('gui-hlaseni', async () => {
    const before = greqs.length;
    await run('nový díl "Omega Tajny GUI"\nkvádr 40 30 10\nzaoblit 2 hrany svislé'); await idle();
    await p.waitForTimeout(1500);
    ok(greqs.length === before, `B GUI: úspěšný běh konzole/API nic nehlásí (${greqs.length - before})`);
    await p.locator('aside').first().getByText('Zaoblení 1', { exact: true }).first().click(); await p.waitForTimeout(1200); await idle();
    t0 = Date.now();
    await typeNum('Poloměr', '50', 'Tab');
    await confirm();
    await waitFor(() => greqs.slice(before).some((x) => /path=gui/.test(rep(x).operation || '')), 60000);
    const gr = greqs.slice(before).find((x) => /path=gui/.test(rep(x).operation || ''));
    ok(!!gr && gr.at - t0 < 60000, `B GUI: zaoblení R50 myší → hlášení za ${gr ? gr.at - t0 : '-'} ms`);
    if (gr) {
      const r = rep(gr);
      ok(r.source === 'browser' && r.code === 'feature.failed' && /^prvek fillet radius=50\b/.test(r.operation || ''), `B GUI: ${r.kind} ${r.source} ${r.code} „${r.operation}“`);
      ok(clean(gr.body), 'B GUI: tělo bez názvu dílu, souboru a odkazu');
    }
    await p.screenshot({ path: S + 'a15-gui-hlaseni.png' }).catch(() => {});
  });

  ok(real.length === 0, `nic na skutečný příjem (${real.join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  sink.close();
})().catch((e) => { console.error(e); process.exitCode = 1; sink.close(); });
