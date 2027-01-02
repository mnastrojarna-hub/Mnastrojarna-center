// Vlna 24, kolo 5 (K13) – živý odkaz, oponentura: ovládání panelu živé relace (skutečný Supabase Realtime).
//   OPP-13  počítač 1440×900 → zmenšení okna na 1280×720: panel drží odstup od spodku, nezakryje stavový řádek (Filtr výběru, mm…).
//   OPP-14  okno 1280×600, panel přetažený nahoru (y ≈ 393) → Pozvat: vyskakovací okno celé v okně (nahoře i dole), obsah se posouvá;
//           panel úplně nahoře → okno se otevře pod panelem.
//   OPP-12  telefon (Pixel 7) k úpravám: strom → Kvádr 2 → formulář: OK/Storno/Smazat i stavový řádek nejsou pod spodní lištou
//           (zakrytí se počítá z viditelné části prvku – ořez posuvným formulářem se nepočítá)
//           (na výšku i na šířku), klepnutí na OK projde; obsah aplikace je odsunutý o výšku lišty.
//   OPP-6   nahlížející se jménem zakladatele (Jana) je v seznamu „nahlíží“ s ⚠ „není zakladatel“.
// Spuštění: E2E_BASE=http://localhost:3792 node e2e/cad-w24r5-live4.e2e.cjs <složka>
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const fs = require('fs');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3792').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SOFT = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'Panel', material: 'ocel',
  features: [
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'b2', name: 'Kvádr 2', type: 'box', size: [10, 14, 10], position: [60, 0, 0], centered: false, mode: 'new' },
  ],
};

async function openCad(b, ctxOpts, url, name) {
  const ctx = await b.newContext(ctxOpts);
  await ctx.addInitScript((n) => { try { localStorage.setItem('mn-cad-live-name', n); } catch { /* */ } }, name);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  return { p, ctx, errs };
}
const live = (p) => p.waitForFunction(() => window.mcadLive?.status() === 'live', null, { timeout: 120000 });

/** ovládací prvky mimo panel živé relace, které panel zakrývá (elementFromPoint ve středu a 4 vnitřních bodech) – jako oponent */
const covered = (p) => p.evaluate(() => {
  const panels = [...document.querySelectorAll('[data-live-panel],[data-live-tab]')];
  const inP = (el) => panels.some((x) => x.contains(el));
  const out = [];
  for (const el of document.querySelectorAll('button, input, select, textarea, a[href], [role=button], [data-feature-row], [data-status-xyz], [data-status-unit]')) {
    if (inP(el)) continue;
    const r0 = el.getBoundingClientRect();
    // viditelná část: ořez posuvnými předky (prvek dole ve formuláři, kam se teprve posouvá, lišta nezakrývá)
    let r = { left: r0.left, top: r0.top, right: r0.right, bottom: r0.bottom };
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = getComputedStyle(a);
      if (o.overflow === 'visible' && o.overflowY === 'visible' && o.overflowX === 'visible') continue;
      const q = a.getBoundingClientRect();
      r = { left: Math.max(r.left, q.left), top: Math.max(r.top, q.top), right: Math.min(r.right, q.right), bottom: Math.min(r.bottom, q.bottom) };
    }
    r = { ...r, width: r.right - r.left, height: r.bottom - r.top };
    if (r.width < 6 || r.height < 6) continue;
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none' || st.pointerEvents === 'none') continue;
    let n = 0, vis = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.7], [0.8, 0.7]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const h = document.elementFromPoint(x, y);
      if (!h) continue;
      if (el.contains(h) || h.contains(el)) vis++;
      else if (inP(h)) n++;
    }
    if (n && !vis) out.push({ el: el.tagName.toLowerCase(), t: (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.value || '').trim().slice(0, 40), r: [r0.left, r0.top, r0.width, r0.height].map(Math.round) });
  }
  const pr = panels.map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
  return { covered: out, panel: pr, vw: innerWidth, vh: innerHeight };
});
const rectOf = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), vh: innerHeight, sh: e.scrollHeight, ch: e.clientHeight }; }, sel);
/** tlačítka formuláře (OK / Storno / Smazat): co je ve středu a u horního okraje – samo tlačítko, nebo lišta živé relace? */
const formBtns = (p) => p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button')) {
    const t = (el.innerText || el.getAttribute('aria-label') || el.title || '').trim();
    if (!/^(✓ ?)?OK$|^Storno$|^Smazat prvek$/.test(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= innerHeight) continue;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    out.push({ t, r: [r.left, r.top, r.width, r.height].map(Math.round), hit: h && el.contains(h) ? 'self' : h && h.closest('[data-live-panel]') ? 'live-panel' : h ? h.tagName : null });
  }
  return out;
});
async function dragPanelTo(p, y) {
  const g = await p.locator('[data-live-grip]').boundingBox();
  const bar = await rectOf(p, '[data-live-panel="desktop"] [data-live-bar]');
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await p.mouse.down();
  const ty = y + (g.y - bar.y) + g.height / 2;
  for (let i = 1; i <= 8; i++) await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + ((ty - (g.y + g.height / 2)) * i) / 8);
  await p.mouse.up();
  await sleep(300);
}

