// Vlna 28 – provázání modelu, výkresu a souborů klikáním (PC 1500×950 i telefon 390×844), smyšlený přípravek.
//  01 po změně modelu: pruh ukazuje „neaktuální“, nic se samo nepřepsalo; okno ukáže starou → novou hodnotu; provede jen zaškrtnuté
//  02 zbytek jedním klepnutím: výkres, PDF, STEP i DXF skici znovu; pruh zelený
//  03 tolerance změněná na výkresu: pruh nad listem ji nabídne do modelu, po potvrzení ji model převezme
//  04 rozpor: obě hodnoty, bez volby se nic neprovede, rozhodne člověk
//  05 sdílení upozorní na neaktuální výkres a otevře totéž okno
//  06 vydaný výkres: řádek není předem zaškrtnutý, po zaškrtnutí vznikne revize B a vydaný soubor zůstane
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w28-provazani.e2e.cjs <složka> [pc|telefon]
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-provazani').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok: ' : 'FAIL: ') + m + (c || x === undefined ? '' : ` – ${JSON.stringify(x)}`)); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const PART = ['nový díl "Přípravek"', 'skica XY', 'obdélník 30 20 roh 0 0', 'kvádr 80 50 20', 'díra 10 skrz v 15 15 20', 'díra 12 skrz v 65 35 20', 'tolerance plocha "Díra 1" H7', 'tolerance plocha "Díra 2" H7 Ra 0,8', 'výkres auto', 'výkres tolerance a1 ±0,1', 'výkres tolerance a2 ±0,1', 'výkres tolerance 35 ±0,1', 'výkres tolerance 65 ±0,1'].join('\n');

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.errs = [];
  p.files = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  p.on('download', (d) => p.files.push(d.suggestedFilename()));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = async (p) => { await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(900); };
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await idle(p); return l; };
const members = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-member]')].map((e) => [e.dataset.member, e.dataset.state])));
const until = (p, fn, arg, ms = 60000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const isState = (p, id, st) => until(p, ([i, s]) => document.querySelector(`[data-member="${i}"]`)?.dataset.state === s, [id, st]);
const tols = (p) => p.evaluate(() => { const d = window.mcad.getDocument(); return { model: d.functional.filter((m) => m.kind === 'functional').map((m) => m.tol), sheet: JSON.stringify(d.drawings[0].annotations).match(/H\d+/g) ?? [], issued: d.drawings[0].issued?.rev ?? null }; });
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('[data-link-row]')].map((e) => ({ key: e.dataset.linkRow, act: e.dataset.linkAct, on: e.querySelector('input')?.checked ?? null, text: e.innerText.replace(/\s+/g, ' ') })));

