// Vlna 24, kolo 5 (K13) – živý odkaz, L2: tažení bodu skici myší u zakladatele → poloha u kolegy (skutečný Supabase Realtime).
//   A (počítač, WebGL) otevře skicu, vybere úsečku a táhne její koncový bod (60 kroků po ~16 ms jako myš); B (počítač,
//   upravuje) i A zapisují čas každé nové polohy bodu v dokumentu (stejné hodiny stroje). Zpoždění = čas u B − čas u A
//   pro tutéž polohu; cíl L2: tažení < 150 ms. Na konci táhne B a měří se opačný směr; poslední poloha je u obou stejná.
// Spuštění: E2E_BASE=http://localhost:3792 node e2e/cad-w24r5-live5.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const fs = require('fs');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3792').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SOFT = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : NaN; };
const line = (id, a, b) => ({ id, type: 'line', a, b });
const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'Tažení', material: 'ocel',
  features: [{ id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [line('u1', [0, 0], [40, 0]), line('u2', [40, 0], [40, 30]), line('u3', [40, 30], [0, 30]), line('u4', [0, 30], [0, 0])] }],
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
/** zapisovač poloh: první čas každé nové hodnoty počátečního bodu u1.a (kontrola co 2 ms) */
const watch = (p) => p.evaluate(() => {
  window.__pos = [];
  let last = '';
  const f = () => {
    let v = null;
    try { v = window.mcad.getDocument().features.find((x) => x.id === 's1').entities.find((e) => e.id === 'u1').a; } catch { /* */ }
    const k = v ? v.map((x) => Math.round(x * 1000) / 1000).join(',') : '';
    if (k && k !== last) { last = k; window.__pos.push([k, Date.now()]); }
  };
  window.__posT = setInterval(f, 2);
});
const positions = (p) => p.evaluate(() => { clearInterval(window.__posT); return window.__pos; });
/** pohled skici ze štítků bodů (window.mcad.hints) → px/mm a počátek v okně */
async function viewOf(p) {
  const bx = await p.locator('[data-sketch-canvas]').boundingBox();
  const hs = await p.evaluate(() => window.mcad.hints());
  const mmOf = (h) => { const m = /\[(-?[\d,.]+); (-?[\d,.]+)\]$/.exec(h.title || ''); return m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : null; };
  const pts = hs.map((h) => { const mm = mmOf(h); return mm ? { mm, px: [bx.x + h.x, bx.y + h.y] } : null; }).filter(Boolean);
  let best = null;
  for (const a of pts) for (const c of pts) { const d = Math.hypot(c.px[0] - a.px[0], c.px[1] - a.px[1]); if (!best || d > best.d) best = { a, c, d }; }
  if (!best || best.d < 20) throw new Error('viewOf: na plátně nejsou aspoň dva štítky');
  const scale = best.d / Math.hypot(best.c.mm[0] - best.a.mm[0], best.c.mm[1] - best.a.mm[1]);
  return { scale, ox: best.a.px[0] - best.a.mm[0] * scale, oy: best.a.px[1] + best.a.mm[1] * scale };
}
const at = (v, mm) => ({ x: v.ox + mm[0] * v.scale, y: v.oy - mm[1] * v.scale });
async function openSketch(p) {
  const row = p.locator('[data-feature-row="s1"]').first();
  await row.dblclick().catch(() => row.click());
  if (!(await p.locator('[data-sketch-canvas]').first().isVisible({ timeout: 4000 }).catch(() => false))) {
    await row.click();
    const ed = p.getByRole('button', { name: /Upravit skicu|Upravit/ }).first();
    if (await ed.isVisible({ timeout: 2000 }).catch(() => false)) await ed.click();
  }
  await p.locator('[data-sketch-canvas]').first().waitFor({ timeout: 15000 });
  await sleep(600);
}
/** tažení počátečního bodu úsečky u1 (koncový [40, 0] je u velkého pohledu mimo plátno): výběr kliknutím na úsečku kousek
 *  od bodu, pak 60 kroků po ~16 ms */
