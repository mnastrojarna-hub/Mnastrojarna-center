// Vlna 28 (SI28-04, 13) – okno Aerodynamický tunel klikáním na PC i mobilu: výpočet, zrušení, tlaková mapa, proudnice v pohybu, řez, odmítnutí nad Mach 0,3, sestava.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-tunel.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-tunel').replace(/\/?$/, '/');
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
/** barvy krajních stupňů mapy ve 3D okně (mimo pás ikon a okno Tunel) */
const redPixels = (p, png) => p.evaluate(async (b64) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const k = im.width / innerWidth; const free = (X, Y) => document.elementFromPoint(X, Y)?.tagName === 'CANVAS'; // bod 3D okna, který nic nezakrývá
  const v = [...document.querySelectorAll('canvas')].map((q) => q.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const d = x.getImageData(0, 0, im.width, im.height).data; let red = 0, blue = 0;
  for (let j = Math.ceil(v.top * k); j < v.bottom * k && j < im.height; j++) for (let i = Math.ceil(v.left * k); i < v.right * k && i < im.width; i++) {
    const o = 4 * (j * im.width + i); const [r, g, b] = [d[o], d[o + 1], d[o + 2]];
    const R = r > 130 && g < 190 && b < 130 && r > g + 30, B = b > 110 && r < 70 && g < 130;
    if ((R || B) && free(i / k, j / k)) R ? red++ : blue++;
  }
  return { red, blue };
}, png.toString('base64'));


