// Vlna 28 (LT28-08) – okno Součinitele letounu klikáním na PC i mobilu: bez draku ukázka, nad postaveným drakem rozložení tlaku ve 3D, klapka, orientační stav.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-soucinitele.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-soucinitele').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1200); return l; };
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
/** číselné pole panelu podle popisku */
async function setNum(p, root, label, v, nth = 0) {
  const f = p.locator(`${root} label:has-text("${label}") input`).nth(nth);
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(v));
  await f.press('Enter');
  await p.waitForTimeout(250);
}
const attr = (p, sel, a) => p.getAttribute(sel, a);
/** nic v okně nepřetéká do stran */
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);

const P = '[data-aero-panel]';
const attr2 = (p, a) => attr(p, P, a);
async function calc(p, tap) {
  await hit(p, `${P} button:has-text("Spočítat součinitele")`, tap);
  await p.waitForFunction((s) => !['busy', 'old', 'ready'].includes(document.querySelector(s)?.getAttribute('data-aero-state')), P, { timeout: 180000 });
  await p.waitForTimeout(1500);
}
/** podíl sytě barevných bodů 3D okna (mapa tlaku) */
const vivid = async (p) => {
  const sharp = await p.locator('canvas').first().screenshot();
  return p.evaluate(async (b64) => {
    const im = new Image();
    im.src = 'data:image/png;base64,' + b64;
    await im.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [im.width, im.height];
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 110) n++;
    return n / (d.length / 4);
  }, sharp.toString('base64'));
};

const PLANE = 'drak "Malý letoun"; trup délka 7 m průměr 1,1 m stěna 2; křídlo v 2,2 m 0,35 m -0,3 m hloubka 1,4 m profil 2412 nastavení 2 stěna 1,5; úsek 4,6 m hloubka 0,8 m šíp 4 vzepětí 4; vop v 5,9 m 0,1 m 0,2 m hloubka 0,8 m profil 0010 stěna 1; úsek 1,5 m hloubka 0,5 m šíp 8; sop v 5,7 m 0 0,3 m hloubka 1 m profil 0010 stěna 1; úsek 1,2 m hloubka 0,5 m šíp 25; klapka "Klapka" od 15 do 55; křidélko "Křidélko" od 62 do 94; výškovka "Výškovka" od 25 do 92; hmota "Posádka a motor" 400 kg v 2 m 0 0; bez kolizí';

async function aero(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'aero', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(500);
  ok(/není drak/.test(await p.locator(P).innerText()) && (await fits(p, P)), `${name}: bez draku okno řekne, že spočítá ukázku, a vejde se na šířku`);
  await calc(p, tap);
  ok((await attr2(p, 'data-aero-state')) === 'ok' && (await p.locator('[data-aero-table] tbody tr').count()) === 9, `${name}: ukázkový letoun (${(await p.locator('[data-aero-verdict]').innerText()).replace(/\n/g, ' ').slice(0, 150)})`);
  ok((await p.locator('[data-aero-picture] svg path').count()) > 400 && (await fits(p, P)), `${name}: obrázek rozložení v okně`);
  await p.locator('[data-aero-picture]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-ukazka.png` });
  await p.locator('[data-aero-deriv]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-derivace.png` });
  // postavený malý letoun: momenty k jeho těžišti, tlak ve 3D
  const t = await run(p, PLANE);
  ok(/platných a změřených dílů 13 z 13/.test(t), `${name}: malý letoun postavený`);
  await p.waitForTimeout(1500);
  if (!(await p.locator(P).count())) { await tab(p, 'Nástroje').catch(() => {}); await ribbon(p, 'aero', tap); await p.waitForSelector(P); }
  await setNum(p, P, 'Rychlost letu', 60);
  await setNum(p, P, 'Výška letu', 1000);
  const before = await vivid(p);
  await calc(p, tap);
  await p.waitForTimeout(1500);
  const after = await vivid(p);
  const cl = Number(await attr2(p, 'data-aero-cl'));
  ok(/těžiště změřeného modelu/.test(await p.locator('[data-aero-result]').innerText()), `${name}: momenty k těžišti změřeného modelu, zásoba ${Number(await attr2(p, 'data-aero-margin')).toFixed(1)} %`);
  ok(after > before + 0.01, `${name}: tlak je vidět na letounu ve 3D (${(before * 100).toFixed(1)} → ${(after * 100).toFixed(1)} % barevných bodů)`);
  await p.screenshot({ path: `${S}${name}-tlak.png` });
  await hit(p, `${P} label:has-text("Rozložení tlaku na plochách")`, tap);
  await p.waitForTimeout(800);
  ok((await vivid(p)) < after, `${name}: vypnutí mapy tlak schová`);
  await hit(p, `${P} label:has-text("Rozložení tlaku na plochách")`, tap);
  await setNum(p, P, 'Klapka', 12);
  ok((await attr2(p, 'data-aero-state')) === 'old', `${name}: změna zadání označí výsledek za starý`);
  await calc(p, tap);
  ok(Number(await attr2(p, 'data-aero-cl')) > cl + 0.1, `${name}: klapka 12° přidá vztlak (${cl.toFixed(3)} → ${Number(await attr2(p, 'data-aero-cl')).toFixed(3)})`);
  await setNum(p, P, 'Náběh', 14);
  await calc(p, tap);
  const v = await p.locator('[data-aero-verdict]').innerText();
  ok((await attr2(p, 'data-aero-state')) === 'warn' && /ORIENTAČNĚ/.test(v), `${name}: velký náběh je jen orientační (${v.replace(/\n/g, ' ').slice(0, 200)})`);
  await p.locator('[data-aero-verdict]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-orientacne.png` });
  await setNum(p, P, 'Klapka', 40);
  await hit(p, `${P} button:has-text("Spočítat součinitele")`, tap);
  await p.waitForSelector(`${P} [role="alert"]`, { timeout: 60000 });
  ok(/mimo meze/.test(await p.locator(`${P} [role="alert"]`).innerText()), `${name}: výchylka za mezí se odmítne srozumitelně`);
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'pc') await aero(b, 'pc', {}, false);
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'mobil') await aero(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
