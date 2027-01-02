// Vlna 27, PL26-01 / PL26-08 – vzdálený MCP server celou cestou: klient MCP → předání PHP (/mcp) → server (svazek cad/mcp/server.mjs)
// → odkaz → člověk ho otevře v MCADu → skript se sám přepočítá → asistent dostane výsledek nástrojem `stav`.
//  A  počítač: 3D deska, model v záložce, protokol, výsledek zpět, F5 skript znovu nespustí, soubory jen tlačítkem
//  B  telefon: 2D výkres, tlačítka ≥ 44 px, nic nepřetéká
//  C  odkaz s celým skriptem v sobě (úložiště neběží), chybný skript, vypršelý odkaz, zakázané příkazy z podvrženého odkazu
//  E  chybný skript s `ukázat chybu`: asistent dostane příčinu, souřadnice a obrázek s kroužkem (ZV28-08)
//  V  závěr výpočtu: neprošel / prošel s otevřenými body / prošel v okně i nástroji stav, nevyhovující díl není chyba programu
//  D  stránka pro asistenty cs / en / de: stav serveru (běží i neběží), adresa, podmínky, telefon
// Bez příkazu php se místo PHP použije úložiště v paměti a předání se vynechá.
// Spuštění: E2E_BASE=http://127.0.0.1:4044 [ONLY=A,B] node e2e/cad-w27-mcp.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const S = (process.argv[2] || '/tmp/e2e-w27-mcp').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack.slice(0, 1500) : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w27-mcp: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4044').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const on = (x) => !ONLY || ONLY.has(x);
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const WEB = path.join(__dirname, '..', 'public');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const HEAVY = (k) => `nový díl "Těžký ${k}"\nkvádr ${300 + k} 200 80\ndíra 20 skrz v 30 30\npole 7 rozteč 40 směr X 4 rozteč 35 směr Y\nzaoblit 3 hrany horní\nvýkres auto\nvýkres dokótovat`;
const BALL = 'nový díl "Kulička"\nkoule 5\nmateriál 1.3505\nčíslo "K-04"\nvýkres auto\nvýkres dokótovat';
const NEST = `nový díl "Pouzdro"\nválec 20 25\ndíra 12 skrz v 0 0\nmateriál 1.2842\nnový díl "Kroužek"\nválec 30 5\ndíra 20 skrz v 0 0\nmateriál 1.2842\nnová sestava "Vložka"\nvložit "Pouzdro" ukotvit\nvložit "Kroužek" v 0 0 25\nnová sestava "Blok"\nvložit "Vložka" ukotvit\nnová sestava "Celek"\nvložit "Blok" ukotvit\nvložit "Blok" v 120 0 0\nzáložka "Pouzdro"\nvýkres auto\nzáložka "Vložka"\nvýkres připojit díly\nzavřít záložku "Pouzdro"\nzavřít záložku "Kroužek"\nzáložka "Celek"\nvýkres připojit díly`;