const P = '[data-tunnel-panel]';
const state = (p, s) => p.waitForSelector(`${P}[data-tunnel-state="${s}"]`, { timeout: 300000 });
/** hodnota mapy v bodě 3D okna: myší najetí, na mobilu klepnutí; hledá se místo, kde díl opravdu je */
async function probe(p, tap) {
  const pts = await p.evaluate(() => {
    const v = [...document.querySelectorAll('canvas')].map((q) => q.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const out = [];
    for (let j = 1; j < 16; j++) for (let i = 1; i < 16; i++) { const [x, y] = [v.left + (v.width * i) / 16, v.top + (v.height * j) / 16]; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') out.push([x, y]); }
    return out.sort((a, b) => Math.hypot(a[0] - v.left - v.width / 2, a[1] - v.top - v.height / 2) - Math.hypot(b[0] - v.left - v.width / 2, b[1] - v.top - v.height / 2));
  });
  for (const [x, y] of pts.slice(0, 80)) {
    if (tap) await p.touchscreen.tap(x, y); else await p.mouse.move(x, y);
    await p.waitForTimeout(tap ? 250 : 60);
    const t = await p.evaluate(() => { const e = document.querySelector('[data-map-probe]'); return e && !e.hidden ? e.textContent : ''; });
    if (t) return t;
  }
  return '';
}

/** rozdíl dvou snímků 3D okna: hýbe se něco? */
const canvasShot = async (p) => (await p.screenshot()).toString('base64');
const differ = (p, a, b) => p.evaluate(async ([x, y]) => {
  const px = async (s) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
  const [u, v] = [await px(x), await px(y)];
  let n = 0;
  for (let i = 0; i < u.length; i += 4) if (Math.abs(u[i] - v[i]) + Math.abs(u[i + 1] - v[i + 1]) + Math.abs(u[i + 2] - v[i + 2]) > 90) n++;
  return n;
}, [a, b]);

async function flow(b, name, opts, tap) {
  const p = await openCad(b, opts);
  const t = await run(p, ['nový díl "Kryt"', 'kvádr 40 30 20', 'díra 10 skrz v 10 0'].join('\n'));
  ok(!/^✗/m.test(t), `${name}: díl postaven`);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'tunnel', tap);
  await state(p, 'empty');
  await setNum(p, P, 'Rychlost proudu', 130);
  await hit(p, `${P} button:has-text("Spustit tunel")`, tap);
  await state(p, 'error');
  ok(/0,38 rychlosti zvuku/.test(await p.locator(`${P} [role=alert]`).innerText()), `${name}: nad 0,3 rychlosti zvuku odmítne a řekne proč`);
  await setNum(p, P, 'Rychlost proudu', 20);
  await setNum(p, P, 'Dovolený odpor', 5);
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  // zrušení: okno zůstane živé, výsledek není
  await hit(p, `${P} button:has-text("Spustit tunel")`, tap);
  await p.waitForFunction((s) => Number(document.querySelector(s)?.getAttribute('data-tunnel-progress')) > 0.02, '[data-tunnel-progress]', { timeout: 120000 });
  const lag = await p.evaluate(() => new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; if (++n < 40) setTimeout(f, 25); else r(Math.round(worst)); }; f(); }));
  ok(lag < 700, `${name}: při výpočtu stránka reaguje (nejdelší prodleva ${lag} ms)`);
  await p.screenshot({ path: `${S}${name}-vypocet.png` });
  await hit(p, `${P} button:has-text("Zrušit výpočet")`, tap);
  await state(p, 'empty');
  ok(!(await p.locator('[data-tunnel-result]').count()), `${name}: výpočet jde zrušit`);
  await hit(p, `${P} button:text-is("Rychlý")`, tap);
  await hit(p, `${P} button:has-text("Spustit tunel")`, tap);
  await state(p, 'done');
  const [cd, re, ms, bytes] = await Promise.all(['cd', 're', 'ms', 'bytes'].map(async (k) => Number(await attr(p, P, `data-tunnel-${k}`))));
  console.log(`   ${name}: Cd ${cd.toFixed(3)}, Re ${re.toFixed(0)}, ${(ms / 1000).toFixed(1)} s, ${(bytes / 1e6).toFixed(0)} MB`);
  ok(cd > 0.7 && cd < 1.6, `${name}: odpor hranatého dílu je v rozumných mezích (${cd.toFixed(2)})`);
  const text = await p.locator('[data-tunnel-result]').innerText();
  ok(/VYHOVUJE S VÝHRADOU|POZOR/.test(text) && /orientační/.test(text) && /nad mezí této sítě/.test(text), `${name}: nad mezí sítě je odpor jen orientační`);
  ok(/Vztažná plocha/.test(text) && /6 cm²/.test(text) && /Meze výpočtu/.test(text), `${name}: vztažná plocha a meze jsou vidět`);
  await p.waitForTimeout(2500);
  const shot = await p.screenshot({ path: `${S}${name}-tlak.png` });
  const px = await redPixels(p, shot);
  ok(px.red + px.blue > 300, `${name}: tlak a proudnice jsou v obraze (${px.red}, ${px.blue} bodů)`);
  const at = await probe(p, tap);
  ok(/(Pa|kPa)$/.test(at), `${name}: tlak v místě ${tap ? 'po klepnutí' : 'pod kurzorem'} (${at})`);
  if (await attr(p, P, 'data-tunnel-moving')) {
    const a = await canvasShot(p);
    await p.waitForTimeout(700);
    ok((await differ(p, a, await canvasShot(p))) > 40, `${name}: částice po proudnicích plynou`);
    await hit(p, `${P} label:has-text("Pohyb po proudnicích")`, tap);
  } else ok(/zařízení ho nestíhá/.test(await p.locator(P).innerText()), `${name}: pohyb se na pomalém kreslení zastavil a okno to říká`);
  await hit(p, `${P} button:text-is("Svislý")`, tap);
  await hit(p, `${P} label:has-text("Tlak na povrchu")`, tap);
  await p.waitForTimeout(1500);
  const v = await probe(p, tap);
  ok(/m\/s$/.test(v), `${name}: na řezu je rychlost (${v})`);
  await p.screenshot({ path: `${S}${name}-rez.png` });
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  await p.locator(`${P} ul`).last().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-poznamky.png` });
  await run(p, 'kvádr 10 10 10 v 0 0 20');
  await state(p, 'stale');
  ok(!(await p.locator('[data-map-probe]').count()), `${name}: po změně dílu mapa i proudnice zmizí`);
  if (!tap) {
    // sestava: obtéká se celek; okno se zavřením uklidí
    await run(p, ['nová sestava "Dvojice"', 'vložit "Kryt"', 'vložit "Kryt" na 0 60 0'].join('\n'));
    await p.waitForTimeout(1000);
    if (!(await p.locator(P).count())) { await tab(p, 'Nástroje').catch(() => {}); await ribbon(p, 'tunnel', tap); }
    await hit(p, `${P} button:has-text("Voda")`, tap);
    await setNum(p, P, 'Rychlost proudu', 1);
    await hit(p, `${P} button:text-is("Rychlý")`, tap);
    await hit(p, `${P} button:has-text("Spustit tunel")`, tap);
    await state(p, 'done');
    ok(/největší tlak: Kryt/.test(await p.locator('[data-tunnel-result]').innerText()), `${name}: v sestavě má místo tlaku jméno dílu`);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${S}${name}-sestava.png` });
    await hit(p, '.cad-okno-btn[aria-label="Zavřít"]', tap);
    await p.waitForTimeout(800);
    ok(!(await p.locator('[data-map-probe]').count()) && !(await p.locator(P).count()), `${name}: zavřené okno po sobě uklidí`);
    await p.screenshot({ path: `${S}${name}-zavreno.png` });
  }
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
/** omezené animace v systému: proudnice stojí a okno řekne proč */
async function calm(b) {
  const p = await openCad(b, { reducedMotion: 'reduce' });
  await run(p, ['nový díl "K"', 'kvádr 20 20 20'].join('\n'));
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'tunnel', false);
  await state(p, 'empty');
  await hit(p, `${P} button:text-is("Rychlý")`, false);
  await hit(p, `${P} button:has-text("Spustit tunel")`, false);
  await state(p, 'done');
  await p.waitForTimeout(1500);
  ok(!(await attr(p, P, 'data-tunnel-moving')) && /omezené animace/.test(await p.locator(P).innerText()), 'omezené animace: proudnice stojí a okno řekne proč');
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    await flow(b, 'pc', {}, false);
    await flow(b, 'mobil', PHONE, true);
    await calm(b);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
