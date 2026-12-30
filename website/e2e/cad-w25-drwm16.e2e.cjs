// Vlna 25, kolo 16, stopa drwm – výkres v GUI, telefon, jazyk listu (průzkum gui: GUI16-01 až GUI16-04).
// Syntetická deska 60 × 40 × 20 (díra Ø10 skrz, závit M8, zaoblení R3), neutrální názvy. Chromium přes swiftshader.
//  PC 1500×950:
//   01  Výkres → Nový výkres → u „Ø10 skrz“ tlačítko Tol. → H7: popis se odsune bez překryvu (hláška), na listu žádné
//       ⚠ překryvu, panel Kontrola kót neříká „nic“ nad překryvem; PDF se stáhne
//   04  list s H7 v češtině → Nastavení → English: popisy děr „thru“ (ne „skrz“), H7 zůstane, datum DD/MM/RRRR, žádná
//       desetinná čárka na listu; → Deutsch: „durch“, desetinná čárka, datum D.M.RRRR
//  Telefon 390×844 (dotyk):
//   02  výkres: hlavička bez překrývajících se tlačítek, Zavřít na obrazovce, Export… s DWG/DXF/SVG/Tisk, list přes celou
//       šířku, panel listu jako spodní list (otevřít / zavřít), stavový řádek mimo lupu, bez nápovědy pro myš
//   03  skica XY: lišta uchopení není zakrytá (štítek, tlačítko Správce), Dokončit na obrazovce – obdélník dvěma ťuky a
//       Dokončit → vysunutí
// Hlášení jen na místní příjem (localStorage mcad.report.url), požadavky mimo 127.0.0.1 / localhost se ruší.
// Spuštění: E2E_BASE=http://127.0.0.1:4043 node e2e/cad-w25-drwm16.e2e.cjs <složka>   (ONLY=regex omezí kroky)
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-drwm16').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4043').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PART = ['nový díl "Deska"', 'kvádr 60 40 20', 'díra 10 skrz v 21,14 13,67', 'díra závit M8 hloubka 10 v 38,3 28,65', 'zaoblit 3 hrany svislé'].join('\n');
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  ctx.reports = []; ctx.blocked = [];
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', async (r) => { ctx.reports.push(r.request().postData() || ''); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }); });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), async (r) => { ctx.blocked.push(r.request().url()); await r.abort(); });
  return ctx;
}
async function openCad(ctx, path = '/cad') {
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiter arbeiten/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro|Loading|Lade/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = (p) => p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {});
async function part(p) {
  const log = String(await p.evaluate((t) => window.mcad.run(t), PART));
  await idle(p); await p.waitForTimeout(1200);
  return log;
}
const waitSheet = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text'), null, { timeout: 120000 });
  await p.waitForFunction(() => !/Promítám pohledy|Projecting|Projiziere/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(2500);
};
async function newDrawing(p, tap = false) {
  await p.evaluate(() => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => /^(Výkres|Drawing|Zeichnung)$/.test(x.innerText.trim())).click(); });
  await p.waitForTimeout(400);
  const b = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
  if (tap) await b.tap(); else await b.click();
  await waitSheet(p);
}
const sheetText = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent).join(' ¦ '));
/** tlačítko Tol. v řádku kóty / popisu, jehož text odpovídá `re` (panel listu) */
async function tolBtn(p, re) {
  return p.evaluate((src) => {
    const re = new RegExp(src);
    const aside = document.querySelector('[data-drawing-workspace] aside');
    const all = [...aside.querySelectorAll('input, button, span, div')];
    const i = all.findIndex((e) => (e.tagName === 'INPUT' ? re.test(e.value) : e.children.length === 0 && re.test(e.textContent)));
    if (i < 0) return null;
    const btn = all.slice(i).find((e) => e.tagName === 'BUTTON' && e.hasAttribute('data-fit-open'));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, re.source);
}
async function addH7(p) {
  const pt = await tolBtn(p, /^Ø10 skrz$/);
  if (!pt) return false;
  await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(600);
  await p.locator('[data-drawing-workspace] aside').getByRole('button', { name: 'H7', exact: true }).first().click();
  return true;
}
async function switchLang(p, label) {
  await p.locator('header button[title^="Nastavení"], header button[title^="Settings"], header button[title^="Einstellungen"]').first().click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: label, exact: true }).click();
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => !!window.mcad && !/Načítám|Loading|Lade/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(3000);
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiter arbeiten/).first();
  if (await cont.isVisible().catch(() => false)) { await cont.click(); await p.waitForTimeout(1500); }
}
const step = async (name, p, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
};

