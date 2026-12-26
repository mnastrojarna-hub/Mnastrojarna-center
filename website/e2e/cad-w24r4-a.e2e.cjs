// Vlna 24, kolo 4, stopa a – textové příkazy ručních nástrojů skici v GUI (jeden běh, neutrální geometrie):
//  SK-001          (QA3-U29) scénář 4. 12.: bod ve středu úsečky (vložený textem `bod e1.střed`) jde vybrat klikem a smazat, úsečka zůstane
//  SK-010…SK-050   nástroje skici textem do skici otevřené ve skicáři (srazit roh, kružnice body, zrcadlit, pole, oříznout) – editor ukáže výsledek
//  SK-051…SK-067   `uchopení <druh> zap|vyp` → přepínače na pásu (Uchopení, AV, Přichytit k mřížce) a „Kóty při kreslení“ ve skicáři
//  SK-068          `skica dokončit` → editor skici se zavře, skica zůstane
//  SK-069          `skica zavřít` → prázdná skica se smaže, editor se zavře
// Spuštění: E2E_BASE=http://localhost:3807 node e2e/cad-w24r4-a.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3807').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 180000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const run = async (t) => String(await p.evaluate((t) => window.mncad.run(t), t));
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const safe = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  // uchopení jsou od vlny 26 v nabídce Uchopení se zaškrtnutím
  const active = async (id) => /^snap-/.test(id) ? (await ribbonBtn(id).getAttribute('aria-checked').catch(() => '')) === 'true' : /bg-\[#fde3e1\]/.test((await ribbonBtn(id).getAttribute('class').catch(() => '')) || '');
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const ls = (k) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, k);
  const canvas = () => p.locator('[data-sketch-canvas]').boundingBox();
  const hints = () => p.evaluate(() => window.mncad.hints());
  const sketch = async () => (await getDoc()).features.filter((f) => f.type === 'sketch').pop();
  const esc2 = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); };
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
    await run(`nový díl ${name}`);
    await p.waitForTimeout(500);
    await p.mouse.click(750, 500);
    await p.keyboard.press('s');
    const xy = p.getByRole('button', { name: /Rovina XY/ }).first();
    if (await xy.isVisible({ timeout: 3000 }).catch(() => false)) await xy.click();
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 });
    await p.waitForTimeout(500);
  };
  const editorOpen = async () => (await p.locator('[data-sketch-canvas]').count()) > 0;

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 }); await start(p);

  // ═══ SK-001 (QA3-U29): bod ve středu úsečky – entity textem do otevřené skici, výběr klikem ═══
  await safe('SK-001', async () => {
    await openSketch('Skica nastroje');
    const out = await run('úsečka 0 0 40 0\núsečka 0 0 0 30\nbod e1.střed');
    await p.waitForTimeout(400);
    await p.mouse.move(750, 300); await p.keyboard.press('f'); await p.waitForTimeout(500);
    const sk0 = await sketch();
    const pt = sk0.entities.find((e) => e.type === 'point');
    const mid = (sk0.constraints || []).some((c) => c.type === 'midpoint');
    ok(!!pt && Math.abs(pt.p[0] - 20) < 1e-6 && Math.abs(pt.p[1]) < 1e-6 && mid, `SK-056/057: bod e1.střed textem do otevřené skice = [20; 0] s vazbou Ve středu (${out.split('\n').filter((l) => /bod|ℹ|✗/.test(l)).join(' / ').slice(0, 200)})`);
    const v = await viewOf();
    const m = at(v, [20, 0]);
    await p.keyboard.press('v'); await p.waitForTimeout(100);
    await p.mouse.move(m.x + 1, m.y); await p.mouse.click(m.x + 1, m.y); await p.waitForTimeout(250);
    await p.keyboard.press('Delete'); await p.waitForTimeout(300);
    const n1 = (await sketch()).entities;
    ok(n1.filter((e) => e.type === 'point').length === 0 && n1.filter((e) => e.type === 'line').length === 2, `SK-001 (QA3-U29, scénář 4. 12.): klik na bod ve středu úsečky vybral bod – smazán bod, úsečky zůstaly (${n1.map((e) => e.type).join(',')})`);
    await esc2();
  });

  // ═══ nástroje skici textem do skici otevřené ve skicáři ═══
  await safe('SK-tools', async () => {
    const n0 = (await sketch()).entities.length;
    const o1 = await run('srazit roh e1 e2 5');
    const s1 = await sketch();
    const ch = s1.entities.find((e) => e.type === 'line' && Math.abs(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) - Math.SQRT2 * 5) < 1e-3);
    ok(s1.entities.length === n0 + 1 && !!ch, `SK-040 srazit roh textem: nová úsečka sražení 5 × 5 v otevřené skice (${o1.split('\n').find((l) => /roh/.test(l)) || o1.slice(0, 160)})`);
    const o2 = await run('kružnice body 10 10 20 10 15 15');
    const c = (await sketch()).entities.find((e) => e.type === 'circle');
    ok(!!c && Math.abs(c.r - 5) < 1e-6 && Math.abs(c.cx - 15) < 1e-6 && Math.abs(c.cy - 10) < 1e-6, `SK-010 kružnice body (3 body): Ø10 se středem [15; 10] (${o2.split('\n')[0].slice(0, 120)})`);
    const idC = `e${(await sketch()).entities.findIndex((e) => e.type === 'circle') + 1}`;
    const o3 = await run(`pole ${idC} 3 krok 12 0`);
    const circles = (await sketch()).entities.filter((e) => e.type === 'circle');
    ok(circles.length === 3 && circles.map((e) => e.cx).sort((a, b) => a - b).join(',') === '15,27,39', `SK-046 pole ${idC} 3 krok 12 0: tři kružnice (${circles.map((e) => e.cx).join(',')}) ${o3.split('\n')[0].slice(0, 100)}`);
    const o4 = await run(`zrcadlit ${idC} osa X`);
    const mirrored = (await sketch()).entities.filter((e) => e.type === 'circle' && Math.abs(e.cy + 10) < 1e-6);
    ok(mirrored.length === 1, `SK-044 zrcadlit osa X: kopie se středem Y = -10 (${o4.split('\n')[0].slice(0, 100)})`);
    await p.waitForTimeout(300);
    const drawn = await p.locator('[data-sketch-canvas] circle').count();
    ok(drawn >= 4, `skicář vykreslil výsledek textových nástrojů (kružnic v kresbě ${drawn})`);
    await p.screenshot({ path: S + 'sk-nastroje-textem.png' });
  });

  // ═══ uchopení textem → přepínače v GUI ═══
  await safe('SK-snap', async () => {
    await ribbonTab(/^(Skica|Sketch|Skizze)$/);
    const i0 = await active('snap-int');
    let out = await run('uchopení průsečík vyp');
    await p.waitForTimeout(250);
    const i1 = await active('snap-int');
    const lsInt = (await ls('mn-cad-snaps-v1')).int;
    ok(i0 === true && i1 === false && lsInt === false, `SK-060 uchopení průsečík vyp: přepínač Průsečík na pásu zhasl (${i0} → ${i1}, uloženo ${lsInt}) ${out.split('\n').find((l) => /uchopení/.test(l)) || ''}`);
    out = await run('uchopení průsečík');
    await p.waitForTimeout(250);
    ok((await active('snap-int')) === true && /přepnuto/.test(out), `uchopení průsečík (bez zap/vyp) přepne zpět: ${out.split('\n').find((l) => /uchopení/.test(l)) || out.slice(0, 120)}`);

    out = await run('uchopení vše vyp');
    await p.waitForTimeout(250);
    const ids = ['end', 'mid', 'center', 'quad', 'int', 'near', 'perp', 'tan', 'origin'];
    const offAll = []; for (const k of ids) offAll.push(await active(`snap-${k}`)); // nabídka je jedna, čte se po řadě
    ok(offAll.every((x) => x === false), `SK-056…SK-064 uchopení vše vyp: všech 9 přepínačů uchopení zhaslo (${offAll.join(',')})`);
    await p.screenshot({ path: S + 'sk-uchopeni-vypnuto.png' });
    out = await run('uchopení vše zap');
    await p.waitForTimeout(250);
    const onAll = []; for (const k of ids) onAll.push(await active(`snap-${k}`)); // nabídka je jedna, čte se po řadě
    ok(onAll.every((x) => x === true), `uchopení vše zap: všech 9 rozsvíceno (${onAll.join(',')})`);

    out = await run('uchopení vodítka vyp');
    await p.waitForTimeout(250);
    ok((await active('snap-infer')) === false, `SK-065 uchopení vodítka vyp: Zarovnání (vodítka) zhaslo`);
    await run('uchopení vodítka zap');

    out = await run('uchopení vazby vyp');
    await p.waitForTimeout(300);
    const av = await active('snap-auto');
    const prefAv = (await ls('mn-cad-settings-v2')).autoConstraints;
    ok(av === false && prefAv === false, `SK-066 uchopení vazby vyp: AV na pásu zhasly a Nastavení → Automatické vazby = ${prefAv}`);
    await run('uchopení vazby zap');
    await p.waitForTimeout(300);
    ok((await active('snap-auto')) === true && (await ls('mn-cad-settings-v2')).autoConstraints === true, 'uchopení vazby zap: AV zpět');

    out = await run('uchopení mřížka vyp');
    await p.waitForTimeout(300);
    const g = await active('grid');
    const prefG = (await ls('mn-cad-settings-v2')).snapGrid;
    ok(g === false && prefG === false, `SK-051 uchopení mřížka vyp: Přichytit k mřížce zhaslo (pás ${g}, Nastavení ${prefG})`);
    await run('uchopení mřížka zap');
    await p.waitForTimeout(300);
    ok((await active('grid')) === true, 'uchopení mřížka zap: zpět');

    const dimBtn = p.locator('[data-sketch-canvas]').locator('xpath=ancestor::*[1]').locator('button[title^="Kótovat při kreslení"]').first();
    const dimBtnAny = (await dimBtn.count()) ? dimBtn : p.locator('button[title^="Kótovat při kreslení"]').first();
    out = await run('uchopení kóty zap');
    await p.waitForTimeout(300);
    const d1 = /bg-\[#dbeafe\]/.test((await dimBtnAny.getAttribute('class').catch(() => '')) || '');
    const lsD1 = (await ls('mn-cad-sketch-opts-v1')).autoDim;
    out = await run('uchopení kóty vyp');
    await p.waitForTimeout(300);
    const d0 = /bg-\[#dbeafe\]/.test((await dimBtnAny.getAttribute('class').catch(() => '')) || '');
    ok(d1 === true && d0 === false && lsD1 === true, `SK-067 uchopení kóty zap / vyp: přepínač „Kóty při kreslení“ ve skicáři (${d1} → ${d0}, uloženo ${lsD1})`);

    out = await run('uchopení');
    ok(/uchopení: /.test(out) && /Průsečík zap/.test(out), `uchopení (výpis stavu): ${out.split('\n').find((l) => /uchopení: /.test(l))?.slice(0, 220)}`);
  });

  // ═══ SK-068: skica dokončit ═══
  await safe('SK-068', async () => {
    const id = (await sketch()).id;
    const out = await run('skica dokončit');
    await p.waitForTimeout(600);
    const open = await editorOpen();
    const still = (await getDoc()).features.find((f) => f.id === id);
    ok(!open && !!still && still.entities.length >= 6, `SK-068 skica dokončit: editor zavřen (${!open}), skica zůstala (${still && still.entities.length} entit) – ${out.split('\n').find((l) => /dokončena/.test(l))?.slice(0, 160)}`);
    await p.screenshot({ path: S + 'sk-dokonceno.png' });
  });

  // ═══ SK-069: skica zavřít (prázdná se smaže) ═══
  await safe('SK-069', async () => {
    await openSketch('Skica prazdna');
    ok(await editorOpen(), 'SK-069: prázdná skica otevřena');
    const out = await run('skica zavřít');
    await p.waitForTimeout(600);
    const open = await editorOpen();
    const sketches = (await getDoc()).features.filter((f) => f.type === 'sketch').length;
    ok(!open && sketches === 0, `SK-069 skica zavřít: editor zavřen (${!open}), prázdná skica smazána (skic ${sketches}) – ${out.split('\n').find((l) => /zavřena/.test(l))?.slice(0, 160)}`);
  });

  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | ').slice(0, 400));
  await b.close();
})();