async function drag(p, from, dir) {
  const v = await viewOf(p);
  const mid = at(v, [from[0] + 0.15 * (40 - from[0]), from[1] + 0.15 * (0 - from[1])]);
  await p.mouse.click(mid.x, mid.y);
  await sleep(250);
  const a = at(v, from);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  const t0 = Date.now();
  for (let i = 1; i <= 60; i++) {
    await p.mouse.move(a.x + dir[0] * i * 2, a.y + dir[1] * i * 2);
    await sleep(16);
  }
  await p.mouse.up();
  return Date.now() - t0;
}
function lat(src, dst) {
  const seen = new Map(dst.map(([k, t]) => [k, t]));
  const out = [];
  for (const [k, t] of src) if (seen.has(k)) out.push(seen.get(k) - t);
  return out;
}

(async () => {
  const bA = mistniSit(await chromium.launch({ args: GL }));
  const bR = mistniSit(await chromium.launch({ args: SOFT }));
  try {
    const { p: A, errs: errA } = await openCad(bA, { viewport: { width: 1400, height: 880 } }, BASE + '/cad', 'Jana');
    const cont = A.getByText('Pokračovat v práci');
    if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
    await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), DOC);
    await A.waitForFunction(() => window.mcad.getDocument().features.length === 1, null, { timeout: 60000 });
    await A.locator('[data-share-cta]').first().click();
    await A.locator('[data-share-live]').click();
    await A.locator('[data-live-invite="edit"] [data-live-url]').waitFor({ timeout: 30000 });
    const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
    await A.locator('[data-live-btn="invite"]').click();
    const { p: B, errs: errB } = await openCad(bR, { viewport: { width: 1280, height: 800 } }, editUrl, 'Petr');
    await B.waitForFunction(() => window.mcadLive?.status() === 'live' && window.mcad.getDocument().features.length === 1, null, { timeout: 120000 });
    await A.waitForFunction(() => window.mcadLive.peers().length === 2, null, { timeout: 30000 });
    await sleep(1000);

    // ── A táhne, B sleduje ──
    await openSketch(A);
    await Promise.all([watch(A), watch(B)]);
    const ms = await drag(A, [0, 0], [1, -0.5]);
    await sleep(1500);
    const [pa, pb] = await Promise.all([positions(A), positions(B)]);
    const l = lat(pa, pb);
    const endA = pa[pa.length - 1]?.[0];
    const endB = pb[pb.length - 1]?.[0];
    console.log(`# A: ${pa.length} poloh za ${ms} ms tažení, B: ${pb.length} poloh, shodných ${l.length}`);
    ok(pa.length >= 10, `L2: tažení u A mění dokument průběžně (${pa.length} poloh za ${ms} ms)`);
    ok(l.length >= 5 && q(l, 0.5) < 150 && q(l, 0.9) < 150, `L2: tažení bodu skici A → B – medián ${q(l, 0.5)} ms, p90 ${q(l, 0.9)} ms, max ${q(l, 1)} ms (${l.length} poloh; cíl < 150 ms)`);
    ok(endA && endA === endB, `L2: po puštění je bod u obou na stejném místě (${endA} / ${endB})`);
    await A.screenshot({ path: S + 'a-drag.png' });

    // ── B táhne, A sleduje ──
    await A.keyboard.press('Escape');
    await A.keyboard.press('Escape');
    await sleep(500);
    await openSketch(B);
    await Promise.all([watch(A), watch(B)]);
    const endPt = endB.split(',').map(Number);
    const ms2 = await drag(B, endPt, [1, 0.4]);
    await sleep(1500);
    const [qa, qb] = await Promise.all([positions(A), positions(B)]);
    const l2 = lat(qb, qa);
    ok(qb.length >= 10 && l2.length >= 5 && q(l2, 0.5) < 150, `L2: tažení B → A – medián ${q(l2, 0.5)} ms, p90 ${q(l2, 0.9)} ms, max ${q(l2, 1)} ms (${l2.length} poloh za ${ms2} ms)`);
    ok(qa[qa.length - 1]?.[0] === qb[qb.length - 1]?.[0], `L2: po puštění shoda (${qa[qa.length - 1]?.[0]} / ${qb[qb.length - 1]?.[0]})`);
    await B.screenshot({ path: S + 'b-drag.png' });
    const errsAll = [...errA, ...errB].filter((e) => !/ResizeObserver|WebGL|webgl/i.test(e));
    ok(errsAll.length === 0, `bez chyb stránky (${errsAll.slice(0, 3).join(' | ')})`);
  } catch (e) {
    ok(false, 'výjimka: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  } finally {
    await bA.close().catch(() => {});
    await bR.close().catch(() => {});
  }
})();
