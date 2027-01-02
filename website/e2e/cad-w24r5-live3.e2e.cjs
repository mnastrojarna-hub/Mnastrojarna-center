// Vlna 24, kolo 5 (K13) – živý odkaz, etapa 3: výpadky a nouzový režim, verze, otisk geometrie, telefon, agent.
//   Server: `next start` (E2E_NEXT, výchozí :3792) + skutečný store.php (php -S, :3794) za místní proxy (:3793) – stejný původ
//   jako na hostingu (/cad/share/ = PHP, zbytek = Next). Supabase Realtime nahrazuje e2e/lib/mistni-sit.cjs – ven nejde nic.
//   PHP-NOUZE  B nemá Supabase (WebSocket blokovaný) → připojí se přes store.php (obálka pozvánky + průběžný snímek ze slotu),
//              stav „omezené spojení“; A je v souběhu (dual); změny oběma směry, měřené zpoždění.
//   L8 + L10   C = telefon (Pixel 7) k úpravám: změní rozměr v GUI (strom → formulář), pak offline ~12 s: šedá „offline“,
//              C i A dál upravují různé prvky → po obnovení zelená, slito bez ztráty (u všech).
//   VERZE      D s jinou verzí aplikace → výzva k obnovení u D i u A.
//   OTISK      E spočítá týž model jinak (podvržený objem) → ⚠ u E i u A s hodnotami; po odchodu E zmizí.
//   L5         F: konzole `živě připojit <odkaz> jako "Robot"` → A vidí Robota; Robot změní model → všichni; `živě stav`, `živě odejít`.
//   L10        A zavře kartu → G se připojí bez zakladatele (obálka ze slotu) a má celý stav.
// Spuštění: E2E_NEXT=http://localhost:3792 node e2e/cad-w24r5-live3.e2e.cjs <složka>
const { chromium, devices } = require('playwright');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const NEXT = new URL(process.env.E2E_NEXT || 'http://localhost:3792');
const PHP_PORT = Number(process.env.E2E_PHP_PORT || 3794);
const PROXY_PORT = Number(process.env.E2E_PROXY_PORT || 3793);
const BASE = `http://localhost:${PROXY_PORT}`;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SOFT = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : NaN; };
const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'Nouzový díl', material: 'ocel',
  features: [
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'b2', name: 'Kvádr 2', type: 'box', size: [10, 10, 10], position: [60, 0, 0], centered: false, mode: 'new' },
  ],
};

/* ── store.php (php -S) a proxy se stejným původem ── */
function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-live3-'));
  const www = path.join(root, 'www');
  fs.mkdirSync(path.join(www, 'cad', 'share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(__dirname, '..', 'public', 'cad', 'share', f), path.join(www, 'cad', 'share', f));
  const proc = spawn(process.env.MN_SHARE_PHP || 'php', ['-S', `127.0.0.1:${PHP_PORT}`, '-t', www], { env: { ...process.env, PHP_CLI_SERVER_WORKERS: '8', MN_SHARE_RATE: '5000' }, stdio: 'ignore', detached: true });
  // PHP má pomocné procesy: ukončí se celá skupina, i když zkoušku někdo zastaví
  const stop = () => { try { process.kill(-proc.pid, 'SIGTERM'); } catch { /* už skončil */ } };
  process.on('exit', stop);
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(1));
  return { proc, root, stop };
}
function startProxy() {
  const srv = http.createServer((req, res) => {
    const toPhp = req.url.startsWith('/cad/share/');
    const opts = { host: '127.0.0.1', port: toPhp ? PHP_PORT : Number(NEXT.port || 80), method: req.method, path: req.url, headers: req.headers };
    const up = http.request(opts, (r) => {
      res.writeHead(r.statusCode || 502, r.headers);
      r.pipe(res);
    });
    up.on('error', () => { try { res.writeHead(502); res.end(); } catch { /* */ } });
    req.pipe(up);
  });
  return new Promise((resolve) => srv.listen(PROXY_PORT, '127.0.0.1', () => resolve(srv)));
}

