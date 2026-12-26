// Vlna 24, kolo 6, stopa tc2 – GUI v produkčním sestavení s WebGL (swiftshader), neutrální geometrie:
//  R4O2-11  skicář: Lineární / Kruhové pole – počet 1, 2,5, 600 = hláška u pole (data-ask-error), dialog zůstává; 3 kusy projdou
//  R4O2-10  skicář: Změnit měřítko s k = 0 = hláška, entity beze změny (dřív tiše nic)
//  VER4-ux-U6 / REG4-3-4  formulář Lineární pole: přepnutí Krok mezi kusy ↔ Celková délka převede hodnotu (5 ks: 20 ↔ 80)
//  R4O2-14  dělicí rovina / vyhazovače / chlazení textem v aplikaci (sdílený výpočet mold-step.ts) – řez, díry, sestava
//  R4O2-16  zrcadlový díl: záložka „X (zrcadlový díl)“ = stejné jméno jako v kusovníku
//  RPL-N-SKICA-STAV  `skica stav` v aplikaci = výpis, žádná nová skica
//  R4O2-17  `nastavení přichytávat k mřížce ne` podle popisku okna Nastavení
// Spuštění: E2E_BASE=http://localhost:3786 node e2e/cad-w24r6-tc2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r6-tc2').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r6-tc2: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3786').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => !!window.mncad && document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const docOf = (name, features) => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then((r) => (typeof r === 'string' ? r : JSON.stringify(r)));
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const body = () => p.locator('body').innerText();
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(400); };
  const esc2 = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); };
  const safe = async (name, fn) => {
    if (ONLY && !ONLY.has(name)) return;
    try { await fn(); } catch (e) {
      const at = (String(e && e.stack || '').match(/cad-w24r6-tc2\.e2e\.cjs:(\d+)/) || [])[1];
      ok(false, `${name}: výjimka (ř. ${at}) ${String(e && e.message || e).split('\n')[0].slice(0, 300)}`);
      await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {});
      await esc2().catch(() => {});
    }
  };

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await start(p);
  await p.keyboard.press('Escape').catch(() => {});
  const gl = (await p.locator('[data-gl-host]').count()) > 0 && !/WebGL není dostupné/.test(await body());
  ok(gl, 'WebGL je k dispozici (3D okno s data-gl-host)');

  // ═══ skicář: pole a měřítko (R4O2-10, R4O2-11) ═══
  const canvas = () => p.locator('[data-sketch-canvas]').boundingBox();
  const hints = () => p.evaluate(() => window.mncad.hints());
  const sketch = async () => (await getDoc()).features.filter((f) => f.type === 'sketch').pop();
  const ents = async () => ((await sketch()) || { entities: [] }).entities;
  const viewOf = async () => {
    const bx = await canvas();
    const pts = (await hints()).map((h) => { const m = /\[(-?[\d,.]+); (-?[\d,.]+)\]$/.exec(h.title); return m ? { mm: [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))], px: [bx.x + h.x, bx.y + h.y] } : null; }).filter(Boolean);
    let best = null;
    for (const a of pts) for (const c of pts) { const d = Math.hypot(c.px[0] - a.px[0], c.px[1] - a.px[1]); if (!best || d > best.d) best = { a, c, d }; }
    if (!best || best.d < 20) throw new Error('viewOf: málo štítků');
    const scale = best.d / Math.hypot(best.c.mm[0] - best.a.mm[0], best.c.mm[1] - best.a.mm[1]);
    return { scale, ox: best.a.px[0] - best.a.mm[0] * scale, oy: best.a.px[1] + best.a.mm[1] * scale };
  };
  const at = (v, mm) => ({ x: v.ox + mm[0] * v.scale, y: v.oy - mm[1] * v.scale });
  const openSketch = async (name) => {
    await run(`nový díl "${name}"`);
    await p.waitForTimeout(500);
    await p.mouse.click(750, 500);
    await p.keyboard.press('s');
    const xy = p.getByRole('button', { name: /Rovina XY/ }).first();
    if (await xy.isVisible({ timeout: 3000 }).catch(() => false)) await xy.click();
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 });
    await p.waitForTimeout(500);
  };
  const rect6040 = async () => {
    await p.keyboard.press('r'); await p.waitForTimeout(100);
    await p.evaluate(() => window.mncad.clickHint('O')); await p.waitForTimeout(150);
    await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter');
    await p.waitForTimeout(400);
    await esc2(); await p.keyboard.press('f'); await p.waitForTimeout(400);
  };
  const pickRect = async (v) => { await p.keyboard.press('v'); await p.waitForTimeout(100); const q = at(v, [15, 40]); await p.mouse.click(q.x, q.y); await p.waitForTimeout(250); };
  const askInput = () => p.locator('[data-ask-unit]').first().locator('xpath=..').locator('input').first();
  const askTry = async (val) => {
    const inp = askInput();
    await inp.fill(val); await inp.press('Enter'); await p.waitForTimeout(250);
    const open = await p.locator('[data-ask-unit]').count();
    const err = open ? ((await p.locator('[data-ask-error]').first().innerText().catch(() => '')) || '').trim() : '';
    return { open: open > 0, err };
  };

  await safe('R4O2-11', async () => {
    await openSketch('Pole skici');
    await rect6040();
    const v = await viewOf();
    const n0 = (await ents()).length;
    await pickRect(v);
    await p.getByRole('button', { name: 'Lineární pole' }).first().click(); await p.waitForTimeout(250);
    const a = at(v, [30, 20]); const c = at(v, [45, 20]);
    await p.mouse.click(a.x, a.y); await p.waitForTimeout(200);
    await p.mouse.click(c.x, c.y); await p.waitForTimeout(300);
    await p.waitForSelector('[data-ask-unit]', { timeout: 5000 });
    const r1 = await askTry('1');
    ok(r1.open && /aspoň 2/.test(r1.err), `R4O2-11: lineární pole 1 ks → hláška u pole, dialog zůstal („${r1.err}“)`);
    const r2 = await askTry('2,5');
    ok(r2.open && /celé číslo/.test(r2.err), `R4O2-11: 2,5 ks → hláška „celé číslo“ (dřív tiše 3) („${r2.err}“)`);
    const r3 = await askTry('600');
    ok(r3.open && /nejvýš 500/.test(r3.err), `R4O2-11: 600 ks → hláška „nejvýš 500“ (dřív bez meze) („${r3.err}“)`);
    ok((await ents()).length === n0, `R4O2-11: neplatné počty nic nepřidaly (${n0} → ${(await ents()).length})`);
    await p.screenshot({ path: S + 'r4o2-11-pole.png' });
    const r4 = await askTry('3');
    const n1 = (await ents()).length;
    ok(!r4.open && n1 > n0 && (n1 - n0) % 2 === 0, `R4O2-11: 3 ks projdou – dialog zavřen, entit ${n0} → ${n1} (2 kopie výběru)`);
    await esc2();
    // kruhové pole: stejná kontrola počtu, platná hodnota pokračuje dotazem na rozsah
    await pickRect(v);
    await p.getByRole('button', { name: 'Kruhové pole' }).first().click(); await p.waitForTimeout(250);
    const cc = at(v, [30, 20]);
    await p.mouse.click(cc.x, cc.y); await p.waitForTimeout(300);
    await p.waitForSelector('[data-ask-unit]', { timeout: 5000 });
    const k1 = await askTry('1');
    ok(k1.open && /aspoň 2/.test(k1.err), `R4O2-11: kruhové pole 1 ks → hláška u pole (dřív tiše 2) („${k1.err}“)`);
    await askTry('4');
    ok(/Rozsah pole \(°\)/.test(await body()), 'R4O2-11: kruhové pole 4 ks → dotaz na rozsah');
    await esc2();
  });

  await safe('R4O2-10', async () => {
    const v = await viewOf();
    const before = JSON.stringify(await ents());
    await pickRect(v);
    await p.getByRole('button', { name: 'Změnit měřítko' }).first().click(); await p.waitForTimeout(250);
    const c0 = at(v, [0, 0]); const r0 = at(v, [30, 0]); const r1 = at(v, [40, 0]);
    await p.mouse.click(c0.x, c0.y); await p.waitForTimeout(200);
    await p.mouse.click(r0.x, r0.y); await p.waitForTimeout(200);
    await p.mouse.move(r1.x, r1.y); await p.waitForTimeout(150);
    await p.keyboard.type('0'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    const txt = await body();
    ok(/měřítko musí být kladné \(zadáno 0\)/.test(txt), 'R4O2-10: měřítko 0 → hláška „měřítko musí být kladné (zadáno 0)“ (dřív tiše nic)');
    ok(JSON.stringify(await ents()) === before, 'R4O2-10: entity beze změny');
    await p.screenshot({ path: S + 'r4o2-10-meritko.png' });
    await esc2();
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: /Dokončit skicu|Hotovo/ }).first().click({ timeout: 3000 }).catch(() => {});
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
    await idle();
  });

  // ═══ VER4-ux-U6 / REG4-3-4: formulář lineárního pole ═══
  await safe('U6', async () => {
    const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [120, 30, 10], position: [0, 0, 0], centered: false, mode: 'new' };
    const HOLE = { id: 'h', name: 'Díra 1', type: 'hole', position: [10, 15, 10], axis: 'Z', flip: false, diameter: 5, depth: 0, cbDiameter: 0, cbDepth: 0 };
    const PAT = { id: 'pl', name: 'Pole 1', type: 'pattern', featureId: 'h', kind: 'linear', count: 5, spacing: 20, direction: [1, 0, 0] };
    await p.keyboard.press('Escape').catch(() => {});
    await run(JSON.stringify(docOf('Pole U6', [BOX, HOLE, PAT])));
    await p.waitForTimeout(1200); await idle();
    await p.locator('[data-feature-row="pl"]').first().click(); await p.waitForTimeout(800);
    const step0 = await p.getByLabel('Rozteč', { exact: true }).first().inputValue();
    await p.getByRole('button', { name: 'Celková délka', exact: true }).first().click(); await p.waitForTimeout(600);
    const tot = await p.getByLabel('Celková délka', { exact: true }).first().inputValue();
    ok(/^20([,.]0+)?$/.test(step0) && /^80([,.]0+)?$/.test(tot), `U6: 5 ks, rozteč ${step0} → Celková délka ${tot} (dřív zůstalo 20 = rozteč 5)`);
    await p.screenshot({ path: S + 'u6-celkova.png' });
    await p.getByRole('button', { name: 'Krok mezi kusy', exact: true }).first().click(); await p.waitForTimeout(600);
    const back = await p.getByLabel('Rozteč', { exact: true }).first().inputValue();
    ok(/^20([,.]0+)?$/.test(back), `U6: zpět na Krok mezi kusy → Rozteč ${back}`);
    await p.getByRole('button', { name: 'Celková délka', exact: true }).first().click(); await p.waitForTimeout(600);
    await p.getByRole('button', { name: 'Hotovo', exact: true }).first().click().catch(() => {});
    await p.waitForTimeout(800); await idle();
    const f = (await getDoc()).features.find((x) => x.id === 'pl');
    ok(f && f.spacingMode === 'total' && Math.abs(f.spacing - 80) < 1e-6, `U6: uložený prvek spacingMode=${f && f.spacingMode} spacing=${f && f.spacing} (polohy děr stejné)`);
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ═══ R4O2-14: formařské nástroje textem v aplikaci (sdílený výpočet s CLI) ═══
  await safe('R4O2-14', async () => {
    const t1 = await run('nový díl "Forma E"\nkvádr 100 60 20\ndělicí rovina');
    await idle();
    ok(/Dělicí rovina: Z = 0 mm/.test(t1) && /řez zobrazen/.test(t1) && !/host\.app-only/.test(t1), `R4O2-14: dělicí rovina v aplikaci – ✓ a řez zobrazen (${(t1.match(/Dělicí rovina[^\n]*/) || [''])[0]})`);
    const t2 = await run('vyhazovače Ø 6 rozteč 60 díry');
    await idle();
    const holes = (await getDoc()).features.filter((f) => f.type === 'hole');
    ok(/Vyhazovače:/.test(t2) && holes.length > 0, `R4O2-14: vyhazovače … díry – ${holes.length} děr v historii`);
    const t3 = await run('chlazení sestava');
    await idle();
    ok(/Chladicí okruh:/.test(t3) && /Sestava – Forma E/.test(await body()), 'R4O2-14: chlazení sestava – nová záložka „Sestava – Forma E“');
  });

  // ═══ R4O2-16: zrcadlový díl má stejné jméno v kusovníku i jako záložka ═══
  await safe('R4O2-16', async () => {
    const t = await run('nový díl "Uchyt E"\nkvádr 30 20 10\nnová sestava "Sx E"\nvložit "Uchyt E" v 10 10 10\nsestava zrcadlit "Uchyt E" YZ odsazení 50 tvar\nsestava komponenta "Uchyt E (zrcadlový díl)" v 60 10 10');
    await idle();
    const bad = t.split('\n').filter((l) => /^\s*✗/.test(l));
    const mv = /komponenta „Uchyt E \(zrcadlový díl\)“: poloha \[60; 10; 10\]/.test(t);
    ok(!bad.length && mv && /Uchyt E \(zrcadlový díl\)/.test(await body()), `R4O2-16: komponenta „Uchyt E (zrcadlový díl)“ jde upravit jménem z kusovníku (${bad[0] || (mv ? 'poloha [60; 10; 10]' : t.slice(-300))})`);
  });

  // ═══ RPL-N-SKICA-STAV: výpis bez nové skici ═══
  await safe('SKICA-STAV', async () => {
    const t = await run('nový díl "Stav E"\nskica XY: obdélník 20 10\nskica stav');
    await idle();
    const n = (await getDoc()).features.filter((f) => f.type === 'sketch').length;
    ok(n === 1 && /Skica 1/.test(t), `SKICA-STAV: skica stav = výpis, skic v dílu ${n} (dřív 2)`);
    const e = await run('skica blbost');
    ok(/neznámé slovo „blbost“/.test(e) && (await getDoc()).features.filter((f) => f.type === 'sketch').length === 1, 'SKICA-STAV: neznámé slovo za „skica“ = chyba zápisu, žádná prázdná skica');
  });

  // ═══ R4O2-17: nastavení podle popisku okna ═══
  await safe('R4O2-17', async () => {
    const ls = () => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('mn-cad-settings-v2') || '{}'); } catch { return {}; } });
    const s0 = await ls();
    const t = await run('nastavení přichytávat k mřížce ne');
    await p.waitForTimeout(300);
    const s1 = await ls();
    const bad = t.split('\n').filter((l) => /^\s*✗/.test(l));
    ok(!bad.length && /snapGrid = (false|ne)/.test(t) && s1.snapGrid === false, `R4O2-17: „nastavení přichytávat k mřížce ne“ → snapGrid=${s1.snapGrid} (${(t.match(/snapGrid[^\n]*/) || [bad[0] || t.slice(0, 200)])[0]})`);
    await run(`nastavení přichytávat k mřížce ${s0.snapGrid === false ? 'ne' : 'ano'}`);
  });

  ok(errs.length === 0, `žádná chyba stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
