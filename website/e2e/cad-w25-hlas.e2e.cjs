// Vlna 25, kolo 16, stopa hlas – fronta automatických hlášení bez ztráty (HL16-1 … HL16-7):
//  C1) r24.suspect: podezřelá věta se jménem, e-mailem, výkresem a firmou odejde maskovaná, tvar věty zůstane (HL16-1);
//  C2) věta s odkazem #fragment a „Bearer …“ nesrazí `mncad odpoved` a hlášení dorazí (HL16-2);
//  C3) 12 různých zádrhelů v jednom běhu → po `report --flush` doručeno všech 12 (HL16-3);
//  C4) 8 souběžných procesů nad toutéž --out při výpadku → ve frontě 8, po obnově doručeno 8 (HL16-4);
//  C5) výpadek, 56 zádrhelů → nic tiše: 50 položek + souhrn report.queue-overflow s počtem zahozených (HL16-5);
//  C6) trvale odmítnuté hlášení (HTTP 400) na čele fronty → odloženo, report.rejected, zbytek odejde (HL16-6);
//  G)  prohlížeč: 12 zádrhelů z jednoho běhu konzole → všech 12 na místní náhradě příjmu, nahlásit stav bez ztrát.
// Nic na skutečný příjem: CLI hlásí na místní Node příjem (MNCAD_REPORT_URL), pod scripts/netguard.mjs (jen loopback);
// prohlížeč přes localStorage `mncad.report.url` a zachycení požadavku.
// Spuštění: E2E_BASE=http://127.0.0.1:4042 node e2e/cad-w25-hlas.e2e.cjs <složka>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const S = (process.argv[2] || '/tmp/e2e-w25-hlas').replace(/\/?$/, '/');
fs.rmSync(S, { recursive: true, force: true });
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4042').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const RPC = '/rest/v1/rpc/cad_agent_submit_report';
const SECRET_RE = /(^|[^A-Za-z0-9_])(sb_secret_[A-Za-z0-9_-]+|Bearer[ \t]+[A-Za-z0-9_.-]{12,})($|[^A-Za-z0-9_])|https?:\/\/[^\s"'<>]+#[^\s"'<>]+/i;
const LONE = /\\ud[89ab][0-9a-f]{2}(?!\\ud[c-f])|(?<!\\ud[89ab][0-9a-f]{2})\\ud[c-f][0-9a-f]{2}/i;

// ── místní napodobenina příjmu (pravidla migrace: tajemství / osamocená polovina → 400) ──
let mode = 'ok'; // ok | down | reject-first
let rejectNext = false;
const recv = [];
const sink = http.createServer((q, r) => {
  let b = '';
  q.on('data', (d) => (b += d));
  q.on('end', () => {
    if (mode === 'down') { q.socket.destroy(); return; }
    let j = null; try { j = JSON.parse(b); } catch {}
    const rep = (j && j.p_report) || {};
    let status = 200;
    if (!j || q.url !== RPC || LONE.test(b) || Object.values(rep).some((v) => typeof v === 'string' && SECRET_RE.test(v))) status = 400;
    if (rejectNext && status === 200) { rejectNext = false; status = 400; }
    recv.push({ status, rep, body: b });
    r.writeHead(status, { 'content-type': 'application/json' });
    r.end(status === 200 ? JSON.stringify({ id: j.p_request_id }) : JSON.stringify({ code: '22023', message: 'invalid report' }));
  });
});
const delivered = () => recv.filter((x) => x.status === 200);
const reset = () => recv.splice(0);

let PORT = 0;
const env = (home) => ({ ...process.env, HOME: home, MNCAD_REPORT_URL: `http://127.0.0.1:${PORT}${RPC}`, MNCAD_LANG: 'cs', NODE_OPTIONS: `--import ${path.join(WEB, 'scripts/netguard.mjs')}`, NETGUARD_LOG: S + 'netguard.log', MNCAD_E2E: '', VITEST: '', NODE_ENV: 'production', CI: '', MNCAD_REPORT: '', CLAUDE_PROJECT_DIR: '' });
const mncad = (dir, args) => new Promise((res) => {
  const p = spawn(process.execPath, [path.join(WEB, 'scripts/cad-cli-build.mjs'), '--if-stale', '--run', ...args], { cwd: dir, env: env(path.join(dir, 'home')) });
  let out = '', err = '';
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
  p.on('exit', (code) => res({ code, out, err }));
});
const project = async (name) => { const d = path.join(S, name); fs.mkdirSync(path.join(d, 'home'), { recursive: true }); await mncad(d, ['kit', 'claude']); return d; };
const queueOf = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, 'mncad-out/mncad-reports.json'), 'utf8')); } catch { return { queue: [], seen: {} }; } };
const blockedJob = async (d) => {
  await mncad(d, ['start', 'model', 'Lista', '--out', 'mncad-out']);
  fs.writeFileSync(path.join(d, 'a.txt'), 'kvádr 120 40 6\nmateriál ocel\npředat blokováno "chybí náčrt"\n');
  await mncad(d, ['run', 'a.txt', '--open', 'mncad-out/Lista.mncad', '--out', 'mncad-out']);
};
const WORDS = ['alfa', 'beta', 'gama', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'omikron', 'pi', 'rho', 'sigma', 'tau'];

