// E2E: práce s 2D výkresem z dílny (DD27-02 až DD27-09) – sedm úloh jen klikáním, zvlášť s DXF a zvlášť s DWG, na počítači i na telefonu.
//  (a) otevřít, prohlédnout tlačítky, změřit desku a díru  (b) okótovat  (c) opravit měřítko 25,4× (palce)  (d) opravit jen osu X
//  (e) PDF A4 a A3 v měřítku, délka ověřená zpětným čtením  (f) přidat díru, smazat čáru, uložit DXF / DWG  (g) najít soubor v kartách
//  + převod více souborů najednou s kontrolou. Výkresy si zkouška vyrobí sama (vlastní deska 120 × 80 s Ø30, blok, list, české texty, písmo SHX).
// Spuštění: E2E_BASE=http://localhost:3471 [W27_JEN=pc-dxf,tel-dwg] node e2e/cad-w27-vykres2d.e2e.cjs <složka na snímky>
const { chromium } = require('./lib/ribbon.cjs');
const { citelnost } = require('./lib/citelnost.cjs');
const fs = require('fs');
const zlib = require('zlib');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const JEN = (process.env.W27_JEN || '').split(',').filter(Boolean);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;
const DEV = { pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, tel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };

/** čáry z vektorového PDF: rozbalí proudy a vrátí nejdelší vodorovnou a svislou úsečku v mm */
function pdfLines(buf) {
  let best = { h: 0, v: 0 };
  const s = buf.toString('latin1');
  for (const m of s.matchAll(/stream\r?\n/g)) {
    const a = m.index + m[0].length, b = s.indexOf('endstream', a);
    let t;
    try { t = zlib.inflateSync(buf.subarray(a, b)).toString('latin1'); } catch { t = s.slice(a, b); }
    let cur = null, k = 1;
    const st = [];
    for (const q of t.matchAll(/(-?[\d.]+) -?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+ -?[\d.]+ cm\b|(?<![\w.])([qQ])(?![\w.])|(-?[\d.]+) (-?[\d.]+) (m|l)\b/g)) {
      if (q[1]) { k *= Math.abs(+q[1]); continue; }
      if (q[2]) { if (q[2] === 'q') st.push(k); else k = st.pop() ?? 1; continue; }
      const p = [k * +q[3], k * +q[4]];
      if (q[5] === 'l' && cur) {
        const [dx, dy] = [Math.abs(p[0] - cur[0]) * 25.4 / 72, Math.abs(p[1] - cur[1]) * 25.4 / 72];
        if (dy < 0.01) best.h = Math.max(best.h, dx);
        if (dx < 0.01) best.v = Math.max(best.v, dy);
      }
      cur = p;
    }
  }
  return best;
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (dev) => {
    const ctx = await b.newContext({ acceptDownloads: true, ...DEV[dev] });
    await ctx.addInitScript(() => { try { localStorage.setItem('mncad.report.url', 'http://127.0.0.1:9/'); } catch {} Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }); });
    await ctx.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname) || /mncad_report|supabase/.test(u.href), (r) => r.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    p.on('dialog', (d) => d.accept());
    await p.goto(BASE + '/cad', { waitUntil: 'load', timeout: 240000 });
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    await p.waitForTimeout(3000);
    return [ctx, p];
  };

  // ── vlastní vzorové výkresy ve všech potřebných podobách ──
  const files = {};
  {
    const [ctx, p] = await open('pc');
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.mncad.run('2d nový Deska'));
    await p.waitForSelector('[data-draft-workspace]');
    const run = async (t) => { const r = await p.evaluate((t) => window.mncad.draft(t), t); const bad = (r.results || []).filter((x) => !x.ok); if (bad.length) throw new Error(`vzor: ${bad.map((x) => `${x.cmd}: ${x.error}`)}`); return r; };
    await run('hladina nová OBRYS barva 7 tloušťka 0.5; hladina nová OSY barva 1 typčáry CENTER; hladina nová POPIS barva 3; hladina aktuální OBRYS; čára 0,0 120,0; čára 120,0 120,80; čára 120,80 0,80; čára 0,80 0,0; kružnice 60,40 průměr 30; kružnice 15,15 průměr 9; kružnice 105,65 průměr 9; hladina aktuální OSY; čára 60,-5 60,85; hladina aktuální POPIS; styl-textu nový ISOCP písmo isocp.shx; text 20,-14 5 0 "Půdorys – příliš žluťoučký kůň"; hladina aktuální 0; kóta-lineární 0,0 120,0 60,-24');
    await run('hladina aktuální OBRYS; kružnice 15,65 průměr 9; blok DIRA 15,65 last; vložit DIRA 105,15; hladina aktuální 0');
    const save = async (key, t) => { const r = await run(t); const f = r.results.at(-1).data.file; files[key] = { name: `${key}.${/dwg/.test(t) ? 'dwg' : 'dxf'}`, mimeType: 'application/octet-stream', buffer: f.text !== undefined ? Buffer.from(f.text, 'utf8') : Buffer.from(f.base64, 'base64') }; };
    await run('opravit-měřítko poměr 0.03937007874015748');
    for (const f of ['dxf', 'dwg']) await save(`palce-${f}`, `export ${f}`);
    await run('opravit-měřítko poměr 25.4; opravit-měřítko poměr 0.5 1');
    for (const f of ['dxf', 'dwg']) await save(`stazeny-${f}`, `export ${f}`);
    await run('opravit-měřítko poměr 2 1');
    await run('rozvržení nové Výroba A3 NAZEV=Deska CISLO_VYKRESU=P-001');
    for (const [f, v] of [['dxf', 'R12'], ['dxf', 'R2000'], ['dxf', 'R2018'], ['dwg', 'R2000'], ['dwg', 'R2010'], ['dwg', 'R2018']]) await save(`deska-${f}-${v}`, `export ${f} verze ${v}`);
    await ctx.close();
  }

  const table = [];
  for (const dev of ['pc', 'tel']) for (const fmt of ['dxf', 'dwg']) {
    const id = `${dev}-${fmt}`;
    if (JEN.length && !JEN.includes(id)) continue;
    const [ctx, p] = await open(dev);
    const tel = dev === 'tel';
    let clicks = 0;
    const tap = async (loc) => { clicks++; await loc.scrollIntoViewIfNeeded(); if (tel) await loc.tap(); else await loc.click(); await p.waitForTimeout(250); };
    const css = (s) => p.locator(s).first();
    const rib = (tip) => tap(css(`[data-draft-workspace] [data-ribbon] [data-tip-id="${tip}"] button`));
    const view = async () => JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view'));
    const at = async (X, Y) => { const v = await view(); const r = await p.locator('[data-draft-canvas]').boundingBox(); return [r.x + (X - v.cx) * v.scale + v.w / 2, r.y + v.h / 2 - (Y - v.cy) * v.scale]; };
    const hit = async (X, Y) => { clicks++; const [x, y] = await at(X, Y); if (tel) await p.touchscreen.tap(x, y); else { await p.mouse.move(x, y); await p.mouse.click(x, y); } await p.waitForTimeout(300); };
    const shot = async (n) => {
      if (await p.locator('[data-draft-win]').count()) { const c = await citelnost(p, '[data-draft-win]', tel); ok(!c.kontrast.length && !c.dotyk.length, `${id}: okno „${n}“ je čitelné ${JSON.stringify([...c.kontrast, ...c.dotyk].slice(0, 4)).replace('[]', '')}`); }
      await p.screenshot({ path: `${S}w27-${id}-${n}.png` });
    };
    const ents = () => p.evaluate(() => window.mncad.getDocument().draft.entities);
    const value = () => p.textContent('[data-measure-value]', { timeout: 5000 }).catch(() => '');
    const width = async () => { const l = (await ents()).filter((e) => e.type === 'line'); const x = l.flatMap((e) => [e.a[0], e.b[0]]); return Math.max(...x) - Math.min(...x); };
    const dl = async (act) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), act()]); return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) }; };
    const task = async (n, name, f) => { clicks = 0; try { await f(); } catch (e) { ok(false, `${id} (${n}) ${name}: ${String(e.message).split('\n')[0]}`); await shot(`chyba-${n}`); } table.push([id, n, clicks]); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(150); };
    const pick = async (file, act) => { const [c] = await Promise.all([p.waitForEvent('filechooser', { timeout: 20000 }), act()]); await c.setFiles(file); };
    const openMore = async (key) => {
      await tap(css('[data-draft-file-menu]'));
      await pick(files[key], () => tap(p.locator('[role="menu"] button', { hasText: 'Otevřít DWG / DXF' }).first()));
      await p.waitForFunction((n) => window.mncad.getDocument().name === n, key, { timeout: 60000 });
      await p.waitForTimeout(700);
    };
    /** celý výkres je vidět na plátně, mimo otevřené okno (DD27, prohlídka 27. 12.: po opravě měřítka zůstaly jen dlouhé čáry) */
    const cely = async (co) => {
      const l = (await ents()).filter((e) => e.type === 'line').flatMap((e) => [e.a, e.b]);
      const X = l.map((q) => q[0]), Y = l.map((q) => q[1]);
      const k = await p.evaluate(() => window.__fitk ?? 1);
      const c = await Promise.all([[Math.min(...X), Math.min(...Y)], [Math.max(...X), Math.max(...Y)]].map(([x, y]) => at(x * k, y * k)));
      const r = await p.evaluate(() => { const b = (e) => { const q = e?.getBoundingClientRect(); return q && q.width ? [q.left, q.top, q.right, q.bottom] : null; }; return { platno: b(document.querySelector('[data-draft-workspace] canvas')), okno: b(document.querySelector('.cad-panel[data-draft-win]')) }; });
      const [x0, x1] = [c[0][0], c[1][0]], [y0, y1] = [c[1][1], c[0][1]];
      const uvnitr = x0 >= r.platno[0] - 1 && x1 <= r.platno[2] + 1 && y0 >= r.platno[1] - 1 && y1 <= r.platno[3] + 1;
      const kryte = r.okno && x0 < r.okno[2] && x1 > r.okno[0] && y0 < r.okno[3] && y1 > r.okno[1];
      const vyplni = Math.max((x1 - x0) / (r.platno[2] - r.platno[0]), (y1 - y0) / (r.platno[3] - r.platno[1])) > 0.25;
      ok(uvnitr && !kryte && vyplni, `${id}: ${co} je celý výkres vidět vedle okna (${[x0, y0, x1, y1].map(Math.round)}; plátno ${r.platno.map(Math.round)}${r.okno ? `; okno ${r.okno.map(Math.round)}` : ''})`);
    };
    const main = `deska-${fmt}-${fmt === 'dxf' ? 'R2000' : 'R2018'}`;

    await task('a', 'otevřít a změřit', async () => {
      await pick(files[main], () => tap(p.locator('[data-start-screen]').getByRole('button', { name: /^Otevřít \/ importovat/ }).first()));
      await p.waitForSelector('[data-draft-workspace]', { timeout: 60000 });
      await p.waitForSelector('[data-io-done]');
      ok(/120 × 1\d\d,?\d* mm|1\d\d(,\d)? × /.test(await p.textContent('[data-io-done]')), `${id}: hláška po otevření řekne velikost (${(await p.textContent('[data-io-done]')).slice(0, 60)})`);
      await shot('a-otevreno');
      await rib('meas');
      ok(/Klikněte na čáru/.test(await p.textContent('[data-draft-hint]')), `${id}: nápověda nad výkresem řekne, na co kliknout`);
      await hit(40, 0);
      ok(/^120\s*mm/.test(await value()), `${id} (a): klik na čáru = délka desky (${await value()})`);
      await shot('a-delka');
      await hit(60 + 15 * Math.SQRT1_2, 40 + 15 * Math.SQRT1_2);
      ok(/Ø\s*30/.test(await value()), `${id} (a): klik na kružnici = průměr díry (${await value()})`);
      await hit(105 + 4.5 * Math.SQRT1_2, 15 + 4.5 * Math.SQRT1_2);
      ok(/Ø\s*9/.test(await value()), `${id} (a): díra uvnitř bloku se změří taky (${await value()})`);
      await shot('a-dira');
      const txt = (await ents()).find((e) => /Půdorys/.test(e.s ?? ''));
      ok(txt?.s === 'Půdorys – příliš žluťoučký kůň', `${id}: české texty s písmem SHX se přečtou (${txt?.s})`);
    });

    // ── tlačítka pohledu: celý výkres bez kolečka, prsty nebo dotykem ≥ 44 px ──
    {
      const box = await p.locator('[data-zoom="in"]').boundingBox();
      ok(box.width >= 44 && box.height >= 44, `${id}: tlačítka pohledu mají aspoň 44 px (${box.width} × ${box.height})`);
      const v0 = await view();
      await tap(css('[data-zoom="in"]'));
      const v1 = await view();
      await tap(css('[data-zoom="out"]'));
      ok(v1.scale > v0.scale && near((await view()).scale, v0.scale, v0.scale * 1e-6), `${id}: + a − přiblíží a vrátí`);
      await tap(css('[data-zoom="pan"]'));
      const [x, y] = await at(60, 40);
      if (tel) { const c = await ctx.newCDPSession(p); const t = (type, X, Y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] }); await t('touchStart', x, y); for (let i = 1; i <= 5; i++) await t('touchMove', x + 12 * i, y); await t('touchEnd'); }
      else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 60, y, { steps: 5 }); await p.mouse.up(); }
      await p.waitForTimeout(200);
      ok(near(((await at(60, 40))[0]) - x, 60, 2), `${id}: posun tažením`);
      if (!tel) {
        await tap(css('[data-zoom="win"]'));
        const [a, c] = [await at(0, 0), await at(30, 25)];
        await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...c, { steps: 5 }); await p.mouse.up();
        await p.waitForTimeout(200);
        const v = await view();
        ok(near(v.cx, 15, 1) && v.scale > v0.scale * 2, `${id}: lupa oknem zvětší vybrané místo (${v.cx.toFixed(1)}, ${(v.scale / v0.scale).toFixed(1)}×)`);
      }
      await tap(css('[data-zoom="fit"]'));
    }

    await task('b', 'okótovat', async () => {
      const n = (await ents()).filter((e) => e.type === 'dimension').length;
      await rib('an-dim');
      if (tel) { await hit(30, 80); await hit(60, 92); }
      else { await hit(120, 30); await hit(135, 40); }
      await hit(60 + 15 * Math.SQRT1_2, 40 + 15 * Math.SQRT1_2);
      await hit(85, 60);
      await tap(css('[data-hint-done], [data-hint-cancel]'));
      const d = (await ents()).filter((e) => e.type === 'dimension');
      ok(d.length === n + 2, `${id} (b): jedno tlačítko, dvě kóty za sebou (${d.length - n})`);
      await shot('b-koty');
    });

    await task('f', 'přidat díru, smazat čáru, uložit', async () => {
      const n = (await ents()).length;
      const plate = (await ents()).find((x) => x.type === 'line' && near(x.b[1] - x.a[1], 0) && near(Math.abs(x.b[0] - x.a[0]), 120)).layer;
      await rib('circle');
      await hit(30, 55);
      await p.keyboard.type('6'); await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
      await rib('erase');
      await hit(60, 82.5);
      await tap(css('[data-hint-done]'));
      const e = await ents();
      ok(e.length === n && e.some((x) => x.type === 'circle' && near(x.r, 6)), `${id} (f): díra přibyla, čára zmizela (${n} → ${e.length})`);
      const hole = e.find((x) => x.type === 'circle' && near(x.r, 6));
      ok(hole?.layer === plate, `${id} (f): díra má hladinu obrysu (${hole?.layer}, obrys ${plate})`);
      await tap(css('[data-draft-file-menu]'));
      await tap(p.locator('[role="menu"] button', { hasText: fmt === 'dxf' ? 'Uložit jako DXF' : 'Uložit jako DWG' }).first());
      await tap(css('[data-convert-go]'));
      await p.waitForSelector('[data-convert-row="ok"], [data-convert-row="warn"], [data-convert-row="err"]');
      ok(await p.locator('[data-convert-row="ok"]').count() === 1, `${id} (f): zpětné čtení souhlasí (${(await p.textContent('[data-convert-list]')).slice(0, 160)})`);
      await shot('f-ulozit');
      const f = await dl(() => tap(css('[data-convert-save]')));
      ok(f.name.endsWith('.' + fmt) && f.data.length > 2000, `${id} (f): soubor ${f.name} (${f.data.length} B)`);
      await tap(css('[data-draft-win-close]'));
    });

    await task('e', 'PDF A4 a A3', async () => {
      await tap(css('[data-draft-pdf]'));
      await p.waitForSelector('[data-draft-win="pdf"] canvas');
      await shot('e-pdf');
      const info = await p.textContent('[data-pdf-info]');
      ok(/A4 na šířku · 1:1/.test(info), `${id} (e): deska 120 × 80 sama na A4 v 1:1 (${info})`);
      const a4 = await dl(() => tap(css('[data-pdf-save]')));
      const l4 = pdfLines(a4.data);
      ok(near(l4.v, 80, 0.05), `${id} (e): v PDF A4 má svislá hrana ${l4.v.toFixed(2)} mm (80)`);
      ok(await p.waitForSelector('[data-pdf-done="ok"]').then(() => true, () => false), `${id} (e): okno potvrdí uložení`);
      table.push([id, 'e (A4)', clicks]);
      await tap(css('[data-choices="size"] [data-choice="A3"]'));
      await p.locator('[data-pdf-scale]').selectOption('2'); clicks += 2;
      const a3 = await dl(() => tap(css('[data-pdf-save]')));
      const l3 = pdfLines(a3.data);
      ok(near(l3.v, 160, 0.05), `${id} (e): v PDF A3 2:1 má svislá hrana ${l3.v.toFixed(2)} mm (160)`);
      fs.writeFileSync(`${S}w27-${id}-A3.pdf`, a3.data);
      await tap(css('[data-draft-win-close]'));
    });

    await task('c', 'měřítko v palcích', async () => {
      await openMore(`palce-${fmt}`);
      await cely('po otevření v palcích');
      clicks = 0;
      ok(near(await width(), 120 / 25.4, 1e-3), `${id} (c): výkres je opravdu v palcích (${(await width()).toFixed(3)})`);
      await rib('scaleFix'); await p.waitForTimeout(150);
      await cely('s otevřeným oknem měřítka');
      await hit(40 / 25.4, 0);
      await css('[data-scale-real]').click(); clicks++;
      await p.keyboard.type('120');
      await p.waitForSelector('[data-scale-size]');
      ok(/palcích/.test(await p.textContent('[data-scale-guess]')), `${id} (c): pozná palce (${await p.textContent('[data-scale-guess]')})`);
      await p.waitForTimeout(400);
      await p.evaluate(() => { window.__fitk = 25.4; }); await cely('v náhledu opravy'); await p.evaluate(() => { window.__fitk = 1; });
      await shot('c-meritko');
      await tap(css('[data-scale-ok]'));
      await p.waitForTimeout(500);
      await cely('po opravě měřítka');
      ok(near(await width(), 120, 1e-6), `${id} (c): šířka po opravě ${await width()}`);
      await rib('meas');
      await hit(30, -24);
      ok(/120/.test(await value()), `${id} (c): kóta ukazuje 120 (${await value()})`);
      await shot('c-po');
    });

    await task('d', 'měřítko jen v ose X', async () => {
      await openMore(`stazeny-${fmt}`);
      clicks = 0;
      const el = (await ents()).filter((e) => e.type === 'ellipse').length;
      await rib('scaleFix');
      await hit(20, 0);
      await css('[data-scale-real]').click(); clicks++;
      await p.keyboard.type('60*2');
      await tap(css('[data-choices="axes"] [data-choice="x"]'));
      await p.waitForTimeout(500);
      await shot('d-osa-x');
      await tap(css('[data-scale-ok]'));
      await p.waitForTimeout(500);
      const e = await ents();
      const c = e.filter((x) => x.type === 'circle');
      ok(near(await width(), 120, 1e-6) && el >= 3 && c.length >= 3 && c.some((x) => near(x.r, 15, 1e-6)), `${id} (d): šířka 120, z ${el} elips zase kružnice (${c.length})`);
      const r = await p.evaluate(async () => { window.mncad.run('zpět'); const n = () => window.mncad.getDocument().draft.entities.filter((x) => x.type === 'ellipse').length; for (let i = 0; i < 50 && !n(); i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 300)); return [true, n()]; });
      ok(r[0] && r[1] === el, `${id} (d): celá oprava je jeden krok Zpět (${r})`);
    });

    await task('g', 'najít soubor v kartách', async () => {
      if (tel) await tap(css('[data-family-phone] [data-family-picker]'));
      await tap(tel ? p.getByText(main, { exact: false }).last() : p.locator('[data-card]').filter({ hasText: main }).first());
      await p.waitForTimeout(600);
      ok((await p.evaluate(() => window.mncad.getDocument().name)) === main, `${id} (g): karta s názvem souboru vrátí výkres`);
      await shot('g-karty');
    });

    await task('h', 'převod více souborů', async () => {
      await rib('convert2d');
      const all = Object.entries(files).filter(([k]) => k.startsWith('deska-')).map(([, f]) => f);
      await p.setInputFiles('[data-convert-file]', all);
      await tap(css(`[data-choices="to"] [data-choice="${fmt === 'dxf' ? 'dwg' : 'dxf'}"]`));
      await tap(css('[data-convert-go]'));
      await p.waitForSelector('[data-convert-save]', { timeout: 90000 });
      const st = await p.locator('[data-convert-row]').evaluateAll((l) => l.map((x) => x.getAttribute('data-convert-row')));
      ok(st.length === 7 && !st.includes('err') && st.filter((x) => x === 'ok').length === 7, `${id} (h): převod 7 výkresů R12 až R2018 bez ztrát (${st})`);
      await shot('h-prevod');
      const z = await dl(() => tap(css('[data-convert-save]')));
      ok(/\.zip$/.test(z.name) && z.data.length > 20000, `${id} (h): vše v jednom ZIP (${z.name}, ${z.data.length} B)`);
    });
    await task('i', 'z výkresu 3D díl', async () => {
      await rib('use3d');
      await p.waitForSelector('[data-draft-win="sketch"] [data-sketch-preview]');
      await css('[data-sketch-d]').fill('12'); clicks++;
      await p.waitForTimeout(300);
      await shot('i-skica');
      await tap(css('[data-sketch-ok]'));
      await p.waitForFunction(() => (window.mncad.getDocument().features ?? []).some((f) => f.type === 'extrude'), null, { timeout: 30000 });
      await p.waitForTimeout(3500);
      const d = await p.evaluate(() => { const x = window.mncad.getDocument(); return { f: x.features.map((q) => q.type), c: x.features[0].entities.filter((e) => e.type === 'circle').length, d: x.features[1].distance }; });
      ok(d.f.join() === 'sketch,extrude' && d.d === 12 && d.c >= 3, `${id} (i): z desky je 3D díl s dírami (${JSON.stringify(d)})`);
      const v = JSON.stringify(await p.evaluate(() => window.mncad.run('měřit těleso')).catch((e) => String(e)));
      ok(/objem [\d ]+,?\d* mm³/.test(v), `${id} (i): těleso má objem (${v.slice(0, 160)})`);
      await shot('i-dil');
    });
    await task('j', 'díra M8, kóty, tabulka, schránka, fotka', async () => {
      await p.evaluate(() => window.mncad.run('2d nový Nove'));
      await p.waitForSelector('[data-draft-workspace]');
      await p.evaluate(() => window.mncad.draft('obdélník 0,0 120,80; zoom rozsah'));
      await p.waitForTimeout(400);
      clicks = 0;
      await rib('hole2d');
      await p.keyboard.type('M8'); await p.keyboard.press('Enter');
      await hit(30, 40); await hit(80, 40);
      await tap(css('[data-hint-done]'));
      const holes = (await ents()).filter((e) => e.type === 'circle');
      ok(holes.filter((e) => near(e.c[0], 30, 0.6) || near(e.c[0], 80, 0.6)).length >= 2, `${id} (j): dvě díry M8 klepnutím (${holes.map((e) => `Ø${(2 * e.r).toFixed(2)} v ${e.c.map((v) => v.toFixed(1))}`)})`);
      await p.keyboard.press('Escape');
      await rib('qdim');
      const doneB = css('[data-hint-done]');
      if (await doneB.count()) await tap(doneB);
      await p.waitForTimeout(400);
      const dims = (await ents()).filter((e) => e.type === 'dimension').length;
      ok(dims >= 4, `${id} (j): okótovat vše udělá kóty (${dims})`);
      await shot('j-koty');
      await rib('table2d');
      await p.waitForSelector('[data-draft-win="table"]');
      await shot('j-tabulka');
      await tap(css('[data-draft-win-close]'));
      const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#e8e0c8'; g.fillRect(0, 0, 600, 400); g.fillStyle = '#444'; g.fillRect(60, 60, 480, 8); g.fillRect(60, 330, 480, 8); return c.toDataURL('image/png').split(',')[1]; });
      await p.setInputFiles('[data-draft-photo]', { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await p.waitForFunction(() => window.mncad.getDocument().draft.entities.some((e) => e.type === 'image'), null, { timeout: 20000 });
      ok((await ents())[0].type === 'image', `${id} (j): fotka leží pod výkresem`);
      await p.waitForTimeout(500);
      await shot('j-fotka');
    });
    await task('k', 'hmotnost, pohledy, vrstvy, PDF jako čáry, XREF, CTB', async () => {
      const typ = async (s) => { await p.keyboard.type(s); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
      const card = async (n) => { await tap(p.locator('[data-draft-tab]', { hasText: new RegExp(`^${n}$`) }).first()); };
      const last = () => p.evaluate(() => window.mncad.getDocument());
      await p.evaluate(() => window.mncad.run('2d nový Plech'));
      await p.waitForSelector('[data-draft-workspace]');
      await p.evaluate(() => window.mncad.draft('obdélník 0,0 200,100; kružnice 50,50 10; hladina nová KOTY barva 3; zoom rozsah'));
      await p.waitForTimeout(400);
      clicks = 0;
      await rib('mass2d');
      await typ('10'); await typ('S235');
      await hit(150, 30);
      ok(/1,55\s*kg/.test(await value()), `${id} (k): hmotnost plechu bez díry (${await value()})`);
      await shot('k-hmotnost');
      await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
      await rib('views2d'); await typ('uložit'); await typ('Celek');
      const v0 = await view();
      await tap(css('[data-zoom="in"]'));
      await rib('views2d'); await typ('Celek');
      const v1 = await view();
      ok((await last()).draft.views?.length === 1 && near(v1.cx, v0.cx, 1) && near(v1.scale, v0.scale, v0.scale * 0.03), `${id} (k): uložený pohled se vrátí (${v0.scale.toFixed(2)} → ${v1.scale.toFixed(2)})`);
      await card('Hladiny'); await rib('layStates'); await typ('uložit'); await typ('Výroba');
      await p.evaluate(() => window.mncad.draft('hladina KOTY vyp'));
      await rib('layStates'); await typ('Výroba');
      ok((await last()).draft.layers.find((l) => l.name === 'KOTY').on, `${id} (k): stav vrstev zapne vypnutou vrstvu`);
      await card('Kreslení'); await rib('dline2d'); await typ('10'); await hit(90, 20); await hit(180, 20); await hit(180, 80);
      await tap(css('[data-hint-done]'));
      const dbl = (await ents()).filter((e) => e.type === 'polyline').at(-1);
      ok(dbl.closed && dbl.pts.length === 6, `${id} (k): dvojitá čára se uzavře (${dbl.pts.length} bodů)`);
      await pick({ name: 'dilna.ctb', mimeType: 'application/octet-stream', buffer: fs.readFileSync(`${__dirname}/../src/cad/draft/w27vykres2d/__data__/dilna.ctb`) }, async () => { await card('Výstup'); await rib('ctb2d'); });
      await p.waitForFunction(() => window.mncad.getDocument().draft.ctb, null, { timeout: 20000 });
      await tap(css('[data-draft-pdf]'));
      await p.waitForSelector('[data-draft-win="pdf"]');
      await p.waitForTimeout(500);
      ok(/Podle tabulky/.test(await p.textContent('[data-draft-win="pdf"]')), `${id} (k): okno PDF nabídne tisk podle tabulky`);
      await shot('k-ctb');
      await tap(css('[data-draft-win-close]'));
      const pdf = await p.evaluate(async () => { const r = await window.mncad.draft('tisk model pdf A4 na-šířku měřítko 1:1 mono'); return r.results.at(-1).data.file.base64; });
      await pick({ name: 'plech od zákazníka.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf, 'base64') }, async () => { await card('Výstup'); await rib('pdfLines'); });
      await p.waitForFunction(() => window.mncad.getDocument().name === 'plech od zákazníka', null, { timeout: 60000 });
      await p.waitForTimeout(600);
      const c = (await ents()).filter((e) => e.type === 'circle');
      ok(c.some((e) => near(e.r, 10, 0.1)), `${id} (k): PDF jako čáry vrátí díru Ø 20 (${c.map((e) => (2 * e.r).toFixed(2))})`);
      await shot('k-pdf');
      const g = (...a) => a.join('\n') + '\n';
      const dxf = (blocks, body) => Buffer.from(g(0, 'SECTION', 2, 'BLOCKS') + blocks + g(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES') + body + g(0, 'ENDSEC', 0, 'EOF'));
      files.sestava = { name: 'sestava.dxf', mimeType: 'application/octet-stream', buffer: dxf(g(0, 'BLOCK', 8, 0, 2, 'motor', 70, 4, 10, 0, 20, 0, 1, 'C:\\projekt\\motor.dxf', 0, 'ENDBLK', 8, 0), g(0, 'LINE', 8, 0, 10, 0, 20, 0, 11, 200, 21, 0) + g(0, 'INSERT', 8, 0, 2, 'motor', 10, 50, 20, 20)) };
      await openMore('sestava');
      ok(/motor/.test(await p.textContent('[data-io-done]')), `${id} (k): po otevření řekne, který výkres chybí (${(await p.textContent('[data-io-done]')).slice(0, 200)})`);
      await pick({ name: 'motor.dxf', mimeType: 'application/octet-stream', buffer: dxf('', g(0, 'CIRCLE', 8, 'TELO', 10, 0, 20, 0, 40, 25)) }, () => tap(css('[data-io-xref-add]')));
      await p.waitForFunction(() => window.mncad.getDocument().draft.blocks?.some((x) => x.name === 'motor' && x.entities.length === 1), null, { timeout: 30000 });
      ok((await last()).draft.layers.some((l) => l.name === 'motor$0$TELO'), `${id} (k): připojený výkres se dosadí na své místo`);
      ok(await p.locator('[data-io-done]').count() === 0, `${id} (k): hláška o chybějícím výkresu po doplnění zmizí`);
      await p.waitForTimeout(400);
      await shot('k-xref');
    });
    ok(!p.errs.length, `${id}: bez chyb v konzoli (${p.errs.slice(0, 2)})`);
    await ctx.close();
  }
  console.log('kliknutí: ' + table.map((r) => r.join(' ')).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