(async () => {
  const b = await chromium.launch({ args: GL });

  // ═════════════════════════ PC ═════════════════════════
  {
    const ctx = await ctxOf(b);
    const p = await openCad(ctx);
    await step('01-tol', p, async () => {
      const log = await part(p);
      ok(!/^✗/m.test(log), '01: díl textem bez chyby');
      await newDrawing(p);
      const before = await sheetText(p);
      ok(/Ø10 skrz/.test(before), `01: výchozí list s popisem „Ø10 skrz“`);
      ok(!(await p.locator('[data-drawing-overlap]').count()), '01: výchozí list bez ⚠ překryvu');
      ok(await addH7(p), '01: tlačítko Tol. u „Ø10 skrz“ a H7 z nabídky');
      await p.waitForTimeout(2500);
      const ws = await p.locator('[data-drawing-workspace]').innerText();
      // popis se odsouvá, jen když by se s něčím kryl; od vlny 27 se do pohledu vejde
      ok(/odsunuto bez překryvu/.test(ws) || !(await p.locator('[data-drawing-overlap]').count()), `01: popis s H7 je bez překryvu, případné odsunutí má hlášku („${(ws.match(/[^\n]*odsunuto[^\n]*/) || [''])[0]}“)`);
      const after = await sheetText(p);
      ok(/Ø10H7 skrz/.test(after) && /\+0,015/.test(after), '01: na listu „Ø10H7 skrz (+0,015/0)“');
      ok(!(await p.locator('[data-drawing-overlap]').count()), `01: po H7 žádný ⚠ překryv na listu (${await p.locator('[data-drawing-overlap]').first().innerText().catch(() => '–')})`);
      // panel Kontrola kót: bez překryvu smí říct „nic“, s překryvem ne – tady bez překryvu
      await p.locator('[data-drawing-workspace]').getByRole('button', { name: /Kontrola kót/ }).first().click().catch(() => {});
      await p.waitForTimeout(1200);
      const chk = await p.locator('[data-dim-check]').first().innerText().catch(() => '');
      ok(!!chk && !/překryv/.test(chk.split('\n')[1] || '') && !(await p.locator('[data-dim-overlap]').count()), '01: Kontrola kót bez řádku ⚠ překryvu');
      await p.screenshot({ path: S + '01-sheet-h7.png' });
      const dl = p.waitForEvent('download', { timeout: 90000 }).catch(() => null);
      await p.locator('[data-drawing-workspace] header').getByRole('button', { name: 'PDF', exact: true }).first().click();
      const d = await dl;
      ok(!!d, '01: PDF staženo');
      if (d) { await d.saveAs(S + '01-list.pdf'); }
      const toast = await p.locator('[data-drawing-workspace]').innerText();
      ok(!/Překryv na listu/.test(toast), '01: export bez ⚠ překryvu');
    });
    await step('04-lang', p, async () => {
      const cs = await sheetText(p);
      ok(/Ø10H7 skrz/.test(cs), '04: český list s H7');
      await switchLang(p, 'English');
      ok(/\/en\/cad/.test(p.url()), `04: adresa ${p.url()}`);
      await p.locator('[role=tab]').nth(1).click().catch(() => {});
      await waitSheet(p);
      const en = await sheetText(p);
      ok(/Ø10H7 thru/.test(en), `04 EN: popis díry „Ø10H7 thru“ (${(en.match(/Ø10[^¦]*/) || [''])[0]})`);
      ok(!/skrz/.test(en), '04 EN: na listu není „skrz“');
      ok(!/\d,\d/.test(en), `04 EN: žádná desetinná čárka (${(en.match(/[^¦]*\d,\d[^¦]*/g) || []).slice(0, 4).join(' | ')})`);
      ok(/\b\d{2}\/\d{2}\/\d{4}\b/.test(en) && !/\d{1,2}\. \d{1,2}\. \d{4}/.test(en), '04 EN: datum DD/MM/RRRR');
      ok(/Ra 3\.2/.test(en) && /13715 -0\.3/.test(en), '04 EN: Ra 3.2 a ISO 13715 -0.3');
      await p.screenshot({ path: S + '04-en.png' });
      await switchLang(p, 'Deutsch');
      await p.locator('[role=tab]').nth(1).click().catch(() => {});
      await waitSheet(p);
      const de = await sheetText(p);
      ok(/Ø10H7 durch/.test(de), `04 DE: „Ø10H7 durch“ (${(de.match(/Ø10[^¦]*/) || [''])[0]})`);
      ok(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(de) && /Ra 3,2/.test(de), '04 DE: datum D.M.RRRR, Ra 3,2');
      ok(!/\d\.\d(?!\d*\.\d{4})/.test(de.replace(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, '').replace(/r·\S+/g, '').replace(/\b1\.\d{4}\b/g, '')), '04 DE: desetinná čísla s čárkou');
      await p.screenshot({ path: S + '04-de.png' });
    });
    ok(!p.errs.length, `PC: bez chyb stránky ${JSON.stringify(p.errs.slice(0, 2))}`);
    ok(!ctx.blocked.length, `PC: žádný požadavek mimo místní server (${ctx.blocked.slice(0, 2).join(' ')})`);
    await ctx.close();
  }

  // ═════════════════════════ telefon ═════════════════════════
  {
    const ctx = await ctxOf(b, PHONE);
    const p = await openCad(ctx);
    await step('02-phone-drawing', p, async () => {
      ok(!/^✗/m.test(await part(p)), '02: díl textem');
      await newDrawing(p, true);
      const m = await p.evaluate(() => {
        const w = document.querySelector('[data-drawing-workspace]');
        const vis = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !!x.offsetParent && getComputedStyle(x).visibility !== 'hidden'; };
        const name = (x) => (x.getAttribute('aria-label') || x.innerText || x.value || x.title || '').trim().replace(/\s+/g, ' ').slice(0, 18);
        const bs = [...w.querySelector('header').querySelectorAll('button, select')].filter(vis).map((x) => ({ n: name(x), r: x.getBoundingClientRect() }));
        const coll = [];
        for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i].r, c = bs[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) coll.push(bs[i].n + ' × ' + bs[j].n); }
        const close = bs.find((o) => /^Zavřít$/.test(o.n));
        const sel = w.querySelector('[data-narrow-export]');
        const main = w.querySelector('main').getBoundingClientRect();
        const aside = w.querySelector('aside');
        const st = w.querySelector('[data-drawing-status]').getBoundingClientRect();
        const zm = w.querySelector('[data-drawing-zoom]').getBoundingClientRect();
        const ov = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
        return { coll, close: close && [Math.round(close.r.left), Math.round(close.r.right)], exp: sel && vis(sel) ? [...sel.options].map((o) => o.text) : null, main: Math.round(main.width), asideVis: !!aside && vis(aside), statusZoom: ov(st, zm), hint: !!w.querySelector('[data-ann-hint]'), sw: document.documentElement.scrollWidth };
      });
      ok(!m.coll.length, `02: hlavička bez překryvů (${m.coll.join(', ')})`);
      ok(!!m.close && m.close[1] <= 390, `02: Zavřít celé na obrazovce (${m.close})`);
      ok(!!m.exp && ['DWG', 'DXF', 'SVG'].every((f) => m.exp.some((t) => t.startsWith(f))) && m.exp.some((t) => /Tisk/.test(t)), `02: výběr Export… (${m.exp && m.exp.join(' | ')})`);
      ok(m.main >= 380 && !m.asideVis, `02: list přes celou šířku (${m.main} px), panel zavřený`);
      ok(!m.statusZoom, '02: stavový řádek nepřekrývá lupu');
      ok(!m.hint, '02: bez nápovědy pro myš');
      ok(m.sw <= 390, `02: bez vodorovného přetečení (${m.sw})`);
      await p.screenshot({ path: S + '02-phone-sheet.png' });
      await p.locator('[data-drawing-panel-open]').tap();
      await p.waitForTimeout(800);
      const a = await p.evaluate(() => { const r = document.querySelector('[data-drawing-workspace] aside').getBoundingClientRect(); return { w: Math.round(r.width), top: Math.round(r.top), bottom: Math.round(r.bottom), sheet: !!document.querySelector('[data-drawing-workspace] aside [data-bottom-sheet], [data-drawing-workspace] aside[data-bottom-sheet]') }; });
      ok(a.w >= 385 && a.top > 300 && a.bottom >= 840, `02: panel listu jako spodní list (${JSON.stringify(a)})`);
      await p.screenshot({ path: S + '02-phone-panel.png' });
      ok(await p.locator('[data-drawing-workspace] aside').getByText(/Kóty a poznámky/i).first().isVisible().catch(() => false), '02: ve spodním listu jsou nástroje kót');
      // zavřít: táhnout list dolů za úchyt
      const g = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-drawing-workspace] aside[data-bottom-sheet] > [data-sheet-grip]')].find((x) => x.getBoundingClientRect().height > 0); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      ok(!!g, '02: spodní list má úchyt');
      if (g) {
        // skutečný dotyk (CDP): úchyt dolů o 320 px
        const cdp = await ctx.newCDPSession(p);
        const x = g.x + g.width / 2, y = g.y + g.height / 2;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + k * 40 }] }); await p.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await p.waitForTimeout(900);
      }
      const shut = await p.evaluate(() => { const a = document.querySelector('[data-drawing-workspace] aside'); return !a.offsetParent || a.getBoundingClientRect().height === 0; });
      ok(shut, '02: spodní list se stažením zavře, list výkresu zase přes celou plochu');
      await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(800);
      const a2 = await p.evaluate(() => { const r = document.querySelector('[data-drawing-workspace] aside').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; });
      ok(a2.h > 200 && a2.bottom <= 846 && a2.top > 300, `02: znovu otevřený spodní list je na místě (${JSON.stringify(a2)})`);
      await p.locator('[data-drawing-workspace] header').getByRole('button', { name: 'Zavřít', exact: true }).tap();
      await p.waitForTimeout(1500);
      ok(!(await p.locator('[data-drawing-workspace]').count()), '02: Zavřít ťuknutím vrátí 3D');
    });
    await step('03-phone-sketch', p, async () => {
      await p.evaluate((t) => window.mcad.run(t), 'nový díl "Skica telefon"'); await idle(p); await p.waitForTimeout(1200);
      await p.locator('button:visible').filter({ hasText: /^\s*Skica/, hasNotText: 'telefon' }).first().tap(); await p.waitForTimeout(600);
      await p.locator('button:visible').filter({ hasText: 'Rovina XY (půdorys)' }).first().tap(); await p.waitForTimeout(1500);
      const r = await p.evaluate(() => {
        const bar = document.querySelector('[data-snap-bar]');
        const covered = [...bar.querySelectorAll('button')].map((x) => { x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); /* na telefonu jeden posuvný řádek */ const q = x.getBoundingClientRect(); const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return x.contains(top) ? null : (x.title || x.innerText) + ' ← ' + ((top && (top.getAttribute('aria-label') || top.innerText || top.tagName)) || '').slice(0, 20); }).filter(Boolean);
        const fin = document.querySelector('[data-sketch-finish-narrow]');
        const f = fin && fin.getBoundingClientRect();
        const badge = [...document.querySelectorAll('span, div')].find((x) => x.children.length === 0 && /SKICA · XY|Skica · XY/i.test(x.innerText) && x.offsetParent);
        return { covered, fin: f && [Math.round(f.left), Math.round(f.right), Math.round(f.top)], badge: !!badge, sw: document.documentElement.scrollWidth };
      });
      ok(!r.covered.length, `03: lišta uchopení nezakrytá (${r.covered.join('; ')})`);
      ok(!!r.fin && r.fin[0] >= 0 && r.fin[1] <= 390, `03: Dokončit na obrazovce (${r.fin})`);
      ok(r.badge, '03: štítek roviny skici viditelný');
      await p.screenshot({ path: S + '03-phone-sketch.png' });
      await p.getByRole('button', { name: 'Obdélník', exact: true }).tap().catch(() => {});
      await p.waitForTimeout(400);
      await p.touchscreen.tap(130, 610); await p.waitForTimeout(500); await p.touchscreen.tap(280, 470); await p.waitForTimeout(800);
      await p.locator('[data-sketch-finish-narrow]').tap();
      await p.waitForTimeout(800);
      await p.getByRole('button', { name: /^Vysunout/ }).locator('visible=true').first().tap(); // skica se nevysouvá sama (OP28)
      await p.waitForTimeout(2000);
      const okBtn = p.getByRole('button', { name: 'OK', exact: true }).last();
      if (await okBtn.isVisible().catch(() => false)) { await okBtn.tap(); await p.waitForTimeout(2500); }
      const feats = (await p.evaluate(() => window.mcad.getDocument())).features.map((x) => x.type);
      ok(feats.includes('sketch') && feats.some((t) => /extrude/.test(t)), `03: obdélník ťuky + Dokončit → vysunutí (${feats.join(',')})`);
      await p.screenshot({ path: S + '03-phone-extrude.png' });
    });
    ok(!p.errs.length, `telefon: bez chyb stránky ${JSON.stringify(p.errs.slice(0, 2))}`);
    ok(!ctx.blocked.length, `telefon: žádný požadavek mimo místní server (${ctx.blocked.slice(0, 2).join(' ')})`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `HOTOVO s chybami: ${fails}` : 'HOTOVO: vše prošlo');
})();
