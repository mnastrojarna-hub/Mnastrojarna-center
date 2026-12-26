// Vlna 24, kolo 6, stopa tc1 – textové cesty v aplikaci (neutrální geometrie, jeden běh):
//  R4O2-7   okno Nastavení ▸ Import: soubor se záporným krokem mřížky a pevně obsazenou zkratkou = hláška s výčtem, koncept
//           okna se nezmění (jako `nastavení import`); platný soubor se načte a OK ho uloží
//  R4O2-9   `nastavení kreslil ""` vyprázdní autora (ne výpis)
//  R4O2-8   `uchopení mřížka vyp` / `zobraz pravoúhlá` v aplikaci dál mění Nastavení (cesta okna beze změny)
//  R4O2-3   JSON řádek {"cmd": "…"} = textový řádek (konzole window.mncad.run)
//  R4O2-1   `prodloužit e1 5` = ✗ s oběma zápisy (malé e = entita skici, hrana plochy velké E)
//  R4O2-2   `export skript` nese nepředepsané / drsnost / hrany / promítání listu i když se shodují s Nastavením
//  R4O2-4/5/6  sestava se svarem: neplatná metoda ✗; po přesunu komponenty `sestava svary` ⚠ a window.mncad.exportDrawing
//           stav „pracovní“ s bodem „se nedotýkají“ (jádro okna – cad.clearance)
//  RPL-2D-DIMLWD-NUM  `2d kótovací-styl upravit ISO-25 dimlwd -2 dimlwe -1` = ByBlock / ByLayer, `dimlwd -5` = ✗
// Spuštění: E2E_BASE=http://localhost:3785 node e2e/cad-w24r6-tc1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');

const S = (process.argv[2] || '/tmp/e2e-w24r6-tc1').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r6-tc1: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3785').replace(/\/$/, '');
const NO_GL = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];
const KEY = 'mn-cad-settings-v2';

