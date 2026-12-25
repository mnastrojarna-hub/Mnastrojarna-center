// Vlna 24, kolo 3b, stopa g1 (geometrie a analýzy, protokol TEXT/GUI) – GUI regrese bez WebGL (softwarový náhled):
//  TXT-09  analýza křivosti: text válce Ø16 = R 8 (ne R 16); panel „Návaznost a křivost hran“ → Mapa křivosti ukáže legendu
//          (pruh vydutá / rovina / vypuklá, výsledek „R 8 mm“) i v softwarovém náhledu a náhled kreslí barvy mapy
//          (data-soft-vertex-colors, červené pixely pláště); díra Ø10 = vydutí R 5; Formařské nástroje → Mapa křivosti
//          ukáže tutéž legendu.
//  TXT-02  smrštění myší (Formařské nástroje → Smrštění → PE-HD 2 % → Použít): přesná kontrola díru Ø10,2 najde.
//  MOD-csys       v aplikaci `měřit pomocné` vypíše počátek a osy souřadného systému (stejně jako CLI).
//  MOD-adv.check  v aplikaci má řádek kontroly geometrie výsledek („těles 1, zkontrolováno 6 ploch …“).
// Spuštění: E2E_BASE=http://localhost:3771 node e2e/cad-w24r3b-g1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 60000 }).catch(() => {});
  const tab = (name) => p.getByRole('button', { name, exact: true }).first().click().then(() => p.waitForTimeout(400));
  /** počet „červených“ pixelů softwarového náhledu (plná barva vypuklé plochy mapy křivosti) */
  const redPx = () => p.evaluate(() => {
    const c = document.querySelector('[data-soft-canvas]');
    if (!c) return -1;
    const g = c.getContext('2d');
    if (!g) return -2;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] < 110 && d[i + 2] < 110 && d[i + 3] > 0) n++;
    return n;
  });

  // ── TXT-09: válec Ø16 × 20 – text ──
  let log = String(await run('nový díl "Válec G1"\nválec 16 20')); await idle(); await p.waitForTimeout(800);
  ok(await p.locator('[data-soft-viewport]').isVisible().catch(() => false), 'softwarový náhled (bez WebGL) je aktivní');
  log = String(await run('analýza křivosti'));
  ok(/Hlavní křivost: min 0 · max 0,125 1\/mm \(nejmenší poloměr vypuklé plochy R 8 mm\)/.test(log) && !/R 16|≈ 16/.test(log), `TXT-09 text: válec Ø16 → R 8 (${log.split('\n').find((l) => /křivost/.test(l)) || log.slice(0, 160)})`);
  const red0 = await redPx();

  // ── TXT-09: panel Návaznost a křivost hran → Mapa křivosti ──
  await tab('Plochy');
  await p.getByRole('button', { name: /Návaznost a křivost hran/ }).first().click(); await p.waitForTimeout(600);
  const pan = p.locator('[data-surf-analysis]');
  ok(await pan.isVisible().catch(() => false), 'panel „Návaznost a křivost hran“ otevřen');
  await pan.locator('[data-surf-map="curvature"]').click(); await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(800);
  const leg = pan.locator('[data-curv-legend]');
  ok(await leg.isVisible().catch(() => false), 'TXT-09 GUI: legenda mapy křivosti v panelu je vidět (softwarový náhled)');
  const legTxt = await leg.innerText().catch(() => '');
  ok(/vydutá/.test(legTxt) && /vypuklá/.test(legTxt) && /0,125/.test(legTxt), `TXT-09 GUI: legenda – vydutá / rovina / vypuklá s mezí ±0,125 (${legTxt.replace(/\s+/g, ' ').slice(0, 140)})`);
  const info = await pan.locator('[data-curv-info]').innerText().catch(() => '');
  ok(/R 8 mm/.test(info) && !/R 16/.test(info), `TXT-09 GUI: výsledek v panelu R 8 mm (${info})`);
  ok(/Softwarový náhled/.test(legTxt), 'TXT-09 GUI: poznámka o zjednodušených barvách softwarového náhledu');
  const vc = Number(await p.locator('[data-soft-viewport]').getAttribute('data-soft-vertex-colors').catch(() => null));
  ok(vc > 0, `TXT-09 GUI: softwarový náhled dostal barvy vrcholů mapy (${vc})`);
  const red1 = await redPx();
  ok(red1 > 500 && red1 > red0 * 3 + 200, `TXT-09 GUI: plášť válce je v mapě červený (vypuklý) – červených pixelů ${red0} → ${red1}`);
  await p.screenshot({ path: S + 'txt09-panel-krivost.png' });

  // ── TXT-09: díra Ø10 – vydutí R 5 ──
  log = String(await run('nový díl "Deska G1"\nkvádr 60 40 15\ndíra 10 skrz v 20 20')); await idle(); await p.waitForTimeout(1500);
  log = String(await run('analýza křivosti zobrazit')); await idle(); await p.waitForTimeout(1200);
  ok(/nejmenší poloměr vydutí R 5 mm/.test(log) && !/R 10 mm/.test(log), `TXT-09 text: díra Ø10 → vydutí R 5 (${log.split('\n').find((l) => /křivost/.test(l)) || log.slice(0, 160)})`);
  const info2 = await p.locator('[data-surf-analysis] [data-curv-info]').innerText().catch(() => '');
  ok(/vydutí R 5 mm/.test(info2), `TXT-09 GUI: panel po přepnutí dílu – vydutí R 5 mm (${info2})`);
  await p.getByRole('button', { name: 'Zavřít' }).first().click().catch(() => {}); await p.waitForTimeout(300);

  // ── TXT-09: Formařské nástroje → Mapa křivosti ──
  await tab('Nástroje').catch(() => {});
  await p.getByRole('button', { name: /Formařské nástroje/ }).first().click(); await p.waitForTimeout(800);
  const radio = p.locator('label').filter({ hasText: /^Mapa křivosti – modrá vydutá/ }).locator('input[type=radio]').first();
  if (await radio.isVisible().catch(() => false)) await radio.check();
  await p.waitForTimeout(1500); await idle();
  const molds = p.locator('[data-curv-legend]');
  let moldInfo = '';
  for (let i = 0; i < (await molds.count()); i++) moldInfo += ' | ' + (await molds.nth(i).innerText().catch(() => ''));
  ok(/vydutí R 5 mm/.test(moldInfo) && /vypuklá/.test(moldInfo), `TXT-09 GUI: Formařské nástroje – legenda a výsledek (${moldInfo.replace(/\s+/g, ' ').slice(0, 200)})`);
  await p.screenshot({ path: S + 'txt09-formy-krivost.png' });
  await run('analýza vyp').catch(() => {});

  // ── TXT-02: smrštění myší (Formařské nástroje → Smrštění → PE-HD 2 % → Použít) – přesná kontrola díru najde ──
  await run('nový díl "Deska smrštění G1"\nkvádr 80 60 20\ndíra 10 skrz v 40 30 20'); await idle(); await p.waitForTimeout(1500);
  // panel „Návaznost a křivost hran“ z TXT-09 leží přes Formařské nástroje – zavřít jako uživatel (křížek panelu)
  const surfPanel = p.locator('div').filter({ has: p.locator('[data-surf-analysis]') }).filter({ has: p.getByRole('button', { name: 'Zavřít' }) }).last();
  if (await surfPanel.isVisible().catch(() => false)) { await surfPanel.getByRole('button', { name: 'Zavřít' }).first().click(); await p.waitForTimeout(400); }
  if (!(await p.getByRole('button', { name: 'Smrštění', exact: true }).first().isVisible().catch(() => false))) {
    await tab('Nástroje').catch(() => {});
    await p.getByRole('button', { name: /Formařské nástroje/ }).first().click(); await p.waitForTimeout(800);
  }
  await p.getByRole('button', { name: 'Smrštění', exact: true }).first().click(); await p.waitForTimeout(400);
  await p.locator('select:has(option[value="pe-hd"])').first().selectOption('pe-hd'); await p.waitForTimeout(300);
  await p.getByRole('button', { name: /Použít smrštění\s*2 %/ }).first().click(); await idle(); await p.waitForTimeout(2000);
  log = String(await run('kontrola přesně\nkontrola díry polohy\nměřit díry'));
  ok(/obálka 81,6 × 61,2 × 20,4 mm/.test(log), `TXT-02 GUI: smrštění myší použito – obálka 81,6 × 61,2 × 20,4 (${(log.match(/obálka [^·(]+/) || [''])[0]})`);
  ok(!/hole-missing|nemá v geometrii díru/i.test(log) && /Ø10,2 skrz · směr -Z · polohy \[40,8; 30,6; 20,4\]/.test(log), `TXT-02 GUI: přesná kontrola po smrštění myší – díra Ø10,2 v [40,8; 30,6; 20,4], bez check.hole-missing (${log.split('\n').filter((l) => /Ø10,2|hole-missing/.test(l)).join(' / ').slice(0, 220)})`);
  await p.screenshot({ path: S + 'txt02-smrsteni.png' });

  // ── MOD-csys: měřit pomocné v aplikaci ──
  const origin = { kind: 'edge', index: 3, at: 'center', sig: { t: 'CIRCLE', c: [-19.318516525781394, -5.176380902050313, 40], s: 115.19173063162597, r: 20 } };
  const csysDoc = { app: 'mnastrojarna-cad', version: 2, name: 'Systém G1', material: 'ocel', kind: 'part', features: [
    { id: 'c1', name: 'Válec 1', type: 'cylinder', radius: 20, height: 40, position: [0, 0, 0], axis: 'Z', mode: 'new' },
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [10, 10, 40], position: [15, 0, 0], centered: false, mode: 'add' },
    { id: 'cs1', name: 'Souřadný systém 1', type: 'csys', origin, xDir: { kind: 'axis', axis: 'X' }, zDir: { kind: 'axis', axis: 'Y' }, size: 50 },
  ] };
  await run(JSON.stringify(csysDoc)); await idle(); await p.waitForTimeout(1200);
  log = String(await run('měřit pomocné'));
  ok(/počátek \[0; 0; 40\] · osa X \[1; 0; 0\] · osa Y \[0; 0; -1\] · osa Z \[0; 1; 0\]/.test(log), `MOD-csys: v aplikaci počátek a osy souřadného systému (${log.split('\n').find((l) => /Souřadný/.test(l)) || log.slice(0, 200)})`);

  // ── MOD-adv.check: výsledek na řádku prvku ──
  log = String(await run('nový díl "Kontrola G1"\nkvádr 30 20 10\nprvek adv.check strict=ano')); await idle(); await p.waitForTimeout(1200);
  ok(/Kontrola geometrie: těles 1, zkontrolováno 6 ploch a 12 hran \(topologie i geometrie\), bez vady/.test(log + (await p.locator('body').innerText())), `MOD-adv.check: výsledek kontroly geometrie v aplikaci (${log.split('\n').filter((l) => /Kontrola/.test(l)).join(' / ').slice(0, 220)})`);

  ok(!errs.length, 'bez chyb stránky ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.log('FAIL: výjimka ' + e.message.split('\n')[0]); process.exit(1); });
