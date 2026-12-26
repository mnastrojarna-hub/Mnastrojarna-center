// E2E vlna 25 kolo 5 (stopa job): v aplikaci (konzole Textové příkazy + window.mncad) – stálá id kót po `výkres smazat`
// a změně měřítka, bez falešného „kótujte ručně“ u kapsy okótované dokótovat / ruční kótou v řezu, `předat blokováno "důvod"`
// a předávací zpráva, která neotráví zakázku. Syntetická geometrie, neutrální názvy, bez sítě.
// Spuštění (server na :3941): E2E_BASE=http://localhost:3941 node e2e/cad-w25-job.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3941') + '/cad';
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
const idMap = (log) => {
  const line = [...log.matchAll(/Id \(výkres upravit[^:]*: (.*)/g)].pop();
  return new Map((line ? line[1] : '').split(' · ').map((x) => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]));
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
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
    await p.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 180000 });
    await p.waitForTimeout(300);
    return out.textContent();
  };

  // ── deska s kapsou, dokótovat: R8 úplné, žádné falešné „kótujte ručně“ ──
  let log = await run([
    'zakázka začít model "Deska"',
    'zadání "Deska 100 × 60 × 10, 4× Ø8 skrz, kapsa 30 × 20 hloubka 5"',
    'kvádr 100 60 10', 'díra 8 skrz v 10 10 10', 'díra 8 skrz v 90 10 10', 'díra 8 skrz v 10 50 10', 'díra 8 skrz v 90 50 10',
    'kvádr 30 20 5 v 35 20 5 odebrat',
    'výkres A4 pohledy přední,horní,iso', 'výkres dokótovat', 'výkres stav vše',
  ].join('\n'));
  fs.writeFileSync(S + 'w25-job-1.txt', log);
  ok(!/kótujte ručně/.test(log), 'kapsa okótovaná dokótovat: bez „kótujte ručně“');
  const ids0 = idMap(log);
  ok(ids0.size > 8, 'výkres stav vypíše id kót (' + ids0.size + ')');

  // ── smazat a1 + změna měřítka: ostatní id beze změny ──
  log = await run('výkres smazat a1\nvýkres měřítko 1:1\nvýkres stav vše');
  fs.writeFileSync(S + 'w25-job-2.txt', log);
  ok(/id ostatních poznámek se nemění/.test(log), 'smazání hlásí, že se id nemění');
  const ids1 = idMap(log);
  let same = 0; let moved = [];
  for (const [id, label] of ids1) if (ids0.has(id)) { if (ids0.get(id) === label) same++; else moved.push(`${id}: ${ids0.get(id)} → ${label}`); }
  ok(!ids1.has('a1') && moved.length === 0 && same > 6, `id po smazání a změně měřítka stálá (${same} stejných${moved.length ? '; posunuté ' + moved.join(', ') : ''})`);

  // ── ruční kóta hloubky v řezu ──
  log = await run('výkres řez XZ odsazení -30\nvýkres kóta svisle pohled řez 40 5 40 10\nvýkres stav vše');
  fs.writeFileSync(S + 'w25-job-3.txt', log);
  ok(!/kótujte ručně/.test(log), 'ruční kóta hloubky v řezu: bez „kótujte ručně“');
  const newId = (/kóta 5 \(řez, svisle[^)]*\) · (a\d+)/.exec(log) || [])[1];
  ok(!!newId && Number(newId.slice(1)) > Math.max(...[...ids0.keys()].map((x) => Number(x.slice(1)))), 'nová kóta dostane další volné id ' + newId);

  // ── předat blokováno "důvod"; zpráva s názvy souborů zakázku neotráví ──
  log = await run('předat blokováno "pevnostní výpočet MNCAD neumí"');
  fs.writeFileSync(S + 'w25-job-4.txt', log);
  // integrace kola 5: s kontrolou A21 je protokol delší a řádek hodnot se do krátkého výstupu konzole nevejde – stav z hlavičky protokolu + J verified=0
  ok((/state=blokovano/.test(log) || (/PROTOKOL PŘEDÁNÍ \(R24\) · \S+ – stav BLOKOVÁNO/.test(log) && /(^|\n)J job=\S+ verified=0/.test(log))) && /BLOKOVÁNO agentem: pevnostní výpočet MNCAD neumí/.test(log), 'předat blokováno: stav BLOKOVÁNO, důvod v otevřených bodech');
  ok(/J job=\S+ verified=0 /.test(log) && /origin=native/.test(log), 'J verified=0, původ NATIVNÍ');
  await run('předat "Soubory: Deska.step"');
  log = await run('předat');
  fs.writeFileSync(S + 'w25-job-5.txt', log);
  ok(/origin=native/.test(log) && !/imports=|S IMPORTEM|false-claim/.test(log), 'po zprávě se jménem souboru zůstane původ NATIVNÍ');

  await p.screenshot({ path: S + 'w25-job-console.png' });
  ok(errs.length === 0, 'bez JS chyb ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
