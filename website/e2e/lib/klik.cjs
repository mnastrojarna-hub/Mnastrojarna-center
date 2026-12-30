// Společné kroky klikacích zkoušek vlny 26, stopa KLIK (AU26-13, N20-05): otevření CADu na PC a na telefonu, příkaz z pásu
// (i ze skupiny variant za šipkou) skutečným kliknutím nebo klepnutím, klik na místo ve skice a na plochu / hranu modelu,
// stažení souboru a jeho objem. Tlačítka se hledají podle názvu příkazu a role, ne podle barvy nebo polohy.
require('./slozka.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const DEVICES = {
  pc: { viewport: { width: 1440, height: 900 } },
  tel: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const BASE = () => (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');

/** Počítadlo a kroky zkoušky; `ONLY=tel-plochy` pustí jen kroky, jejichž název odpovídá výrazu. */
function suite(name, dir) {
  const S = (dir || `/tmp/e2e-${name}`).replace(/\/?$/, '/');
  fs.mkdirSync(S, { recursive: true });
  const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const t = { ok: 0, fail: 0 };
  const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) t.ok++; else { t.fail++; process.exitCode = 1; } return !!c; };
  process.on('exit', (code) => console.log(`SOUHRN ${name}: ${t.ok} ok, ${t.fail} FAIL, kód ${code}`));
  /** krok: pád kroku je FAIL se snímkem, další kroky běží dál od čistého dílu */
  const step = async (n, p, fn) => {
    if (ONLY && !ONLY.test(n)) return;
    try { await fn(); } catch (e) { ok(false, `${n}: ${String((e && e.message) || e).split('\n').slice(0, 4).join(' | ').slice(0, 500)}`); await p.screenshot({ path: `${S}${n}-chyba.png` }).catch(() => {}); await escAll(p).catch(() => {}); }
  };
  return { S, ok, step, wants: (n) => !ONLY || ONLY.test(n) };
}

async function escAll(p) {
  for (let i = 0; i < 4; i++) await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  const cancel = p.getByRole('button', { name: 'Storno', exact: true }).first();
  if (await cancel.isVisible().catch(() => false)) await cancel.click({ timeout: 1500 }).catch(() => {});
}

async function openCad(b, kind, opts = {}) {
  const base = BASE();
  const ctx = await b.newContext({ acceptDownloads: true, ...DEVICES[kind], ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${base}/__mcad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.kind = kind;
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('crash', () => p.errs.push('PÁD KARTY PROHLÍŽEČE'));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(base + '/cad', { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  const cont = p.getByRole('button', { name: /Pokračovat v práci/ }).first();
  await cont.waitFor({ timeout: 8000 }).catch(() => {});
  if (await cont.isVisible().catch(() => false)) { await cont.click(); await p.locator('[data-start-screen]').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => {}); }
  return p;
}

const idle = async (p) => { await p.waitForTimeout(250); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 180000 }); await p.waitForTimeout(250); };
/** textový příkaz – jen příprava výchozího tvaru, ne zkoušený krok */
const run = async (p, t) => { const r = String(await p.evaluate((x) => window.mcad.run(x), t)); await idle(p); return r; };
const doc = (p) => p.evaluate(() => window.mcad.getDocument());
const feats = async (p) => (await doc(p)).features || [];
const last = async (p) => (await feats(p)).slice(-1)[0];
const status = (p) => p.evaluate(() => window.mcad.status());
const noErrors = async (p) => /, 0 ✗\)/.test(await status(p));
/** objem modelu [cm³] ze stavu; NaN = žádné těleso */
const volume = async (p) => { const m = (await status(p)).match(/objem ([\d\s  ,]+) cm³/); return m ? parseFloat(m[1].replace(/[^\d,]/g, '').replace(',', '.')) : NaN; };

const press = (p, loc, o) => (p.kind === 'tel' ? loc.tap(o) : loc.click(o));
const pressAt = async (p, x, y) => { if (p.kind === 'tel') await p.touchscreen.tap(x, y); else { await p.mouse.move(x, y); await p.mouse.click(x, y); } await p.waitForTimeout(180); };

