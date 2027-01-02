// Vlna 24, kolo 5 (K13) – živý sdílený odkaz přes SKUTEČNÝ Supabase Realtime, tři prohlížeče:
//   A  zakladatel (počítač): Sdílet → „Živě“ → dvě pozvánky (k úpravám / jen k nahlížení), každá s vlastním QR kódem
//      (plátno = přesně kód sdíleného kodéru src/cad/qr.ts pro adresu pozvánky, porovnáno modul po modulu).
//   B  telefon (nahlíží): otevře /l#KÓD (přesměrování → /cad?zive=1, kód z části za #), zadá jméno, uvidí model;
//      změna u A je u B (měřené zpoždění), B sám nic nezapíše, panel je spodní lišta.
//   C  počítač (upravuje): změna u C je u A i B.
//   Přítomnost se jmény a barvami, panel (4 tlačítka, sbalení šipkou, tažení), zneplatnění pozvánky k nahlížení (B odpojen,
//   ostatní pokračují s novými klíči), ukončení relace (C dostane místní kopii).
// Spuštění: E2E_BASE=http://localhost:3791 node e2e/cad-w24r5-live.e2e.cjs <složka>
//   (server next dev / next start – kvůli přesměrování /l → /cad?zive=1; živé sdílení obstará e2e/lib/mistni-sit.cjs, na internet se nic nepřipojí)
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3791').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : NaN; };

const docOf = (size) => ({ app: 'mnastrojarna-cad', version: 2, name: 'Živý díl', material: 'ocel', features: [{ id: 'b1', name: 'Kvádr 1', type: 'box', size, position: [0, 0, 0], centered: false, mode: 'new' }] });

/** moduly QR kódu adresy ze sdíleného kodéru aplikace (TypeScript přímo v Node) */
const qrModules = (url) => {
  const qr = path.join(__dirname, '..', 'src', 'cad', 'qr.ts');
  const js = `import(${JSON.stringify(qr)}).then((m) => { const c = m.encodeQr(process.argv[1], 'M'); process.stdout.write(JSON.stringify({ v: c.version, m: c.modules.map((r) => r.map((x) => (x ? 1 : 0)).join('')) })); })`;
  return JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', js, url], { encoding: 'utf8' }));
};

async function openCad(ctx, url) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
  return { p, errs };
}
const sizeIn = (p) => p.evaluate(() => { try { return window.mcad.getDocument().features.find((f) => f.id === 'b1')?.size ?? null; } catch { return null; } });

