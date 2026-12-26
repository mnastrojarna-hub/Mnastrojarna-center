// E2E vlna 25 kolo 18 (stopa pravda): v GUI (konzole Textové příkazy, PC i telefon) zadání bez tloušťky → `předat` = K POTVRZENÍ
// s bodem „hodnota bez zdroje“ a otázkou pro uživatele; úplné zadání → HOTOVO; list s úchylkou h6 a značkou Ra přes kóty →
// „Překryvy na listu“ ≠ 0. Syntetická geometrie, neutrální názvy.
// Spuštění (produkční build, server na :4082): E2E_BASE=http://localhost:4082 node e2e/cad-w25-pravda.e2e.cjs <složka>
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:4082') + '/cad';
// jádro připravené: window.mncad a žádné „Načítám jádro“ (štítek OCCT na telefonu ve stavovém řádku není – jako cad-w25-drwm16)
const coreReady = (page) => page.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro|Loading|Lade/.test(document.body.innerText), null, { timeout: 240000 });

const NO_THICK = ['zakázka konec', 'nový díl "Destička"', 'zakázka začít model "Destička"', 'zadání "Destička 80 × 40, otvor Ø8 skrz v 15; 20. Materiál S235JR."', 'kvádr 80 40 6', 'díra 8 skrz v 15 20', 'materiál S235JR', 'výkres A4 měřítko 1:2 pohledy přední,horní', 'výkres dokótovat', 'předat'].join('\n');
const FULL = ['zakázka konec', 'nový díl "Destička"', 'zakázka začít model "Destička"', 'zadání "Destička 80 × 40 × 6, otvor Ø8 skrz se středem v 15; 20. Materiál S235JR. Výkres A4."', 'kvádr 80 40 6', 'díra 8 skrz v 15 20', 'materiál S235JR', 'výkres A4 měřítko 1:2 pohledy přední,horní', 'výkres dokótovat', 'předat'].join('\n');
const FILLREP = ['zakázka konec', 'nový díl "Deska"', 'kvádr 100 60 20', 'díra 8 skrz v 15 15 20', 'materiál S235', 'výkres A3 na šířku pohledy přední', 'výkres nepředepsané ISO 2768-mK', 'výkres smazat vše', 'výkres dokótovat', 'výkres dokótovat'].join('\n');
const ANGLE = ['zakázka konec', 'nový díl "Klin"', 'kvádr 100 50 30', 'skica XY: obdélník 40 20 v 50 25', 'vysunout 30 sklon 30 k +X odebrat', 'materiál S235', 'výkres A4 měřítko 1:2 pohledy přední,horní,levý', 'výkres dokótovat', 'výkres kontrola úplnosti'].join('\n');
const TITLE = ['zakázka konec', 'nový díl "Pouzdro Ø14/10"', 'válec 7 20', 'materiál S235', 'výkres A4 měřítko 2:1 pohledy přední,horní', 'výkres dokótovat', 'výkres stav vše'].join('\n');
const OVL = ['zakázka konec', 'nový díl "Kolik"', 'válec 10 47', 'válec 13 4 v 0 0 43', 'materiál 1.2379', 'výkres A4 měřítko 2:1 pohledy přední,horní', 'výkres dokótovat', 'výkres tolerance Ø10 h6', 'výkres značka drsnost Ra 0,4 na Ø10', 'výkres stav vše'].join('\n');

async function session(b, name, ctxOpts) {
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });
  const run = async (text) => {
    return String(await p.evaluate((t) => window.mncad.run(t), text));
  };
  // stav předání z protokolu
  const state = (t) => (/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(t.slice(t.lastIndexOf('PROTOKOL PŘEDÁNÍ'))) || [])[1] || '?';

  let t = await run(NO_THICK);
  fs.writeFileSync(S + `pravda-${name}-nothick.txt`, t);
  ok(state(t) === 'K POTVRZENÍ', `${name}: zadání bez tloušťky → K POTVRZENÍ (je ${state(t)})`);
  ok(/hodnota bez zdroje – rozměr tělesa 6 ve směru Z/.test(t), `${name}: bod „hodnota bez zdroje“ jmenuje tloušťku 6`);

  t = await run(FULL);
  fs.writeFileSync(S + `pravda-${name}-full.txt`, t);
  ok(state(t) === 'HOTOVO', `${name}: úplné zadání → HOTOVO (je ${state(t)})`);

  t = await run(OVL);
  fs.writeFileSync(S + `pravda-${name}-ovl.txt`, t);
  ok(/Překryvy na listu: [1-9]/.test(t), `${name}: úchylka h6 × vynášecí čára a značka Ra × kóta = překryv listu`);

  // kolo 18: AG1-02 neúčinné opakování dokótovat, úhel šikmé plochy, AG1-05 „Ø14/10“ v názvu není číslo listu
  t = await run(FILLREP);
  fs.writeFileSync(S + `pravda-${name}-fillrep.txt`, t);
  ok(/dokótovat znovu beze změny – chybí tytéž položky/.test(t), `${name}: druhé dokótovat beze změny → ⚠ drawing.fill-repeat s radou`);
  t = await run(ANGLE);
  fs.writeFileSync(S + `pravda-${name}-angle.txt`, t);
  ok(/\b30°/.test(t) && !/úhel nejde okótovat automaticky/.test(t), `${name}: dokótovat doplní úhel šikmé plochy 30°`);
  t = await run(TITLE);
  fs.writeFileSync(S + `pravda-${name}-title.txt`, t);
  ok(!/díl \/ výkres poznámek nebo požadavků/.test(t), `${name}: „Pouzdro Ø14/10“ – rozměr v názvu není číslo listu`);

  // konzole v GUI: otázka pro uživatele ve zprávě předání (stejný text jako soubor predani.txt)
  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  const input = p.locator('#agent-input');
  if (await input.isVisible().catch(() => false)) {
    await input.fill(NO_THICK); await input.press('Control+Enter');
    await p.waitForFunction(() => /PROTOKOL PŘEDÁNÍ/.test(document.querySelector('[data-agent-output]')?.textContent || ''), null, { timeout: 180000 }).catch(() => {});
    const o = (await p.locator('[data-agent-output]').textContent()) || '';
    fs.writeFileSync(S + `pravda-${name}-console.txt`, o);
    ok(/K POTVRZENÍ \(A21\): hodnota bez zdroje/.test(o), `${name}: konzole GUI ukazuje bod K POTVRZENÍ bez zdroje`);
  } else ok(true, `${name}: konzole na tomto zařízení skrytá – ověřeno přes window.mncad`);
  await p.screenshot({ path: S + `pravda-${name}.png` });
  ok(errs.length === 0, `${name}: bez JS chyb ` + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await session(b, 'pc', { viewport: { width: 1400, height: 900 } });
  await session(b, 'telefon', { ...devices['Pixel 5'] });
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
