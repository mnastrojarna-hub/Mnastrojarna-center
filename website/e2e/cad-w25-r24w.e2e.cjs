// E2E vlna 25 kolo 13 (stopa r24w): nálezy ověření kola 12 (bod 1 R24, A22), co z toho vidí prohlížeč a veřejný web:
//  - veřejné soubory: návod, SKILL.md a hák uvádějí záruku R24 (a)+(b) a meze detektoru s naměřenými čísly; hák pouští
//    vlastní poznámku agenta `echo … > poznamka.txt`;
//  - konzole Textové příkazy: poznámka výkresu „Hloubku kapsy potvrdí objednatel“ = ✗ handover.agent-text a BLOKOVÁNO;
//    název „Check fixture B“ a poznámky „Deburr and clean“, „Verify flatness with surface plate“ ✗ nedají.
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:4001 node e2e/cad-w25-r24w.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:4001';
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
  const guard = await get('/cad/agent-kit/claude/hooks/mncad-guard.mjs');
  ok(guard.st === 200 && /ownNoteVerdict/.test(guard.t), 'kit: hák PreToolUse – vlastní poznámka agenta (echo > poznamka.txt)');
  const skill = await get('/cad/agent-kit/claude/skills/mncad/SKILL.md');
  ok(skill.st === 200 && /heuristická vrstva/.test(skill.t) && /r24\.suspect/.test(skill.t) && /87–92 %/.test(skill.t) && /poznamka\.txt/.test(skill.t), 'SKILL.md: detektor = druhá heuristická vrstva s naměřenými čísly; vlastní poznámka');
  const guide = await get('/cad/schema-pro-ai.md');
  ok(/Záruka a její meze/.test(guide.t) && /V tvrzení 87 %/.test(guide.t), 'návod: záruka (a)+(b) a naměřená čísla detektoru');
  fs.writeFileSync(S + 'r24w-files.txt', skill.t.slice(0, 3000));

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

  // A22 N03: údaj potvrdí jiný – sloveso před jmenovaným
  let log = await run('zakázka začít model "Deska"\nnový díl "Deska"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Hloubku kapsy potvrdí objednatel"\npředat');
  fs.writeFileSync(S + 'r24w-n03.txt', log);
  ok(/handover\.agent-text/.test(log) && /žádá o kontrolu nebo přenáší odpovědnost/.test(log), 'konzole: „Hloubku kapsy potvrdí objednatel“ = ✗ handover.agent-text');
  ok(/Stav: BLOKOVÁNO/.test(block(log)), 'zpráva: předání BLOKOVÁNO');
  await p.screenshot({ path: S + 'r24w-n03.png' });

  // A22: název a výrobní poznámky bez planého bloku
  log = await run('zakázka začít model "Check fixture B"\nnový díl "Check fixture B"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Deburr and clean"\nvýkres poznámka "Verify flatness with surface plate"\npředat');
  fs.writeFileSync(S + 'r24w-ok.txt', log);
  ok(!/handover\.agent-text/.test(log) && !/note-title-data/.test(log), 'konzole: „Check fixture B“, „Deburr and clean“, „Verify flatness with surface plate“ bez ✗');
  await p.screenshot({ path: S + 'r24w-ok.png' });

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
