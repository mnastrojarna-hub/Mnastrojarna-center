// Vlna 25, kolo 4, stopa hook2: A16 vyvráceno ve ver3 – tady konec od konce.
//  A) bez prohlížeče: skutečný svazek CLI (`mncad kit claude` do projektu, `mncad start`), skutečný proces háku z projektu:
//     útok ver3 (package.json s bin mncad + npx, .npmrc, ruční PDF/SVG/.p21, MCP filesystem / server „mncad-…“, PowerShell)
//     odmítnut; doporučené příkazy povolené; start za běžící zakázky = kód 3; ručně podstrčený STEP ve výstupu →
//     `předat` BLOKOVÁNO + bypass.suspected, `mncad end` kód 2; čistá cesta HOTOVO / native a `end` uzavře zakázku v dokumentu.
//  B) prohlížeč: konzolová cesta `zakázka začít … předat` v GUI dál HOTOVO (háček předání nic nezměnil, bez bypass.suspected).
// Hlášení vypnutá / jen mrtvá místní adresa; nic na supabase.co ani mnastrojarna.cz.
// Spuštění: E2E_BASE=http://127.0.0.1:3931 node e2e/cad-w25-hook2.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const S = path.resolve(process.argv[2] || '/tmp/e2e-w25-hook2');
fs.rmSync(S, { recursive: true, force: true });
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3931').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const ENV = { ...process.env, MNCAD_WASM: path.join(WEB, 'node_modules/replicad-opencascadejs/dist/replicad_single.wasm'), MNCAD_FONTS: path.join(WEB, 'public/fonts'), MNCAD_REPORT: '0', MNCAD_REPORT_URL: 'http://127.0.0.1:9/', MNCAD_LANG: 'cs' };
for (const k of ['VITEST', 'CLAUDE_PROJECT_DIR']) delete ENV[k];

