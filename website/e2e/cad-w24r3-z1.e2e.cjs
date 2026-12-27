// Vlna 24, kolo 3, stopa z1 – GUI (jeden běh, neutrální geometrie):
//  QA3-B45  jednotky palce v Nastavení: stavový řádek „in“, pole Průměr díry v palcích (uloží mm), natočení komponenty bez převodu
//  E9       Esc v číselném poli vrátí rozepsanou hodnotu (záměr), Tab / Enter ji potvrdí
//  QA3-B100 změna Rz komponenty se Šroubem v panelu polohy dopočte posuv podle stoupání (bez konfliktu)
//  QA3-U08  Rozdělit těleso: pole „Poloha roviny“ (XZ 40 = Y 40 jako u Rozříznout) a volba Obrátit směr
//  QA3-U77  2D pole: volba Asociativní v příkazovém řádku → jedno vložení se sloupci a řádky
// Spuštění: E2E_BASE=http://localhost:3752 node e2e/cad-w24r3-z1.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r3-z1').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r3-z1: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3752').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const num = (s) => Number(String(s).replace(/\s| /g, '').replace(',', '.'));

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  // QA3-B45: uložené nastavení – palce, 3 desetinná místa
  await ctx.addInitScript(() => {
    try {
      if (!sessionStorage.getItem('z1-init')) {
        localStorage.setItem('mn-cad-settings-v2', JSON.stringify({ rev: 4, units: 'inch', decimals: 3 }));
        sessionStorage.setItem('z1-init', '1');
      }
    } catch {}
  });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(400); };
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const featRow = async (pred) => { const d = await getDoc(); const f = d.features.find(pred); await p.locator(`[data-feature-row="${f.id}"]`).first().click(); await p.waitForTimeout(500); return f; };

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await start(p);
  await p.keyboard.press('Escape').catch(() => {});

  // ═══ QA3-B45 + E9 ═══
  await safe('B45', async () => {
    await run('nový díl Jednotky\nkvádr 100 60 20\ndíra 8 skrz v 20 30 20');
    await idle();
    const unit = (await p.locator('[data-status-unit]').first().innerText().catch(() => '')).trim();
    ok(unit === 'in', `B45: stavový řádek ukazuje jednotku palce („${unit}“)`);
    const hole = await featRow((f) => f.type === 'hole');
    const field = p.getByLabel('Průměr', { exact: true }).first();
    await field.waitFor({ timeout: 10000 });
    const v0 = await field.inputValue();
    ok(Math.abs(num(v0) - 8 / 25.4) < 0.001, `B45: Průměr 8 mm zobrazen v palcích (${v0})`);
    const unitSpan = await p.locator('label:has(input[aria-label="Průměr"]) [data-num-unit]').first().getAttribute('data-num-unit').catch(() => null);
    ok(unitSpan === 'in', `B45: přípona pole je „in“ (${unitSpan})`);
    // E9: Esc zahodí rozepsanou hodnotu
    await field.click();
    await field.fill('0.5');
    await field.press('Escape');
    await p.waitForTimeout(600);
    let d = await getDoc();
    const dia = () => d.features.find((f) => f.id === hole.id).diameter;
    // Esc v poli odpovídá Stornu: okno se zavře a nic se nezapíše; řádek stromu ho otevře znovu s původní hodnotou
    ok(Math.abs(dia() - 8) < 1e-9 && !(await field.isVisible()), `E9: Esc nic nezapíše a okno zavře jako Storno (${dia()} mm)`);
    await featRow((f) => f.type === 'hole');
    await field.waitFor({ timeout: 10000 });
    ok((await field.inputValue()) === v0, `E9: po novém otevření je v poli původní hodnota (${v0})`);
    // Tab potvrdí (palce → mm)
    await field.click();
    await field.fill('0.5');
    await field.press('Tab');
    await idle();
    d = await getDoc();
    ok(Math.abs(dia() - 12.7) < 1e-6, `B45/E9: zadání 0,5 in + Tab uloží 12,7 mm (${dia()})`);
    const chip = (await p.locator('[data-bbox-chip]').first().innerText().catch(() => '')).trim();
    const vchip = (await p.locator('[data-volume-chip]').first().innerText().catch(() => '')).trim();
    ok(/ in$/.test(chip) && /in³/.test(vchip), `B45: patička okna – obálka a objem v palcích (${chip} · ${vchip})`);
    await p.screenshot({ path: S + 'b45.png' });
  });

  // ═══ QA3-B100 (+ B45: natočení bez převodu) ═══
  await safe('B100', async () => {
    await run('nový díl "Pouzdro Z1"\nkvádr 40 40 20\ndíra 10 skrz v 20 20 20\nnový díl "Cep Z1"\nválec 10 40\nnová sestava "Sroub Z1"\nvložit "Pouzdro Z1" ukotvit\nvložit "Cep Z1" v 20 20 0');
    await idle();
    const log = await run('sestava vazba šroub "Cep Z1" Ø10 "Pouzdro Z1" Ø10 stoupání 8');
    await idle();
    let d = await getDoc();
    const cep = d.components.find((c) => /Cep Z1/.test(c.name));
    ok(d.mates?.some((m) => m.type === 'screw'), `B100: vazba Šroub vytvořena (${log.split('\n').filter((l) => /šroub|Šroub|✗/.test(l)).slice(0, 2).join(' · ')})`);
    const pos0 = cep.placement.position.slice();
    const rot0 = cep.placement.rotation.slice();
    // řádek stromu sestavy (vlevo pod záložkami) – ne záložka dílu stejného názvu nahoře
    const cands = p.getByText(cep.name, { exact: true });
    for (let i = 0; i < (await cands.count()); i++) {
      const bx = await cands.nth(i).boundingBox();
      if (bx && bx.x < 280 && bx.y > 200) { await cands.nth(i).click(); break; }
    }
    await p.waitForTimeout(600);
    const rotBox = p.locator('div:has(> p:text-is("Natočení X / Y / Z [°]"))').first();
    const rz = rotBox.locator('input').nth(2);
    await rz.waitFor({ timeout: 10000 });
    ok(Math.abs(num(await rz.inputValue()) - rot0[2]) < 1e-6, `B45: natočení se v palcích nepřevádí (${await rz.inputValue()} = ${rot0[2]})`);
    await rz.click();
    await rz.fill(String(rot0[2] + 90));
    await rz.press('Tab');
    await idle();
    await p.waitForTimeout(800);
    d = await getDoc();
    const c1 = d.components.find((c) => c.id === cep.id);
    const dz = c1.placement.position[2] - pos0[2];
    ok(Math.abs(Math.abs(dz) - 2) < 1e-3, `B100: Rz +90° dopočte posuv o stoupání/4 = 2 mm (Δz ${dz.toFixed(4)})`);
    ok(Math.abs(((c1.placement.rotation[2] - rot0[2] - 90) % 360)) < 1e-3, `B100: zadaný úhel zůstal (${c1.placement.rotation[2]})`);
    const body = await p.evaluate(() => document.body.innerText);
    ok(!/konflikt/i.test(body.split('\n').filter((l) => /vazb/i.test(l)).join('\n')), 'B100: žádné hlášení konfliktu vazeb');
    await p.screenshot({ path: S + 'b100.png' });
  });

  // ═══ QA3-U08 ═══
  await safe('U08', async () => {
    await run('nový díl Rez\nkvádr 100 100 20\nprvek surf.split plane=XZ offset=40 keep=positive');
    await idle();
    const vin = async () => num(((await p.locator('[data-volume-chip]').first().innerText().catch(() => '')).match(/[\d  ,.]+/) || [''])[0]);
    const d = await getDoc();
    const sp = d.features.find((f) => f.ext === 'surf.split');
    ok(sp && sp.data.pos === 1, 'U08: nový prvek má odsazení = polohu roviny (pos 1)');
    const v0 = await vin();
    ok(Math.abs(v0 - 120000 / 25.4 ** 3) < 0.01, `U08: XZ 40, + strana = Y > 40 → 100 × 60 × 20 mm (${v0} in³)`);
    await featRow((f) => f.ext === 'surf.split');
    const body = await p.evaluate(() => document.body.textContent);
    ok(/Poloha roviny/.test(body) && /souřadnice na kolmé ose/.test(body), 'U08: formulář ukazuje „Poloha roviny“ s vysvětlením osy');
    const flip = p.locator('label', { hasText: 'Obrátit směr' }).locator('input[type=checkbox]').first();
    ok((await flip.count()) === 1, 'U08: volba Obrátit směr ve formuláři');
    await flip.check();
    await idle();
    const d2 = await getDoc();
    ok(d2.features.find((f) => f.ext === 'surf.split').data.flip === true, 'U08: Obrátit směr uložen do prvku');
    const v1 = await vin();
    ok(Math.abs(v1 - 80000 / 25.4 ** 3) < 0.01, `U08: po Obrátit směr zůstane strana Y < 40 → 100 × 40 × 20 mm (${v1} in³)`);
    await p.screenshot({ path: S + 'u08.png' });
  });

  // ═══ QA3-U77 ═══
  await safe('U77', async () => {
    await run('2d nový POLEZ1');
    await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => window.mncad.draft('kružnice 0,0 2'));
    const dd = async () => (await p.evaluate(() => window.mncad.getDocument())).draft;
    const id = (await dd()).entities[0].id;
    const input = p.getByLabel('Příkazový řádek');
    const cmd = async (t, wait = 300) => { await input.click(); await input.fill(t); await input.press('Enter'); await p.waitForTimeout(wait); };
    await cmd(`pole-obdélníkové ${id}`, 500);
    for (const v of ['3', '2', '20', '10', '0']) await cmd(v, 250);
    const choice = p.locator('[data-kw="associative"]').first();
    ok((await choice.count()) === 1, 'U77: výzva pole nabízí tlačítko Asociativní');
    await choice.click();
    await p.waitForTimeout(600);
    const d = await dd();
    const ins = d.entities.find((e) => e.type === 'insert');
    ok(d.entities.length === 1 && ins && ins.cols === 3 && ins.rows === 2 && ins.colSpacing === 20, `U77: jedno vložení se sloupci 3 × řádky 2 (${JSON.stringify(ins && { cols: ins.cols, rows: ins.rows, block: ins.block })})`);
    await p.screenshot({ path: S + 'u77.png' });
  });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { ok(false, 'výjimka: ' + (e && e.stack ? e.stack : e)); });
