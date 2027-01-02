// Vlna 26, M26-01 – sdílení mezi AGENTEM (skutečné `mcad` CLI a MCP server) a ČLOVĚKEM (klikání v prohlížeči, PC i telefon),
// všechny čtyři kombinace, bez jediného spojení ven (e2e/lib/w26-stack.cjs):
//   1. statický odkaz agent → člověk: `sdílet úložiště` → krátký odkaz + obrázek QR; přečtený QR otevře v telefonu model i výkres
//   2. statický odkaz člověk → agent: Sdílet (menu) → Stáhnout PNG / kopírovat odkaz → `run --open`, `start --open`, MCP `start open`
//   3. živě agent → člověk: `mcad live start` → QR → telefon i PC sledují tři běhy po sobě; výpadek přenosu; pád držitele (kill -9)
//   4. živě člověk → agent: Soubor › Živá relace → QR PNG → `mcad live join qr.png` a MCP `live join`; dva běhy, změna člověka mezi nimi
//   + člověk otevírá obrázek QR v menu (soubor), živý odkaz v poli pro sdílený dokument nabídne připojení, konec relace
// Spuštění:  node scripts/cad-cli-build.mjs
//   NEXT_PUBLIC_CAD_LIVE_URL=http://127.0.0.1:3961 NEXT_PUBLIC_CAD_LIVE_KEY=e2e scripts/zkouska.sh npx next dev -p 3962   (nebo build + start)
//   scripts/zkouska.sh node e2e/cad-w26-live.e2e.cjs <složka> [1,2,3,4]
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { startStack } = require('./lib/w26-stack.cjs');

const S = path.resolve(process.argv[2] || '/tmp/e2e-w26');
fs.mkdirSync(S, { recursive: true });
const ONLY = (process.argv[3] || '1,2,3,4').split(',');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; return !!c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 30000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(100); } };