(async () => {
  const bA = mistniSit(await chromium.launch({ args: GL }));
  const bR = mistniSit(await chromium.launch({ args: SOFT }));
  try {
    // ── A: zakladatelka na počítači 1440×900 ──
    const { p: A, errs: errA } = await openCad(bA, { viewport: { width: 1440, height: 900 } }, BASE + '/cad', 'Jana');
    const cont = A.getByText('Pokračovat v práci');
    if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
    await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), DOC);
    await A.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    await A.locator('[data-share-cta]').first().click();
    await A.locator('[data-share-live]').click();
    await A.locator('[data-live-invite="view"] [data-live-url]').waitFor({ timeout: 30000 });
    const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
    const viewUrl = await A.locator('[data-live-invite="view"] [data-live-url]').inputValue();
    await A.locator('[data-live-btn="invite"]').click();
    await sleep(500);
    const c900 = await covered(A);
    ok(c900.covered.length === 0, `OPP-13: 1440×900 – panel ve výchozí poloze ${JSON.stringify(c900.panel)} nic nezakrývá (${JSON.stringify(c900.covered).slice(0, 200)})`);
    const gap900 = c900.vh - (c900.panel[0][1] + c900.panel[0][3]);

    // ── OPP-13: zmenšení okna ──
    await A.setViewportSize({ width: 1280, height: 720 });
    await sleep(700);
    const c720 = await covered(A);
    const gap720 = c720.vh - (c720.panel[0][1] + c720.panel[0][3]);
    ok(c720.covered.length === 0 && Math.abs(gap720 - gap900) <= 2, `OPP-13: po zmenšení na 1280×720 drží panel odstup od spodku ${gap720} px (dřív ${gap900} px), poloha ${JSON.stringify(c720.panel)}, nic nezakrývá (${JSON.stringify(c720.covered).slice(0, 200)})`);
    await A.screenshot({ path: S + 'a-1280x720.png' });
    await A.setViewportSize({ width: 1440, height: 900 });
    await sleep(500);
    const c900b = await covered(A);
    ok(c900b.covered.length === 0 && Math.abs(c900b.vh - (c900b.panel[0][1] + c900b.panel[0][3]) - gap900) <= 2, `OPP-13: zpět na 1440×900 – panel zase ${JSON.stringify(c900b.panel)}`);

    // ── OPP-14: nízké okno, panel výš → Pozvat ──
    await A.setViewportSize({ width: 1280, height: 600 });
    await sleep(500);
    await dragPanelTo(A, 393);
    const barY = (await rectOf(A, '[data-live-panel="desktop"] [data-live-bar]')).y;
    await A.locator('[data-live-btn="invite"]').click();
    await A.locator('[data-live-pop="invite"]').waitFor({ timeout: 10000 });
    await sleep(300);
    const pop1 = await rectOf(A, '[data-live-pop="invite"]');
    const side1 = await A.locator('[data-live-pop]').getAttribute('data-live-pop-side');
    ok(pop1.y >= 0 && pop1.b <= pop1.vh && pop1.y >= 40, `OPP-14: 1280×600, lišta panelu y = ${barY} → Pozvat celé v okně [${pop1.x},${pop1.y},${pop1.w}×${pop1.h}] (strana ${side1}, posouvá se: ${pop1.sh > pop1.ch})`);
    const heading = A.locator('[data-live-pop="invite"] p').first();
    const hb = await heading.boundingBox();
    ok(hb && hb.y >= 0, `OPP-14: nadpis „${(await heading.innerText()).trim()}“ je vidět (y = ${hb && Math.round(hb.y)})`);
    await A.screenshot({ path: S + 'a-600-invite.png' });
    await A.locator('[data-live-btn="invite"]').click();
    await dragPanelTo(A, 60);
    await A.locator('[data-live-btn="invite"]').click();
    await A.locator('[data-live-pop="invite"]').waitFor({ timeout: 10000 });
    await sleep(300);
    const pop2 = await rectOf(A, '[data-live-pop="invite"]');
    const side2 = await A.locator('[data-live-pop]').getAttribute('data-live-pop-side');
    ok(side2 === 'down' && pop2.y >= 0 && pop2.b <= pop2.vh, `OPP-14: panel nahoře → Pozvat pod panelem [${pop2.x},${pop2.y},${pop2.w}×${pop2.h}] (strana ${side2})`);
    await A.screenshot({ path: S + 'a-600-invite-top.png' });
    await A.locator('[data-live-btn="invite"]').click();
    await A.setViewportSize({ width: 1440, height: 900 });

    // ── OPP-12: telefon k úpravám ──
    const { p: C, errs: errC } = await openCad(bR, { ...devices['Pixel 7'] }, editUrl, 'Eva');
    await live(C);
    await C.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
    await sleep(800);
    const pad = await C.evaluate(() => { const r = document.querySelector('[data-live-pad]'); const bar = document.querySelector('[data-live-panel="mobile"]').getBoundingClientRect(); return { pad: r ? Number(r.dataset.livePad) : 0, padCss: r ? getComputedStyle(r).paddingBottom : '', bar: Math.round(bar.height) }; });
    ok(pad.pad > 0 && Math.abs(pad.pad - pad.bar) <= 2, `OPP-12: telefon – obsah aplikace odsunutý o výšku lišty (${pad.padCss}, lišta ${pad.bar} px)`);
    const row = C.locator('[data-feature-row="b2"]').first();
    if (!(await row.isVisible().catch(() => false))) {
      const opener = C.locator('button[aria-label="Správce historie"]').first();
      if (await opener.isVisible().catch(() => false)) await opener.tap();
      await sleep(400);
    }
    await row.tap({ timeout: 8000 });
    await sleep(900);
    const fp = await formBtns(C);
    const cp = await covered(C);
    ok(fp.length >= 2 && fp.every((b) => b.hit === 'self'), `OPP-12: na výšku (412×839) – tlačítka formuláře nejsou pod lištou ${JSON.stringify(fp)}`);
    ok(cp.covered.length === 0, `OPP-12: na výšku – lišta nezakrývá stavový řádek ani nic jiného (${JSON.stringify(cp.covered).slice(0, 200)})`);
    await C.screenshot({ path: S + 'c-portrait-form.png' });
    const okBtn = C.locator('button', { hasText: /^\s*✓?\s*OK\s*$/ }).last();
    const tapped = await okBtn.tap({ timeout: 4000 }).then(() => true).catch(() => false);
    ok(tapped, 'OPP-12: klepnutí na OK projde bez sbalení lišty');
    await sleep(500);
    await C.setViewportSize({ width: 915, height: 412 });
    await sleep(900);
    if (!(await row.isVisible().catch(() => false))) {
      const opener = C.locator('button[aria-label="Správce historie"]').first();
      if (await opener.isVisible().catch(() => false)) await opener.tap();
      await sleep(400);
    }
    await row.tap({ timeout: 8000 }).catch(() => {});
    await sleep(900);
    const fl = await formBtns(C);
    ok(fl.length >= 1 && fl.every((b) => b.hit === 'self'), `OPP-12: na šířku (915×412) – tlačítka formuláře nejsou pod lištou ${JSON.stringify(fl)}`);
    await C.screenshot({ path: S + 'c-landscape-form.png' });
    // sbalit lištu → odsazení zmizí
    await C.locator('[data-live-panel="mobile"] [data-live-collapse]').tap();
    await sleep(400);
    const padOff = await C.evaluate(() => !document.querySelector('[data-live-pad]'));
    ok(padOff, 'OPP-12: po sbalení lišty se odsazení obsahu vrátí');

    // ── OPP-6: nahlížející se jménem zakladatele ──
    const { p: D, errs: errD } = await openCad(bR, { viewport: { width: 1100, height: 760 } }, viewUrl, 'Jana');
    await live(D);
    await A.waitForFunction(() => window.mcadLive.peers().filter((p) => p.name === 'Jana').length === 2, null, { timeout: 30000 });
    const roles = await A.evaluate(() => window.mcadLive.peers().filter((p) => p.name === 'Jana').map((p) => `${p.role}${p.dup ? '+dup' : ''}${p.me ? '+me' : ''}`).sort());
    await A.locator('[data-live-btn="peers"]').click();
    const dup = await A.locator('[data-live-dup="Jana"]').first().isVisible({ timeout: 5000 }).catch(() => false);
    ok(dup && roles.join(',') === 'owner+me,view+dup', `OPP-6: druhá „Jana“ (nahlíží) je označená ⚠ „není zakladatel“ (${roles.join(', ')})`);
    await A.screenshot({ path: S + 'a-dup.png' });
    const errsAll = [...errA, ...errC, ...errD].filter((e) => !/ResizeObserver|WebGL|webgl/i.test(e));
    ok(errsAll.length === 0, `bez chyb stránky (${errsAll.slice(0, 3).join(' | ')})`);
  } catch (e) {
    ok(false, 'výjimka: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  } finally {
    await bA.close().catch(() => {});
    await bR.close().catch(() => {});
  }
})();