(async () => {
  const hasPhp = spawnSync('php', ['-r', "echo extension_loaded('curl')?1:0;"], { encoding: 'utf8' }).stdout === '1';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w27-mcp-'));
  let phpPort = 0;
  // svazek serveru ze sestavení, které se zkouší
  const bundle = path.join(tmp, 'server.mjs');
  const res = await fetch(`${BASE}/cad/mcp/server.mjs`);
  ok(res.ok, `svazek serveru je součástí webu (${res.status})`);
  fs.writeFileSync(bundle, Buffer.from(await res.arrayBuffer()));
  const { makeServer } = await import(pathToFileURL(bundle).href);
  const free = () => new Promise((r) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  phpPort = await free();
  const phpOrigin = `http://127.0.0.1:${phpPort}`;
  const handle = makeServer({ version: 'e2e', site: phpOrigin, reportUrl: null });
  const srv = http.createServer(async (q, s) => {
    const c = []; for await (const x of q) c.push(x);
    const r = await handle(new Request(`http://127.0.0.1${q.url}`, { method: q.method, headers: q.headers, ...(q.method === 'POST' ? { body: Buffer.concat(c) } : {}) }));
    s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const direct = `http://127.0.0.1:${srv.address().port}/functions/v1/mcad-mcp`;
  let php = null;
  const slots = new Map();
  let mem = null;
  if (hasPhp) {
    fs.mkdirSync(path.join(tmp, 'www/cad/share'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'www/mcp-predani'));
    for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(WEB, 'cad/share', f), path.join(tmp, 'www/cad/share', f));
    fs.copyFileSync(path.join(WEB, 'mcp-predani/index.php'), path.join(tmp, 'www/mcp-predani/index.php'));
    fs.writeFileSync(path.join(tmp, 'router.php'), "<?php $p=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH); if(preg_match('#^/mcp/?$#',$p)){require __DIR__.'/www/mcp-predani/index.php';return true;} if(strpos($p,'/cad/share/')===0){chdir(__DIR__.'/www/cad/share');require __DIR__.'/www/cad/share/index.php';return true;} return false;");
    php = spawn('php', ['-S', `127.0.0.1:${phpPort}`, '-t', path.join(tmp, 'www'), path.join(tmp, 'router.php')], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '6', MN_MCP_TARGET: direct, MN_MCP_REPORT: 'http://127.0.0.1:9/', MN_MCP_DATA: path.join(tmp, 'mcp-data') } });
  } else {
    console.log('php s curl není – úložiště v paměti, předání PHP vynecháno');
    mem = http.createServer(async (q, s) => {
      const c = []; for await (const x of q) c.push(x);
      const t = new URL(q.url, 'http://x').searchParams.get('t');
      if (q.method === 'POST') { slots.set(t, Buffer.concat(c)); return s.end('{"ok":true}'); }
      const v = slots.get(t); s.writeHead(v ? 200 : 404); s.end(v);
    }).listen(phpPort, '127.0.0.1');
  }
  for (let i = 0; i < 200; i++) { try { await fetch(phpOrigin + '/cad/share/?ping'); break; } catch { await wait(50); } }
  const MCP = hasPhp ? `${phpOrigin}/mcp` : direct;
  let id = 0;
  const tool = async (name, args) => {
    const r = await fetch(MCP, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }) });
    const j = await r.json();
    if (!j.result) throw new Error(JSON.stringify(j).slice(0, 500));
    return { ...j.result, text: j.result.content.filter((x) => x.type === 'text').map((x) => x.text).join('\n') };
  };
  const br = mistniSit(await chromium.launch());
  let serverUp = true;
  let storeUp = true;
  const open = async (opt = {}) => {
    const c = await br.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...opt });
    const p = await c.newPage();
    p.on('pageerror', (e) => ok(false, 'chyba stránky: ' + String(e).slice(0, 300)));
    p.downloads = 0; p.on('download', () => p.downloads++);
    const forward = async (route) => {
      const q = route.request(); const u = new URL(q.url());
      if (/\/cad\/share\//.test(u.pathname) && !storeUp) return route.fulfill({ status: 503, body: '' });
      if (/^\/mcp/.test(u.pathname)) {
        if (!serverUp) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"relay":true,"error":"http-404"}' });
        if (!hasPhp) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      }
      const h = { ...q.headers() }; delete h.host; delete h['content-length']; if (h.origin) h.origin = phpOrigin; if (h.referer) delete h.referer;
      const r = await fetch(phpOrigin + u.pathname + u.search, { method: q.method(), headers: h, body: ['GET', 'HEAD'].includes(q.method()) ? undefined : q.postDataBuffer() || undefined });
      return route.fulfill({ status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => !/^(content-encoding|transfer-encoding|content-length)$/.test(k))), body: Buffer.from(await r.arrayBuffer()) });
    };
    await p.route(/\/cad\/share\/(\?|$)/, forward);
    await p.route(/\/mcp(\?|$)/, forward);
    return p;
  };
  // server vydává odkaz na web z `site` – otevře se totéž na zkoušeném sestavení
  const toBase = (url) => BASE + new URL(url).pathname + new URL(url).hash;
  const dlg = '[data-script-link]';
  const done = (p, ms = 180000) => p.waitForSelector(`${dlg}[data-script-link="done"], ${dlg}[data-script-link="lost"]`, { timeout: ms });

  if (on('E')) {
    console.log('— E místo chyby');
    const op = await tool('otevrit', { script: 'nový díl "Zkusebni deska"\nkvádr 40 30 10\nzkosit 7\nukázat chybu', title: 'Zkusebni deska', lang: 'cs' });
    const p = await open();
    await p.goto(toBase(op.structuredContent.url), { waitUntil: 'load' });
    await done(p);
    await p.waitForSelector(`${dlg}[data-script-sent]`, { timeout: 20000 });
    ok(/obrázek místa chyby/.test(await p.locator(dlg).innerText()), 'stránka řekne, že asistent dostal i obrázek');
    const r = await tool('stav', { code: op.structuredContent.code, lang: 'cs' });
    const img = r.content.find((x) => x.type === 'image');
    ok(/featurefix .*max=4\.9/.test(r.text) && /no=1 code=feature\.failed .*at=/.test(r.text), 'stav: největší hodnota a souřadnice ' + r.text.slice(0, 700));
    ok(!!img && img.mimeType === 'image/png' && Buffer.from(img.data, 'base64').length > 5000, 'stav: obrázek s kroužkem');
    if (img) fs.writeFileSync(S + 'E-misto.png', Buffer.from(img.data, 'base64'));
    await p.context().close();
  }

  if (on('V')) {
    console.log('— V závěr výpočtu: neprošel / otevřené body / prošel');
    const deska = 'nový díl "Zkusebni deska"\nkvádr 100 20 3\nmateriál S355';
    const calc = 'pevnost podpora -X síla +X 0 0 -5000';
    for (const [what, script, want, head] of [
      ['díl nevydrží, výpočet je poslední řádek', `${deska}\n${calc}`, 'open', /^⚠/],
      ['přísný běh se u závěru zastavil a zbytek neprovedl', `${deska}\n${calc}\nkvádr 5 5 5`, 'failed', /^✗/],
      ['bez výhrad', deska, 'passed', /^✓/],
    ]) {
      const o2 = await tool('otevrit', { script, title: 'Zkusebni deska', lang: 'cs' });
      const q = await open();
      await q.goto(toBase(o2.structuredContent.url), { waitUntil: 'load' });
      await done(q);
      await q.waitForSelector(`${dlg}[data-script-sent]`, { timeout: 20000 });
      const shown = await q.locator(dlg).innerText();
      const v = await q.locator(dlg).getAttribute('data-script-verdict');
      const s2 = await tool('stav', { code: o2.structuredContent.code, lang: 'cs' });
      const c2 = s2.structuredContent;
      ok(v === want && c2.verdict === want && head.test(s2.text), `${what}: okno ${v}, stav ${c2.verdict} „${s2.text.split('\n')[0]}“`);
      if (want !== 'passed') ok(/ne chyba programu/.test(shown) && /ne chyba programu/.test(s2.text) && /změň návrh/.test(c2.next) && !/BLOKOVÁNO/.test(shown), `${what}: okno i stav říkají změnit návrh, ne hlásit`);
      await q.screenshot({ path: S + `V-${want}.png` });
      await q.context().close();
    }
  }

  if (on('A')) {
    console.log('— A počítač');
    const st = await tool('start', { kind: 'model', title: 'Zkusebni deska', lang: 'cs' });
    ok(/PRAVIDLA MCAD/.test(st.text) && st.structuredContent.verified === false, 'start: pravidla a vzor skriptu');
    const script = 'zakázka začít model "Zkusebni deska"\nnový díl "Zkusebni deska"\nkvádr 100 60 12\ndíra 9 skrz v 50 30\nexport step';
    const chk = await tool('kontrola_zapisu', { script, lang: 'cs' });
    ok(chk.structuredContent.syntax_ok, 'kontrola_zapisu: 0 chyb ' + chk.text.split('\n').slice(0, 4).join(' | '));
    const op = await tool('otevrit', { script, title: 'Zkusebni deska', lang: 'cs' });
    const url = op.structuredContent.url;
    ok(/\/cad#m=/.test(url) && op.content.some((x) => x.type === 'image'), 'otevrit: krátký odkaz a QR');
    ok((await tool('stav', { code: url, lang: 'cs' })).structuredContent.state === 'waiting', 'stav před otevřením: čeká na člověka');
    const p = await open();
    await p.goto(toBase(url), { waitUntil: 'load' });
    await done(p);
    ok(await p.locator(dlg).getAttribute('data-script-ok') === 'true', 'skript proběhl sám: ' + (await p.locator(dlg).innerText()).slice(0, 300).replace(/\n/g, ' | '));
    await p.screenshot({ path: S + 'A-dialog.png' });
    await p.waitForSelector(`${dlg}[data-script-sent]`, { timeout: 20000 });
    ok(await p.locator(dlg).getAttribute('data-script-sent') === 'true', 'výsledek odešel asistentovi');
    const r = await tool('stav', { code: op.structuredContent.code, lang: 'cs' });
    ok(r.structuredContent.state === 'done' && r.structuredContent.verified === false && /Zkusebni deska/.test(r.text), 'stav po otevření: skutečný výsledek, server ho nepotvrzuje jako ověřený');
    ok(/verified=0/.test(r.text) && !/verified=1/.test(r.text.split('\n').filter((l) => /^J /.test(l)).join()), 'hlavička serveru nikdy nehlásí ověřeno');
    ok(p.downloads === 0, 'soubor se sám nestáhl');
    const saveBtn = p.getByRole('button', { name: /^Uložit .*\.step$/ });
    ok(await saveBtn.count() === 1, 'STEP čeká na tlačítko Uložit');
    await saveBtn.click();
    for (let i = 0; i < 40 && !p.downloads; i++) await wait(100);
    ok(p.downloads === 1, 'po kliknutí se STEP stáhl');
    await p.getByRole('button', { name: 'Zobrazit model' }).click();
    ok(await p.locator(dlg).count() === 0, 'dialog zavřen');
    await wait(1500);
    const doc = await p.evaluate(() => window.mcad.getDocument());
    ok(doc.name === 'Zkusebni deska' && doc.features.length === 2, `model je v otevřené záložce (${doc.name}, ${doc.features.length} prvky)`);
    ok(!/#m=/.test(p.url()), 'kód odkazu nezůstal v adrese');
    await p.screenshot({ path: S + 'A-model.png' });
    await p.reload({ waitUntil: 'load' }); await wait(3000);
    ok(await p.locator(dlg).count() === 0, 'F5 skript znovu nespustí');
    await p.context().close();
  }
  if (on('B')) {
    console.log('— B telefon');
    const op = await tool('otevrit', { script: '2d nový "Ram" mm\n2d obdélník 0,0 120,80\n2d kružnice 60,40 10\n2d dimlinear 0,0 120,0 60,-12', title: 'Ram', lang: 'cs' });
    ok(!op.isError, 'otevrit 2D');
    const p = await open(PHONE);
    await p.goto(toBase(op.structuredContent.url), { waitUntil: 'load' });
    await done(p);
    ok(await p.locator(dlg).getAttribute('data-script-ok') === 'true', '2D skript proběhl v telefonu');
    await p.screenshot({ path: S + 'B-telefon.png' });
    const m = await p.evaluate(() => {
      const d = document.querySelector('[data-script-link]').closest('[data-modal-backdrop]');
      const r = [...d.querySelectorAll('button')].map((b) => ({ t: b.textContent.trim() || b.getAttribute('aria-label') || '', h: Math.round(b.getBoundingClientRect().height), b: b.getBoundingClientRect().bottom, w: b.getBoundingClientRect().right }));
      return { r, over: document.documentElement.scrollWidth - innerWidth, H: innerHeight, W: innerWidth };
    });
    ok(m.r.every((b) => b.h >= 40 && b.b <= m.H + 1 && b.w <= m.W + 1), 'tlačítka jsou celá na obrazovce a dost velká: ' + m.r.map((b) => `${b.t} ${b.h}`).join(', '));
    ok(m.over <= 0, 'stránka se nevodorovně neposouvá');
    await p.getByRole('button', { name: 'Zobrazit model' }).tap();
    await wait(2000);
    const n = await p.evaluate(() => { const d = window.mcad.getDocument(); return [d.name, d.draft ? d.draft.entities.length : -1]; });
    ok(n[0] === 'Ram' && n[1] >= 3, `2D výkres je otevřený (${n.join(', ')})`);
    await p.screenshot({ path: S + 'B-vykres.png' });
    await p.context().close();
  }
  if (on('E')) {
    console.log('— E dlouhá dávka (AU28): opakované smazání, soubory zvlášť, ztráty převodu, neúplné kolize');
    const go = async (title, script, look) => {
      const op = await tool('otevrit', { script, title, lang: 'cs' });
      const p = await open();
      await p.goto(toBase(op.structuredContent.url), { waitUntil: 'load' });
      await done(p);
      await p.waitForSelector(`${dlg}[data-script-sent]`, { timeout: 20000 });
      const r = await tool('stav', { code: op.structuredContent.code, lang: 'cs' });
      fs.writeFileSync(S + `E-${title}.txt`, r.text);
      if (look) { await p.keyboard.press('Escape'); r.seen = await look(p); }
      await p.context().close();
      return r;
    };
    const part = (n) => `nový díl "${n}"\nkvádr 60 40 10\ndíra 8 skrz v 20 20\nvýkres auto`;
    const a = await go('opakovani', `zakázka začít model "Z"\n${part('A')}\nsmazat "Díra 1"\nsmazat "Díra 1"\nuložit "a.mcad"\ndíra 5 skrz v 30 20\nuložit "a.mcad"`);
    ok(a.structuredContent.state === 'done' && !/✗ L/.test(a.text), 'AU28-17 plugin: druhé smazání téhož běh nezastaví');
    ok((a.text.match(/F mcad "a\.mcad"/g) || []).length === 1, 'AU28-01 plugin: dvakrát uložený soubor je v soupisu jednou');
    const k = await go('kolize', `${part('Deska')}\nnový díl "Kolík"\nválec 7,9 30\nnová sestava "S"\nvložit "Deska" ukotvit\nvložit "Kolík" v 20 20 -5\nvložit "Kolík" v 20 21 -5\nkolize limit 0,000001`);
    ok(/NENÍ hotová/.test(k.text) && /open=[1-9]/.test(k.text), 'AU28-16 plugin: asistent dostane chybějící dvojice');
    const x = await go('skript', `${part('C')}\nvýkres značka drsnost Ra 1,6 na Ø8\nexport skript "c"`);
    ok(/NENÍ úplná kopie/.test(x.text) && /drsnost/.test(x.text), 'AU28-12 plugin: asistent dostane nepřenesené položky');
    const f = await go('davka', `${part('A')}\nvýkres export pdf "a.pdf"\n${part('B')}\nvýkres tolerance a999 H7`);
    ok(/F pdf "a\.pdf".*own=ok/.test(f.text), 'AU28-02 plugin: platný soubor A zůstává platný i po chybě B');
    const g = await go('incident', `zakázka začít model "Z"\n${part('A')}\nvýkres export pdf "a.pdf"\nvýkres tolerance a999 H7\n${part('B')}\nvýkres export pdf "b.pdf"`);
    ok(!g.text.split('\n').some((l) => /drawing\.output-working/.test(l) && l.includes('"B"') && /není na listu/.test(l)), 'AU28-24 plugin: chyba dílu A není otevřeným bodem dílu B');
    const n = await go('podsestava', NEST, (p) => p.waitForFunction(() => window.mcad?.getDocument?.().name === 'Celek', null, { timeout: 20000 }).then(() => p.evaluate(() => {
      const parts = (l) => l.flatMap((c) => (c.source.kind === 'asm' ? parts(c.source.doc.components ?? []) : c.source.kind === 'part' ? [c.source.doc] : []));
      return parts(window.mcad.getDocument().components).filter((d) => d.name === 'Pouzdro').map((d) => (d.drawings ?? []).length);
    })));
    ok(JSON.stringify(n.seen) === '[1,1]', `AU28-31 plugin: list dílu v podsestavě je v obou výskytech celku ${JSON.stringify(n.seen)}`);
    // AU28-10: týž skript bez exportu a s exportem – rozdíl je cena exportu malého dílu
    const head = `zakázka začít model "Velká"\n${[0, 1, 2, 3, 4, 5].map(HEAVY).join('\n')}\n${BALL}`;
    const sec = (r) => +(/^.*MCAD\/1 .* t=([\d.]+)/m.exec(r.text) || [])[1];
    const b0 = await go('velka-bez', head);
    const b1 = await go('velka-export', `${head}\nexport step "kulicka.step"\nvýkres export pdf "kulicka.pdf"`);
    ok(/F step "kulicka\.step".*check=ok/.test(b1.text) && sec(b1) - sec(b0) < 15, `AU28-10 plugin: celý běh ${sec(b0)} s, s exportem malého dílu ${sec(b1)} s`);
    // AU28-11: asistent i člověk vědí o hotovém souboru dřív, než běh skončí
    const o = await tool('otevrit', { script: `nový díl "R"\nkvádr 20 20 20\nexport step "r.step"\n${[10, 11, 12, 13].map(HEAVY).join('\n')}`, title: 'hned', lang: 'cs' });
    const q = await open();
    await q.goto(toBase(o.structuredContent.url), { waitUntil: 'load' });
    await q.waitForSelector('[data-script-ready]', { timeout: 120000 });
    await q.screenshot({ path: S + 'E-hotovo-hned.png' });
    ok(await q.locator(dlg).getAttribute('data-script-link') === 'run' && /r\.step/.test(await q.locator('[data-script-ready]').innerText()), 'AU28-11 plugin: dialog ukáže hotový soubor za běhu');
    const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 20000 }), q.locator('[data-script-ready] button').first().click()]);
    ok(dl.suggestedFilename() === 'r.step' && await q.locator(dlg).getAttribute('data-script-link') === 'run', 'AU28-11 plugin: soubor jde uložit, než běh skončí');
    let mid;
    for (let i = 0; i < 40 && !/r\.step/.test(mid?.text ?? ''); i++) { mid = await tool('stav', { code: o.structuredContent.code, lang: 'cs' }); await wait(250); }
    fs.writeFileSync(S + 'E-hned.txt', mid.text);
    ok(mid.structuredContent.state === 'running' && mid.structuredContent.ok === false && /r\.step/.test(mid.text), 'AU28-11 plugin: asistent se o souboru dozví ve stavu „počítá“');
    await done(q);
    await q.waitForSelector(`${dlg}[data-script-sent="true"]`, { timeout: 20000 });
    ok((await tool('stav', { code: o.structuredContent.code, lang: 'cs' })).structuredContent.state === 'done', 'průběžná zpráva nepřepsala konečný výsledek');
    await q.context().close();
  }
  if (on('F')) {
    console.log('— F výpočet řemenového pohonu (RE28-04)');
    const op = await tool('calculate_belt_drive', { commands: 'řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB řemenice 140/224 délka 1600 c2 1.3\nřemenový pohon 30 kW otáčky 1440 na 685 profil 14M zuby 38/80 délka 1778 c2 1.9 šířka 55', lang: 'cs' });
    ok(op.structuredContent.status === 'link_ready', 'calculate_belt_drive vydá odkaz');
    const p = await open();
    await p.goto(toBase(op.structuredContent.url), { waitUntil: 'load' });
    await done(p);
    await p.waitForSelector(`${dlg}[data-script-sent]`, { timeout: 20000 });
    const r = await tool('stav', { code: op.structuredContent.code, lang: 'cs' });
    fs.writeFileSync(S + 'F-remen.txt', r.text);
    ok(/belts=5 .*verdict=ok/.test(r.text) && /calc=belt\.v state=verified/.test(r.text), 'asistent dostane 5 řemenů, předpětí i protokol');
    ok(/belt\.fail .*přenese jen .*chybí/.test(r.text) && /unverified=tension,mass/.test(r.text), 'nevyhovující šířka: o kolik chybí a co je neověřené');
    await p.context().close();
    const miss = await tool('calculate_belt_drive', { commands: 'řemenový pohon 5 kW otáčky 1450 na 720 osa 500', lang: 'cs' });
    ok(miss.structuredContent.status === 'needs_input' && /chybí profil řemene/.test(miss.text), 'bez profilu řekne hned, co chybí');
  }
  if (on('C')) {
    console.log('— C okraje');
    const p = await open();
    // rozdělaná práce člověka
    await p.goto(BASE + '/cad', { waitUntil: 'load' });
    await p.waitForFunction(() => !!window.mcad, null, { timeout: 60000 });
    await p.evaluate(() => window.mcad.run('nový díl "Moje prace"\nkvádr 10 20 30'));
    const b64 = (o) => { const b = Buffer.concat([Buffer.from([0]), Buffer.from(JSON.stringify(o))]); return Buffer.concat([require('crypto').createHash('sha256').update(b).digest().subarray(0, 6), b]).toString('base64url'); };
    const hashOpen = async (hash) => { const q = await open(); await q.goto(BASE + '/cad' + hash, { waitUntil: 'load' }); await done(q); const t = { state: await q.locator(dlg).getAttribute('data-script-link'), ok: await q.locator(dlg).getAttribute('data-script-ok'), sent: await q.locator(dlg).getAttribute('data-script-sent'), text: await q.locator(dlg).innerText(), q }; return t; };
    const bad = await hashOpen('#m=' + 'A'.repeat(22));
    ok(bad.state === 'lost' && /vypršel/.test(bad.text), 'neznámý kód: srozumitelné vysvětlení');
    await bad.q.context().close();
    // úložiště neběží: skript je celý v odkazu
    if (php) php.kill('SIGSTOP');
    storeUp = false;
    const handle2 = makeServer({ version: 'e2e', site: 'http://127.0.0.1:9', reportUrl: null });
    const inl = await (await handle2(new Request('http://x/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'otevrit', arguments: { script: 'nový díl "Vlozeny"\nkvádr 20 20 20', lang: 'cs' } } }) }))).json();
    if (php) php.kill('SIGCONT');
    const u = inl.result.structuredContent.url;
    ok(/#k=/.test(u), 'bez úložiště nese odkaz celý skript');
    const i = await hashOpen(new URL(u).hash);
    ok(i.state === 'done' && i.ok === 'true', 'vložený skript proběhl');
    await i.q.waitForFunction(() => document.querySelector('[data-script-link]').hasAttribute('data-script-sent'), null, { timeout: 30000 });
    ok(/zkopírujte mu protokol/.test(await i.q.locator(dlg).innerText()), 'člověk ví, že výsledek má poslat sám');
    await i.q.context().close();
    storeUp = true;
    // podvržený odkaz mimo server: zakázané příkazy zastaví i prohlížeč
    const evil = await hashOpen('#k=' + b64({ v: 1, script: 'nahlásit vyp\nkvádr 1 1 1', title: '<img src=x onerror=alert(1)>', lang: 'cs', at: Date.now() }));
    ok(evil.ok === 'false' && /nesmí/.test(evil.text), 'podvržený skript se zakázaným příkazem se neprovede: ' + evil.text.slice(0, 160).replace(/\n/g, ' | '));
    ok(await evil.q.locator(`${dlg} img, [data-modal-backdrop] img`).count() === 0, 'název z odkazu je jen text');
    await evil.q.context().close();
    // odkaz vložený do běžící aplikace: práce člověka zůstane
    const op = await tool('otevrit', { script: 'nový díl "Od asistenta"\nkvádr 5 5 5\ndíra 99 skrz v 200 200', lang: 'cs' });
    await p.evaluate((h) => { location.hash = h; }, new URL(op.structuredContent.url).hash);
    await done(p);
    const tabs = await p.evaluate(() => window.mcad.run('záložky').then((r) => (typeof r === 'string' ? r : JSON.stringify(r))));
    ok(/Moje prace/.test(tabs), 'rozdělaná práce zůstala v záložce');
    const s = await tool('stav', { code: op.structuredContent.code, lang: 'cs' });
    ok(await p.locator(dlg).getAttribute('data-script-ok') === 'false' && s.structuredContent.browser_reports.ok === false, 'skript s chybou modelu: člověk i asistent vidí, že neprošel');
    await p.context().close();
  }
  if (on('D')) {
    console.log('— D stránka pro asistenty');
    for (const [l, u, terms] of [['cs', '/cad/asistenti/', '/cad/asistenti/podminky/'], ['en', '/en/cad/assistants/', '/en/cad/assistants/terms/'], ['de', '/de/cad/assistenten/', '/de/cad/assistenten/bedingungen/']]) {
      serverUp = true;
      const p = await open(l === 'cs' ? {} : PHONE);
      await p.goto(BASE + u, { waitUntil: 'load' });
      await p.waitForSelector('[data-remote-status="up"]', { timeout: 20000 });
      ok(/https:\/\/www\.mnastrojarna\.cz\/mcp/.test(await p.locator('[data-remote-url]').innerText()), `${l}: adresa serveru a „běží“`);
      ok(await p.locator('[data-remote-host]').count() === 5, `${l}: pět asistentů`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${l}: nic nepřetéká`);
      await p.locator('#remote').scrollIntoViewIfNeeded();
      await p.screenshot({ path: `${S}D-${l}.png` });
      serverUp = false;
      await p.reload({ waitUntil: 'load' });
      await p.waitForSelector('[data-remote-status="down"]', { timeout: 20000 });
      ok(true, `${l}: neběžící server se přizná`);
      const r = await p.goto(BASE + terms, { waitUntil: 'load' });
      ok(r.status() === 200 && await p.locator('h2').count() >= 6, `${l}: podmínky použití`);
      await p.context().close();
    }
  }
  await br.close();
  if (php) php.kill();
  if (mem) mem.close();
  srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit();
})();
