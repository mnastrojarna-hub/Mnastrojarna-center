// Vlna 24, kolo 5 (K13) – živý sdílený odkaz, 10 účastníků naráz přes SKUTEČNÝ Supabase Realtime:
//   zakladatel A + jedna další upravující (E) + 8 nahlížejících (každý ve vlastním kontextu prohlížeče, polovina jako telefon).
//   Měří zpoždění potvrzené změny od příkazu u A / E po dokument u všech ostatních (stejné hodiny stroje); 11. se nevejde.
// Spuštění: E2E_BASE=http://localhost:3791 node e2e/cad-w24r5-live10.e2e.cjs <složka>
const { chromium, devices } = require('./lib/ribbon.cjs');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const fs = require('fs');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3791').replace(/\/$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : NaN; };
const docOf = (size) => ({ app: 'mnastrojarna-cad', version: 2, name: 'Deset', material: 'ocel', features: [{ id: 'b1', name: 'Kvádr 1', type: 'box', size, position: [0, 0, 0], centered: false, mode: 'new' }] });

async function page(b, ctxOpts, url, name) {
  const ctx = await b.newContext(ctxOpts);
  await ctx.addInitScript((n) => { try { localStorage.setItem('mn-cad-live-name', n); } catch { /* */ } }, name);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  return p;
}
const sizeOf = (p) => p.evaluate(() => { try { return window.mcad.getDocument().features[0]?.size ?? null; } catch { return null; } });

(async () => {
  const bA = mistniSit(await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
  // ostatní bez WebGL (softwarový náhled) – 9 instancí CADu na 4 jádrech
  const bR = mistniSit(await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] }));
  const A = await page(bA, { viewport: { width: 1400, height: 880 } }, BASE + '/cad', 'Jana');
  const cont = A.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
  await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), docOf([40, 20, 10]));
  await A.waitForFunction(() => window.mcad.getDocument().features.length === 1, null, { timeout: 60000 });
  await A.locator('[data-share-cta]').first().click();
  await A.locator('[data-share-live]').click();
  await A.locator('[data-live-invite="view"] [data-live-url]').waitFor({ timeout: 30000 });
  const editUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
  const viewUrl = await A.locator('[data-live-invite="view"] [data-live-url]').inputValue();
  await A.locator('[data-live-btn="invite"]').click();

  const others = [];
  const t0 = Date.now();
  // připojení postupně (každý si nejdřív načte CAD; jméno je zapamatované → připojí se sám)
  others.push(await page(bR, { viewport: { width: 1280, height: 800 } }, editUrl, 'Eva'));
  for (let i = 1; i <= 8; i++) others.push(await page(bR, i % 2 ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 800 } }, viewUrl, `Divák ${i}`));
  for (const p of others) await p.waitForFunction(() => window.mcadLive?.status() === 'live' && window.mcad.getDocument().features[0]?.size?.[0] === 40, null, { timeout: 120000 });
  await A.waitForFunction(() => window.mcadLive.peers().length === 10, null, { timeout: 60000 });
  ok(true, `10 účastníků připojeno (${Math.round((Date.now() - t0) / 1000)} s vč. načtení 9 CADů)`);
  // barvy se při shodě dorovnají (účastník s větším id si vezme volnou a ohlásí ji) → chvíli počkat na ustálení
  const presOk = (ps) => ps.filter((p) => p.role === 'view').length === 8 && ps.filter((p) => p.role === 'edit').length === 1 && new Set(ps.map((p) => p.color)).size === 10;
  const tP = Date.now();
  let peers = await A.evaluate(() => window.mcadLive.peers());
  while (!presOk(peers) && Date.now() - tP < 10000) { await new Promise((r) => setTimeout(r, 250)); peers = await A.evaluate(() => window.mcadLive.peers()); }
  console.log('# přítomnost: ' + peers.map((p) => `${p.name}:${p.role}:${p.color}`).join(', ') + ` (ustáleno za ${Date.now() - tP} ms)`);
  ok(presOk(peers), `přítomnost: 1 zakladatel, 1 upravuje, 8 nahlíží; 10 různých barev`);
  const E = others[0];

  // 11. účastník se nevejde
  const X = await page(bR, { viewport: { width: 1000, height: 700 } }, viewUrl, 'Jedenáctý');
  const full = await X.locator('[data-live-join-error]').textContent({ timeout: 60000 }).catch(() => '');
  ok(/plná/.test(full || ''), `11. účastník: „${(full || '').trim()}“`);
  await X.context().close();

  const lat = [];
  const worst = [];
  for (let i = 1; i <= 8; i++) {
    const src = i % 2 ? A : E;
    const rest = [A, ...others].filter((p) => p !== src);
    const w = 100 + i;
    const watches = rest.map((p) => p.evaluate(() => { window.__seen = 0; }).then(() => p.waitForFunction((w) => { let s = null; try { s = window.mcad.getDocument().features[0]?.size?.[0]; } catch { /* */ } if (s === w) { window.__seen = window.__seen || Date.now(); return true; } return false; }, w, { timeout: 30000, polling: 5 })));
    await sleep(50);
    const at = await src.evaluate((w) => { const t = Date.now(); void window.mcad.run(`upravit "Kvádr 1" size.0=${w}`); return t; }, w);
    await Promise.all(watches);
    const got = await Promise.all(rest.map((p) => p.evaluate(() => window.__seen)));
    const d = got.map((t) => t - at);
    lat.push(...d);
    worst.push(Math.max(...d));
    await sleep(250);
  }
  ok(q(lat, 0.5) < 300, `L2 (10 účastníků): změna ke každému medián ${q(lat, 0.5)} ms, p90 ${q(lat, 0.9)} ms, max ${q(lat, 1)} ms; nejpomalejší z 9 medián ${q(worst, 0.5)} ms`);
  const st = await A.evaluate(() => window.mcadLive.stats());
  console.log(`# A stats: ${JSON.stringify(st)}`);
  // nahlížející nezapíše
  await others[3].evaluate(() => window.mcad.run('upravit "Kvádr 1" size.2=55'));
  await sleep(1500);
  ok((await sizeOf(A))[2] === 10 && (await sizeOf(E))[2] === 10, 'nahlížející (z 8) nic nezapíše');
  await A.screenshot({ path: S + 'a-10.png' });
  await others[1].screenshot({ path: S + 'divak1-telefon.png' });
  // konec relace pro všech 9
  await A.locator('[data-live-btn="end"]').click();
  await A.getByRole('button', { name: 'Ukončit pro všechny' }).click();
  await A.getByRole('button', { name: 'Ano, ukončit pro všechny' }).click();
  for (const p of others) await p.waitForFunction(() => window.mcadLive.status() === 'ended', null, { timeout: 30000 });
  ok(true, 'ukončení: všech 9 dostalo konec relace');
  await bA.close();
  await bR.close();
  console.log('done');
})().catch((e) => { console.error('FAIL: výjimka', e); process.exit(1); });
