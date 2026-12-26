// Vlna 25, kolo 17b, stopa mask – ověření kola 16 (VER16-HL-A a P3 z GUI16-03).
//  ROZHODNUTÍ MAJITELE 19. 12. 2026: text hlášení zůstane, jak ho uživatel / agent napsal (jména, firmy, adresy, díly
//  i technika beze změny); maskují se jen tajemství a přímé kontakty (tokeny, hesla, e-maily, telefony, domovská složka).
//  01  /cad/report (ruční formulář): jméno, firma, adresa, IČ, materiál, kalení a GD&T odejdou beze změny; telefon, e-mail
//      a token → <phone>/<email>/<token>; potvrzené hlášení ukazuje odeslaný text
//  02  konzole GUI: nahlásit "…" s osobou, firmou, telefonem a technikou → beze změny kromě telefonu (stejné jádro jako CLI / MCP)
//  03  telefon 390×844, skica XY: krychle pohledů („Pohled: …“) není schovaná pod lištou skici (ve skice skrytá a nezaměřitelná),
//      Zobrazit vše je v liště skici vidět, netrefí ho jiný prvek a mění pohled skici; po Zavřít je krychle zpět a dotyk ji trefí
// Hlášení jen na místní příjem (localStorage mncad.report.url / podvržená trasa), požadavky mimo 127.0.0.1 / localhost se ruší.
// Spuštění: E2E_BASE=http://127.0.0.1:4065 node e2e/cad-w25-mask17.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-mask17').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4065').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const SECRET = ['603 123 456', 'petra@kovo.example', 'abcdefghijkl123456mnopqr', '0171 2345678', '/home/petra'];

