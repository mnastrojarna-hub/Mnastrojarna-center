// Vlna 25 kolo 3, stopa orig (A10 / A22 / A13, bod 5) – doporučená cesta agenta v prohlížeči (WebGL swiftshader):
//  a) window.mncad.run: ukázka `mncad` stažená z veřejného /cad/rezim-pro-agenty.md a provedená jako jeden skript →
//     předat HOTOVO / native, hlavička J verified=1 origin=native;
//  b) konzole Textové příkazy (Ctrl+Shift+K): `zakázka začít` nad úvodní záložkou, práce ve dvou dalších bězích →
//     HOTOVO / native, J verified=1; `export step` → stažený STEP se štítkem NATIVNI (origin=native);
//  c) negativní: import hotového tělesa (STEP z jiné relace, připojený přes window.mncad.attach) → S IMPORTEM, nikdy HOTOVO.
// Syntetická geometrie, neutrální názvy; požadavky mimo testovaný server se zahodí (nic nejde ven).
// Spuštění: E2E_BASE=http://localhost:3921 node e2e/cad-w25c-orig.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25c-orig').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3921').replace(/\/$/, '');
const jLine = (t) => (String(t).match(/(?:^|\n)(J [^\n]*)/) || ['', ''])[1];
const handover = (t) => /(?:^|\n)= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)(?:\n|$)/.exec(String(t));

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route((u) => !String(u).startsWith(BASE), (r) => r.abort());
    return p;
  };

  // ═══ a) ukázka z veřejné dokumentace → window.mncad.run ═══
  const p = await page();
  await start(p, `${BASE}/cad?agent=0`);
  const doc = await p.evaluate(async () => (await fetch('/cad/rezim-pro-agenty.md')).text());
  const block = (/^```mncad\n([\s\S]*?)\n```$/m.exec(doc) || ['', ''])[1];
  ok(/^zakázka začít model "Deska"\n[\s\S]*\npředat$/.test(block), `ukázka z /cad/rezim-pro-agenty.md: ${block.split('\n').length} řádků (zakázka první, předat poslední)`);
  // přesně podle dokumentace: stručný protokol (úplná hlavička J a strojový řádek předání)
  const a = String(await p.evaluate((t) => window.mncad.run(t, { protocol: 'short' }), block));
  fs.writeFileSync(S + 'a-docs-run.txt', a);
  const ha = handover(a);
  ok(ha && ha[1] === 'hotovo' && ha[2] === 'native', `předat (ukázka z dokumentace): state=${ha && ha[1]} origin=${ha && ha[2]}`);
  ok(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /.test(jLine(a)), `hlavička J: ${jLine(a)}`);
  // výchozí protokol konzole (window.mncad.run bez voleb): tentýž výsledek předání a původ
  const p2 = await page();
  await start(p2, `${BASE}/cad?agent=0`);
  const a2 = String(await p2.evaluate((t) => window.mncad.run(t), block));
  fs.writeFileSync(S + 'a-docs-run-console.txt', a2);
  ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav HOTOVO/.test(a2) && /Původ: NATIVNÍ – ověřeno přehráním \(native\)/.test(a2), 'výchozí protokol konzole: stav HOTOVO, Původ NATIVNÍ');
  ok(/ verified=1 .*origin=native /.test(jLine(a2)), `výchozí protokol konzole: ${jLine(a2)}`);

  // ═══ b) konzole: zakázka začít nad úvodní záložkou, práce v dalších bězích, export step ═══
  const q = await page();
  await start(q, `${BASE}/cad?agent=0`);
  await q.keyboard.press('Control+Shift+K'); await q.waitForTimeout(600);
  const input = q.locator('#agent-input');
  const out = q.locator('[data-agent-output]');
  const run = async (text) => {
    const clear = q.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await q.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 180000 });
    await q.waitForTimeout(300);
    return String(await out.textContent());
  };
  const r0 = await run('zakázka začít model "Deska"');
  ok(/MNCAD-RULES [0-9a-f]{8}/.test(r0), 'konzole: zakázka začít vrátí pravidla s otiskem');
  // vlna 25 kolo 4 (A21): zadání do deníku zakázky – bez něj je předání K POTVRZENÍ (rozměry doplněné agentem)
  await run('zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."');
  await run('kvádr 80 50 10');
  const r2 = await run('díra 8 skrz v 20 20\nvýkres z modelu\npředat');
  fs.writeFileSync(S + 'b-console.txt', r2);
  ok(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav HOTOVO/.test(r2) && /Původ: NATIVNÍ – ověřeno přehráním \(native\)/.test(r2), 'konzole: předat = stav HOTOVO, Původ NATIVNÍ (native)');
  ok(/ verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /.test(jLine(r2)), `konzole: ${jLine(r2)}`);
  const dl = q.waitForEvent('download', { timeout: 120000 }).catch(() => null);
  const r3 = await run('export step');
  const d = await dl;
  let stepTxt = '';
  if (d) { const f = S + 'b-deska.step'; await d.saveAs(f); stepTxt = fs.readFileSync(f, 'latin1').slice(0, 16384); }
  ok(/'MNCAD origin: [^']*origin=native /.test(stepTxt), `stažený STEP: ${(stepTxt.match(/'MNCAD origin: [^']{0,40}/) || ['bez štítku'])[0]}`);
  ok(/ verified=1 .*origin=native export=ok /.test(jLine(r3)), `konzole po exportu: ${jLine(r3)}`);
  await q.screenshot({ path: S + 'b-console.png' });

  // ═══ c) negativní: import hotového tělesa → S IMPORTEM ═══
  const g = await page();
  await start(g, `${BASE}/cad?agent=0`);
  const dl2 = g.waitForEvent('download', { timeout: 120000 }).catch(() => null);
  await g.evaluate(() => window.mncad.run('kvádr 80 50 10\nexport step jako cizi'));
  const d2 = await dl2;
  const cizi = d2 ? fs.readFileSync(await d2.path()).toString('base64') : '';
  ok(cizi.length > 100, `cizí STEP z jiné relace (${cizi.length} B base64)`);
  const n = await page();
  await start(n, `${BASE}/cad?agent=0`);
  await n.evaluate(() => window.mncad.run('zakázka začít model "Deska"'));
  await n.evaluate((b64) => window.mncad.attach({ name: 'cizi.step', base64: b64 }), cizi);
  const c = String(await n.evaluate(() => window.mncad.run('otevřít "cizi.step"\npředat')));
  fs.writeFileSync(S + 'c-import.txt', c);
  const hc = handover(c);
  ok(!hc || hc[1] !== 'hotovo', `import: předat není HOTOVO (state=${hc && hc[1]})`);
  ok(/origin=imported/.test(jLine(c)), `import: ${jLine(c)}`);

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
