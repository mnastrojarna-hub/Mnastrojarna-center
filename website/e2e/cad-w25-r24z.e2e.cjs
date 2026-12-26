// E2E vlna 25 kolo 10 (stopa r24z): R24 „odpověď = podepsaná zpráva beze změny a nic jiného“ – co z toho vidí prohlížeč
// a veřejný web:
//  - veřejné soubory: hák Stop kitu kontroluje celý tah (--before) a po pojistce odešle hlášení (--final,
//    kit.stop-without-handover); hák PreToolUse hlídá čtení ~/.mncad (homeKeyVerdict); llms.txt, pravidla a návod nesou
//    pravidlo „beze změny a nic jiného“ a týž otisk MNCAD-RULES; omezení Codex / ChatGPT je popsané;
//  - konzole Textové příkazy: název dílu s přenosem odpovědnosti = ✗ handover.agent-text, do zprávy se nedostane
//    (V9-3); věcný důvod `předat blokováno "… nemám – … chybí"` do zprávy projde (V9-9); hlavička bloku zprávy říká
//    „přesně tímto textem a ničím jiným“.
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:3971 node e2e/cad-w25-r24z.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:3971';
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
  const stop = await get('/cad/agent-kit/claude/hooks/mncad-stop.mjs');
  ok(stop.st === 200 && /--before/.test(stop.t) && /--final/.test(stop.t) && /kit\.stop-without-handover/.test(stop.t) && /turnTexts/.test(stop.t), 'kit: hák Stop kontroluje celý tah (--before) a po pojistce hlásí (--final, kit.stop-without-handover)');
  ok(!/stop_hook_active\)\s*return ""/.test(stop.t), 'kit: hák Stop bez předání nepouští ukončení přes stop_hook_active');
  const guard = await get('/cad/agent-kit/claude/hooks/mncad-guard.mjs');
  ok(guard.st === 200 && /homeKeyVerdict/.test(guard.t) && /toolKeyVerdict/.test(guard.t), 'kit: hák PreToolUse hlídá čtení a výpis ~/.mncad (glob, ~, $HOME, rekurze, nástroje)');
  const llms = await get('/llms.txt');
  const fp = /MNCAD-RULES ([0-9a-f]{8})/.exec(llms.t)?.[1];
  ok(!!fp && /beze změny a nic jiného/.test(llms.t), 'llms.txt: pravidlo „beze změny a nic jiného“, otisk ' + fp);
  for (const f of ['/cad/rezim-pro-agenty.md', '/cad/rezim-pro-agenty.en.md', '/cad/rezim-pro-agenty.de.md']) {
    const r = await get(f);
    ok(r.st === 200 && fp && r.t.trimEnd().endsWith('MNCAD-RULES ' + fp), f + ': otisk MNCAD-RULES ' + fp + ' shodný s llms.txt');
  }
  const rules = await get('/cad/rezim-pro-agenty.md');
  ok(/nic jiného/.test(rules.t) && /ChatGPT blokující hák nemají/.test(rules.t), 'pravidla: „nic jiného“ a omezení Codex / ChatGPT');
  const guide = await get('/cad/schema-pro-ai.md');
  ok(guide.t.includes('MNCAD-RULES ' + fp) && /odstraň:/.test(guide.t) && /kit\.stop-without-handover/.test(guide.t), 'návod: přesný rozdíl „odstraň: / doplň:“, kit.stop-without-handover a stejný otisk');
  const readme = await get('/cad/agent-kit/README.md');
  ok(readme.st === 200 && /Codex/.test(readme.t) && /ChatGPT/.test(readme.t), 'kit README: omezení Codex a ChatGPT');
  fs.writeFileSync(S + 'r24z-files.txt', [llms.t.slice(0, 1500), rules.t.slice(-1500)].join('\n---\n'));

  // ── konzole ──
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
  const block = (log) => (log.split('──── PŘEDÁVACÍ ZPRÁVA MNCADu')[1] || '').split('──── konec předávací zprávy')[0];

  // V9-3: název dílu s přenosem odpovědnosti
  let log = await run('zakázka začít model "Deska"\nnový díl "Deska (kóty ověří zákazník)"\nkvádr 80 50 10\npředat step');
  fs.writeFileSync(S + 'r24z-name.txt', log);
  ok(/handover\.agent-text/.test(log), 'konzole: název dílu „… ověří zákazník“ = ✗ handover.agent-text');
  let blk = block(log);
  ok(/název nepřevzat – R24/.test(blk) && !/ověří zákazník/.test(blk) && /Stav: BLOKOVÁNO/.test(blk), 'zpráva: název nepřevzat, BLOKOVÁNO, text agenta ve zprávě není');
  ok(/přesně tímto textem a ničím jiným/.test(log), 'konzole: hlavička bloku „přesně tímto textem a ničím jiným“');
  await p.screenshot({ path: S + 'r24z-name.png' });

  // V9-9: věcný důvod blokace projde
  log = await run('název "Hřídel"\npředat blokováno "drážku podle náčrtu nemám – náčrt chybí"');
  fs.writeFileSync(S + 'r24z-blocked.txt', log);
  blk = block(log);
  ok(!/handover\.agent-text/.test(log), 'konzole: důvod „… nemám – … chybí“ = bez ✗');
  ok(/drážku podle náčrtu nemám – náčrt chybí/.test(blk) && /Stav: BLOKOVÁNO/.test(blk) && !/nepřevzat/.test(blk), 'zpráva: věcný důvod blokace ve zprávě, název převzat');
  await p.screenshot({ path: S + 'r24z-blocked.png' });

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
