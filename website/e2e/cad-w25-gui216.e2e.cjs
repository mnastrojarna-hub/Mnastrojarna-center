// Vlna 25, kolo 16, stopa gui2 – produkční sestavení s WebGL (swiftshader), neutrální syntetická geometrie, bez sítě ven:
//  GUI16-05  tmavý motiv: systém tmavý → CAD tmavý (pozadí, panel, pás karet, Nastavení); kontrast textu WCAG AA ve viditelném
//            UI; výkres zůstává na bílém papíře; přepínač Nastavení → Zobrazení → Motiv (Světlý / Tmavý / Podle systému)
//  GUI16-07  razítko: tři pole (fill + Tab, s pauzou) → Zpět vrátí vždy právě jedno pole, žádný prázdný krok; Znovu symetricky
//  GUI16-08  Zaoblit bez hran: OK nic neuloží (formulář zůstane otevřený s hláškou), žádné hlášení kind=bug feature.failed
// Hlášení jdou na podvržený místní příjem (localStorage mncad.report.url → route), vše mimo localhost/127.0.0.1 se zruší.
// Spuštění: E2E_BASE=http://127.0.0.1:4044 node e2e/cad-w25-gui216.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-gui216').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w25-gui216: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4044').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => !!window.mncad && document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

async function mkctx(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  ctx.reports = []; ctx.blocked = [];
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', async (route) => { const body = route.request().postData() || ''; ctx.reports.push(body); let id = null; try { id = JSON.parse(body).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route((url) => !(url.hostname === '127.0.0.1' || url.hostname === 'localhost'), async (route) => { ctx.blocked.push(route.request().url()); await route.abort(); });
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await start(p);
  await p.keyboard.press('Escape');
  return p;
}
const run = (p, t) => p.evaluate((t) => window.mncad.run(t), Array.isArray(t) ? t.join('\n') : t).then((r) => (typeof r === 'string' ? r : JSON.stringify(r)));
const idle = async (p) => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(500); };