/** telefon: pás se při otevřeném formuláři schová; člověk ho ukáže šipkou na konci řádku karet */
const showBar = async (p) => { const b = p.locator('[data-pas-skryt][aria-expanded="false"]').first(); if (p.kind === 'tel' && (await b.isVisible().catch(() => false))) { await press(p, b); await p.waitForTimeout(250); } };
/** karta pásu podle názvu */
const tab = async (p, name) => { await showBar(p); const b = p.locator('[role="tablist"], header, nav, body').getByRole('button', { name, exact: true }).first(); await b.scrollIntoViewIfNeeded(); await press(p, b); await p.waitForTimeout(300); };
/** příkaz pásu podle id: tlačítko, nebo šipka skupiny a položka v nabídce – jako člověk */
async function ribbon(p, id) {
  await showBar(p);
  const direct = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  if (await direct.count()) { await direct.scrollIntoViewIfNeeded(); await press(p, direct); await p.waitForTimeout(350); return; }
  const key = await p.evaluate((i) => { for (const f of document.querySelectorAll('[data-ribbon] [data-variants]')) if ((f.getAttribute('data-variant-ids') ?? '').split(' ').some((x) => x === i || x.endsWith('/' + i))) return f.getAttribute('data-variants'); return null; }, id);
  if (!key) throw new Error(`příkaz ${id} není v pásu`);
  const arrow = p.locator(`[data-variants-open="${key}"]`).first();
  await arrow.scrollIntoViewIfNeeded();
  await press(p, arrow);
  const item = p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first();
  await item.waitFor();
  await press(p, item);
  await p.waitForTimeout(350);
}
/** položka otevřené nabídky podle textu */
const menuItem = async (p, text) => { const m = p.locator('[data-cad-menu]').getByRole('button', { name: text }).first(); await m.waitFor(); await m.scrollIntoViewIfNeeded(); await press(p, m); await p.waitForTimeout(350); };
const button = async (p, name) => { const b = p.getByRole('button', { name, exact: typeof name === 'string' }).first(); await b.waitFor(); await b.scrollIntoViewIfNeeded(); await press(p, b); await p.waitForTimeout(250); };
/** OP28: operace ze skici čeká na výběr – ťuknout v seznamu ve formuláři na skici podle pořadí polí (jeden profil = poslední skica; profil a dráha; u šablonování všechny) */
const pickSketches = async (p) => {
  await peek(p, false);
  const panel = p.locator('[data-profile-panel]');
  if (!(await panel.isVisible().catch(() => false))) return;
  const roles = await panel.locator('[data-profile-role]').evaluateAll((l) => l.map((x) => x.dataset.profileRole));
  const ids = await panel.locator('[data-profile-item]').evaluateAll((l) => l.map((x) => x.dataset.profileItem));
  for (const id of roles[0] === 'sections' ? ids : roles.length === 1 ? ids.slice(-1) : ids.slice(0, roles.length)) {
    const b = panel.locator(`[data-profile-item="${id}"]`);
    if ((await b.getAttribute('aria-pressed')) === 'true') continue;
    await b.scrollIntoViewIfNeeded(); await press(p, b); await idle(p); await peek(p, false);
  }
};
const okBtn = async (p) => { await peek(p, false); await button(p, 'OK'); await idle(p); };
/** číslo do pole podle názvu */
const field = async (p, label, v) => { const i = p.getByLabel(label, { exact: true }).first(); await i.waitFor(); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await i.press('Enter'); await p.waitForTimeout(250); };

/** skica: měřítko a počátek ze štítků bodů (`[x; y]` v mm) */
async function sketchView(p) {
  const bx = await p.locator('[data-sketch-canvas]').boundingBox();
  const num = (s) => parseFloat(s.replace(',', '.'));
  const pts = (await p.evaluate(() => window.mcad.hints())).map((h) => { const m = /\[(-?[\d,.]+); (-?[\d,.]+)\]$/.exec(h.title); return m ? { mm: [num(m[1]), num(m[2])], px: [bx.x + h.x, bx.y + h.y] } : null; }).filter(Boolean);
  let best = null;
  for (const a of pts) for (const c of pts) { const d = Math.hypot(c.px[0] - a.px[0], c.px[1] - a.px[1]); if (!best || d > best.d) best = { a, c, d }; }
  if (!best || best.d < 20) throw new Error('ve skice nejsou dva body pro určení měřítka');
  const k = best.d / Math.hypot(best.c.mm[0] - best.a.mm[0], best.c.mm[1] - best.a.mm[1]);
  return { k, box: bx, at: ([x, y]) => [best.a.px[0] + (x - best.a.mm[0]) * k, best.a.px[1] - (y - best.a.mm[1]) * k] };
}
/** klik do skici v milimetrech */
const sk = async (p, v, mm) => { const [x, y] = v.at(mm); await pressAt(p, x, y); };

