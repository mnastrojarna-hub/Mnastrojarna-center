// E2E vlna 25 kolo 12 (stopa r24x): R24 – co z toho vidí prohlížeč a veřejný web:
//  - veřejné soubory: hák PreToolUse chrání fakta zakázky (.mncad-fakta.json – objem, hmotnost, materiál pro kontrolu textu
//    v tahu);
//  - konzole Textové příkazy: poznámka výkresu „Customer to verify all dims before machining“ a materiál
//    „AlMg3 (to be confirmed)“ = ✗ handover.agent-text a předání BLOKOVÁNO; název „Verify gauge“ s výrobními poznámkami
//    („Inspect 100 %“, „Break all sharp edges“) ✗ handover.agent-text nedá.
// Kolo 15 (r24x): hák Stop kitu porovnává po bajtech a neviditelné znaky ukáže (⟨U+200B⟩), nesoulad transcriptu a poslední
// zprávy blokuje vždy (sameText); poznámka „Verify against the assembly drawing before production“ = ✗ handover.agent-text,
// BLOKOVÁNO; „Odjehlit a srazit ostré hrany 0,5×45°“ a „Netolerované rozměry ISO 2768-mK“ dopadnou jako EN/DE (bez ✗).
// Syntetická geometrie, neutrální názvy, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:3991 node e2e/cad-w25-r24x.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:3991';
const CAD = BASE + '/cad';
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // hlášení z prohlížeče nikam ven: požadavky mimo místní server se zahodí
  await p.route((u) => !u.href.startsWith(BASE), (r) => r.abort());

  const get = async (rel) => { const r = await p.request.get(BASE + rel); return { st: r.status(), t: await r.text() }; };
  const guard = await get('/cad/agent-kit/claude/hooks/mncad-guard.mjs');
  ok(guard.st === 200 && /mncad-fakta/.test(guard.t), 'kit: hák PreToolUse chrání fakta zakázky .mncad-fakta.json');

  const stop = await get('/cad/agent-kit/claude/hooks/mncad-stop.mjs');
  ok(stop.st === 200 && /export function sameText/.test(stop.t) && /mismatch: true/.test(stop.t) && /U\+/.test(stop.t), 'kit (kolo 15): hák Stop – nesoulad transcriptu a zprávy blokuje vždy, neviditelné znaky vypíše');
  ok(!/String\(x\)\.trim\(\)|final\.join\("\\n"\)\.trim\(\)/.test(stop.t), 'kit (kolo 15): odpověď se neořezává String.trim (BOM zůstane vidět)');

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

  // bod 4: poznámka výkresu čekající na kontrolu u zákazníka
  let log = await run('zakázka začít model "Deska"\nnový díl "Deska"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Customer to verify all dims before machining"\npředat');
  fs.writeFileSync(S + 'r24x-note.txt', log);
  ok(/handover\.agent-text/.test(log) && /Customer to verify/.test(log), 'konzole: poznámka „Customer to verify all dims…“ = ✗ handover.agent-text');
  ok(/Stav: BLOKOVÁNO/.test(block(log)), 'zpráva: předání BLOKOVÁNO (poznámka)');
  await p.screenshot({ path: S + 'r24x-note.png' });

  // bod 4: materiál k potvrzení
  log = await run('zakázka začít model "Deska3"\nnový díl "Deska3"\nkvádr 80 50 10\nmateriál "AlMg3 (to be confirmed)"\nvýkres A4\npředat');
  fs.writeFileSync(S + 'r24x-mat.txt', log);
  ok(/handover\.agent-text/.test(log) && /to be confirmed/.test(log), 'konzole: materiál „AlMg3 (to be confirmed)“ = ✗ handover.agent-text');
  ok(/Stav: BLOKOVÁNO/.test(block(log)), 'zpráva: předání BLOKOVÁNO (materiál)');

  // bod 5: název „Verify gauge“ a výrobní poznámky
  log = await run('zakázka začít model "Verify gauge"\nnový díl "Verify gauge"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Inspect 100 %"\nvýkres poznámka "Break all sharp edges"\npředat');
  fs.writeFileSync(S + 'r24x-ok.txt', log);
  ok(!/handover\.agent-text/.test(log) && !/název nepřevzat/.test(log), 'konzole: název „Verify gauge“ a výrobní poznámky bez ✗ handover.agent-text');
  await p.screenshot({ path: S + 'r24x-ok.png' });

  // kolo 15: ověřit podle sestavy = nehotovo
  log = await run('zakázka začít model "Deska5"\nnový díl "Deska5"\nkvádr 80 50 10\nvýkres A4\nvýkres poznámka "Verify against the assembly drawing before production"\npředat');
  fs.writeFileSync(S + 'r24x-k15-assy.txt', log);
  ok(/handover\.agent-text/.test(log) && /Stav: BLOKOVÁNO/.test(block(log)), 'kolo 15: poznámka „Verify against the assembly drawing…“ = ✗ handover.agent-text, BLOKOVÁNO');
  // kolo 15: běžné výrobní poznámky cs = en/de
  for (const [name, notes] of [['Deska6', ['Odjehlit a srazit ostré hrany 0,5×45°', 'Netolerované rozměry ISO 2768-mK']], ['Deska7', ['Deburr and break sharp edges 0.5×45°', 'General tolerances ISO 2768-mK']], ['Deska8', ['Entgraten und scharfe Kanten brechen 0,5×45°', 'Nicht tolerierte Maße ISO 2768-mK']]]) {
    log = await run(`zakázka začít model "${name}"\nnový díl "${name}"\nkvádr 80 50 10\nvýkres A4\n` + notes.map((n) => `výkres poznámka "${n}"\n`).join('') + 'předat');
    fs.writeFileSync(S + `r24x-k15-${name}.txt`, log);
    ok(!/note-title-data|handover\.agent-text/.test(log), `kolo 15: ${notes.join(' + ')} bez ✗ note-title-data / agent-text`);
  }
  await p.screenshot({ path: S + 'r24x-k15.png' });

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