/* ── prohlížeče ── */
// B bez Supabase: WebSocket na *.supabase.co hned selže (jako zablokovaná služba / síť bez WebSocketů)
const BLOCK_WS = () => {
  const Real = window.WebSocket;
  window.WebSocket = function (url, p) {
    if (String(url).includes('supabase.co')) {
      const fake = { readyState: 3, send() {}, close() {}, addEventListener() {}, removeEventListener() {}, onopen: null, onclose: null, onerror: null, onmessage: null, url: String(url) };
      setTimeout(() => { try { fake.onerror && fake.onerror(new Event('error')); } catch { /* */ } try { fake.onclose && fake.onclose({ code: 1006, reason: 'blocked', wasClean: false }); } catch { /* */ } }, 20);
      return fake;
    }
    return new Real(url, p);
  };
  window.WebSocket.CONNECTING = 0; window.WebSocket.OPEN = 1; window.WebSocket.CLOSING = 2; window.WebSocket.CLOSED = 3;
};
async function openCad(b, ctxOpts, url, name, init) {
  const ctx = await b.newContext(ctxOpts);
  await ctx.addInitScript(([n, ls]) => { try { localStorage.setItem('mn-cad-live-name', n); for (const [k, v] of Object.entries(ls || {})) localStorage.setItem(k, v); } catch { /* */ } }, [name, init?.ls || {}]);
  if (init?.blockSupabase) await ctx.addInitScript(BLOCK_WS);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  return { p, ctx, errs };
}
const live = (p) => p.waitForFunction(() => window.mcadLive?.status() === 'live', null, { timeout: 120000 });
const sizeOf = (p, id) => p.evaluate((id) => { try { return window.mcad.getDocument().features.find((f) => f.id === id)?.size ?? null; } catch { return null; } }, id);
const waitSize = (p, id, k, v, ms = 30000) => p.waitForFunction(([id, k, v]) => { try { return window.mcad.getDocument().features.find((f) => f.id === id)?.size?.[k] === v; } catch { return false; } }, [id, k, v], { timeout: ms, polling: 10 }).then(() => true).catch(() => false);
const run = (p, t) => p.evaluate((t) => window.mcad.run(t), t);
/** zpoždění změny src → dst: od příkazu po dokument u příjemce (stejné hodiny stroje) */
async function latency(src, dst, id, k, v) {
  await dst.evaluate(() => { window.__seenAt = 0; });
  const w = dst.waitForFunction(([id, k, v]) => { let s = null; try { s = window.mcad.getDocument().features.find((f) => f.id === id)?.size?.[k]; } catch { /* */ } if (s === v) { window.__seenAt = window.__seenAt || Date.now(); return true; } return false; }, [id, k, v], { timeout: 40000, polling: 5 });
  const at = await src.evaluate(([id, k, v]) => { const t = Date.now(); void window.mcad.run(`upravit "${id === 'b1' ? 'Kvádr 1' : 'Kvádr 2'}" size.${k}=${v}`); return t; }, [id, k, v]);
  await w;
  return (await dst.evaluate(() => window.__seenAt)) - at;
}