/** telefon: formulář sbalit na proužek (true) / zase otevřít (false), ať jde klepat do modelu */
const peek = async (p, on) => { if (p.kind !== 'tel') return; const b = p.locator('[data-form-peek]').first(); if (!(await b.isVisible().catch(() => false)) || ((await b.getAttribute('aria-pressed')) === 'true') === on) return; await press(p, b); await p.waitForTimeout(400); };
/** klik na plochu / hranu modelu: popisky (Ctrl+Shift+L) ukážou, kde je; klikne se na to místo v okně modelu, které nic nezakrývá */
async function pick(p, kind, test) {
  await peek(p, true);
  await p.evaluate(() => window.mcad.hints(true));
  // popisky se počítají po dávkách mezi snímky, na pomalém stroji i sekundy; poloha je na displeji (hints() ji dává vůči oknu modelu)
  let all = [];
  for (let i = 0; i < 12 && !all.length; i++) {
    await p.waitForTimeout(i ? 500 : 700);
    all = (await p.evaluate(() => { const e = new Map([...document.querySelectorAll('[data-hint]')].map((x) => [x.dataset.hint, x.getBoundingClientRect()])); return window.mcad.hints().filter((h) => e.has(h.id)).map((h) => { const r = e.get(h.id); return { ...h, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); })).filter((x) => x.kind === kind && (typeof test === 'number' ? x.index === test : test.test(x.title)));
  }
  await p.evaluate(() => window.mcad.hints(false));
  await p.waitForTimeout(250);
  let h = null;
  for (const x of all) if (!h && (await p.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName === 'CANVAS', [x.x, x.y]))) h = x;
  if (!h) throw new Error(`${kind} ${test} není ${all.length ? 'volně přístupná (něco ji zakrývá)' : 'vidět'}`);
  await pressAt(p, h.x, h.y);
  await p.waitForTimeout(400);
  return h;
}

/** pohled shora klepnutím na horní stranu kostky */
async function cubeTop(p) {
  const at = await p.evaluate(() => { for (const e of document.querySelectorAll('[data-cube-dir="0,0,1"]')) { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width && document.elementFromPoint(x, y)?.getAttribute('data-cube-dir') === '0,0,1') return [x, y]; } return null; });
  if (!at) throw new Error('horní strana kostky není vidět');
  await pressAt(p, at[0], at[1]); await p.waitForTimeout(900);
}

/** stažení souboru kliknutím `act`; vrátí název a bajty */
async function download(p, act, timeout = 120000) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout }), act()]);
  return { name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) };
}