async function suite(b, name, opts) {
  const tap = !!opts.hasTouch;
  const p = await openCad(b, opts);
  const N = (m) => `${name} ${m}`;
  const hit = async (sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); await p.waitForTimeout(300); };
  const ready = () => p.waitForSelector('[data-link-dialog="ready"]', { timeout: 90000 });
  const dialog = async () => { await hit('[data-family-update]'); await ready(); return rows(p); };
  const fits = async (m) => {
    const r = await p.evaluate(() => { const d = document.querySelector('[data-link-dialog]').closest('[role=dialog]').getBoundingClientRect(); return { l: d.left, r: d.right, b: d.bottom, w: innerWidth, h: innerHeight, page: document.documentElement.scrollWidth, small: [...document.querySelectorAll('[data-link-dialog] label, [data-link-dialog] button, button:has([data-link-apply])')].filter((e) => e.getBoundingClientRect().height < 40).map((e) => e.innerText) }; });
    ok(r.l >= -1 && r.r <= r.w + 1 && r.b <= r.h + 1 && r.page <= r.w + 1 && (!tap || !r.small.length), N(m), r);
  };
  const apply = async () => { await hit('button:has([data-link-apply])'); await p.waitForSelector('[data-link-done]', { timeout: 90000 }); await ready(); };
  const close = async () => { await p.keyboard.press('Escape'); await p.waitForSelector('[data-link-dialog]', { state: 'detached' }); await idle(p); };

  const log = await run(p, PART);
  await run(p, 'výkres export pdf\nexport step\nskica export dxf');
  ok(!/^✗/m.test(log), N('00 díl s výkresem postaven'), log.match(/^✗.*/m)?.[0]);
  let m = await members(p);
  ok(m.drawing === 'current' && m.pdf === 'current' && m.step === 'current', N('00 výkres, PDF a STEP odpovídají modelu'), [m, p.files]);

  // 01
  const n0 = p.files.length;
  const t = await run(p, 'upravit "Díra 2" diameter=14');
  ok(/ℹ.*výkres List 1 je starší než model.*aktualizovat výstupy/.test(t), N('01 běh vypsal, co je starší než model'), t.slice(0, 400));
  m = await members(p);
  ok(m.drawing === 'stale' && m.pdf === 'stale' && m.step === 'stale', N('01 výkres, PDF a STEP svítí jako neaktuální'), m);
  await p.waitForTimeout(9000);
  ok(p.files.length === n0 && (await members(p)).pdf === 'stale', N('01 nic se samo nepřepsalo'), p.files);
  if (!tap) ok(/neaktuální/.test(await p.locator('[data-member="drawing"]').innerText()), N('01 stav je napsaný slovem'));
  let r = await dialog();
  ok(/Ø12H7 skrz → Ø14H7 skrz/.test(r.find((x) => x.key.startsWith('sheet:'))?.text ?? '') && r.filter((x) => x.key.startsWith('file:')).length >= 2 && r.every((x) => x.on), N('01 okno ukazuje starou → novou hodnotu a soubory, vše zaškrtnuté'), r);
  await fits('01 okno se vejde a cíle jsou na prst');
  await p.screenshot({ path: `${S}${name}-01-okno.png` });
  for (const x of r) if (!x.key.startsWith('sheet:')) await hit(`[data-link-row="${x.key}"] label`);
  await apply();
  r = await rows(p);
  ok(!r.some((x) => x.key.startsWith('sheet:')) && r.some((x) => x.key.startsWith('file:')) && p.files.length === n0, N('01 provedl se jen vybraný řádek, soubory zůstaly k aktualizaci'), [r, p.files]);
  await p.screenshot({ path: `${S}${name}-01-hotovo.png` });

  // 02
  await apply();
  await close();
  ok((await isState(p, 'pdf', 'current')) && (await isState(p, 'step', 'current')) && (await isState(p, 'drawing', 'current')), N('02 po „Aktualizovat vybrané“ vše odpovídá modelu'), await members(p));
  await until(p, () => !document.querySelector('[data-family-busy]'));
  await p.waitForTimeout(1500);
  const again = p.files.slice(n0);
  ok(['pdf', 'step'].every((e) => again.some((f) => f.endsWith(`.${e}`))) && !(await p.locator('[data-family-update]').count()), N('02 soubory vznikly znovu a nabídka zmizela'), again);

  // 03
  const id = (await run(p, 'výkres tolerance neznámá H8')).match(/(a\d+) Ø10H7/)?.[1]; // výpis kót v odmítnutí
  const w = await run(p, `výkres tolerance ${id} H8`);
  ok(/ℹ.*výkres List 1 má H8, model H7/.test(w), N('03 běh vypsal rozdíl výkresu a modelu'), [id, w.slice(0, 300)]);
  if (!(await p.locator('[data-drawing-workspace]').count())) await hit('[data-member="drawing"]');
  await p.waitForSelector('[data-tol-strip="sheet"]', { timeout: 90000 });
  ok(/H8.*H7/.test(await p.locator('[data-tol-strip]').innerText()), N('03 pruh nad listem ukazuje hodnotu výkresu i modelu'));
  await p.screenshot({ path: `${S}${name}-03-pruh.png` });
  await hit('[data-tol-strip-update]');
  await ready();
  r = await rows(p);
  const into = r.find((x) => x.key.startsWith('tol:'));
  ok(into?.on && /H7 → H8/.test(into.text), N('03 okno nabízí převzít H8 k ploše v modelu'), r);
  await p.screenshot({ path: `${S}${name}-03-do-modelu.png` });
  await apply();
  await close();
  let v = await tols(p);
  ok(v.model.includes('H8') && v.model.includes('H7') && v.sheet.includes('H8'), N('03 model hodnotu převzal, druhá díra zůstala'), v);
  ok((await p.locator('[data-drawing-workspace]').count()) === 1 && !(await p.locator('[data-tol-strip]').count()), N('03 Esc zavřel jen okno, výkres zůstal otevřený a pruh zmizel'));

  // 04
  const hole = await p.evaluate(() => { const d = window.mcad.getDocument(); return d.features.find((f) => f.id === d.functional.find((x) => x.tol === 'H8').feature).name; });
  await run(p, `výkres tolerance ${id} H9`);
  await run(p, `tolerance plocha "${hole}" H11`);
  await p.waitForSelector('[data-family-update]');
  r = await dialog();
  const ask = r.find((x) => x.act === 'ask');
  ok(ask && /H11/.test(ask.text) && /H9/.test(ask.text), N('04 rozpor ukazuje obě hodnoty'), r);
  ok((await p.locator(`[data-link-row="${ask?.key}"] [aria-checked="true"]`).getAttribute('data-link-side')) === 'off', N('04 rozpor nemá předvolbu'));
  await fits('04 okno s rozporem se vejde');
  await p.locator(`[data-link-row="${ask.key}"]`).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-04-rozpor.png` });
  await hit(`[data-link-row="${ask.key}"] [data-link-side="sheet"]`);
  await apply();
  await close();
  v = await tols(p);
  ok(v.model.includes('H9') && !v.model.includes('H11') && v.sheet.includes('H9'), N('04 platí zvolená hodnota z výkresu'), v);

  // 05
  await run(p, 'upravit "Díra 1" diameter=9');
  await p.evaluate(() => window.mcad.run('výkres zavřít')).catch(() => {});
  if (await p.locator('[data-open-share], [data-tip-id="share"] button').count()) await hit('[data-open-share], [data-tip-id="share"] button');
  else await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /^Sdílet/.test(x.innerText.trim()) || /^Sdílet/.test(x.getAttribute('aria-label') || ''))?.click(); });
  await p.waitForSelector('[data-share-outdated]', { timeout: 30000 });
  ok(/List 1.*starší než model/.test(await p.locator('[data-share-outdated]').innerText()), N('05 sdílení upozorní na starší výkres'));
  await p.screenshot({ path: `${S}${name}-05-sdileni.png` });
  await hit('[data-share-outdated] button');
  await ready();
  ok(!(await p.locator('[data-share-outdated]').count()) && (await rows(p)).length > 0, N('05 tlačítko otevřelo nabídku aktualizace'));
  await apply();
  await close();

  // 06
  const is = await run(p, 'výkres vydat A');
  await run(p, 'výkres export pdf');
  await p.waitForTimeout(1500);
  ok((await tols(p)).issued === 'A', N('06 výkres vydaný jako rev. A'), is.slice(0, 500));
  await run(p, 'upravit "Díra 1" diameter=10');
  r = await dialog();
  const rev = r.filter((x) => x.act === 'revision');
  ok(rev.length >= 2 && rev.every((x) => x.on === false && /revize B/.test(x.text)), N('06 vydaný výkres a jeho PDF nejsou předem zaškrtnuté a píší novou revizi B'), r);
  await fits('06 okno s vydaným výkresem se vejde');
  await p.screenshot({ path: `${S}${name}-06-vydany.png` });
  for (const x of rev) await hit(`[data-link-row="${x.key}"] label`);
  const n6 = p.files.length;
  await apply();
  await close();
  // jméno souboru nové revize potvrzuje člověk
  const save = p.locator('[data-ask-ok], [data-ask-file-ok]').first();
  if (await save.waitFor({ timeout: 15000 }).then(() => true, () => false)) { if (tap) await save.tap(); else await save.click(); }
  await until(p, () => !document.querySelector('[data-family-busy]'));
  await p.waitForTimeout(3000);
  ok((await tols(p)).issued === 'B' && p.files.slice(n6).some((f) => /_revB\.pdf$/.test(f)), N('06 vznikla revize B a soubor vedle vydaného'), [await tols(p), p.files.slice(n6)]);
  await p.screenshot({ path: `${S}${name}-06-revize-b.png` });
  ok(!p.errs.length, N('stránka bez chyb'), p.errs);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [name, opts] of [['pc', {}], ['telefon', PHONE]]) {
    if (process.argv[3] && process.argv[3] !== name) continue;
    try {
      await suite(b, name, opts);
    } catch (e) {
      ok(false, `${name}: ${String(e).slice(0, 700)}`);
      for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: `${S}${name}-chyba.png` }).catch(() => {});
      for (const c of b.contexts()) await c.close().catch(() => {});
    }
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE V POŘÁDKU');
})();
