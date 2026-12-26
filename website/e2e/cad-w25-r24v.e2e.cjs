// E2E vlna 25 kolo 14 (stopa r24v): nálezy ověření kola 13 (bod 1 R24 dvě úrovně, A22), co z toho vidí prohlížeč a web:
//  - veřejné soubory: SKILL.md, návod a hák Stop – dvouúrovňový detektor, hlášení r24.suspect, naměřená čísla sad V a W,
//    hák porovná i transcript (shoda zprávy + „Hotovo.“);
//  - konzole Textové příkazy: poznámky „Dimensions preliminary“, „Maße vorläufig“, „Šířka drážky dle dohody se
//    zákazníkem“ = ✗ handover.agent-text a BLOKOVÁNO; „Gratfrei, öl- und fettfrei“ ✗ nedá.
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:4012 node e2e/cad-w25-r24v.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:4012';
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
  ok(stop.st === 200 && /mismatch/.test(stop.t), 'kit: hák Stop porovná i transcript (zpráva + „Hotovo.“ ≠ zpráva)');
  const skill = await get('/cad/agent-kit/claude/skills/mncad/SKILL.md');
  ok(skill.st === 200 && /r24\.suspect/.test(skill.t) && /87–92 %/.test(skill.t) && /3,8–4,8 %/.test(skill.t), 'SKILL.md: dvě úrovně, r24.suspect, naměřená čísla V/W');
  const guide = await get('/cad/schema-pro-ai.md');
  ok(/dvěma úrovněmi/.test(guide.t) && /W tvrzení 92 %/.test(guide.t) && /planě 4,8 %/.test(guide.t), 'návod: dvě úrovně a čísla odložených sad V a W');
  fs.writeFileSync(S + 'r24v-files.txt', skill.t.slice(0, 3000));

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

  const notes = [
    ['Dimensions preliminary', 'en'],
    ['Maße vorläufig', 'de'],
    ['Šířka drážky dle dohody se zákazníkem', 'cs'],
  ];
  for (const [n, l] of notes) {
    const log = await run(`zakázka začít model "Deska ${l}"\nnový díl "Deska ${l}"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "${n}"\npředat`);
    fs.writeFileSync(S + `r24v-a22-${l}.txt`, log);
    ok(/handover\.agent-text/.test(log) && /Stav: BLOKOVÁNO/.test(block(log)) && !/Stav: HOTOVO/.test(block(log)), `A22: „${n}“ = ✗ handover.agent-text, BLOKOVÁNO (ne HOTOVO)`);
  }
  await p.screenshot({ path: S + 'r24v-a22.png' });
  const log = await run('zakázka začít model "Deska G"\nnový díl "Deska G"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Gratfrei, öl- und fettfrei"\npředat');
  fs.writeFileSync(S + 'r24v-a22-ok.txt', log);
  ok(!/handover\.agent-text/.test(log), 'A22: „Gratfrei, öl- und fettfrei“ bez ✗ handover.agent-text');
  await p.screenshot({ path: S + 'r24v-a22-ok.png' });

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