(async () => {
  const b = mistniSit(await chromium.launch({ args: GL }));
  // ── A: zakladatel ──
  const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const { p: A, errs: errA } = await openCad(ctxA, BASE + '/cad');
  await A.evaluate(() => localStorage.setItem('mn-cad-live-name', 'Jana'));
  await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), docOf([40, 20, 10]));
  await A.waitForFunction(() => window.mcad.getDocument().features.length === 1, null, { timeout: 60000 });
  await A.waitForTimeout(800);
  await A.locator('[data-share-cta]').first().click();
  await A.locator('[data-share-live]').waitFor({ timeout: 30000 });
  ok(await A.locator('[data-share-kind]').isVisible(), 'Sdílet: přepínač „Odkaz (snímek)“ / „Živě“');
  await A.screenshot({ path: S + 'a-share.png' });
  const t0 = Date.now();
  await A.locator('[data-share-live]').click();
  await A.locator('[data-live-invite="view"] [data-live-url]').waitFor({ timeout: 30000 });
  const tStart = Date.now() - t0;
  ok(await A.evaluate(() => window.mcadLive.status() === 'live' && window.mcadLive.role() === 'owner'), `A: živá relace založena, A je zakladatel (${tStart} ms vč. dvou pozvánek)`);
  const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
  const viewUrl = await A.locator('[data-live-invite="view"] [data-live-url]').inputValue();
  const reL = new RegExp('^' + BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/l#[1-9A-HJ-NP-Za-km-z]{10}$');
  ok(reL.test(editUrl) && reL.test(viewUrl) && editUrl !== viewUrl, `pozvánky: krátké odkazy /l#KÓD, každá jiná (${editUrl} · ${viewUrl})`);
  // QR obou pozvánek – plátno = kód sdíleného kodéru pro přesně tu adresu
  for (const role of ['edit', 'view']) {
    const url = role === 'edit' ? editUrl : viewUrl;
    const box = A.locator(`[data-live-invite="${role}"] [data-share-qr]`);
    await box.waitFor({ timeout: 10000 });
    const canvasText = await A.locator(`[data-live-invite="${role}"] [data-share-qr] canvas`).getAttribute('data-qr-text');
    const want = qrModules(url);
    const got = await A.locator(`[data-live-invite="${role}"] [data-share-qr] canvas`).evaluate((c, n) => {
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const sc = c.width / (n + 8);
      const rows = [];
      for (let y = 0; y < n; y++) {
        let r = '';
        for (let x = 0; x < n; x++) {
          const px = Math.floor((x + 4) * sc + sc / 2);
          const py = Math.floor((y + 4) * sc + sc / 2);
          r += d[(py * c.width + px) * 4] < 128 ? '1' : '0';
        }
        rows.push(r);
      }
      return rows;
    }, want.m.length);
    const same = got.length === want.m.length && got.every((r, i) => r === want.m[i]);
    ok(canvasText === url && same && String(want.v) === (await box.getAttribute('data-share-qr')), `QR ${role === 'edit' ? 'k úpravám' : 'k nahlížení'}: plátno = sdílený kodér pro adresu pozvánky (verze ${want.v}, ${want.m.length}×${want.m.length} modulů)`);
  }
  await A.screenshot({ path: S + 'a-invites-qr.png' });
  ok(await A.locator('[data-live-panel="desktop"] [data-live-btn]').count() === 4, 'panel: 4 tlačítka (účastníci, řízení pohledu, pozvat, ukončit)');

  // ── B: telefon, nahlíží ──
  const ctxB = await b.newContext({ ...devices['Pixel 7'] });
  const B = await ctxB.newPage();
  B.setDefaultTimeout(15000);
  const errB = [];
  B.on('pageerror', (e) => errB.push(e.message));
  await B.goto(viewUrl, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await B.locator('[data-live-join]').waitFor({ timeout: 300000 });
  ok(/\/cad\/?$/.test(new URL(B.url()).pathname) && !B.url().includes('#') && !/zive=1/.test(B.url()), `B: /l#KÓD → /cad, kód z adresy zmizel (${B.url()})`);
  await B.locator('[data-live-join] input').first().fill('Petr');
  await B.screenshot({ path: S + 'b-join.png' });
  const tj = Date.now();
  await B.locator('[data-live-join] input').first().press('Enter');
  await B.waitForFunction(() => window.mcadLive?.status() === 'live', null, { timeout: 60000 });
  await B.waitForFunction(() => { try { return window.mcad.getDocument().features[0]?.size?.[0] === 40; } catch { return false; } }, null, { timeout: 60000 });
  const tJoin = Date.now() - tj;
  ok((await B.evaluate(() => window.mcadLive.role())) === 'view', `B: připojen jen k nahlížení a vidí model zakladatele (${tJoin} ms od klepnutí Připojit vč. PBKDF2 a stavby modelu)`);
  ok(await B.locator('[data-live-panel="mobile"]').isVisible(), 'B (telefon na výšku): panel je spodní lišta');
  ok(!(await B.getByText('Pokračovat v práci').isVisible().catch(() => false)), 'B: úvodní obrazovka nezakrývá model kolegy');
  await B.setViewportSize({ width: 915, height: 412 });
  await B.waitForTimeout(500);
  ok(await B.locator('[data-live-panel="mobile"]').isVisible() && !(await B.locator('[data-live-panel="desktop"]').count()), 'B (telefon na šířku): spodní lišta, ne plovoucí panel');
  await B.screenshot({ path: S + 'b-landscape.png' });
  await B.setViewportSize({ width: 412, height: 839 });
  await B.waitForTimeout(300);
  await A.waitForFunction(() => window.mcadLive.peers().some((p) => p.name === 'Petr' && p.role === 'view'), null, { timeout: 20000 });
  const peersA = await A.evaluate(() => window.mcadLive.peers());
  ok(peersA.length === 2 && peersA.some((p) => p.name === 'Jana' && p.me) && new Set(peersA.map((p) => p.color)).size === 2, `přítomnost: A vidí Janu (já) a Petra, různé barvy (${peersA.map((p) => `${p.name}:${p.color}`).join(', ')})`);
  await B.screenshot({ path: S + 'b-live.png' });

  // ── změny A → B: zpoždění od potvrzení změny u A (zápis do dokumentu → relace) po dokument u B; stejné hodiny stroje ──
  const idleA = () => A.waitForFunction(() => !window.mcad.progress(), null, { timeout: 60000 }).catch(() => {});
  const lat = [];
  const latCmd = [];
  const latNet = [];
  for (let i = 1; i <= 8; i++) {
    const w = 50 + i;
    await idleA();
    await B.evaluate(() => { window.__seen = 0; });
    const watch = B.waitForFunction((w) => { let s = null; try { s = window.mcad.getDocument().features[0]?.size?.[0]; } catch { /* */ } if (s === w) { window.__seen = window.__seen || Date.now(); return true; } return false; }, w, { timeout: 20000, polling: 4 });
    const at = await A.evaluate((w) => { const t = Date.now(); void window.mcad.run(`upravit "Kvádr 1" size.0=${w}`); return t; }, w);
    await watch;
    const seen = await B.evaluate(() => window.__seen);
    const stA = await A.evaluate(() => window.mcadLive.stats());
    const stB = await B.evaluate(() => window.mcadLive.stats());
    lat.push(seen - stA.lastOpLocalAt);
    latCmd.push(seen - at);
    latNet.push(stB.lastApplyAt - stA.lastOpSentAt);
    await sleep(150);
  }
  ok(q(lat, 0.5) < 300, `L2: potvrzená změna u A je v dokumentu u B – medián ${q(lat, 0.5)} ms, p90 ${q(lat, 0.9)} ms, max ${q(lat, 1)} ms (cíl < 300 ms + přepočet)`);
  console.log(`# A→B od potvrzení u A po dokument u B: ${lat.join(', ')} ms`);
  console.log(`# A→B jen relace (odeslání u A → sloučení u B): medián ${q(latNet, 0.5)} ms (${latNet.join(', ')})`);
  console.log(`# A→B od spuštění příkazu u A (vč. čekání příkazu na dokončení předchozího výpočtu u A): medián ${q(latCmd, 0.5)} ms (${latCmd.join(', ')})`);

  // nahlížející nic nezapíše
  await B.evaluate(() => window.mcad.run('upravit "Kvádr 1" size.2=99'));
  await sleep(1500);
  ok((await sizeIn(A))[2] === 10, 'L9: úprava u nahlížejícího se k ostatním nedostane (A beze změny)');

  // ── C: počítač, upravuje ──
  const ctxC = await b.newContext({ viewport: { width: 1280, height: 820 } });
  const C = await ctxC.newPage();
  C.setDefaultTimeout(15000);
  const errC = [];
  C.on('pageerror', (e) => errC.push(e.message));
  await C.goto(editUrl, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await C.locator('[data-live-join] input').first().waitFor({ timeout: 300000 });
  await C.locator('[data-live-join] input').first().fill('Eva');
  await C.locator('[data-live-join] input').first().press('Enter');
  await C.waitForFunction(() => window.mcadLive?.status() === 'live' && window.mcad.getDocument().features[0]?.size?.[0] === 58, null, { timeout: 60000 }).catch(async (e) => {
    console.log('# C diag', JSON.stringify(await C.evaluate(() => ({ st: window.mcadLive?.status(), role: window.mcadLive?.role(), err: document.querySelector('[data-live-join-error]')?.textContent ?? null, size: (() => { try { return window.mcad.getDocument().features.map((f) => f.size); } catch (x) { return String(x); } })(), ws: JSON.stringify(window.mcadLive?.workspace())?.slice(0, 300) }))));
    await C.screenshot({ path: S + 'c-diag.png' });
    throw e;
  });
  ok((await C.evaluate(() => window.mcadLive.role())) === 'edit', 'C: připojena k úpravám, vidí aktuální stav');
  const back = [];
  for (let i = 1; i <= 4; i++) {
    const w = 30 + i;
    await A.evaluate(() => { window.__seen = 0; });
    const watch = A.waitForFunction((w) => { let s = null; try { s = window.mcad.getDocument().features[0]?.size?.[1]; } catch { /* */ } if (s === w) { window.__seen = window.__seen || Date.now(); return true; } return false; }, w, { timeout: 20000, polling: 4 });
    await C.waitForFunction(() => !window.mcad.progress(), null, { timeout: 60000 }).catch(() => {});
    await C.evaluate((w) => void window.mcad.run(`upravit "Kvádr 1" size.1=${w}`), w);
    await watch;
    back.push((await A.evaluate(() => window.__seen)) - (await C.evaluate(() => window.mcadLive.stats().lastOpLocalAt)));
    await sleep(150);
  }
  await B.waitForFunction(() => window.mcad.getDocument().features[0]?.size?.[1] === 34, null, { timeout: 20000 });
  ok(q(back, 0.5) < 300, `L1: změna u upravující C je u A i B – C→A medián ${q(back, 0.5)} ms (${back.join(', ')})`);
  await A.waitForFunction(() => window.mcadLive.peers().length === 3, null, { timeout: 20000 });
  // panel účastníků u A
  await A.locator('[data-live-btn="peers"]').click();
  ok(await A.locator('[data-live-peer="Eva"]').isVisible() && await A.locator('[data-live-peer="Petr"]').isVisible(), 'panel Účastníci: Jana, Petr, Eva');
  await A.screenshot({ path: S + 'a-peers.png' });
  await A.locator('[data-live-btn="peers"]').click();

  // kurzor: C pohne myší nad plochou → A vidí kurzor se jménem
  await C.mouse.move(600, 400);
  await C.mouse.move(640, 420, { steps: 4 });
  const curOk = await A.locator('[data-live-cursor="Eva"]').waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
  ok(curOk, 'L3: A vidí kurzor Evy se jménem');

  // ── řízení pohledu: C sleduje A (kamera jen sledujícím), A vede → B dostane nabídku ──
  await C.locator('[data-live-btn="view"]').click();
  await C.locator('[data-live-view="follow:Jana"]').click();
  await C.keyboard.press('Escape').catch(() => {});
  const aId = await A.evaluate(() => window.mcadLive.peers().find((p) => p.me).id);
  ok((await C.evaluate(() => window.mcadLive.follow())) === aId, 'L5: C sleduje Janu');
  await A.waitForFunction(() => window.mcadLive.peers().some((p) => p.name === 'Eva' && p.follow), null, { timeout: 10000 });
  const cv = await A.locator('main[data-doc-key] canvas').first().boundingBox();
  await A.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
  for (let i = 0; i < 4; i++) { await A.mouse.wheel(0, -240); await A.waitForTimeout(60); }
  await A.waitForTimeout(300);
  const camA = await A.evaluate(() => window.mcadLive.camera());
  const camSame = await C.waitForFunction((a) => { const c = window.mcadLive.camera(); return !!a && !!c && Math.abs(c.height - a.height) < 1e-6 * Math.max(1, a.height) + 1e-3 && c.dir.every((x, i) => Math.abs(x - a.dir[i]) < 1e-4); }, camA, { timeout: 10000 }).then(() => true).catch(() => false);
  ok(camSame, `L5: pohled C následuje Janu (výška pohledu ${camA && camA.height.toFixed(1)})`);
  ok(!!(await C.locator('[data-live-following="Jana"]').count()), 'L5: u C pruh „Sleduji: Jana“ s tlačítkem Pustit');
  await C.screenshot({ path: S + 'c-follow.png' });
  await C.locator('[data-live-following="Jana"]').getByRole('button', { name: 'Pustit' }).click();
  ok((await C.evaluate(() => window.mcadLive.follow())) === null, 'L5: Pustit – C má zase vlastní pohled');
  await A.locator('[data-live-btn="view"]').click();
  await A.locator('[data-live-view="lead"]').click();
  await A.locator('[data-live-btn="view"]').click();
  await B.locator('[data-live-offer]').waitFor({ timeout: 10000 });
  ok(/Jana vede/.test(await B.locator('[data-live-offer]').innerText()), 'L5: A vede → B dostane nabídku „Jana vede – sledovat?“');
  await B.locator('[data-live-offer]').getByRole('button', { name: 'Sledovat' }).click();
  ok((await B.evaluate(() => window.mcadLive.follow())) === aId, 'L5: B sleduje vedoucí Janu (nahlížející může sledovat)');
  await B.screenshot({ path: S + 'b-follow.png' });
  await A.locator('[data-live-btn="view"]').click();
  await A.locator('[data-live-view="self"]').click();
  await A.locator('[data-live-btn="view"]').click();

  // ── panel: sbalení šipkou a tažení ──
  const pb = await A.locator('[data-live-panel="desktop"]').boundingBox();
  const asides = await A.locator('aside').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
  const hit = asides.filter((r) => pb.x < r.x + r.w && pb.x + pb.width > r.x && pb.y < r.y + r.h && pb.y + pb.height > r.y);
  ok(hit.length === 0, `L7: panel ve výchozí poloze nepřekrývá postranní panely (strom, formuláře) – ${asides.length} panelů`);
  const grip = await A.locator('[data-live-grip]').boundingBox();
  await A.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await A.mouse.down();
  await A.mouse.move(grip.x - 300, grip.y - 250, { steps: 8 });
  await A.mouse.up();
  const pb2 = await A.locator('[data-live-panel="desktop"]').boundingBox();
  ok(Math.abs(pb2.x - pb.x) > 200 && Math.abs(pb2.y - pb.y) > 150, `panel: přetažení (${Math.round(pb.x)},${Math.round(pb.y)} → ${Math.round(pb2.x)},${Math.round(pb2.y)})`);
  await A.locator('[data-live-collapse]').click();
  ok(await A.locator('[data-live-tab]').isVisible() && !(await A.locator('[data-live-panel="desktop"]').isVisible().catch(() => false)), 'panel: šipka ho schová do jazýčku u okraje');
  await A.screenshot({ path: S + 'a-collapsed.png' });
  await A.locator('[data-live-tab]').click();
  ok(await A.locator('[data-live-panel="desktop"]').isVisible(), 'panel: jazýček ho zase rozbalí');

  // ── zneplatnění pozvánky k nahlížení: B odpojen, C pokračuje (nové klíče) ──
  const ep0 = (await A.evaluate(() => window.mcadLive.stats())).epoch;
  await A.locator('[data-live-btn="invite"]').click();
  await A.locator('[data-live-invite="view"]').getByRole('button', { name: 'Zneplatnit' }).click();
  await B.waitForFunction(() => window.mcadLive.status() === 'ended', null, { timeout: 30000 });
  ok(true, 'L9: zneplatněná pozvánka k nahlížení – B odpojen');
  ok((await sizeIn(B))?.[1] === 34, 'B: dokument zůstal jako místní kopie');
  await B.screenshot({ path: S + 'b-revoked.png' });
  const ep1 = (await A.evaluate(() => window.mcadLive.stats())).epoch;
  ok(ep1 > ep0, `nová epocha klíčů po zneplatnění (${ep0} → ${ep1})`);
  await C.waitForFunction((e) => window.mcadLive.stats()?.epoch === e, ep1, { timeout: 30000 });
  await A.evaluate(() => window.mcad.run('upravit "Kvádr 1" size.0=77'));
  await C.waitForFunction(() => window.mcad.getDocument().features[0]?.size?.[0] === 77, null, { timeout: 20000 });
  ok(true, 'po zneplatnění: C (k úpravám) dál dostává změny');
  // B se zneplatněným odkazem znovu nepřipojí
  const B2 = await (await b.newContext({ ...devices['Pixel 7'] })).newPage();
  B2.setDefaultTimeout(15000);
  await B2.goto(viewUrl, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await B2.locator('[data-live-join] input').first().waitFor({ timeout: 300000 });
  await B2.locator('[data-live-join] input').first().fill('Petr 2');
  await B2.locator('[data-live-join] input').first().press('Enter');
  const err2 = await B2.locator('[data-live-join-error]').textContent({ timeout: 30000 }).catch(() => '');
  ok(/zneplatněna/.test(err2 || ''), `zneplatněná pozvánka: nové připojení odmítnuto („${(err2 || '').trim()}“)`);

  // nová pozvánka k nahlížení (+ vlastní QR) → B2 se připojí
  await A.locator('[data-live-btn="invite"]').click().catch(() => {});
  if (!(await A.locator('[data-live-pop="invite"]').isVisible().catch(() => false))) await A.locator('[data-live-btn="invite"]').click();
  await A.getByRole('button', { name: '+ Pozvánka k nahlížení' }).click();
  await A.locator('[data-live-invite="view"] [data-live-url]').waitFor({ timeout: 30000 });
  const view2 = await A.locator('[data-live-invite="view"] [data-live-url]').inputValue();
  ok(reL.test(view2) && view2 !== viewUrl && (await A.locator('[data-live-invite="view"] [data-share-qr]').count()) === 1 && (await A.locator('[data-live-revoked]').count()) === 1, 'nová pozvánka k nahlížení: jiný kód, vlastní QR; zneplatněná je v seznamu neplatných');
  await A.locator('[data-live-btn="invite"]').click();
  await B2.goto(view2, { waitUntil: 'domcontentloaded', timeout: 300000 });
  // jméno zadané u odmítnuté pozvánky se zapamatovalo → s novou pozvánkou se připojí bez dialogu
  await B2.waitForFunction(() => window.mcadLive?.status() === 'live' && window.mcad.getDocument().features[0]?.size?.[0] === 77, null, { timeout: 300000 });
  await A.waitForFunction(() => window.mcadLive.peers().some((p) => p.name === 'Petr 2'), null, { timeout: 20000 });
  ok(true, 'B2: novou pozvánkou k nahlížení připojen hned (jméno „Petr 2“ zapamatované), vidí aktuální stav');

  // ── odloučení C: vlastní kopie + klasický sdílený odkaz, relace běží dál ──
  await C.locator('[data-live-btn="end"]').click();
  await C.getByRole('button', { name: 'Odloučit', exact: true }).last().click();
  await C.waitForFunction(() => window.mcadLive.status() === 'off', null, { timeout: 20000 });
  const shareC = await C.locator('[data-share-kind]').waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
  ok(shareC, 'L6: Odloučit – C pracuje na vlastní kopii a otevře se klasický sdílený odkaz (snímek)');
  await C.screenshot({ path: S + 'c-detached.png' });
  await C.keyboard.press('Escape').catch(() => {});
  await A.waitForFunction(() => window.mcadLive.peers().length === 2, null, { timeout: 20000 });
  await A.evaluate(() => window.mcad.run('upravit "Kvádr 1" size.0=88'));
  await B2.waitForFunction(() => window.mcad.getDocument().features[0]?.size?.[0] === 88, null, { timeout: 20000 });
  await sleep(800);
  ok((await sizeIn(C))?.[0] === 77, 'L6: relace běží dál bez C (B2 dostal změnu, odloučená C ne)');

  // ── ukončení relace zakladatelem: B2 dostane místní kopii ──
  await A.locator('[data-live-btn="end"]').click();
  await A.getByRole('button', { name: 'Ukončit pro všechny' }).click();
  await A.getByRole('button', { name: 'Ano, ukončit pro všechny' }).click();
  await B2.waitForFunction(() => window.mcadLive.status() === 'ended', null, { timeout: 30000 });
  ok((await sizeIn(B2))?.[0] === 88, 'konec relace: B2 má poslední stav jako místní kopii');
  await B2.screenshot({ path: S + 'b2-ended.png' });

  const errs = [...errA, ...errB, ...errC].filter((e) => !/ResizeObserver|WebGL|Failed to fetch/.test(e));
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  console.log('done');
})().catch((e) => { console.error('FAIL: výjimka', e); process.exit(1); });
