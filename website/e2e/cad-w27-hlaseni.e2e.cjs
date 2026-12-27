// E2E (vlna 27, starší hlášení agentů): totéž, co umí příkaz, jde i klikáním – PC i telefon, jen syntetická geometrie.
//  (a) okno Tabulka: druh Technické podmínky a Kontrolní tabulka → vyplnit → umístit do výkresu
//  (b) panel Kontrola kót dílu se středem oblouku mimo díl: „Doplnit vše“ okótuje poloměr a konce, střed je pak určený
// Spuštění: E2E_BASE=http://localhost:3187 node e2e/cad-w27-hlaseni.e2e.cjs <složka na snímky>
const { chromium } = require('./lib/ribbon.cjs');
const { citelnost } = require('./lib/citelnost.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const DEV = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of ['pc', 'tel']) {
    const tel = dev === 'tel';
    const ctx = await b.newContext({ ...DEV[dev] });
    await ctx.addInitScript(() => { try { localStorage.setItem('mncad.report.url', 'http://127.0.0.1:9/'); } catch {} });
    await ctx.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname) || /mncad_report|supabase/.test(u.href), (r) => r.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(30000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const tap = async (s) => { const l = typeof s === 'string' ? p.locator(s).first() : s; await l.scrollIntoViewIfNeeded(); if (tel) await l.tap(); else await l.click(); await p.waitForTimeout(400); };
    try {
      await p.goto(BASE + '/cad', { waitUntil: 'load', timeout: 240000 });
      await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      await p.waitForTimeout(2500);
      await p.keyboard.press('Escape');
      await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }); // značka vývojového serveru leží přes tlačítko

      // (a) tabulky 2D
      await p.evaluate(() => window.mncad.run('2d nový Deska'));
      await p.waitForSelector('[data-draft-workspace]');
      await p.evaluate(() => window.mncad.draft('obdélník 0,0 200,120; zoom rozsah'));
      const texts = () => p.evaluate(() => JSON.stringify(window.mncad.getDocument().draft.entities.filter((e) => !['line', 'polyline'].includes(e.type)).concat(window.mncad.getDocument().draft.blocks || [])));
      for (const [kind, word, head] of [['conditions', 'Vyvážit G2,5 při 3 000 ot/min', 'TECHNICKÉ PODMÍNKY'], ['inspection', '20 H7', 'KONTROLNÍ']]) {
        const n0 = (JSON.parse(await texts())).length;
        await tap('[data-draft-workspace] [data-ribbon] [data-tip-id="table2d"] button');
        await p.waitForSelector('[data-draft-win="table"]');
        await tap(`[data-table-kind="${kind}"]`);
        if (kind === 'conditions') {
          await p.fill('[data-cell="1,0"]', 'Kalit na 58–60 HRC');
          ok(/razítka/.test(await p.innerText('[data-table-bad]')), `${dev} (a): údaj razítka okno odmítne hned a řádky nechá`);
        }
        await p.fill('[data-cell="1,0"]', word);
        const c = await citelnost(p, '[data-draft-win]', tel);
        ok(!c.kontrast.length && !c.dotyk.length, `${dev}: okno Tabulka (${kind}) je čitelné ${JSON.stringify([...c.kontrast, ...c.dotyk].slice(0, 3))}`);
        await p.screenshot({ path: `${S}w27h-${dev}-${kind}.png` });
        await tap(p.locator('[data-draft-win="table"] button', { hasText: 'Umístit do výkresu' }));
        const r = await p.locator('[data-draft-canvas]').boundingBox();
        const [x, y] = [r.x + r.width * 0.3, r.y + r.height * (kind === 'conditions' ? 0.35 : 0.6)];
        if (tel) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
        await p.waitForTimeout(600);
        const t = await texts();
        ok(JSON.parse(t).length > n0 && t.includes(word) && t.toUpperCase().includes(head), `${dev} (a): ${head} s řádkem „${word}“ je ve výkresu${t.includes(word) ? '' : ' chybí'}`);
      }
      await p.keyboard.press('Escape');

      // (b) střed oblouku mimo díl
      const log = await p.evaluate(() => window.mncad.run(['nový díl "Deska R75"', 'skica XY', 'čára 0 28,738613 0 0 80 0 80 15,901699', 'oblouk 80 15,901699 30 35 0 28,738613', 'vysunout 10', 'výkres A4 na šířku měřítko 1:1 pohledy přední,horní', 'kótovat nic'].join('\n')));
      await p.waitForTimeout(1500);
      await p.evaluate(() => window.mncad.run('výkres'));
      await p.waitForSelector('[data-title-block], [data-drawing-panel-open]', { state: 'attached' });
      if (tel) await tap('[data-drawing-panel-open]');
      await tap(p.locator('[data-drawing-panel] button', { hasText: 'Kontrola kót' }).first());
      await p.screenshot({ path: `${S}w27h-${dev}-koty-pred.png` });
      const cc = p.locator('[data-center-check]').first();
      ok(/0\/1/.test(await cc.innerText()), `${dev} (b): panel ukazuje neurčený střed (${(await cc.innerText()).slice(0, 90).replace(/\n/g, ' ')})`);
      const miss = p.locator('[data-dim-add-all]').first();
      await tap(miss);
      await p.waitForTimeout(2500);
      ok(/1\/1/.test(await cc.innerText()), `${dev} (b): po „Doplnit vše“ je střed určený (${(await cc.innerText()).slice(0, 60).replace(/\n/g, ' ')})`);
      await p.screenshot({ path: `${S}w27h-${dev}-koty-po.png` });
      if (!log) ok(false, 'běh skriptu nic nevrátil');
    } catch (e) {
      ok(false, `${dev}: ${String(e.message).split('\n')[0]}`);
      await p.screenshot({ path: `${S}w27h-${dev}-chyba.png` }).catch(() => {});
    }
    ok(!errs.length, `${dev}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close();
})();