// ── objem trojúhelníkových formátů (nezávislé čtení souboru, ne zpět přes MCAD) ──
const vol6 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
const meshOf = (pts, tri) => { let v = 0; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const [a, b, c] of tri) { v += vol6(pts[a], pts[b], pts[c]); for (const i of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts[i][k]); hi[k] = Math.max(hi[k], pts[i][k]); } } return { volume: Math.abs(v) / 6, size: hi.map((x, k) => x - lo[k]), triangles: tri.length }; };
const soup = (tris) => meshOf(tris.flat(), tris.map((_, i) => [3 * i, 3 * i + 1, 3 * i + 2]));
function readStl(b) {
  const n = b.length > 84 ? b.readUInt32LE(80) : 0;
  if (b.length === 84 + 50 * n) return soup(Array.from({ length: n }, (_, i) => [0, 1, 2].map((v) => [0, 1, 2].map((k) => b.readFloatLE(84 + 50 * i + 12 + 12 * v + 4 * k)))));
  const pts = [...b.toString('utf8').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1, 4).map(Number));
  return soup(Array.from({ length: pts.length / 3 }, (_, i) => pts.slice(3 * i, 3 * i + 3)));
}
function readObj(b) {
  const pts = []; const tri = [];
  for (const l of b.toString('utf8').split('\n')) {
    const w = l.trim().split(/\s+/);
    if (w[0] === 'v') pts.push(w.slice(1, 4).map(Number));
    if (w[0] === 'f') { const f = w.slice(1).map((x) => { const i = parseInt(x, 10); return i < 0 ? pts.length + i : i - 1; }); for (let i = 1; i + 1 < f.length; i++) tri.push([f[0], f[i], f[i + 1]]); }
  }
  return meshOf(pts, tri);
}
function readGlb(b) {
  if (b.toString('latin1', 0, 4) !== 'glTF') throw new Error('není GLB');
  const jl = b.readUInt32LE(12); const g = JSON.parse(b.toString('utf8', 20, 20 + jl)); const bin = b.subarray(20 + jl + 8);
  const acc = (i) => { const a = g.accessors[i]; const v = g.bufferViews[a.bufferView]; const n = a.type === 'VEC3' ? 3 : 1; const sz = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]; const st = v.byteStride || n * sz; const at = (v.byteOffset || 0) + (a.byteOffset || 0); const rd = { 5121: 'readUInt8', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType]; return Array.from({ length: a.count }, (_, k) => { const r = Array.from({ length: n }, (_, j) => bin[rd](at + k * st + j * sz)); return n === 1 ? r[0] : r; }); };
  const mul = (m, q) => [0, 1, 2].map((r) => m[r] * q[0] + m[4 + r] * q[1] + m[8 + r] * q[2] + m[12 + r]);
  const mm = (a, c) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * c[(i >> 2) * 4 + k], 0));
  const loc = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1]; const s = n.scale || [1, 1, 1]; const t = n.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };
  const pts = []; const tri = [];
  const walk = (i, m) => { const n = g.nodes[i]; const w = mm(m, loc(n)); if (n.mesh !== undefined) for (const pr of g.meshes[n.mesh].primitives) { if ((pr.mode ?? 4) !== 4) continue; const o = pts.length; const ps = acc(pr.attributes.POSITION); for (const q of ps) pts.push(mul(w, q)); const ix = pr.indices === undefined ? ps.map((_, k) => k) : acc(pr.indices); for (let k = 0; k < ix.length; k += 3) tri.push([o + ix[k], o + ix[k + 1], o + ix[k + 2]]); } for (const c of n.children || []) walk(c, w); };
  for (const i of g.scenes[g.scene || 0].nodes) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return meshOf(pts, tri);
}
function readWrl(b) {
  const s = b.toString('utf8'); if (!/^#VRML/.test(s)) throw new Error('není VRML');
  const pts = []; const tri = []; const re = /point\s*\[([^\]]*)\][\s\S]*?coordIndex\s*\[([^\]]*)\]/g; let m;
  while ((m = re.exec(s))) { const o = pts.length; const n = m[1].match(/-?[\d.]+(?:[eE][-+]?\d+)?/g).map(Number); for (let i = 0; i < n.length; i += 3) pts.push(n.slice(i, i + 3)); let f = []; for (const x of m[2].match(/-?\d+/g).map(Number)) if (x < 0) { for (let i = 1; i + 1 < f.length; i++) tri.push([f[0], f[i], f[i + 1]].map((q) => q + o)); f = []; } else f.push(x); }
  return meshOf(pts, tri);
}
/** soubory zipu (3MF); jen metody 0 a 8 */
function unzip(b) {
  const zlib = require('zlib'); const out = {}; let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  let at = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) { const n = b.readUInt16LE(at + 28); const name = b.toString('utf8', at + 46, at + 46 + n); const cs = b.readUInt32LE(at + 20); const lo = b.readUInt32LE(at + 42); const d = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28); const raw = b.subarray(d, d + cs); out[name] = b.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(raw) : raw; at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32); }
  return out;
}
function read3mf(b) {
  const f = unzip(b); const s = f[Object.keys(f).find((n) => /\.model$/.test(n))].toString('utf8');
  if (!/unit="millimeter"/.test(s)) throw new Error('3MF bez jednotek mm');
  const pts = []; const tri = []; const at = (x, k) => Number(new RegExp(`\\b${k}="([^"]+)"`).exec(x)[1]);
  for (const o of s.split(/<mesh>/).slice(1)) { const b0 = pts.length; for (const v of o.match(/<vertex\b[^>]*>/g)) pts.push(['x', 'y', 'z'].map((k) => at(v, k))); for (const t of o.match(/<triangle\b[^>]*>/g)) tri.push(['v1', 'v2', 'v3'].map((k) => b0 + at(t, k))); }
  return meshOf(pts, tri);
}

module.exports = { cubeTop, chromium, GL, DEVICES, BASE, suite, showBar, openCad, idle, run, doc, feats, last, status, noErrors, volume, press, pressAt, tab, ribbon, menuItem, button, okBtn, pickSketches, field, sketchView, sk, peek, pick, download, escAll, readStl, readObj, readGlb, readWrl, read3mf };