(async () => {
  const browser = await chromium.launch({ args: NO_GL });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'cs-CZ' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && document.body.innerText.includes('OCCT') && !/Načítám jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(800);
  await p.keyboard.press('Escape').catch(() => {});
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(300); };
  const ls = () => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, KEY);
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());

  await safe('R4O2-7', async () => {
    await run('nastavení krok mřížky 7');
    const before = await ls();
    const bad = path.join(S, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ app: 'mnastrojarna-cad-settings', version: 2, settings: { gridStep: -5, author: 'Z Importu', shortcuts: { 'feature.fillet': 'Ctrl+Z', 'sketch.line': 'Ctrl+S' } } }));
    await blur();
    await p.keyboard.press('Control+,');
    await p.waitForTimeout(600);
    await p.locator('input[type=file][accept=".json"]').setInputFiles(bad); // vstup Importu okna Nastavení (ostatní vstupy berou .mncad, obrázky …)
    // hláška askNotice: text je v nadpisu dotazu [data-ask-title] (bez [data-ask-body])
    await p.waitForSelector('[data-ask] [data-ask-ok]', { timeout: 15000 });
    const body = await p.locator('[data-ask]').innerText();
    ok(/neplatných hodnot – nic se nezměnilo/.test(body) && /gridStep/.test(body) && /Ctrl\+Z: kombinace je v aplikaci pevně obsazená/.test(body) && /Ctrl\+S/.test(body), `Import špatného souboru: hláška s výčtem (${body.slice(0, 220)})`);
    await p.locator('[data-ask-ok]').click();
    await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'OK', exact: true }).click();
    await p.waitForTimeout(500);
    const after = await ls();
    ok(after.gridStep === 7 && after.author === before.author && (after.shortcuts || {})['feature.fillet'] !== 'Ctrl+Z', `po Importu špatného souboru a OK nic nezměněno: krok ${after.gridStep}, autor „${after.author}“`);
    const good = path.join(S, 'good.json');
    fs.writeFileSync(good, JSON.stringify({ app: 'mnastrojarna-cad-settings', version: 2, settings: { gridStep: 2.5, author: 'Z Importu' } }));
    await blur();
    await p.keyboard.press('Control+,');
    await p.waitForTimeout(600);
    await p.locator('input[type=file][accept=".json"]').setInputFiles(good);
    await p.waitForTimeout(600);
    const noticed = await p.locator('[data-ask]').isVisible().catch(() => false);
    await p.getByRole('button', { name: 'OK', exact: true }).click();
    await p.waitForTimeout(500);
    const g = await ls();
    ok(!noticed && g.gridStep === 2.5 && g.author === 'Z Importu', `Import platného souboru + OK: krok ${g.gridStep}, autor „${g.author}“`);
  });

  await safe('R4O2-9', async () => {
    const t = await run('nastavení kreslil ""');
    const s = await ls();
    ok(s.author === '' && !/= nastavení author/.test(t), `nastavení kreslil "" → autor prázdný (${t.split('\n')[0]})`);
  });

  await safe('R4O2-8', async () => {
    await run('nový díl "U"');
    await idle();
    await run('uchopení mřížka vyp');
    const a = await ls();
    await run('uchopení mřížka zap');
    const b = await ls();
    const t = await run('zobraz pravoúhlá');
    const c2 = await ls();
    await run('zobraz perspektiva');
    ok(a.snapGrid === false && b.snapGrid === true && c2.ortho === true && /✓ promítání/.test(t), `aplikace: uchopení mřížka vyp/zap → snapGrid ${a.snapGrid}/${b.snapGrid}, zobraz pravoúhlá → ortho ${c2.ortho}`);
  });

  await safe('R4O2-3', async () => {
    await run('nový díl "J"');
    await idle();
    const t = await run('{"cmd": "kvádr 12 12 12"}');
    await idle();
    const d = await p.evaluate(() => window.mncad.getDocument());
    ok(/✓/.test(t) && d.features.some((f) => f.type === 'box' && f.size && f.size[0] === 12), `JSON řádek {"cmd"} = kvádr (${t.split('\n')[0]})`);
    const e = await run('{"příkaz": "kvádr 5 5 5"}');
    ok(/JSON řádek je dokument nebo prvek/.test(e), `JSON bez type → rada (${e.split('\n').find((l) => /✗/.test(l)) || e.slice(0, 120)})`);
  });

  await safe('R4O2-1', async () => {
    const t = await run('prodloužit e1 5');
    ok(/malé e1 je entita skici/.test(t) && /prodloužit E1 5 \[G1\|G2\]/.test(t), `prodloužit e1 5 → ✗ s oběma zápisy (${(t.split('\n').find((l) => /malé e1/.test(l)) || t).slice(0, 200)})`);
  });

  await safe('R4O2-2', async () => {
    await run('nastavení tolerance "ISO 2768-f"\nnastavení drsnost "Ra 1,6"');
    // list s volbami vznikne hned (holé `výkres` v aplikaci jen otevře záložku, list založí plocha výkresu)
    await run('nový díl "Deska"\nkvádr 40 30 10\nvýkres A3 pohledy přední');
    await idle();
    await p.waitForFunction(() => (window.mncad.getDocument().drawings || []).length > 0, null, { timeout: 60000 });
    const s = await p.evaluate(() => window.mncad.script());
    ok(/nepředepsané="ISO 2768-f"/.test(s) && /drsnost="Ra 1,6"/.test(s) && /hrany=/.test(s) && /promítání [AE]/.test(s), `window.mncad.script(): razítko nese údaje z Nastavení (${(s.split('\n').find((l) => /razítko/.test(l)) || '').slice(0, 200)})`);
    await run('nastavení tolerance výchozí\nnastavení drsnost výchozí');
  });

  await safe('R4O2-456', async () => {
    const setup = ['nový díl "Deska"', 'kvádr 60 40 10', 'nový díl "Sloupek"', 'kvádr 10 10 40', 'nová sestava "Svarek"', 'vložit "Deska" ukotvit', 'vložit "Sloupek" v 25 15 10', 'sestava svar "Deska" "Sloupek" koutový a5 délka 20'];
    let t = await run(setup.join('\n'));
    await idle();
    ok(/✓[^\n]*značk[^\n]*svaru|✓[^\n]*Svar 1/i.test(t), `sestava se značkou svaru (${(t.split('\n').filter((l) => /svar/i.test(l)).pop() || '').slice(0, 160)})`);
    t = await run('sestava svar 1 metoda 99999');
    ok(/metoda je číslo ISO 4063/.test(t), 'sestava svar metoda 99999 → ✗ (ISO 4063)');
    t = await run('sestava komponenta "Sloupek" v 200 0 0');
    await idle();
    t = await run('sestava svary');
    ok(/se nedotýkají/.test(t) && /⚠/.test(t), `po přesunu: sestava svary ⚠ (${(t.split('\n').find((l) => /nedotýkají/.test(l)) || '').slice(0, 200)})`);
    await run('výkres');
    await idle();
    const r = await p.evaluate(async () => { try { const x = await window.mncad.exportDrawing('pdf'); return { ok: true, state: x.state }; } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; } });
    ok(r.ok && r.state && r.state.state === 'pracovní' && r.state.open.some((o) => /se nedotýkají/.test(o)), `window.mncad.exportDrawing: stav ${r.state && r.state.state}, body ${r.state ? r.state.open.join(' | ').slice(0, 200) : r.msg}`);
  });

  await safe('DIMLWD', async () => {
    let t = await run('2d nový T\n2d kótovací-styl upravit ISO-25 dimlwd -2 dimlwe -1\n2d kótovací-styl vypsat');
    ok(/DIMLWD=ByBlock|dimlwd[^\n]*ByBlock/i.test(t), `2d dimlwd -2 → ByBlock (${(t.split('\n').find((l) => /DIMLWD/i.test(l)) || '').slice(0, 160)})`);
    t = await run('2d kótovací-styl upravit ISO-25 dimlwd -5');
    ok(/DIMLWD: tloušťka čáry: 0–2,11 mm/.test(t), `2d dimlwd -5 → ✗ (${(t.split('\n').find((l) => /DIMLWD/.test(l)) || '').slice(0, 160)})`);
  });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await browser.close();
})();