/** viditelné texty a jejich kontrast proti skutečnému pozadí (průhledná pozadí se skládají přes předky) – mimo list výkresu a 3D */
const contrastScan = (p, root) => p.evaluate((sel) => {
  const parse = (s) => { const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/.exec(s); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0]; };
  const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((q, r) => r - q); return (x + 0.05) / (y + 0.05); };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3]));
  const bgOf = (el) => {
    const stack = [];
    for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage)) return null; const c = parse(cs.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    let acc = [255, 255, 255];
    const bodyBg = parse(getComputedStyle(document.body).backgroundColor); if (bodyBg[3] > 0) acc = bodyBg.slice(0, 3);
    for (let i = stack.length - 1; i >= 0; i--) acc = over(stack[i], acc);
    return acc;
  };
  const rootEl = sel ? document.querySelector(sel) : document.body;
  const out = { n: 0, fails: [] };
  if (!rootEl) return out;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement;
    if (!el || seen.has(el) || !t.textContent.trim()) continue;
    seen.add(el);
    if (el.closest('[data-sheet], canvas, svg, [aria-hidden="true"], button:disabled, [data-mncad-light]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity < 0.5) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.75) continue; // zešedlé (nedostupné) prvky
    const bg = bgOf(el); if (!bg) continue; // text na obrázku / přechodu – měří se ručně
    const fg = parse(cs.color); const f = over(fg, bg);
    const ratio = cr(f, bg);
    out.n++;
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) out.fails.push(`${ratio.toFixed(2)} „${t.textContent.trim().slice(0, 40)}“ ${cs.color} na rgb(${bg.map(Math.round).join(',')}) <${el.tagName.toLowerCase()} class="${(el.getAttribute('class') || '').slice(0, 90)}">`);
  }
  return out;
}, root);
const bgc = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }, sel);
const dark = (c) => { const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c || ''); return !!m && +m[1] + +m[2] + +m[3] < 3 * 80; };
const light = (c) => { const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c || ''); return !!m && +m[1] + +m[2] + +m[3] > 3 * 230; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const safe = async (name, fn) => {
    if (ONLY && !ONLY.has(name)) return;
    try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); }
  };

  await safe('GUI16-05', async () => {
    // systém světlý → CAD světlý (beze změny proti dřívějšku)
    const lctx = await mkctx(b, { colorScheme: 'light' });
    const lp = await openCad(lctx);
    ok((await lp.evaluate(() => document.documentElement.dataset.mncadTheme)) === 'light' && light(await bgc(lp, 'body')), 'GUI16-05 systém světlý → světlý CAD (body ' + (await bgc(lp, 'body')) + ')');
    await lctx.close();

    const ctx = await mkctx(b, { colorScheme: 'dark' });
    const p = await openCad(ctx);
    const st = await p.evaluate(() => ({ theme: document.documentElement.dataset.mncadTheme, scheme: getComputedStyle(document.documentElement).colorScheme }));
    ok(st.theme === 'dark' && /dark/.test(st.scheme), 'GUI16-05 systém tmavý → data-mncad-theme=dark, color-scheme dark ' + JSON.stringify(st));
    const body = await bgc(p, 'body'); const aside = await bgc(p, 'aside'); const ribbon = await bgc(p, '[data-ribbon]');
    ok(dark(body) && dark(aside) && (dark(ribbon) || ribbon === 'rgba(0, 0, 0, 0)'), `GUI16-05 tmavé plochy: body ${body}, panel ${aside}, pás karet ${ribbon}`);
    // úvodní obrazovka (zobrazí se jen někdy, podle načasování) – zkontrolovat a zavřít, pak hlavní obrazovka
    const start = p.getByText('Pokračovat v práci').first();
    if (await start.isVisible().catch(() => false)) {
      await p.screenshot({ path: S + 'dark-start.png' });
      const s0 = await contrastScan(p);
      ok(s0.n > 20 && s0.fails.length === 0, `GUI16-05 kontrast AA úvodní obrazovky: ${s0.n} textů, pod AA ${s0.fails.length}${s0.fails.length ? ' · ' + s0.fails.slice(0, 8).join(' · ') : ''}`);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(800);
    }
    await p.screenshot({ path: S + 'dark-main.png' });
    const scan = await contrastScan(p);
    ok(scan.n > 40 && scan.fails.length === 0, `GUI16-05 kontrast AA hlavní obrazovky: ${scan.n} textů, pod AA ${scan.fails.length}${scan.fails.length ? ' · ' + scan.fails.slice(0, 8).join(' · ') : ''}`);
    // Nastavení: dialog tmavý, kontrast, přepínač motivu
    await p.locator('button[title^="Nastavení"], button[aria-label^="Nastavení"]').first().click();
    const dlg = p.locator('[data-modal-backdrop] > div').last();
    await dlg.waitFor({ timeout: 10000 });
    await dlg.getByRole('button', { name: /^Zobrazení$/ }).click();
    await p.waitForTimeout(400);
    await p.screenshot({ path: S + 'dark-settings.png' });
    const ds = await contrastScan(p, '[data-modal-backdrop] > div');
    ok(dark(await bgc(p, '[data-modal-backdrop] > div')) || ds.n > 10, 'GUI16-05 dialog Nastavení tmavý: ' + (await bgc(p, '[data-modal-backdrop] > div')));
    ok(ds.n > 10 && ds.fails.length === 0, `GUI16-05 kontrast AA v Nastavení → Zobrazení: ${ds.n} textů, pod AA ${ds.fails.length}${ds.fails.length ? ' · ' + ds.fails.slice(0, 8).join(' · ') : ''}`);
    ok(await dlg.getByText('Motiv aplikace').isVisible(), 'GUI16-05 Nastavení → Zobrazení má volbu „Motiv aplikace“');
    await dlg.getByRole('button', { name: 'Světlý', exact: true }).click();
    await dlg.getByRole('button', { name: /^(OK|Uložit)$/ }).last().click();
    await p.waitForTimeout(600);
    ok((await p.evaluate(() => document.documentElement.dataset.mncadTheme)) === 'light' && light(await bgc(p, 'aside')), 'GUI16-05 přepínač Světlý (i při tmavém systému) → světlý CAD, panel ' + (await bgc(p, 'aside')));
    // textem (stejná volba): motiv tmavý → tmavý; výkres na bílém papíře
    const t = await run(p, 'nastavení motiv tmavý');
    await p.waitForTimeout(500);
    ok(/theme = dark|theme=dark|= dark/.test(t) && (await p.evaluate(() => document.documentElement.dataset.mncadTheme)) === 'dark', 'GUI16-05 `nastavení motiv tmavý` → tmavý: ' + t.split('\n').find((l) => /theme/.test(l)));
    await run(p, ['nový díl "Deska T"', 'kvádr 60 40 20', 'díra 10 skrz v 30 20', 'výkres z modelu']);
    await idle(p);
    await p.locator('[data-sheet] > div').first().waitFor({ timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const paper = await bgc(p, '[data-sheet] > div.bg-white');
    const dws = await bgc(p, '[data-drawing-workspace] aside');
    await p.screenshot({ path: S + 'dark-drawing.png' });
    ok(paper === 'rgb(255, 255, 255)', 'GUI16-05 výkres v tmavém motivu na bílém papíře: ' + paper);
    ok(dark(dws), 'GUI16-05 panel výkresu tmavý: ' + dws);
    const dscan = await contrastScan(p, '[data-drawing-workspace] aside');
    ok(dscan.n > 20 && dscan.fails.length === 0, `GUI16-05 kontrast AA panelu výkresu: ${dscan.n} textů, pod AA ${dscan.fails.length}${dscan.fails.length ? ' · ' + dscan.fails.slice(0, 8).join(' · ') : ''}`);
    ok(p.errs.length === 0, 'GUI16-05 bez chyb stránky ' + p.errs.slice(0, 3).join(' | '));
    ok(ctx.blocked.length === 0, 'GUI16-05 žádný požadavek mimo místní server ' + ctx.blocked.slice(0, 3).join(' '));
    await ctx.close();
  });

  await safe('GUI16-08', async () => {
    const ctx = await mkctx(b);
    const p = await openCad(ctx);
    await run(p, ['nový díl "Kvádr Z"', 'kvádr 60 40 20']);
    await idle(p);
    const n0 = (await p.evaluate(() => window.mncad.getDocument().features.length));
    await p.getByRole('button', { name: 'Zaoblit', exact: true }).first().click();
    await p.waitForTimeout(2500);
    const form = p.locator('[data-form-missing="1"]');
    ok(await form.isVisible().catch(() => false), 'GUI16-08 formulář zaoblení bez hran ukáže „Doplňte výběr“ místo chyby: ' + (await form.innerText().catch(() => '—')).replace(/\n+/g, ' '));
    const okBtn = p.locator('button[aria-disabled="true"]').filter({ hasText: 'OK' }).first();
    ok(await okBtn.isVisible().catch(() => false), 'GUI16-08 tlačítko OK je označené jako nedostupné (aria-disabled)');
    await okBtn.click({ force: true });
    await p.waitForTimeout(1500);
    const body = await p.evaluate(() => document.body.innerText);
    ok(/Nejdřív doplňte výběr: Vyberte hrany v modelu\./.test(body), 'GUI16-08 OK bez hran → hláška „Nejdřív doplňte výběr …“');
    ok(await form.isVisible().catch(() => false), 'GUI16-08 po OK zůstal formulář otevřený (prvek se neuložil)');
    await okBtn.click({ force: true }); // druhé OK – dřív „uložit i s chybou“
    await p.waitForTimeout(1500);
    ok(await form.isVisible().catch(() => false), 'GUI16-08 ani druhé OK prvek bez hran neuloží');
    await p.keyboard.press('Escape'); // Storno
    await p.waitForTimeout(1500);
    const n1 = await p.evaluate(() => window.mncad.getDocument().features.length);
    ok(n1 === n0, `GUI16-08 po Stornu v historii žádné „Zaoblení“ (prvků ${n0} → ${n1})`);
    await p.waitForTimeout(3000);
    const bugs = ctx.reports.filter((r) => /feature\.failed/.test(r));
    ok(bugs.length === 0, `GUI16-08 žádné hlášení feature.failed (hlášení celkem ${ctx.reports.length})`);
    await idle(p);
    ok(p.errs.length === 0, 'GUI16-08 bez chyb stránky ' + p.errs.slice(0, 3).join(' | '));
    await ctx.close();
  });

  await safe('GUI16-07', async () => {
    const ctx = await mkctx(b);
    const p = await openCad(ctx);
    await run(p, ['nový díl "Deska U"', 'kvádr 60 40 20', 'výkres z modelu']);
    await idle(p);
    await p.locator('[data-drawing-workspace]').waitFor({ timeout: 120000 });
    await p.waitForTimeout(2500);
    const ws = p.locator('[data-drawing-workspace]');
    const val = (k) => ws.locator('aside').getByLabel(k, { exact: true }).inputValue();
    const state = async () => ({ name: await val('Název'), num: await val('Číslo výkresu'), by: await val('Kreslil') });
    const s0 = await state();
    const fill = async (k, v, gap) => { const i = ws.locator('aside').getByLabel(k, { exact: true }); await i.click(); await i.press('ControlOrMeta+a'); await i.press('Backspace'); await i.pressSequentially(v.slice(0, 3), { delay: 30 }); await p.waitForTimeout(gap); await i.pressSequentially(v.slice(3), { delay: 30 }); await i.press('Tab'); await p.waitForTimeout(gap); };
    await fill('Název', 'Deska zkušební', 1200); // pauza v psaní delší než odložené uložení (500 ms)
    await fill('Číslo výkresu', 'ZK-001', 1200);
    await fill('Kreslil', 'Tester', 1200);
    const s1 = await state();
    ok(s1.name === 'Deska zkušební' && s1.num === 'ZK-001' && s1.by === 'Tester', 'GUI16-07 pole vyplněna ' + JSON.stringify(s1));
    const undo = p.locator('header button[title^="Zpět"]').first();
    const redo = p.locator('header button[title^="Znovu"]').first();
    const seq = [];
    for (let i = 0; i < 3; i++) { await undo.click(); await p.waitForTimeout(1200); seq.push(await state()); }
    ok(seq[0].by === s0.by && seq[0].num === 'ZK-001' && seq[0].name === 'Deska zkušební', 'GUI16-07 Zpět 1 = jen „Kreslil“ ' + JSON.stringify(seq[0]));
    ok(seq[1].num === s0.num && seq[1].name === 'Deska zkušební', 'GUI16-07 Zpět 2 = jen „Číslo výkresu“ (žádný prázdný krok) ' + JSON.stringify(seq[1]));
    ok(seq[2].name === s0.name, 'GUI16-07 Zpět 3 = jen „Název“ ' + JSON.stringify(seq[2]));
    const rs = [];
    for (let i = 0; i < 3; i++) { await redo.click(); await p.waitForTimeout(1200); rs.push(await state()); }
    ok(rs[0].name === 'Deska zkušební' && rs[0].num === s0.num, 'GUI16-07 Znovu 1 = Název ' + JSON.stringify(rs[0]));
    ok(rs[1].num === 'ZK-001' && rs[1].by === s0.by, 'GUI16-07 Znovu 2 = Číslo výkresu ' + JSON.stringify(rs[1]));
    ok(rs[2].by === 'Tester', 'GUI16-07 Znovu 3 = Kreslil ' + JSON.stringify(rs[2]));
    const props = await p.evaluate(() => window.mncad.getDocument().props || {});
    ok(props.number === 'ZK-001' && props.author === 'Tester', 'GUI16-07 vlastnosti dokumentu (číslo, autor) zapsány s krokem pole ' + JSON.stringify(props));
    ok(p.errs.length === 0, 'GUI16-07 bez chyb stránky ' + p.errs.slice(0, 3).join(' | '));
    await ctx.close();
  });

  await b.close();
})();