(async () => {
  const st = await startStack();
  const { BASE } = st;
  const folder = (n) => { const d = path.join(S, n); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); return d; };
  const cli = (cwd, ...a) => { const r = require('node:child_process').spawnSync(process.execPath, [st.cli, ...a], { cwd, env: st.env, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
  // CLI nesmí blokovat smyčku (přední server běží v tomto procesu)
  const mn = (cwd, ...a) => new Promise((res) => { const c = spawn(process.execPath, [st.cli, ...a], { cwd, env: st.env }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d)); c.on('close', (code) => res({ code, out })); });
  void cli;
  const script = (cwd, name, text) => (fs.writeFileSync(path.join(cwd, name), text + '\n'), name);
  /** nezávislé čtení QR: dekodér prohlížeče není, použije se dekodér MCADu nad skutečným obrázkem + OpenCV, je-li v systému */
  const dec = path.join(S, 'qr-image.mjs');
  execFileSync(path.join(__dirname, '../node_modules/.bin/rolldown'), [path.join(__dirname, '../src/cad/w26gui/qr-image.ts'), '-o', dec], { stdio: 'ignore', env: { ...process.env, NODE_OPTIONS: '' } });
  const readQr = (file) => {
    const js = `import(${JSON.stringify(dec)}).then(async (m) => { const sharp = (await import(${JSON.stringify(require.resolve('sharp', { paths: [path.join(__dirname, '..')] }))})).default; const { data, info } = await sharp(process.argv[1]).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); process.stdout.write(m.decodeQrImage({ data, width: info.width, height: info.height }) ?? ''); })`;
    const own = execFileSync(process.execPath, ['--input-type=module', '-e', js, file], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } });
    let cv = null;
    try { cv = execFileSync('python3', ['-c', 'import cv2,sys;print(cv2.QRCodeDetector().detectAndDecode(cv2.imread(sys.argv[1]))[0],end="")', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* bez OpenCV */ }
    if (cv !== null) ok(cv === own, `QR čte i nezávislý dekodér (OpenCV): ${cv.slice(0, 60)}`);
    return own;
  };
  /** MCP klient přes stdio */
  const mcp = async (cwd) => {
    const c = spawn(process.execPath, [st.cli, 'mcp'], { cwd, env: st.env, stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '', id = 0;
    const wait = new Map();
    c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); wait.get(m.id)?.(m); } });
    const rpc = (method, params) => new Promise((r) => { wait.set(++id, r); c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
    await rpc('initialize', { protocolVersion: '2025-06-18' });
    return { tool: async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result, close: () => new Promise((r) => (c.on('exit', r), c.stdin.end())) };
  };

  const b = mistniSit(await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
  const errs = [];
  const ctxOf = (o) => b.newContext({ ...o, permissions: ['clipboard-read', 'clipboard-write'] });
  const PC = { viewport: { width: 1440, height: 900 } };
  const PHONE = { ...devices['Pixel 7'] };
  const open = async (ctx, url, { wait = true } = {}) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('dialog', (d) => d.dismiss().catch(() => {}));
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 400000 });
    if (wait) await p.waitForFunction(() => !!window.mcad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 400000 });
    return p;
  };
  const start = async (p) => { const c = p.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 2500 }).catch(() => false)) await c.click(); };
  const doc = (p) => p.evaluate(() => { try { const d = window.mcad.getDocument(); return { name: d.name, n: d.features?.length ?? 0, size: d.features?.[0]?.size ?? null, drawings: d.drawings?.length ?? 0, draft: !!d.draft }; } catch { return null; } });
  const menu = async (p, item) => { await p.getByRole('button', { name: 'Soubor', exact: true }).click(); await p.locator('button:not([data-share-cta])').filter({ hasText: item }).last().click(); };
  const joinAs = async (p, name) => { const d = p.locator('[data-live-join]'); await d.waitFor(); await d.getByLabel('Vaše jméno').fill(name); await p.getByRole('button', { name: 'Připojit', exact: true }).click(); };

  try {
    if (ONLY.includes('1')) {
      console.log('── 1. statický odkaz: agent → člověk ──');
      const cwd = folder('1');
      const r = await mn(cwd, 'run', script(cwd, 's.txt', 'nový díl Deska\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\nsdílet úložiště'));
      ok(r.code === 0, `CLI běh se sdílením (${r.code})`);
      const png = path.join(cwd, 'mcad-out/qr-Deska.png');
      ok(fs.existsSync(png) && /QR kód odkazu: mcad-out\/qr-Deska\.png/.test(r.out), 'běh zapsal obrázek QR a řekl, že ho má agent poslat člověku');
      const url = readQr(png);
      ok(url.startsWith(`${BASE}/s#`) && r.out.includes(url), `QR = krátký odkaz běhu (${url})`);
      const phone = await ctxOf(PHONE);
      const p = await open(phone, url);
      ok(await until(async () => { const d = await doc(p); return d?.name === 'Deska' && d.n === 2; }), 'telefon: po naskenování se otevře model (kvádr + díra)');
      ok(await p.waitForFunction(() => !/Načítám CAD jádro|Prázdný model/.test(document.body.innerText), null, { timeout: 90000 }).then(() => true, () => false), 'telefon: těleso je spočítané a vidět');
      await sleep(1500);
      await p.screenshot({ path: path.join(S, '1-telefon-model.png') });
      ok((await doc(p)).drawings > 0, 'telefon: dokument nese i výkres');
      const drw = p.locator('[data-doc-tab-kind="drawing"], [data-share-drawing]').first();
      if (await drw.isVisible().catch(() => false)) await drw.tap(); else await menu(p, /Výkres PDF/);
      ok(await p.locator('[data-drawing-workspace], [data-sheet], svg[data-drawing]').first().waitFor({ timeout: 30000 }).then(() => true, () => false), 'telefon: výkres se otevře klepnutím');
      await sleep(1500);
      await p.screenshot({ path: path.join(S, '1-telefon-vykres.png') });
      await phone.close();
      // MCP: nástroj sdilet vrátí odkaz i obrázek přímo v odpovědi
      const m = await mcp(folder('1m'));
      await m.tool('run', { script: 'nový díl Deska\nkvádr 80 50 10' });
      const s = await m.tool('sdilet', { days: 5 });
      const img = s.content.find((c) => c.type === 'image');
      fs.writeFileSync(path.join(S, '1-mcp-qr.png'), Buffer.from(img?.data ?? '', 'base64'));
      ok(img && readQr(path.join(S, '1-mcp-qr.png')) === s.structuredContent.links[0], `MCP sdilet: odkaz i obrázek QR v odpovědi (${s.structuredContent?.links?.[0]})`);
      await m.close();
    }

    if (ONLY.includes('2')) {
      console.log('── 2. statický odkaz: člověk → agent ──');
      const ctx = await ctxOf(PC);
      const p = await open(ctx, `${BASE}/cad`);
      await start(p);
      await p.evaluate(() => window.mcad.run('nový díl Víko\nkvádr 60 40 12\ndíra 6 skrz v 15 15'));
      await until(async () => (await doc(p))?.n === 2);
      await menu(p, /^Sdílet odkazem…/);
      const field = p.getByLabel('Sdílený odkaz');
      const url = await until(async () => { const v = await field.inputValue().catch(() => ''); return /\/s#\w{10}$/.test(v) ? v : null; });
      ok(!!url, `menu Soubor › Sdílet odkazem: krátký odkaz (${url})`);
      const dl = p.waitForEvent('download');
      await p.locator('[data-share-qr]').getByRole('button', { name: 'Stáhnout PNG' }).click();
      const cwd = folder('2');
      await (await dl).saveAs(path.join(cwd, 'qr.png'));
      await p.locator('[data-share-qr]').getByRole('button', { name: 'Kopírovat obrázek' }).click();
      ok(await until(() => p.evaluate(async () => (await navigator.clipboard.read())[0]?.types.includes('image/png')).catch(() => false), 5000), 'QR: Kopírovat obrázek → ve schránce je PNG');
      await p.screenshot({ path: path.join(S, '2-dialog.png') });
      ok(readQr(path.join(cwd, 'qr.png')) === url, 'stažený PNG = QR téhož odkazu');
      // jiný formát a „fotka“: pootočená, menší, JPEG
      await require(require.resolve('sharp', { paths: [path.join(__dirname, '..')] }))(path.join(cwd, 'qr.png')).rotate(9, { background: '#d8d2c8' }).resize(640).jpeg({ quality: 70 }).toFile(path.join(cwd, 'foto.jpg'));
      for (const src of [url, 'qr.png', 'foto.jpg']) {
        const r = await mn(cwd, 'run', script(cwd, 's.txt', 'zaoblení 2'), '--open', src);
        ok(r.code === 0 && /D "Víko" part feat=3/.test(r.out), `agent CLI: run --open ${src} → model Víko pokračuje (3 prvky)`);
      }
      const m = await mcp(folder('2m'));
      fs.copyFileSync(path.join(cwd, 'foto.jpg'), path.join(S, '2m/foto.jpg'));
      const s = await m.tool('start', { kind: 'model', open: 'foto.jpg' });
      const r = await m.tool('run', { script: 'zaoblení 2' });
      ok(!s.isError && /D "Víko" part feat=3/.test(r.content[0].text), 'agent MCP: start open=foto.jpg (fotka QR) → zakázka nad modelem člověka, run pokračuje');
      await m.close();
      // člověk ↔ člověk: obrázek QR v menu
      await p.keyboard.press('Escape');
      const p2 = await open(await ctxOf(PHONE), `${BASE}/cad`);
      await start(p2);
      await menu(p2, /^Otevřít sdílený dokument/);
      await p2.locator('[role="dialog"] [data-qr-file], [data-qr-file]').last().setInputFiles(path.join(cwd, 'foto.jpg'));
      ok(await until(async () => (await doc(p2))?.name === 'Víko'), 'telefon, menu Soubor › Otevřít sdílený dokument › Obrázek QR kódu: fotka → model');
      await p2.context().close();
      await ctx.close();
    }

    if (ONLY.includes('3')) {
      console.log('── 3. živě: agent → člověk ──');
      const cwd = folder('3');
      const s = await mn(cwd, 'live', 'start', '--name', 'Agent');
      ok(s.code === 0, `mcad live start (${s.code})`);
      const url = readQr(path.join(cwd, '.mcad-live/qr-zive.png'));
      ok(url.startsWith(`${BASE}/l#`) && s.out.includes(url), `QR = odkaz živé relace (${url})`);
      const phone = await ctxOf(PHONE);
      const T = await open(phone, url);
      await joinAs(T, 'Majitel telefon');
      const pc = await ctxOf(PC);
      const P = await open(pc, url);
      await joinAs(P, 'Majitel PC');
      const both = async (f, ms) => (await until(async () => f(await doc(T)), ms)) && (await until(async () => f(await doc(P)), ms));
      ok(await until(async () => /sleduje|nahlíží/.test((await mn(cwd, 'live', 'status')).out), 20000), 'live status: agent ví, že ho člověk sleduje');
      // běh 1 – mezistavy
      const seen = new Set();
      let run = true;
      const watch = (async () => { while (run) { const d = await doc(P); if (d) seen.add(`${d.name}:${d.n}`); await sleep(60); } })();
      const r1 = await mn(cwd, 'run', script(cwd, 's1.txt', ['nový díl Konzole', 'kvádr 80 50 10', ...[1, 2, 3, 4, 5].map((i) => `kvádr 8 8 ${10 + i * 3} v ${i * 12} 20 10`)].join('\n')));
      ok(r1.code === 0 && /živě: práci sleduje: .*Majitel/.test(r1.out), 'běh 1 řekne, kdo sleduje');
      ok(await both((d) => d?.name === 'Konzole' && d.n === 6), 'běh 1: telefon i PC mají model Konzole (6 prvků) bez klepnutí');
      run = false; await watch;
      console.log('   viděné stavy na PC:', [...seen].join(' '));
      ok([...seen].filter((x) => x.startsWith('Konzole')).length >= 2, 'mezistavy konstrukce jsou vidět živě, ne až výsledek');
      await sleep(2500);
      await T.screenshot({ path: path.join(S, '3-telefon.png') });
      await P.screenshot({ path: path.join(S, '3-pc.png') });
      const r2 = await mn(cwd, 'run', script(cwd, 's2.txt', 'zaoblení 1'), '--resume', 'mcad-out/session.mcad-ws');
      ok(r2.code === 0 && (await both((d) => d?.n === 7)), 'běh 2 (--resume): změna u obou, táž záložka');
      ok(await P.evaluate(() => window.mcad.getDocument() && true) && !(await P.evaluate(async () => { const b4 = window.mcad.getDocument().features.length; await window.mcad.run('kvádr 5 5 5').catch(() => 0); await new Promise((r) => setTimeout(r, 1500)); return window.mcad.getDocument().features.length > b4 && window.mcadLive.role() === 'edit'; })), 'odkaz k nahlížení člověku zápis do relace nedá');
      // výpadek přenosu během běhu
      st.rt.drop();
      const t0 = Date.now();
      const r3 = await mn(cwd, 'run', script(cwd, 's3.txt', 'nový díl Deska2\nkvádr 33 22 11'));
      ok(r3.code === 0, `běh 3 při výpadku přenosu doběhne (${Date.now() - t0} ms)`);
      await sleep(1500);
      st.rt.up();
      ok(await both((d) => d?.name === 'Deska2', 60000), 'po obnovení spojení se u obou objeví, co agent mezitím udělal');
      // pád držitele
      process.kill(JSON.parse(fs.readFileSync(path.join(cwd, '.mcad-live/hold.json'))).pid, 'SIGKILL');
      await sleep(6500);
      const r4 = await mn(cwd, 'run', script(cwd, 's4.txt', 'kvádr 5 5 5 v 0 0 11'), '--open', 'mcad-out/Deska2.mcad');
      ok(r4.code === 0 && (await both((d) => d?.name === 'Deska2' && d.n === 2, 60000)), 'držitel zabit (kill -9): další běh relaci obnoví, sledující pokračují týmž odkazem');
      const late = await open(await ctxOf(PHONE), url);
      await joinAs(late, 'Pozdní');
      ok(await until(async () => (await doc(late))?.name === 'Deska2'), 'pozdní příchozí: poslední stav');
      await late.context().close();
      const e = await mn(cwd, 'live', 'end');
      ok(e.code === 0 && (await until(() => T.evaluate(() => window.mcadLive.status() === 'ended'), 20000)), 'mcad live end: telefon ví, že relace skončila; model zůstal');
      ok((await doc(T))?.name === 'Deska2', 'po konci relace člověku zůstala místní kopie');
      await phone.close();
      await pc.close();
    }

    if (ONLY.includes('4')) {
      console.log('── 4. živě: člověk → agent ──');
      const ctx = await ctxOf(PC);
      const p = await open(ctx, `${BASE}/cad`);
      await start(p);
      await p.evaluate(() => localStorage.setItem('mn-cad-live-name', 'Majitel'));
      await p.evaluate(() => window.mcad.run('nový díl Páka\nkvádr 90 20 8'));
      await until(async () => (await doc(p))?.n === 1);
      await menu(p, /^Živá relace – založit/);
      const inv = p.locator('[data-live-invite="edit"]');
      const url = await inv.locator('[data-live-url]').inputValue();
      ok(/\/l#\w{10}$/.test(url), `menu Soubor › Živá relace – založit: odkaz K úpravám (${url})`);
      await inv.locator('[data-live-agent-note]').click();
      const note = await until(() => p.evaluate(() => navigator.clipboard.readText()).catch(() => ''), 5000);
      ok(note?.includes(url) && /npx mn?cad live join/.test(note), 'Pokyn pro agenta: zpráva s odkazem a příkazem ve schránce');
      const cwd = folder('4');
      const dl = p.waitForEvent('download');
      await inv.getByRole('button', { name: 'Stáhnout PNG' }).click();
      await (await dl).saveAs(path.join(cwd, 'qr.png'));
      await p.screenshot({ path: path.join(S, '4-pozvanky.png') });
      const j = await mn(cwd, 'live', 'join', 'qr.png', '--name', 'Agent');
      ok(j.code === 0 && /„Páka“/.test(j.out), 'agent: mcad live join qr.png (obrázek místo odkazu)');
      ok(await until(() => p.evaluate(() => window.mcadLive.peers?.().some?.((x) => x.name === 'Agent') ?? document.body.innerText.includes('Agent')), 15000), 'člověk vidí agenta v účastnících');
      const r1 = await mn(cwd, 'run', script(cwd, 's1.txt', 'díra 6 skrz v 10 10'), '--live');
      ok(r1.code === 0 && (await until(async () => (await doc(p))?.n === 2)), 'běh 1 --live: díra agenta se člověku objeví');
      // člověk mezi běhy změní rozměr klikáním: strom → pole → Enter (tady API panelu formuláře)
      await p.evaluate(() => window.mcad.run('kvádr 10 20 30 v 80 0 0'));
      await until(async () => (await doc(p))?.n === 3);
      await sleep(800);
      const r2 = await mn(cwd, 'run', script(cwd, 's2.txt', 'zaoblení 1'), '--live');
      ok(r2.code === 0 && /feat=4/.test(r2.out) && (await until(async () => (await doc(p))?.n === 4)), 'běh 2 --live: navázal na změnu člověka (4 prvky), nic se neztratilo');
      const m = await mcp(folder('4m'));
      const mj = await m.tool('live', { action: 'join', link: url, name: 'Agent MCP' });
      const mr = await m.tool('run', { script: 'díra 5 skrz v 30 10' });
      ok(!mj.isError && !mr.isError && (await until(async () => (await doc(p))?.n === 5)), 'agent MCP: live join + run → změna u člověka');
      await m.tool('live', { action: 'end' });
      await m.close();
      // telefon: živý odkaz vložený do „Otevřít sdílený dokument“ nabídne připojení; QR obrázek v dialogu připojení
      const t = await open(await ctxOf(PHONE), `${BASE}/cad`);
      await start(t);
      await menu(t, /^Otevřít sdílený dokument/);
      await t.locator('[data-qr-file]').last().setInputFiles(path.join(cwd, 'qr.png'));
      await joinAs(t, 'Telefon');
      ok(await until(async () => (await doc(t))?.name === 'Páka'), 'telefon: obrázek QR živé relace → připojen, vidí Páku');
      await t.screenshot({ path: path.join(S, '4-telefon.png') });
      await t.context().close();
      const e = await mn(cwd, 'live', 'end');
      ok(e.code === 0 && (await p.evaluate(() => window.mcadLive.status())) === 'live', 'agent odešel, relace člověka běží dál');
      const p5 = await open(await ctxOf(PHONE), `${BASE}/cad`);
      await start(p5);
      await menu(p5, /^Připojit se k živé relaci/);
      await p5.locator('[data-live-join]').getByLabel('Vaše jméno').fill('Druhý');
      await p5.locator('[data-live-join] [data-qr-file]').setInputFiles(path.join(cwd, 'qr.png'));
      ok(await until(async () => (await doc(p5))?.name === 'Páka'), 'menu Soubor › Připojit se k živé relaci › Obrázek QR kódu');
      await p5.context().close();
      await ctx.close();
    }
    ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 3).join(' | ')}`);
  } catch (e) {
    ok(false, e.stack || String(e));
    for (const c of b.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: path.join(S, `chyba-${i}.png`) }).catch(() => {});
  } finally {
    for (const d of ['3', '4']) {
      try { process.kill(JSON.parse(fs.readFileSync(path.join(S, d, '.mcad-live/hold.json'))).pid); } catch { /* neběží */ }
    }
    await b.close();
    st.close();
  }
  process.exit();
})();
