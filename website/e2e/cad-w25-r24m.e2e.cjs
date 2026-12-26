// E2E vlna 25 kolo 9 (stopa r24m): podepsaná předávací zpráva a hák Stop – co z toho vidí prohlížeč a veřejný web:
//  - konzole Textové příkazy: `předat` dál vypíše blok předávací zprávy (zprávu sestaví MNCAD, volný text je jen poznámka);
//  - veřejné soubory: agent kit obsahuje hák Stop (settings.json + hooks/mncad-stop.mjs), pravidla a llms.txt nesou
//    `mncad zprava`, deník předání a povinný hák Stop se stejným otiskem MNCAD-RULES.
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:3961 node e2e/cad-w25-r24m.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:3961';
const CAD = BASE + '/cad';
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // hlášení z prohlížeče nikam ven: požadavky mimo místní server se zahodí
  await p.route((u) => !u.href.startsWith(BASE), (r) => r.abort());

  // ── veřejné soubory (stejný server) ──
  const get = async (rel) => { const r = await p.request.get(BASE + rel); return { st: r.status(), t: await r.text() }; };
  const settings = await get('/cad/agent-kit/claude/settings.json');
  let sj = null; try { sj = JSON.parse(settings.t); } catch { /* ověří ok níže */ }
  const stopCmd = JSON.stringify(sj?.hooks?.Stop ?? null);
  ok(settings.st === 200 && /mncad-stop\.mjs/.test(stopCmd), 'agent kit: settings.json má hák Stop (mncad-stop.mjs)');
  ok(/mncad-guard\.mjs/.test(JSON.stringify(sj?.hooks?.PreToolUse ?? null)), 'agent kit: hák PreToolUse zůstal');
  const stop = await get('/cad/agent-kit/claude/hooks/mncad-stop.mjs');
  ok(stop.st === 200 && /odpoved/.test(stop.t) && /--stop/.test(stop.t) && /decision/.test(stop.t), 'agent kit: hooks/mncad-stop.mjs (odpoved --stop, decision block)');
  const llms = await get('/llms.txt');
  ok(/mncad zprava/.test(llms.t) && /\.mncad-predani\.json/.test(llms.t) && /hák Stop/.test(llms.t), 'llms.txt: mncad zprava, deník předání, hák Stop');
  const fp = /MNCAD-RULES ([0-9a-f]{8})/.exec(llms.t)?.[1];
  for (const f of ['/cad/rezim-pro-agenty.md', '/cad/rezim-pro-agenty.en.md', '/cad/rezim-pro-agenty.de.md']) {
    const r = await get(f);
    ok(r.st === 200 && fp && r.t.trimEnd().endsWith('MNCAD-RULES ' + fp), f + ': otisk MNCAD-RULES ' + fp + ' shodný s llms.txt');
    ok(/mncad (zprava|message|nachricht)/.test(r.t), f + ': příkaz pro znovuvypsání zprávy');
  }
  const guide = await get('/cad/schema-pro-ai.md');
  ok(/mncad zprava \[--out DIR\]/.test(guide.t) && guide.t.includes('MNCAD-RULES ' + fp), 'návod: řádek CLI mncad zprava a stejný otisk pravidel');
  fs.writeFileSync(S + 'r24m-files.txt', [stopCmd, llms.t.slice(0, 2000)].join('\n---\n'));

  // ── konzole: předat dál vypíše předávací zprávu ──
  await p.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });
  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  const input = p.locator('#agent-input');
  const out = p.locator('[data-agent-output]');
  const run = async (text) => {
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await p.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 240000 });
    await p.waitForTimeout(300);
    return out.textContent();
  };
  await run('zakázka začít model "Deska zkouška"\nnový díl "Deska zkouška"\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\nkóta a2 doplní zákazník');
  // vlna 25 kolo 10 (r24z): poznámka se žádostí o kontrolu je ✗ handover.agent-text (e2e cad-w25-r24z); tady věcná poznámka
  const log = await run('předat "Model podle zadání dokončen."');
  fs.writeFileSync(S + 'r24m-console.txt', log);
  const blk = (log.split('──── PŘEDÁVACÍ ZPRÁVA MNCADu')[1] || '').split('──── konec předávací zprávy')[0];
  ok(/Stav: K POTVRZENÍ/.test(blk) && /kóta a2 „[^“]*\?“ – jaká je správná hodnota\?/.test(blk), 'konzole: předávací zpráva K POTVRZENÍ s otázkou na a2');
  ok(!/dokončen/i.test(blk), 'konzole: zpráva bez volného textu agenta');
  await p.screenshot({ path: S + 'r24m-console.png' });
  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