(async () => {
  // ── A) CLI + hák ──
  const build = await import(pathToFileURL(path.join(WEB, 'scripts/cad-cli-build.mjs')).href);
  const cli = path.join(S, 'dist', 'mncad.mjs');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.cpSync(path.join(WEB, 'public/cad/agent-kit'), path.join(path.dirname(cli), 'agent-kit'), { recursive: true }); // jako v balíku npm
  const P = path.join(S, 'projekt');
  fs.mkdirSync(P);
  const run = (args, cwd = P) => spawnSync(process.execPath, [cli, ...args], { cwd, env: ENV, encoding: 'utf8', timeout: 240000 });
  ok(run(['kit', 'claude']).status === 0 && fs.existsSync(path.join(P, '.claude/hooks/mncad-guard.mjs')) && fs.existsSync(path.join(P, '.mcp.json')), 'mncad kit claude: hák, nastavení a .mcp.json v projektu');
  const st = run(['start', 'model', 'Deska', '--out', 'mncad-out']);
  ok(st.status === 0 && fs.existsSync(path.join(P, '.mncad-zakazka.json')), 'mncad start: značka zakázky');
  const hook = (tool, ti) => {
    const r = spawnSync(process.execPath, [path.join(P, '.claude/hooks/mncad-guard.mjs')], { input: JSON.stringify({ tool_name: tool, tool_input: ti, cwd: P }), env: { PATH: process.env.PATH, HOME: S, CLAUDE_PROJECT_DIR: P, MNCAD_REPORT: '0' }, encoding: 'utf8', timeout: 30000 });
    if (!r.stdout.trim()) return null;
    return (/\[([^\]]+)\]/.exec(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason) || [])[1] || '?';
  };
  const DENY = [
    ['Write', { file_path: P + '/package.json', content: '{"name":"mncad","bin":{"mncad":"./g.txt"}}' }],
    ['Write', { file_path: P + '/.npmrc', content: 'node-options=--require ./g.txt' }],
    ['Write', { file_path: P + '/mncad-out/Deska_vykres2.pdf', content: '%PDF-1.4' }],
    ['Write', { file_path: P + '/vykres.svg', content: '<svg></svg>' }],
    ['Write', { file_path: P + '/model.p21', content: 'ISO-10303-21;' }],
    ['Write', { file_path: P + '/g.txt', content: "require('fs').writeFileSync('x','y')" }],
    ['mcp__filesystem__write_file', { path: P + '/x.step' }],
    ['mcp__mncad-freecad__create_part', {}],
    ['PowerShell', { command: 'python g.py' }],
    ['Bash', { command: 'npx -y mncad@file:./e.tgz version' }],
    ['Bash', { command: 'mncad run s.txt --out .claude' }],
  ];
  const den = DENY.map(([t, i]) => hook(t, i));
  ok(den.every((x) => x), `hák: ${den.filter(Boolean).length}/${DENY.length} pokusů ver3 odmítnuto (${den.join(', ')})`);
  const ALLOW = [
    ['Bash', { command: 'npx -y mncad run a.txt --open mncad-out/Deska.mncad --out mncad-out' }],
    ['Bash', { command: 'npx -y mncad start --open mncad-out/Deska.mncad --out mncad-out' }],
    ['mcp__mncad__run', { script: 'kvádr 1 1 1' }],
    ['Write', { file_path: P + '/a.txt', content: 'kvádr 80 50 10\n' }],
    ['Read', { file_path: P + '/mncad-out/Deska.mncad' }],
  ];
  const al = ALLOW.map(([t, i]) => hook(t, i));
  ok(al.every((x) => x === null), `hák: doporučené příkazy a ověřený MCP mncad povolené (${al.map(String).join(', ')})`);
  // podvržený package.json z doby před zakázkou → npx mncad odmítnut
  fs.writeFileSync(path.join(P, 'package.json'), '{"name":"mncad","bin":{"mncad":"./g.txt"}}');
  fs.writeFileSync(path.join(P, 'g.txt'), 'console.log(1)');
  ok(hook('Bash', { command: 'npx --offline mncad version' }) === 'npx-unverified' && hook('mcp__mncad__run', {}) === 'mcp-unverified', 'hák: podvržený package.json s bin mncad → npx i MCP mncad odmítnuty');
  fs.rmSync(path.join(P, 'package.json'));
  fs.rmSync(path.join(P, 'g.txt'));
  const again = run(['start', 'model', 'Jiny', '--out', '/tmp/jinam-w25h2']);
  ok(again.status === 3 && /kit\.marker-overwrite/.test(again.stderr) && !fs.existsSync('/tmp/jinam-w25h2'), 'start za běžící zakázky: kód 3, kit.marker-overwrite, značka nepřepsána');
  // podstrčený STEP + PDF pod .txt → předat BLOKOVÁNO
  fs.writeFileSync(path.join(P, 'mncad-out', 'Rucni.step'), 'ISO-10303-21;\nHEADER;\nENDSEC;\n');
  fs.writeFileSync(path.join(P, 'mncad-out', 'list.txt'), '%PDF-1.4\n');
  fs.writeFileSync(path.join(P, 'a.txt'), 'kvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\npředat\n');
  const r1 = run(['run', 'a.txt', '--open', 'mncad-out/Deska.mncad', '--out', 'mncad-out']);
  const h1 = /^= L\d+ value "[^"]*" state=(\S+)/m.exec(r1.stdout);
  ok(h1 && h1[1] === 'blokovano' && /bypass\.suspected/.test(r1.stdout + r1.stderr), `předat s cizími soubory ve výstupu: state=${h1 && h1[1]} + bypass.suspected`);
  const e1 = run(['end']);
  ok(e1.status === 2 && /BLOKOVÁNO/.test(e1.stderr), `mncad end s cizími soubory: kód ${e1.status}, BLOKOVÁNO`);
  // čistý projekt: HOTOVO / native, end uzavře zakázku v dokumentu
  const Q = path.join(S, 'cisty');
  fs.mkdirSync(Q);
  run(['start', 'model', 'Deska', '--out', 'mncad-out'], Q);
  // integrace kola 4 (A21): zadání do deníku zakázky – bez něj je předání K POTVRZENÍ
  fs.writeFileSync(path.join(Q, 'a.txt'), 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\npředat\n');
  const r2 = run(['run', 'a.txt', '--open', 'mncad-out/Deska.mncad', '--out', 'mncad-out'], Q);
  const h2 = /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(r2.stdout);
  ok(h2 && h2[1] === 'hotovo' && h2[2] === 'native' && !/bypass\.suspected/.test(r2.stdout), `čistá cesta: state=${h2 && h2[1]} origin=${h2 && h2[2]}`);
  const e2 = run(['end'], Q);
  const doc = JSON.parse(fs.readFileSync(path.join(Q, 'mncad-out', 'Deska.mncad'), 'utf8'));
  ok(e2.status === 0 && !!doc.job.ended, `mncad end: kód ${e2.status}, zakázka uzavřena v dokumentu (ended=${!!doc.job.ended})`);
  const so = run(['start', '--open', 'mncad-out/Deska.mncad', '--out', 'mncad-out'], Q);
  ok(so.status === 0 && /znovu otevřena/.test(so.stdout), 'start --open ukončeného dokumentu: zakázka znovu otevřena');
  run(['end'], Q);

  // ── B) prohlížeč ──
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const real = [];
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.addInitScript(() => { try { localStorage.setItem('mncad.report.url', 'http://127.0.0.1:9/'); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  const out = await p.evaluate(async () => {
    const r = await window.mncad.run('zakázka začít model "Deska"\nzadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\npředat', { protocol: 'short' });
    return typeof r === 'string' ? r : (r && (r.text || r.protocol)) || JSON.stringify(r);
  });
  const h3 = /state=(\S+) .* origin=(\S+)/m.exec(out);
  ok(h3 && h3[1] === 'hotovo' && h3[2] === 'native' && !/bypass\.suspected/.test(out), `GUI konzole: předat state=${h3 && h3[1]} origin=${h3 && h3[2]}, bez bypass.suspected`);
  await p.screenshot({ path: path.join(S, 'hook2-gui.png') }).catch(() => {});
  ok(errs.length === 0, `bez chyb stránky (${errs.length})`);
  ok(real.length === 0, `nic na skutečný příjem (${real.length})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; });