async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, ...opts });
  ctx.reports = []; ctx.blocked = [];
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', async (r) => { ctx.reports.push(r.request().postData() || ''); const id = JSON.parse(r.request().postData() || '{}').p_request_id ?? null; await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/rest/v1/rpc/cad_agent_submit_report')) { // ruční formulář posílá na pevnou adresu → podvržený příjem
      const body = r.request().postData() || '{}';
      ctx.reports.push(body);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: JSON.parse(body).p_request_id }) });
    }
    ctx.blocked.push(r.request().url()); await r.abort();
  });
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = (p) => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {});
async function step(name, fn) {
  try { await fn(); } catch (e) { ok(false, `${name}: ${String(e && e.stack || e).slice(0, 400)}`); }
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    // 01 ruční formulář
    await step('01-form', async () => {
      const ctx = await ctxOf(b);
      const p = await ctx.newPage();
      p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
      await p.goto(BASE + '/cad/report', { waitUntil: 'networkidle', timeout: 240000 });
      await p.locator('input[name=operation]').fill('díra Ø20 H7 pro Ing. Petra Dvořáková');
      await p.locator('textarea[name=expected]').fill('Strojírna Kovo s.r.o., tel. 603 123 456, petra@kovo.example, IČ 12345678 chce závit M8 a Ra 3,2; 1.2379 (X153CrMoV12) kalit na 54 HRC, |⌖|Ø0,05 Ⓜ|A|B|');
      await p.locator('textarea[name=actual]').fill('adresa Dlouhá 12, Brno – díra chybí; Bearer abcdefghijkl123456mnopqr, soubor /home/petra/díl.step');
      await p.getByRole('button', { name: 'Odeslat hlášení' }).click();
      await p.getByText('Hlášení bylo přijato. ID hlášení').waitFor({ timeout: 20000 });
      const sent = ctx.reports.join('\n');
      ok(ctx.reports.length === 1, `01: jedno hlášení na podvržený příjem (${ctx.reports.length})`);
      ok(SECRET.every((x) => !sent.includes(x)), `01: telefon, e-mail, token a domovská složka neodešly: ${sent.slice(0, 400)}`);
      const rep = JSON.parse(ctx.reports[0] || '{}').p_report || {};
      ok(rep.operation === 'díra Ø20 H7 pro Ing. Petra Dvořáková'
        && rep.expected === 'Strojírna Kovo s.r.o., tel. <phone>, <email>, IČ 12345678 chce závit M8 a Ra 3,2; 1.2379 (X153CrMoV12) kalit na 54 HRC, |⌖|Ø0,05 Ⓜ|A|B|'
        && rep.actual === 'adresa Dlouhá 12, Brno – díra chybí; Bearer <token>, soubor /home/<user>/díl.step', `01: text beze změny kromě tajemství a kontaktů: ${JSON.stringify(rep).slice(0, 500)}`);
      const shown = await p.locator('textarea[name=expected]').inputValue().catch(() => '');
      ok(shown === rep.expected, `01: potvrzené hlášení na stránce ukazuje odeslaný text (${shown.slice(0, 120)})`);
      ok(ctx.blocked.length === 0 && p.errs.length === 0, `01: bez vnějších požadavků a chyb (${ctx.blocked.join(',')} ${p.errs.join('|')})`);
      await p.screenshot({ path: S + '01-form.png', fullPage: true });
      await ctx.close();
    });

    // 02 konzole GUI: nahlásit "…"
    await step('02-console', async () => {
      const ctx = await ctxOf(b);
      const p = await openCad(ctx);
      await p.evaluate((t) => window.mncad.run(t), 'kvádr 10 10 10\nnahlásit "Herr Dipl.-Ing. Hans Müller von der Muster Maschinenbau GmbH, Tel. 0171 2345678: Bohrung Ø20 H7 fehlt, 42CrMo4 nitrieren 0,3 mm"');
      await idle(p);
      await p.waitForFunction((n) => true, null).catch(() => {});
      for (let i = 0; i < 30 && !ctx.reports.some((x) => /report\.friction/.test(x)); i++) await p.waitForTimeout(500);
      const fr = ctx.reports.filter((x) => /report\.friction/.test(x)).join('\n');
      ok(!!fr, `02: zádrhel odešel na místní příjem (${ctx.reports.length} hlášení)`);
      ok(SECRET.every((x) => !fr.includes(x)), `02: bez telefonu: ${fr.slice(0, 400)}`);
      ok(fr.includes('Herr Dipl.-Ing. Hans Müller von der Muster Maschinenbau GmbH, Tel. <phone>: Bohrung Ø20 H7 fehlt, 42CrMo4 nitrieren 0,3 mm'), '02: věta beze změny kromě telefonu (jména, firma, technika zůstaly)');
      ok(ctx.blocked.length === 0 && p.errs.length === 0, `02: bez vnějších požadavků a chyb (${ctx.blocked.join(',')} ${p.errs.join('|')})`);
      await ctx.close();
    });

    // 03 telefon: skica a krychle pohledů
    await step('03-phone-sketch', async () => {
      const ctx = await ctxOf(b, PHONE);
      const p = await openCad(ctx);
      await p.evaluate((t) => window.mncad.run(t), 'nový díl "Skica telefon"'); await idle(p); await p.waitForTimeout(1200);
      const cubeHit = () => p.evaluate(() => {
        const btns = [...document.querySelectorAll('[data-viewcube] button')].filter((x) => (x.getAttribute('title') || '').startsWith('Pohled:'));
        const res = { n: btns.length, visible: 0, hit: 0, hidden: [] };
        for (const x of btns) {
          const r = x.getBoundingClientRect();
          if (!x.offsetParent || r.width === 0) continue;
          res.visible++;
          // střed stěny musí trefit krychli samu (stěnu nebo její 3D kontejner), ne překryv skici
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const root = x.closest('[data-viewcube]');
          if (top && (x === top || x.contains(top) || (root && root.contains(top)))) res.hit++;
          else res.hidden.push((x.title || '') + ' ← ' + (top ? (top.getAttribute('data-sketch-narrow-bar') !== null ? 'lišta skici' : top.tagName + '.' + String(top.className).slice(0, 30)) : '-'));
        }
        return res;
      });
      const before = await cubeHit();
      ok(before.visible > 0 && before.hit > 0, `03: ve 3D krychle pohledů viditelná a dotyk ji trefí (${JSON.stringify(before)})`);
      await p.locator('button:visible').filter({ hasText: /^\s*Skica/ }).first().tap(); await p.waitForTimeout(600);
      await p.locator('button:visible').filter({ hasText: 'Rovina XY (půdorys)' }).first().tap(); await p.waitForTimeout(1500);
      const inSketch = await cubeHit();
      ok(inSketch.visible === 0, `03: ve skice žádné „Pohled: …“ schované pod lištou skici (${JSON.stringify(inSketch)})`);
      const fitBox = await p.locator('[data-sketch-fit-narrow]').boundingBox();
      ok(!!fitBox && fitBox.x >= 0 && fitBox.x + fitBox.width <= 390 && fitBox.y >= 0, `03: Zobrazit vše v liště skici na obrazovce (${JSON.stringify(fitBox)})`);
      const fitTop = await p.evaluate(() => { const x = document.querySelector('[data-sketch-fit-narrow]'); const r = x.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return x === t || x.contains(t); });
      ok(fitTop, '03: Zobrazit vše netrefí jiný prvek');
      // pohled skici posunout (kolečko nad plátnem), pak Zobrazit vše
      const view0 = await p.getAttribute('[data-sketch-canvas]', 'data-view');
      await p.evaluate(() => { const c = document.querySelector('[data-sketch-canvas]'); const r = c.getBoundingClientRect(); for (let i = 0; i < 6; i++) c.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, clientX: r.left + 40, clientY: r.top + 300, bubbles: true, cancelable: true })); });
      await p.waitForTimeout(400);
      const view1 = await p.getAttribute('[data-sketch-canvas]', 'data-view');
      await p.locator('[data-sketch-fit-narrow]').tap(); await p.waitForTimeout(500);
      const view2 = await p.getAttribute('[data-sketch-canvas]', 'data-view');
      ok(view1 !== view0 && view2 !== view1, `03: Zobrazit vše mění pohled skici (${view0} → ${view1} → ${view2})`);
      await p.screenshot({ path: S + '03-phone-sketch.png' });
      await p.locator('[data-sketch-close-narrow]').tap(); await p.waitForTimeout(1200);
      const after = await cubeHit();
      ok(after.visible > 0 && after.hit > 0, `03: po Zavřít krychle zpět a dosažitelná (${JSON.stringify(after)})`);
      await p.screenshot({ path: S + '03-phone-after.png' });
      ok(ctx.blocked.length === 0 && p.errs.length === 0, `03: bez vnějších požadavků a chyb (${ctx.blocked.join(',')} ${p.errs.join('|')})`);
      await ctx.close();
    });
  } finally {
    await b.close();
  }
  console.log(fails ? `FAIL ${fails}` : 'VŠE OK');
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exitCode = 1; });
