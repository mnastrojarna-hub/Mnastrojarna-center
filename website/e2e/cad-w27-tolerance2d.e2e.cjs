// E2E: tolerance kóty ve 2D výkresu (DD27-13) jen klikáním – nakreslený výkres, otevřené DXF a otevřené DWG, na počítači i na telefonu.
// Okno z tlačítka i dvojklikem, všechny druhy a znaménka, čárka, tečka i vzorec v poli, uložení do DXF a DWG a znovu otevření.
// Spuštění: E2E_BASE=http://localhost:3471 [W27_JEN=pc | tel-dwg] node e2e/cad-w27-tolerance2d.e2e.cjs <složka na snímky>
const { chromium } = require('./lib/ribbon.cjs');
const { citelnost } = require('./lib/citelnost.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const JEN = (process.env.W27_JEN || '').split(',').filter(Boolean);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const DEV = { pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, tel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };
const VZOR = 'čára 0,0 60,0; čára 60,0 60,40; čára 60,40 0,40; čára 0,40 0,0; kóta-lineární 0,0 60,0 30,-12; kóta-lineární 0,0 0,40 -12,20';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const dev of ['pc', 'tel']) for (const src of ['nakresleny', 'dxf', 'dwg']) {
    const id = `${dev}-${src}`, tel = dev === 'tel';
    if (JEN.length && !JEN.some((j) => id === j || id.startsWith(`${j}-`))) continue;
    const ctx = await b.newContext({ acceptDownloads: true, ...DEV[dev] });
    await ctx.addInitScript(() => { try { localStorage.setItem('mncad.report.url', 'http://127.0.0.1:9/'); } catch {} Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
    await ctx.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname) || /mncad_report|supabase/.test(u.href), (r) => r.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('dialog', (d) => d.accept());
    try {
      await p.goto(BASE + '/cad', { waitUntil: 'load', timeout: 240000 });
      await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      await p.waitForTimeout(3000);
      await p.keyboard.press('Escape');
      const css = (s) => p.locator(s).first();
      const tap = async (l) => { await l.scrollIntoViewIfNeeded(); if (tel) await l.tap(); else await l.click(); await p.waitForTimeout(250); };
      const at = async (X, Y) => { const v = JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view')); const r = await p.locator('[data-draft-canvas]').boundingBox(); return [r.x + (X - v.cx) * v.scale + v.w / 2, r.y + v.h / 2 - (Y - v.cy) * v.scale]; };
      const hit = async (X, Y, n = 1) => { const [x, y] = await at(X, Y); for (let i = 0; i < n; i++) { if (tel) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y, { delay: 10, ...(i ? { clickCount: 2 } : {}) }); await p.waitForTimeout(60); } await p.waitForTimeout(350); };
      const draft = (t) => p.evaluate((t) => window.mncad.draft(t), t);
      const save = async (f) => { const r = (await draft(`export ${f}`)).results.at(-1).data.file; return r.text !== undefined ? Buffer.from(r.text, 'utf8') : Buffer.from(r.base64, 'base64'); };
      const openFile = async (name, buffer) => {
        await tap(css('[data-draft-file-menu]'));
        const [c] = await Promise.all([p.waitForEvent('filechooser'), tap(p.locator('[role="menu"] button', { hasText: 'Otevřít DWG / DXF' }).first())]);
        await c.setFiles({ name, mimeType: 'application/octet-stream', buffer });
        await p.waitForFunction((n) => window.mncad.getDocument().name === n, name.replace(/\.\w+$/, ''), { timeout: 60000 });
        await p.waitForTimeout(900);
      };
      const dims = () => p.evaluate(() => window.mncad.getDocument().draft.entities.filter((e) => e.type === 'dimension').map((e) => e.id));
      const tol = async (i = 0) => { const r = await draft(`tolerance-kóty ${(await dims())[i]} vypsat`); return r.results.at(-1).data.tolerances[0].tolerance; };
      const look = () => p.locator('[data-dimtol-look]:visible').innerText().then((s) => s.replace(/\s+/g, ' ').trim());
      const volba = (k, v) => tap(css(`[data-dw-volba="${k}"] [data-v="${v}"]`));
      const pole = async (k, v) => { const l = css(`[data-dw-num="${k}"]`); await l.fill(v); await l.press('Enter'); await p.waitForTimeout(250); };
      const je = async (chci, vidi, co) => { const [t, l] = [await tol(), await look()]; ok(t === chci && l === vidi, `${id}: ${co} → ${t}, na výkresu „${l}“${t === chci && l === vidi ? '' : ` (má být ${chci}, „${vidi}“)`}`); };
      /** pole jsou po volbě vidět celá: v rozích i uprostřed leží pole samo, ne patička ani plátno (vzor cad-w27-okna, tel-okno) */
      const cela = async (ids, co) => {
        const v = await p.evaluate((ids) => ids.map((k) => { const e = document.querySelector(`[data-dw-num="${k}"]`); const r = e.getBoundingClientRect(); return [[r.left + 4, r.top + 3], [r.right - 4, r.top + 3], [r.left + 4, r.bottom - 3], [r.right - 4, r.bottom - 3]].every(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || !!t.closest('[data-num-box]')?.contains(e)); }); }), ids);
        ok(v.every(Boolean), `${id}: po volbě ${co} jsou obě pole vidět celá bez posouvání (${v})`);
      };
      const shot = async (n) => {
        const c = await citelnost(p, '[data-draft-win]', tel);
        ok(!c.kontrast.length && !c.dotyk.length, `${id}: okno „${n}“ je čitelné ${JSON.stringify([...c.kontrast, ...c.dotyk].slice(0, 4)).replace('[]', '')}`);
        await p.screenshot({ path: `${S}tol2d-${id}-${n}.png` });
      };

      await p.evaluate(() => window.mncad.run('2d nový Deska'));
      await p.waitForSelector('[data-draft-workspace]');
      await draft(VZOR);
      if (src !== 'nakresleny') await openFile(`vzor.${src}`, await save(src));
      await p.keyboard.press('Escape');
      await draft('zoom vše');
      await p.waitForTimeout(500);

      await tap(css('[data-draft-workspace] [data-ribbon] [data-tip-id="dimTol"] button'));
      ok(await p.locator('[data-dimtol-pick]').isVisible(), `${id}: tlačítko otevře okno a řekne, na co kliknout`);
      await hit(30, -12);
      ok((await look()) === '60', `${id}: klik na kótu ji dá do okna (${await look()})`);
      await volba('tol-kind', 'sym');
      await je('±0,1', '60±0,1', '±');
      await pole('tol-sym', '0.2');
      await je('±0,2', '60±0,2', 'desetinná tečka');
      await volba('tol-kind', 'dev');
      await cela(['tol-upper', 'tol-lower'], 'Úchylky');
      await pole('tol-upper', '0,3');
      await pole('tol-lower', '0,2/2');
      await je('+0,3/−0,1', '60 +0,3 −0,1', '+/− a vzorec v poli');
      await shot('uchylky');
      await tap(css('[data-dw-sign="lower"]'));
      await je('+0,3/+0,1', '60 +0,3 +0,1', '+/+ přepnutím znaménka');
      await tap(css('[data-dw-sign="lower"]'));
      for (const [v, chci] of [['mm', /^−.*\/−/], ['0m', /^0\/−/], ['p0', /^\+.*\/0$/], ['pp', /^\+.*\/\+/], ['pm', /^\+.*\/−|^±/ /* stejně velké úchylky jsou ± */]]) {
        const t0 = css(`[data-dw-volba="tol-form"] [data-v="${v}"]`);
        await tap(t0);
        ok(chci.test((await tol()) ?? ''), `${id}: tvar ${v} → ${await tol()}, na výkresu „${await look()}“`);
      }
      await volba('tol-kind', 'fit');
      await tap(css('[data-dw-volba="tol-fit"] [data-v="H7"]'));
      await je('H7', '60 H7', 'uložení');
      await shot('ulozeni');
      await volba('tol-kind', 'limits');
      await cela(['tol-max', 'tol-min'], 'Mezní');
      await pole('tol-max', '60,2');
      await pole('tol-min', '59.9');
      await je('(60,2/59,9)', '60,2 59,9', 'meze');
      await shot('meze');
      await volba('tol-kind', 'none');
      ok((await tol()) === null && (await look()) === '60', `${id}: bez tolerance`);
      await volba('tol-kind', 'dev');
      await tap(css('[data-dw-volba="tol-form"] [data-v="mm"]'));
      const posledni = await tol();
      await tap(css('[data-dimtol-ok]'));
      ok(!(await p.locator('[data-dimtol-look]:visible').count()), `${id}: Hotovo okno zavře`);
      await hit(-12, 20, 2);
      ok(await p.locator('[data-dimtol-look]:visible').count(), `${id}: ${tel ? 'dvojí klepnutí' : 'dvojklik'} na druhou kótu otevře okno`);
      ok((await look()) === '40', `${id}: okno drží druhou kótu (${await look()})`);
      await tap(css('[data-dimtol-ok]'));

      for (const f of ['dxf', 'dwg']) {
        await openFile(`zpet-${f}.${f}`, await save(f));
        ok((await tol()) === posledni, `${id}: uložené a znovu otevřené ${f.toUpperCase()} má toleranci ${await tol()}`);
      }
      ok(!errs.length, `${id}: bez chyb v konzoli ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) {
      ok(false, `${id}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`);
      await p.screenshot({ path: `${S}tol2d-${id}-chyba.png` });
    }
    await ctx.close();
  }
  await b.close();
})();