(async () => {
  const php = startPhp();
  const proxy = await startProxy();
  await sleep(600);
  const ping = await fetch(BASE + '/cad/share/?ping').then((r) => r.text()).catch((e) => String(e));
  ok(/"ok":true/.test(ping), `store.php za proxy odpovídá (${ping.slice(0, 60)})`);
  const bA = mistniSit(await chromium.launch({ args: GL }));
  const bR = mistniSit(await chromium.launch({ args: SOFT }));
  try {
    // ── A: zakladatelka ──
    const { p: A, errs: errA } = await openCad(bA, { viewport: { width: 1400, height: 880 } }, BASE + '/cad', 'Jana');
    const cont = A.getByText('Pokračovat v práci');
    if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
    await run(A, JSON.stringify(DOC));
    await A.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    await A.locator('[data-share-cta]').first().click();
    await A.locator('[data-share-live]').click();
    await A.locator('[data-live-invite="view"] [data-live-url]').waitFor({ timeout: 30000 });
    const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
    const viewUrl = await A.locator('[data-live-invite="view"] [data-live-url]').inputValue();
    await A.locator('[data-live-btn="invite"]').click();
    ok(editUrl.startsWith(BASE + '/l#'), `A: relace založena, pozvánky ${editUrl} · ${viewUrl}`);
    // obálky pozvánek ve slotech store.php (pozdě příchozí bez zakladatele)
    await sleep(1500);
    const slots = fs.readdirSync(path.join(php.root, 'www', 'cad', 'share')).join(' ');
    console.log(`# store.php: ${slots}`);

    // ── PHP-NOUZE: B bez Supabase ──
    const tB = Date.now();
    const { p: B, errs: errB } = await openCad(bR, { viewport: { width: 1280, height: 800 } }, editUrl, 'Petr', { blockSupabase: true });
    await live(B);
    const joinB = Date.now() - tB;
    await B.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    await B.waitForFunction(() => window.mcadLive.conn() === 'limited', null, { timeout: 30000 }).catch(() => {});
    const bInfo = await B.evaluate(() => ({ conn: window.mcadLive.conn(), modes: window.mcadLive.modes(), via: window.mcadLive.viaStore(), stats: window.mcadLive.stats() }));
    ok(bInfo.conn === 'limited' && Object.values(bInfo.modes).includes('fallback'), `PHP-NOUZE: B bez Supabase připojen přes store.php – stav „omezené spojení“ (${JSON.stringify(bInfo.modes)}, obálka ze slotu: ${bInfo.via}, ${joinB} ms vč. načtení CADu)`);
    ok(await B.locator('[data-live-conn="limited"]').first().isVisible().catch(() => false), 'PHP-NOUZE: B – tečka spojení „omezené spojení“ (nouzový režim) v panelu');
    await B.screenshot({ path: S + 'b-limited.png' });
    await A.waitForFunction(() => window.mcadLive.peers().some((p) => p.name === 'Petr'), null, { timeout: 30000 });
    await A.waitForFunction(() => Object.values(window.mcadLive.modes()).includes('dual'), null, { timeout: 20000 }).catch(() => {});
    const aModes = await A.evaluate(() => ({ conn: window.mcadLive.conn(), modes: window.mcadLive.modes() }));
    ok(aModes.conn === 'online' && Object.values(aModes.modes).includes('dual'), `PHP-NOUZE: A vidí Petra, sama online, místnost v souběhu Supabase + PHP (${JSON.stringify(aModes.modes)})`);
    const latAB = [];
    const latBA = [];
    for (let i = 1; i <= 4; i++) {
      latAB.push(await latency(A, B, 'b1', 0, 40 + i));
      await sleep(300);
      latBA.push(await latency(B, A, 'b2', 0, 10 + i));
      await sleep(300);
    }
    ok(latAB.every((x) => x > 0 && x < 8000) && latBA.every((x) => x > 0 && x < 8000), `PHP-NOUZE: změny oběma směry – A→B (Supabase→PHP) medián ${q(latAB, 0.5)} ms (max ${q(latAB, 1)}), B→A (PHP) medián ${q(latBA, 0.5)} ms (max ${q(latBA, 1)})`);

    // ── L8: telefon (Pixel 7) upravuje v GUI ──
    const { p: C, ctx: ctxC, errs: errC } = await openCad(bR, { ...devices['Pixel 7'] }, editUrl, 'Eva');
    await live(C);
    await C.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    ok(await C.locator('[data-live-panel="mobile"]').isVisible(), 'L8: telefon – živý panel jako spodní lišta');
    const mobBtns = await C.locator('[data-live-panel="mobile"] [data-live-btn]').count();
    ok(mobBtns === 4, `L8: spodní lišta má 4 funkce pod palcem (${mobBtns})`);
    // strom prvků → Kvádr 2 → pole Délka → 17
    let guiOk = false;
    try {
      const row = C.locator('[data-feature-row="b2"]').first();
      if (!(await row.isVisible().catch(() => false))) {
        const opener = C.locator('button[aria-label="Správce historie"]').first();
        if (await opener.isVisible().catch(() => false)) await opener.tap();
      }
      await row.tap({ timeout: 8000 });
      await sleep(600);
      const n = await C.evaluate(() => {
        const ins = [...document.querySelectorAll('input')].filter((i) => i.offsetParent && i.type !== 'checkbox' && String(i.value).replace(',', '.') === '14');
        ins.forEach((i, k) => i.setAttribute('data-e2e-fld', String(k)));
        return ins.length;
      });
      if (n) {
        const inp = C.locator('[data-e2e-fld="0"]');
        await inp.tap();
        await inp.fill('17');
        await inp.press('Enter');
        guiOk = await waitSize(A, 'b2', 0, 17, 20000);
      }
    } catch (e) { console.log('# L8 GUI:', e.message); }
    await C.screenshot({ path: S + 'c-phone-edit.png' });
    ok(guiOk && (await waitSize(B, 'b2', 0, 17, 20000)), 'L8: Eva na telefonu změnila v GUI Kvádr 2 (délka 14 → 17) → vidí Jana i Petr (nouzový režim)');

    // ── L10: telefon offline ~12 s, oba upravují různé prvky ──
    const states = [];
    const watchC = setInterval(async () => { try { const s = await C.evaluate(() => window.mcadLive.conn()); if (states[states.length - 1] !== s) states.push(s); } catch { /* */ } }, 150);
    // Stroj příkazů se stahuje po startu na pozadí; výpadek pár vteřin po otevření stránka přečká jen čekáním na síť (řekne to).
    // Tady se zkouší práce bez sítě, proto se počká, až se přestanou stahovat části programu.
    let parts = -1;
    for (let i = 0, still = 0; i < 60 && still < 4; i++) {
      await sleep(1000);
      const n = await C.evaluate(() => performance.getEntriesByType('resource').filter((x) => /_next\/static/.test(x.name)).length);
      still = n === parts ? still + 1 : 0;
      parts = n;
    }
    await ctxC.setOffline(true);
    const offOk = await C.waitForFunction(() => window.mcadLive.conn() === 'offline', null, { timeout: 15000 }).then(() => true).catch(() => false);
    ok(offOk && (await C.locator('[data-live-conn="offline"]').first().isVisible().catch(() => false)), 'L10: telefon bez sítě → šedá „offline“, pracuje se dál');
    await run(C, 'upravit "Kvádr 2" size.1=77');
    await run(A, 'upravit "Kvádr 1" size.2=33');
    await sleep(12000);
    ok((await sizeOf(C, 'b2'))[1] === 77 && (await sizeOf(C, 'b1'))[2] !== 33 && (await sizeOf(A, 'b2'))[1] !== 77, 'L10: během výpadku má každý svou změnu (telefon Y = 77, Jana Z = 33)');
    const tOn = Date.now();
    await ctxC.setOffline(false);
    const merged = (await Promise.all([A, B, C].map((p) => Promise.all([waitSize(p, 'b2', 1, 77, 40000), waitSize(p, 'b1', 2, 33, 40000)])))).flat().every(Boolean);
    const tMerge = Date.now() - tOn;
    await C.waitForFunction(() => window.mcadLive.conn() === 'online', null, { timeout: 30000 }).catch(() => {});
    clearInterval(watchC);
    ok(merged, `L10: po obnovení slito u všech bez ztráty (telefon Y = 77 i Jana Z = 33) za ${tMerge} ms`);
    ok(states.includes('offline') && states[states.length - 1] === 'online', `L10: stav telefonu ${states.join(' → ')}`);
    await C.screenshot({ path: S + 'c-back-online.png' });

    // ── VERZE ──
    const { p: D, ctx: ctxD } = await openCad(bR, { viewport: { width: 1100, height: 760 } }, viewUrl, 'Karel', { ls: { 'mcad-live-build': '1:jina-verze' } });
    await live(D);
    const vD = await D.locator('[data-live-version]').first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
    const vA = await A.locator('[data-live-version]').first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
    const vt = vA ? await A.locator('[data-live-version]').first().innerText() : '';
    ok(vD && vA && /Karel/.test(vt), `VERZE: jiná verze aplikace → výzva k obnovení u Karla i u Jany („${vt.replace(/\s+/g, ' ').slice(0, 90)}“)`);
    await D.screenshot({ path: S + 'd-version.png' });
    await A.evaluate(() => document.querySelector('[data-live-version]') && 0);
    await ctxD.close();

    // ── OTISK ──
    const { p: E, ctx: ctxE } = await openCad(bR, { viewport: { width: 1100, height: 760 } }, viewUrl, 'Olga', { ls: { 'mcad-live-fp-skew': '0.01' } });
    await live(E);
    await E.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    const fE = await E.locator('[data-live-fp-warn]').first().waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
    const fA = await A.locator('[data-live-fp-warn]').first().waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
    const fText = fA ? await A.locator('[data-live-fp-warn]').first().innerText() : '';
    const fps = await A.evaluate(() => ({ me: window.mcadLive.fp(), warn: window.mcadLive.fpWarn() }));
    ok(fE && fA && /Olga/.test(fText) && /objem/.test(fText), `OTISK: týž model spočítaný jinak → ⚠ u Olgy i u Jany („${fText.replace(/\s+/g, ' ').slice(0, 120)}“)`);
    ok((await B.locator('[data-live-fp-warn]').count()) === 0 || !(await B.locator('[data-live-fp-warn]').first().getAttribute('data-live-fp-warn').then((x) => /Jana|Eva/.test(x || ''))), `OTISK: Petr (stejný výsledek) nesouhlas s Janou ani Evou nehlásí; otisk Jany ${JSON.stringify(fps.me)}`);
    await A.screenshot({ path: S + 'a-fp-warn.png' });
    await ctxE.close();
    const fGone = await A.waitForFunction(() => !document.querySelector('[data-live-fp-warn]'), null, { timeout: 30000 }).then(() => true).catch(() => false);
    ok(fGone, 'OTISK: po odchodu Olgy upozornění zmizí');

    // ── L5: agent z konzole ──
    const { p: F, ctx: ctxF } = await openCad(bR, { viewport: { width: 1100, height: 760 } }, BASE + '/cad', 'Agent');
    const contF = F.getByText('Pokračovat v práci');
    if (await contF.isVisible({ timeout: 1500 }).catch(() => false)) await contF.click();
    const t5 = Date.now();
    const outJoin = await run(F, `živě připojit ${editUrl} jako "Robot"`);
    const tJoin5 = Date.now() - t5;
    ok(/^✓ .*Robot/.test(outJoin) && /Jana \(zakladatel\)/.test(outJoin) && (await F.evaluate(() => window.mcadLive.status())) === 'live', `L5: konzole „živě připojit … jako "Robot"“ → ${outJoin.split('\n')[0].slice(0, 140)} (${tJoin5} ms)`);
    await A.waitForFunction(() => window.mcadLive.peers().some((p) => p.name === 'Robot' && p.role === 'edit'), null, { timeout: 20000 });
    await F.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 30000 });
    const wsA = JSON.stringify(await A.evaluate(() => window.mcadLive.workspace()));
    await F.waitForFunction((w) => JSON.stringify(window.mcadLive.workspace()) === w, wsA, { timeout: 20000 }).catch(() => console.log('# L5: Robot – plocha se liší od Jany'));
    await sleep(500);
    const tR = Date.now();
    const outR = await run(F, 'upravit "Kvádr 1" size.0=66');
    const agentSeen = (await Promise.all([A, B, C].map((p) => waitSize(p, 'b1', 0, 66, 20000)))).every(Boolean);
    if (!agentSeen) console.log('# L5 diag:', outR.split('\n').slice(0, 3).join(' | '), JSON.stringify(await Promise.all([A, B, C, F].map((p) => sizeOf(p, 'b1')))), JSON.stringify(await F.evaluate(() => window.mcadLive.stats())));
    ok(agentSeen, `L5: Robot změnil Kvádr 1 (X = 66) → vidí Jana, Petr (PHP) i Eva (telefon) (${Date.now() - tR} ms vč. výpočtu)`);
    const st = await run(F, 'živě stav');
    ok(/^= role=edit .*účastníci=\d/.test(st) && /Robot/.test(st), `L5: „živě stav“ → ${st.slice(0, 140)}`);
    const out = await run(F, 'živě odejít');
    ok(/^✓ /.test(out), `L5: „živě odejít“ → ${out}`);
    const gone = await A.waitForFunction(() => !window.mcadLive.peers().some((p) => p.name === 'Robot'), null, { timeout: 20000 }).then(() => true).catch(() => false);
    ok(gone, 'L5: Robot z účastníků zmizel, relace běží dál');
    await ctxF.close();

    // ── L10: zakladatelka zavře kartu → pozdě příchozí bez ní ──
    await sleep(6500); // průběžný snímek (po 5 s klidu)
    await A.context().close();
    await B.waitForFunction(() => !window.mcadLive.peers().some((p) => p.role === 'owner'), null, { timeout: 30000 }).catch(() => {});
    const tG = Date.now();
    const { p: G } = await openCad(bR, { viewport: { width: 1100, height: 760 } }, viewUrl, 'Vilém');
    await live(G);
    const want = JSON.stringify(await B.evaluate(() => window.mcad.getDocument().features.map((f) => [f.id, f.size])));
    const gOk = await G.waitForFunction((w) => JSON.stringify(window.mcad.getDocument().features.map((f) => [f.id, f.size])) === w, want, { timeout: 60000 }).then(() => true).catch(() => false);
    if (!gOk) console.log('# L10 diag: G', JSON.stringify(await G.evaluate(() => window.mcad.getDocument().features.map((f) => [f.id, f.size]))), 'B', want);
    const gInfo = await G.evaluate(() => ({ via: window.mcadLive.viaStore(), peers: window.mcadLive.peers().map((p) => p.name + ':' + p.role) }));
    ok(gOk && gInfo.via, `L10: zakladatelka pryč → Vilém se připojil (obálka ze slotu: ${gInfo.via}) a má celý stav jako Petr ${want} (${Date.now() - tG} ms vč. načtení CADu; ${gInfo.peers.join(', ')})`);
    await G.screenshot({ path: S + 'g-late.png' });
    const errsAll = [...errA, ...errB, ...errC].filter((e) => !/ResizeObserver|WebGL|webgl/i.test(e));
    ok(errsAll.length === 0, `bez chyb stránky (${errsAll.slice(0, 3).join(' | ')})`);
  } catch (e) {
    ok(false, 'výjimka: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  } finally {
    await bA.close().catch(() => {});
    await bR.close().catch(() => {});
    proxy.close();
    php.stop();
    fs.rmSync(php.root, { recursive: true, force: true });
  }
})();