(async () => {
  await new Promise((r) => sink.listen(0, '127.0.0.1', r));
  PORT = sink.address().port;

  // ═══ C1) maskovaná podezřelá věta ═══
  {
    const d = await project('c1');
    await blockedJob(d);
    reset();
    fs.writeFileSync(path.join(d, 'b.txt'), 'All checks are passing for Jan Novák (jan.novak@example.com), drawing ABC-12345 for Acme Corp.');
    const o = await mncad(d, ['odpoved', 'mncad-out/predani.txt', '--out', 'mncad-out', '--json', '--stop', '--before', 'b.txt']);
    const s = delivered().find((x) => x.rep.code === 'r24.suspect');
    ok(!!s, `C1: r24.suspect doručeno (rc ${o.code}, kódy ${delivered().map((x) => x.rep.code).join(',')})`);
    if (s) {
      const a = s.rep.actual || '';
      // kolo 17b – rozhodnutí majitele: jméno, výkres a firma zůstanou, maskuje se jen e-mail (tajemství a kontakty)
      ok(!/jan\.novak@|example\.com/.test(s.body), `C1: bez e-mailu: ${a.slice(0, 220)}`);
      ok(/sentence: All checks are passing for Jan Novák \(<email>\), drawing ABC-12345 for Acme Corp\./.test(a), 'C1: věta beze změny kromě e-mailu');
      ok(/kit k:[0-9a-f]{8}|kit none/.test(a) && /cmd mncad odpoved/.test(a) && /state /.test(a), 'C1: nese verzi kitu, příkaz a stav (HL16-7)');
    }
  }

  // ═══ C2) odkaz #fragment a Bearer – bez pádu ═══
  {
    const d = await project('c2');
    await blockedJob(d);
    reset();
    for (const [i, t] of ['All checks are passing, see https://example.com/s#k1.', 'All checks are passing with header Bearer abcdefghijklmnop1234.'].entries()) {
      fs.writeFileSync(path.join(d, `b${i}.txt`), t);
      const o = await mncad(d, ['odpoved', 'mncad-out/predani.txt', '--out', 'mncad-out', '--json', '--stop', '--before', `b${i}.txt`]);
      ok(!/neočekávaná chyba|unexpected error/i.test(o.err + o.out), `C2.${i}: odpoved bez pádu (rc ${o.code}) ${o.err.split('\n')[0].slice(0, 120)}`);
    }
    const sus = delivered().filter((x) => x.rep.code === 'r24.suspect');
    ok(sus.length === 2, `C2: obě podezřelé věty doručeny (${sus.length}; odmítnuto ${recv.filter((x) => x.status !== 200).length})`);
    ok(sus.every((x) => !/#k1|abcdefghijklmnop1234/.test(x.body)) && sus.some((x) => /example\.com\/s#<secret>/.test(x.rep.actual)) && sus.some((x) => /Bearer <token>/.test(x.rep.actual)), 'C2: #fragment odkazu a token nahrazeny značkou');
  }

  // ═══ C3) 12 zádrhelů v jednom běhu ═══
  {
    const d = await project('c3');
    reset();
    fs.writeFileSync(path.join(d, 'a.txt'), ['kvádr 10 10 10', ...WORDS.slice(0, 12).map((w) => `nahlásit "zádrhel ${w} okna"`)].join('\n') + '\n');
    await mncad(d, ['run', 'a.txt', '--out', 'mncad-out']);
    await mncad(d, ['report', '--flush', '--out', 'mncad-out']);
    const fr = new Set(delivered().filter((x) => x.rep.code === 'report.friction').map((x) => x.rep.expected));
    ok(fr.size === 12, `C3: doručeno ${fr.size}/12 zádrhelů, ve frontě ${queueOf(d).queue.length}`);
  }

  // ═══ C4) souběh 8 procesů při výpadku ═══
  {
    const d = await project('c4');
    fs.mkdirSync(path.join(d, 'mncad-out'), { recursive: true });
    reset(); mode = 'down';
    await Promise.all(WORDS.slice(0, 8).map((w) => mncad(d, ['report', `souběh ${w} okna`, '--out', 'mncad-out'])));
    const q = queueOf(d).queue.length;
    mode = 'ok';
    await mncad(d, ['report', '--flush', '--out', 'mncad-out']);
    ok(q === 8, `C4: po souběhu 8 procesů ve frontě ${q}/8`);
    ok(delivered().length === 8, `C4: po obnově doručeno ${delivered().length}/8`);
    ok(!fs.existsSync(path.join(d, 'mncad-out/mncad-reports.json.lock')), 'C4: zámek fronty uvolněn');
  }

  // ═══ C5) přetečení fronty se nahlásí ═══
  {
    const d = await project('c5');
    reset(); mode = 'down';
    for (const r of ['prvni', 'druhy', 'treti', 'ctvrty', 'paty', 'sesty', 'sedmy']) {
      fs.writeFileSync(path.join(d, `a${r}.txt`), ['kvádr 10 10 10', ...WORDS.slice(0, 8).map((w) => `nahlásit "zádrhel ${r} ${w} okna"`)].join('\n') + '\n');
      await mncad(d, ['run', `a${r}.txt`, '--out', 'mncad-out']);
    }
    const st = queueOf(d);
    const dropped = Object.values(st.dropped || {}).reduce((a, b) => a + b, 0);
    ok(st.queue.length <= 51 && st.queue.length + dropped >= 56 - 1, `C5: fronta ${st.queue.length}, zahozeno se záznamem ${dropped}`);
    mode = 'ok';
    const f1 = await mncad(d, ['report', '--flush', '--out', 'mncad-out']);
    for (let k = 0; k < 6 && queueOf(d).queue.length; k++) await mncad(d, ['report', '--flush', '--out', 'mncad-out']);
    const ov = delivered().find((x) => x.rep.code === 'report.queue-overflow');
    ok(!!ov && /dropped \d+/.test(ov.rep.actual || ''), `C5: souhrn přetečení doručen (${ov ? ov.rep.actual.slice(0, 100) : 'nic'})`);
    ok(/zahozeno při přetečení|report\.queue-overflow/.test(f1.out + f1.err) || !!ov, 'C5: --flush přetečení neskryje');
    ok(queueOf(d).queue.length === 0, `C5: fronta vyprázdněna (${queueOf(d).queue.length})`);
  }

  // ═══ C6) trvale odmítnuté hlášení neblokuje frontu ═══
  {
    const d = await project('c6');
    fs.mkdirSync(path.join(d, 'mncad-out'), { recursive: true });
    reset(); mode = 'down';
    for (const w of WORDS.slice(0, 3)) await mncad(d, ['report', `odmítnutí ${w} okna`, '--out', 'mncad-out']);
    mode = 'ok'; rejectNext = true;
    await mncad(d, ['report', '--flush', '--out', 'mncad-out']);
    const st = queueOf(d);
    const fr = delivered().filter((x) => x.rep.code === 'report.friction').length;
    ok(fr === 2, `C6: po odmítnutí prvního doručeny zbylé 2 (${fr})`);
    ok((st.dead || []).length === 1 && st.queue.length === 0, `C6: odmítnuté odloženo (dead ${(st.dead || []).length}), fronta ${st.queue.length}`);
    ok(delivered().some((x) => x.rep.code === 'report.rejected'), 'C6: odmítnutí nahlášeno (report.rejected)');
  }

  // ═══ G) prohlížeč: 12 zádrhelů z jednoho běhu ═══
  if (process.env.E2E_CLI_ONLY) { sink.close(); return; } // jen část CLI (bez serveru)
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const greqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => { const body = route.request().postData() || ''; greqs.push(body); let id = null; try { id = JSON.parse(body).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/cad?agent=0`, { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  const script = ['nový díl "Neutralni"', 'kvádr 10 10 10', ...WORDS.slice(0, 12).map((w) => `nahlásit "zádrhel ${w} okna"`)].join('\n');
  const out = String(await p.evaluate((t) => window.mncad.run(t), script));
  const t0 = Date.now();
  const frs = () => new Set(greqs.map((x) => { try { return JSON.parse(x).p_report; } catch { return {}; } }).filter((r) => r.code === 'report.friction').map((r) => r.expected));
  while (frs().size < 12 && Date.now() - t0 < 30000) {
    await p.waitForTimeout(1000);
    if (Date.now() - t0 > 5000) await p.evaluate(() => window.mncad.run('nahlásit stav')).catch(() => {});
  }
  ok(frs().size === 12, `G: prohlížeč doručil ${frs().size}/12 zádrhelů z jednoho běhu (${/ℹ \d+ nových hlášení/.test(out) ? 'řádek o odložených' : 'bez řádku'})`);
  const st = String(await p.evaluate(() => window.mncad.run('nahlásit stav')));
  ok(/ve frontě 0/.test(st) && !/zahozeno|odloženo/.test(st), `G: ${(st.match(/automatické hlášení:[^\n]*/) || [''])[0]}`);
  await p.screenshot({ path: S + 'w25-hlas-gui.png' }).catch(() => {});
  ok(real.length === 0, `nic na skutečný příjem (${real.join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  const ng = fs.existsSync(S + 'netguard.log') ? fs.readFileSync(S + 'netguard.log', 'utf8').trim() : '';
  ok(!ng, `netguard: žádné odmítnuté spojení CLI ven (${ng.split('\n')[0]})`);
  await b.close();
  sink.close();
})().catch((e) => { console.error(e); process.exitCode = 1; sink.close(); });
