// Vlna 25, kolo 13, stopa a21j – doplněk zadání (pokyn zákazníka) a prvek dle normy v prohlížeči, neutrální díly:
//  1. zakázka → zadání desky s dírou Ø8 → `zadání doplnit "… z Ø8 na Ø10 …"` → model s Ø10 → předat = HOTOVO,
//     předávací zpráva (konzole) má oddíl „Změny zadání“ s doslovným doplňkem;
//  2. tentýž postup, model bez změny z doplňku → BLOKOVÁNO (NESHODA);
//  3. druhé `zadání "…. Materiál ocel."` (přepis) za řádkem `přísně` → běh nezastaví, stav K POTVRZENÍ;
//  4. deska „s drážkou pro pero dle DIN 6885“ bez drážky v modelu → BLOKOVÁNO;
//  5. nápověda hledat „pokyn zákazníka“ najde `zadání doplnit`.
// Spuštění: E2E_BASE=http://localhost:4002 node e2e/cad-w25-a21j.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:4002').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  // hlášení nikdy do skutečného úložiště: všechny požadavky mimo vlastní server se zahodí
  await p.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = async (t) => String(await p.evaluate((t) => window.mncad.run(t), t));
  // každý krok = vlastní zakázka: druhé „zakázka začít“ při běžící zakázce MNCAD odmítne (job.active), proto po kroku zakázka konec
  const job = async (name, lines) => {
    const t = await run(lines.join('\n'));
    await run('zakázka konec');
    ok(!/^✗ řádek \d+: zakázka \S+ už běží/m.test(t) && !/✗ L\d+ job\.active/.test(t), `${name}: zakázka začala (bez job.active)`);
    return t;
  };
  const stateOf = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · \S+ – stav ([^\n]+)/.exec(t.slice(t.lastIndexOf('PROTOKOL PŘEDÁNÍ'))) || [])[1] || '?';
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const TAIL = ['výkres z modelu', 'výkres dokótovat', 'výkres stav vše', 'předat'];
  const BRIEF = 'zadání "Deska 70 × 40 × 12, díra Ø8 skrz v 35; 20. Materiál ocel."';
  const AMEND = 'zadání doplnit "Pokyn zákazníka: díru zvětšit z Ø8 na Ø10, ostatní beze změny."';

  await step('doplnek-hotovo', async () => {
    const t = await job('A1', ['nový díl "A1"', 'zakázka začít model "A1"', BRIEF, AMEND, 'kvádr 70 40 12', 'díra 10 skrz v 35 20', ...TAIL]);
    fs.writeFileSync(S + 'a1.txt', t);
    ok(/doplněk zadání zapsán/.test(t), 'doplněk zadání zapsán do deníku zakázky');
    ok(stateOf(t) === 'HOTOVO', `splněný doplněk → HOTOVO (je ${stateOf(t)})`);
    ok(/Změny zadání \(1\):[\s\S]*doplněk zadání č\. 1 \(pokyn zákazníka, doslova\): „Pokyn zákazníka: díru zvětšit z Ø8 na Ø10/.test(t), 'předávací zpráva: oddíl Změny zadání s doslovným doplňkem');
  });
  await step('doplnek-nesplneno', async () => {
    const t = await job('A2', ['nový díl "A2"', 'zakázka začít model "A2"', BRIEF, AMEND, 'kvádr 70 40 12', 'díra 8 skrz v 35 20', ...TAIL]);
    fs.writeFileSync(S + 'a2.txt', t);
    ok(stateOf(t) === 'BLOKOVÁNO' && /NESHODA [1-9]/.test(t), `model bez změny z doplňku → BLOKOVÁNO (je ${stateOf(t)})`);
  });
  await step('prepis-prisne', async () => {
    const t = await job('A3', ['nový díl "A3"', 'zakázka začít model "A3"', BRIEF, 'přísně', 'zadání "Deska 70 × 40 × 12, díra Ø10 skrz v 35; 20. Materiál ocel."', 'kvádr 70 40 12', 'díra 10 skrz v 35 20', ...TAIL]);
    fs.writeFileSync(S + 'a3.txt', t);
    ok(stateOf(t) === 'K POTVRZENÍ', `přepis zadání za „přísně“ → běh doběhne, K POTVRZENÍ (je ${stateOf(t)})`);
  });
  await step('drazka-din', async () => {
    const t = await job('A4', ['nový díl "A4"', 'zakázka začít model "A4"', 'zadání "Deska 80 × 50 × 10 s drážkou pro pero dle DIN 6885"', 'kvádr 80 50 10', ...TAIL]);
    fs.writeFileSync(S + 'a4.txt', t);
    ok(stateOf(t) === 'BLOKOVÁNO' && /prvek ze zadání „drážkou pro pero“ model nemá/.test(t), `drážka dle normy chybí v modelu → BLOKOVÁNO (je ${stateOf(t)})`);
  });
  await step('napoveda', async () => {
    const t = await run('nápověda hledat pokyn zákazníka');
    fs.writeFileSync(S + 'help.txt', t);
    ok(/zadání doplnit/.test(t), 'nápověda hledat „pokyn zákazníka“ najde zadání doplnit');
  });
  await p.screenshot({ path: S + 'konec.png' }).catch(() => {});
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
