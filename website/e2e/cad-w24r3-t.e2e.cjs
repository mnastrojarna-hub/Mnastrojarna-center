// Vlna 24, kolo 3, stopa t (tolerance, hlavička, uložení, závity) – GUI na produkčním buildu, bez WebGL:
//  C8 / K1-GUI-tolerance  panel kóty: tlačítko „Tol.“ → nabídka; přednostní uložení H7 kliknutím (bez psaní), záložky
//                         ± / úchylky / mezní rozměry, chybná mez se ohlásí, „Volný rozměr“ toleranci zruší
//  R10                    ±0,01 na lícovaném Ø v nabídce → nápověda nejbližšího přednostního uložení H7, kliknutím použít
//  R9a / C5               nový list má z Nastavení firmy nepředepsané tolerance, drsnost „Ra 3,2 (√)“ a hrany v razítku;
//                         pole „Obecné geometrické tolerance“ v panelu Razítko; Nastavení → Výkres: drsnost a hrany
//  K6 / R11               agent v prohlížeči: díra M60×2 – kóta „M60×2-6H“ (třída ISO 965) na listu
// Spuštění: E2E_BASE=http://localhost:3742 node e2e/cad-w24r3-t.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const NO_GL = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];

(async () => {
  const b = await chromium.launch({ args: NO_GL });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText('Pokračovat v práci');
  if (await c0.isVisible({ timeout: 6000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1500);
  if (await c0.isVisible().catch(() => false)) await c0.click();
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: ${String(e && e.message || e).split('\n')[0]}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };

  // ── Nastavení → Výkres: výchozí údaje hlavičky (R9a, C5) ──
  await safe('settings', async () => {
    await p.keyboard.press('Control+,'); await p.waitForTimeout(600);
    await p.getByRole('button', { name: /^Výkres$/ }).last().click(); await p.waitForTimeout(400);
    const val = (l) => p.getByLabel(l, { exact: true }).last().inputValue();
    const tol = await val('Nepředepsané tolerance'); const ra = await val('Obecná drsnost'); const ed = await val('Hrany');
    ok(tol === 'ISO 2768-mK' && ra === 'Ra 3,2' && ed === 'ISO 13715 -0,3', `R9a GUI: Nastavení → Výkres – výchozí tolerance „${tol}“, drsnost „${ra}“, hrany „${ed}“`);
    await p.screenshot({ path: S + 'settings-drawing.png' });
    await p.getByRole('button', { name: 'Storno', exact: true }).last().click().catch(() => p.keyboard.press('Escape'));
    await p.waitForTimeout(400);
  });

  // ── agent konzolí: díl s dírou Ø20 a závitem M60×2, výkres ──
  const input = p.getByLabel('Textové příkazy nebo JSON');
  const out = p.locator('[data-agent-output]');
  const openConsole = async () => {
    for (let k = 0; k < 6 && !(await input.isVisible().catch(() => false)); k++) { await p.keyboard.press('Control+Shift+K'); await input.waitFor({ timeout: 15000 }).catch(() => {}); }
  };
  const closeConsole = async () => {
    const modal = p.locator('div.fixed.inset-0.grid.place-items-center').filter({ has: input });
    for (let i = 0; i < 3 && (await modal.count()) > 0; i++) { await modal.first().getByRole('button', { name: 'Zavřít', exact: true }).first().click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(500); }
  };
  const run = async (text, ms = 300000) => {
    await openConsole();
    const before = await out.innerText().catch(() => '');
    await input.fill(text);
    await p.getByRole('button', { name: 'Provést', exact: true }).click();
    await p.waitForFunction((prev) => { const o = document.querySelector('[data-agent-output]'); const busy = [...document.querySelectorAll('button')].some((x) => x.textContent === 'Provádím…'); return !busy && !!o && o.textContent !== prev; }, before, { timeout: ms });
    return out.innerText();
  };
  let log = '';
  await safe('agent', async () => {
    log = await run(['nový díl "Blok T"', 'kvádr 120 80 30 střed', 'díra 20 skrz v -30 0 30', 'díra M60×2 hloubka 20 v 25 0 30', 'výkres A3 pohledy přední,horní', 'výkres doplnit kóty', 'výkres stav'].join('\n'));
    ok(/M60×2-6H/.test(log), 'K6 / R11: díra M60×2 jde vytvořit a okótovat – kóta s třídou „M60×2-6H“ – ' + (log.match(/[^\n]*M60×2[^\n]*/) || [''])[0].slice(0, 160));
    ok(/nepředepsané tolerance ISO 2768-mK · hrany ISO 13715 -0,3/.test(log) && /drsnost „Ra 3,2“/.test(log), 'R9a: nový list agenta má výchozí tolerance, drsnost a hrany v razítku');
    ok(!/drawing\.title-tolerances-missing|drawing\.thread-class-missing/.test(log), 'R9a / R11: bez ✗ hlavičky a třídy závitu');
  });
  await safe('open', async () => {
    log = await run('výkres');
    await closeConsole();
    await p.waitForSelector('[data-sheet]', { timeout: 180000 });
    await p.waitForTimeout(2500);
  });
  const sheetTexts = () => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent || ''));
  await safe('title', async () => {
    const t = await sheetTexts();
    ok(t.some((x) => /M60×2-6H/.test(x)), 'K6 GUI: na listu je popis „M60×2-6H“');
    ok(t.includes('ISO 2768-mK') && t.includes('ISO 13715 -0,3') && t.some((x) => /Ra 3,2/.test(x)), 'R9a / C5 GUI: razítko – ISO 2768-mK, hrany, obecná drsnost Ra 3,2');
    const geo = p.locator('[data-title-field="geoTol"]').first();
    ok(await geo.isVisible().catch(() => false), 'R9a GUI: pole „Obecné geometrické tolerance“ v panelu Razítko');
    ok((await geo.getAttribute('placeholder')) === 'ISO 2768-2 K', `R9a GUI: nápověda pole geometrie podle ISO 2768-mK = „${await geo.getAttribute('placeholder')}“`);
  });

  // ── C8 / K1: nabídka tolerance kóty Ø20 ──
  const rowOf = async () => {
    const rows = p.locator('[data-ann-row]').filter({ has: p.locator('[data-fit-open]') });
    const n = await rows.count();
    for (let i = 0; i < n; i++) if (/Ø/.test(await rows.nth(i).innerText())) return rows.nth(i);
    return n ? rows.first() : null;
  };
  const btn = async () => (await rowOf()).locator('[data-fit-open]').first();
  const openPicker = async () => { const bt = await btn(); await bt.scrollIntoViewIfNeeded(); await bt.click(); await p.waitForSelector('[data-fit-picker]', { timeout: 5000 }); };
  const cur = async () => (await btn()).getAttribute('data-tol-current');
  await safe('fit-click', async () => {
    const r = await rowOf();
    ok(!!r, 'K1 GUI: řádek kóty průměru má tlačítko tolerance');
    await openPicker();
    const prefs = await p.locator('[data-fit-picker] [data-fit-pref]').evaluateAll((e) => e.map((x) => x.getAttribute('data-fit-pref')));
    ok(['H7', 'H8', 'H11'].every((x) => prefs.includes(x)), `K1 GUI: přednostní uložení díry k výběru kliknutím (${prefs.join(' ')})`);
    await p.screenshot({ path: S + 'fit-picker.png' });
    await p.locator('[data-fit-picker] [data-fit-pref="H7"]').click(); await p.waitForTimeout(1500);
    ok((await cur()) === 'H7', `C8 GUI: H7 kliknutím – kóta nese strukturovanou toleranci (${await cur()})`);
    const t = await sheetTexts();
    ok(t.some((x) => /H7/.test(x)), 'C8 GUI: H7 je u kóty na listu');
  });
  await safe('fit-near', async () => {
    await openPicker();
    await p.locator('[data-fit-picker] [data-tol-kind="sym"]').click();
    await p.locator('[data-fit-picker] [data-tol-a1]').fill('0,01'); await p.waitForTimeout(300);
    const near = p.locator('[data-fit-picker] [data-fit-near]');
    ok((await near.getAttribute('data-fit-near').catch(() => null)) === 'H7', `R10 GUI: ±0,01 na lícovaném Ø → nápověda přednostního uložení (${await near.getAttribute('data-fit-near').catch(() => '—')})`);
    await p.screenshot({ path: S + 'fit-near.png' });
    await p.locator('[data-fit-picker] [data-fit-apply]').click(); await p.waitForTimeout(1000);
    ok((await cur()) === '±0,01', `C8 GUI: souměrná ± jde zadat (${await cur()}) – člověk dostane jen nápovědu, nic se mu nezakáže`);
    await openPicker();
    await p.locator('[data-fit-picker] [data-fit-near]').click(); await p.waitForTimeout(1000);
    ok((await cur()) === 'H7', `R10 GUI: klik na nápovědu nahradí ± uložením (${await cur()})`);
  });
  await safe('dev-limits', async () => {
    await openPicker();
    await p.locator('[data-fit-picker] [data-tol-kind="dev"]').click();
    await p.locator('[data-fit-picker] [data-tol-a1]').fill('+0,1');
    await p.locator('[data-fit-picker] [data-tol-a2]').fill('-0,05'); await p.waitForTimeout(200);
    await p.locator('[data-fit-picker] [data-fit-apply]').click(); await p.waitForTimeout(1000);
    ok(/^\+0,1\/[−-]0,05$/.test(await cur()), `C8 GUI: úchylky +0,1 / −0,05 (${await cur()})`);
    await openPicker();
    await p.locator('[data-fit-picker] [data-tol-kind="limits"]').click();
    await p.locator('[data-fit-picker] [data-tol-a1]').fill('19,9');
    await p.locator('[data-fit-picker] [data-tol-a2]').fill('20,1'); await p.waitForTimeout(300);
    const err = await p.locator('[data-fit-picker] [data-tol-error]').innerText().catch(() => '');
    const dis = await p.locator('[data-fit-picker] [data-fit-apply]').isDisabled();
    ok(!!err && dis, `C8 GUI: prohozené mezní rozměry se ohlásí a nejdou použít („${err.slice(0, 80)}“)`);
    await p.locator('[data-fit-picker] [data-tol-a1]').fill('20,1');
    await p.locator('[data-fit-picker] [data-tol-a2]').fill('19,95'); await p.waitForTimeout(200);
    await p.locator('[data-fit-picker] [data-fit-apply]').click(); await p.waitForTimeout(1000);
    ok(/20,1/.test(await cur()) && /19,95/.test(await cur()), `C8 GUI: mezní rozměry 20,1 / 19,95 (${await cur()})`);
    await openPicker();
    await p.locator('[data-fit-picker] [data-tol-remove]').click(); await p.waitForTimeout(1000);
    ok(!(await cur()), `C8 GUI: „Volný rozměr“ toleranci zruší (kryje ji hlavička) – „${await cur()}“`);
    await p.screenshot({ path: S + 'after.png' });
  });
  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})();
