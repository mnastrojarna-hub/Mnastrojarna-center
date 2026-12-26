// E2E vlna 25 kolo 11 (stopa r24y): R24 – co z toho vidí prohlížeč a veřejný web:
//  - veřejné soubory: hák Stop má pojistku jen pro tah a tvrzení stavu (kit.answer-claim); hák PreToolUse odmítá --out
//    mimo složku zakázky (out-outside-job); SKILL.md uvádí přesně nástroje, které hák pouští (WebFetch, Task …);
//  - konzole Textové příkazy: poznámka výkresu se žádostí o kontrolu = ✗ handover.agent-text a předání BLOKOVÁNO;
//    výrobní poznámky („100% kontrola rozměrů“, „Závity kontrolovat kalibrem“) ✗ nedají.
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:3981 node e2e/cad-w25-r24y.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:3981';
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
  ok(stop.st === 200 && /fired/.test(stop.t) && /turn/.test(stop.t) && /kit\.answer-claim/.test(stop.t), 'kit: hák Stop – pojistka jen pro tah, tvrzení stavu kit.answer-claim');
  const guard = await get('/cad/agent-kit/claude/hooks/mncad-guard.mjs');
  ok(guard.st === 200 && /out-outside-job/.test(guard.t), 'kit: hák PreToolUse – --out mimo složku zakázky (out-outside-job)');
  const skill = await get('/cad/agent-kit/claude/skills/mncad/SKILL.md');
  ok(skill.st === 200 && /WebFetch/.test(skill.t) && /Task/.test(skill.t) && /out-outside-job/.test(skill.t), 'SKILL.md: povolené nástroje odpovídají háku (WebFetch, Task …) a --out jen do zakázky');
  const guide = await get('/cad/schema-pro-ai.md');
  ok(/kit\.answer-claim/.test(guide.t) && /Pojistka platí jen pro daný tah/.test(guide.t), 'návod: kit.answer-claim a pojistka jen pro tah');
  fs.writeFileSync(S + 'r24y-files.txt', skill.t.slice(0, 3000));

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

  // bod 4: poznámka výkresu se žádostí o kontrolu
  let log = await run('zakázka začít model "Deska"\nnový díl "Deska"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Rozměry zkontrolujte před výrobou"\npředat');
  fs.writeFileSync(S + 'r24y-note-ask.txt', log);
  ok(/handover\.agent-text/.test(log) && /žádá o kontrolu nebo přenáší odpovědnost/.test(log), 'konzole: poznámka „Rozměry zkontrolujte…“ = ✗ handover.agent-text a otevřený bod');
  let blk = block(log);
  ok(/Stav: BLOKOVÁNO/.test(blk), 'zpráva: předání BLOKOVÁNO');
  await p.screenshot({ path: S + 'r24y-note-ask.png' });

  // výrobní poznámky žádost nejsou
  log = await run('zakázka začít model "Deska2"\nnový díl "Deska2"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "100% kontrola rozměrů"\nvýkres poznámka "Závity kontrolovat kalibrem"\npředat');
  fs.writeFileSync(S + 'r24y-note-ok.txt', log);
  ok(!/žádá o kontrolu nebo přenáší odpovědnost/.test(log), 'konzole: výrobní poznámky bez ✗ handover.agent-text');
  await p.screenshot({ path: S + 'r24y-note-ok.png' });

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
