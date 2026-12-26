// Vlna 24, kolo 3, stopa u (formuláře, obsluha, QR u sdílení) – GUI regrese (softwarový náhled bez WebGL):
//  QR-static  dialog Sdílet: QR kód na plátně (verze v data-share-qr), stažení SVG.
//  Q-X2       tažení začaté v dialogu a puštěné na pozadí dialog nezavře; klik do pozadí ano.
//  Q-U02      předvybraná plocha → Díra začne ve středu té plochy (ne v 0;0;0).
//  B10c       „+ XYZ“ otevře číselný vstup rovnou (Enter přidá bod), výrazné „Přidat … klikem“.
//  A6/B07e    seznam hran u Zaoblení zůstane otevřený po každém výběru; najetí na řádek zvýrazní hranu v náhledu.
//  A8 + B10e  rychlé psaní do pole během přepočtu neztrácí znaky; stav prvku „Počítám…“ ve vyhrazeném okénku.
//  GUI-B06    Zrcadlení: jedno pole „Poloha roviny (Y)“ – hodnota = souřadnice roviny.
//  QA2-12     skica: klik (výběr) po Zpět nesmaže Znovu.
// Spuštění: E2E_BASE=http://localhost:3754 node e2e/cad-w24r3-u.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

const docOf = (features) => ({ app: 'mnastrojarna-cad', version: 2, name: 'U test', material: 'ocel', features });
const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' };

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const p = await ctx.newPage();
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
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const load = async (features) => { await p.keyboard.press('Escape').catch(() => {}); await run(JSON.stringify(docOf(features))); await p.waitForTimeout(1500); await idle(); };
  const tree = (name) => p.locator('aside').first().getByText(name, { exact: true }).first();
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const closeForm = async () => { if (await okBtn().isVisible().catch(() => false)) { await okBtn().click(); await p.waitForTimeout(600); if (await okBtn().isVisible().catch(() => false)) await okBtn().click().catch(() => {}); } await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };

  // ── QR-static + Q-X2 ──
  await step('qr', async () => {
    await load([BOX]);
    await p.getByRole('button', { name: /Sdílet odkazem/ }).first().click();
    const linkOnly = p.getByRole('button', { name: /jen v odkazu/ });
    if (await linkOnly.isVisible({ timeout: 2500 }).catch(() => false)) await linkOnly.click();
    const qr = p.locator('[data-share-qr]').first();
    await qr.waitFor({ timeout: 20000 });
    const ver = await qr.getAttribute('data-share-qr');
    ok(/^\d+$/.test(ver || ''), `QR: kód vygenerován (verze ${ver})`);
    const dark = await p.locator('[data-share-qr] canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 60) n++; return { n, all: d.length / 4 }; });
    ok(dark.n > dark.all * 0.2 && dark.n < dark.all * 0.7, `QR: plátno nakreslené (${dark.n} tmavých z ${dark.all} px)`);
    const text = await p.locator('[data-share-qr] canvas').getAttribute('data-qr-text');
    ok(/^https?:\/\//.test(text || ''), `QR: kóduje odkaz dialogu (${(text || '').length} znaků)`);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.getByRole('button', { name: 'Stáhnout SVG', exact: true }).click()]);
    const svg = fs.readFileSync(await dl.path(), 'utf8');
    ok(/^<svg[\s\S]*<\/svg>\s*$/.test(svg.trim()) && /\.svg$/.test(dl.suggestedFilename()), `QR: stažení SVG (${dl.suggestedFilename()}, ${svg.length} B)`);
    await p.screenshot({ path: S + 'qr.png' });
    // Q-X2: stisk v dialogu, tažení a puštění na pozadí → dialog zůstane
    const box = await qr.boundingBox();
    await p.mouse.move(box.x + box.width - 20, box.y + 10);
    await p.mouse.down();
    await p.mouse.move(400, 30, { steps: 8 });
    await p.mouse.move(8, 8, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(300);
    ok(await qr.isVisible().catch(() => false), 'Q-X2: tažení z dialogu puštěné na pozadí dialog nezavře');
    await p.mouse.click(8, 8);
    await p.waitForTimeout(300);
    ok(!(await p.locator('[data-share-qr]').isVisible().catch(() => false)), 'Q-X2: klik do pozadí dialog zavře');
  });

  // ── Q-U02 + B10c: Díra z předvybrané plochy ──
  await step('qu02', async () => {
    await load([BOX]);
    const log = await run('vyber F1');
    await p.waitForTimeout(500);
    await p.getByRole('button', { name: /^Díra/ }).first().click();
    await p.waitForTimeout(2500); await idle();
    const d = await getDoc();
    const h = d.features.find((f) => f.type === 'hole');
    const centers = [[20, 10, 0], [20, 10, 10], [20, 0, 5], [20, 20, 5], [0, 10, 5], [40, 10, 5]];
    const hit = h && centers.some((c) => c.every((v, i) => Math.abs(v - h.position[i]) < 1e-6));
    ok(!!hit, `Q-U02: díra začíná ve středu vybrané plochy (${JSON.stringify(h && h.position)}, osa ${h && h.axis}; ${String(log).slice(0, 60)})`);
    // B10c: + XYZ otevře číselný vstup rovnou
    const pick = p.locator('[data-reflist-pick]').first();
    ok(await pick.isVisible().catch(() => false), 'B10c: výrazné tlačítko „Přidat … klikem“ je ve formuláři');
    await p.locator('[data-reflist-xyz]').first().click();
    const inp = p.locator('[data-reflist-xyz-input]').first();
    ok(await inp.isVisible().catch(() => false), 'B10c: „+ XYZ“ otevře číselný vstup');
    const focused = await inp.evaluate((e) => e === document.activeElement);
    ok(focused, 'B10c: vstup má fokus (rovnou psát)');
    await inp.fill('5 5 10'); await inp.press('Enter');
    await p.waitForTimeout(1200); await idle();
    const h2 = (await getDoc()).features.find((f) => f.type === 'hole');
    const pts = (h2 && h2.points) || [];
    ok(pts.length === 1 && JSON.stringify(pts[0]).includes('5') && JSON.stringify(pts[0]).includes('10'), `B10c: Enter přidá zadaný bod (${JSON.stringify(pts)})`);
    await p.screenshot({ path: S + 'qu02-hole.png' });
    await closeForm();
  });

  // ── A6 / B07e: seznam hran Zaoblení ──
  await step('a6', async () => {
    await load([BOX]);
    await p.getByRole('button', { name: /^Zaoblení/ }).first().click();
    await p.waitForTimeout(1500); await idle();
    await p.locator('[data-pick-list]').first().click();
    await p.locator('[data-entity-row]').first().waitFor({ timeout: 15000 });
    const list = p.locator('[data-entity-list]');
    let stayed = 0;
    for (const i of [0, 2, 5, 7, 9]) {
      await p.locator(`[data-entity-row="${i}"] input`).click();
      await p.waitForTimeout(1300); await idle();
      if (await list.isVisible().catch(() => false)) stayed++;
    }
    const f = (await getDoc()).features.find((x) => x.type === 'fillet');
    ok(stayed === 5, `A6: seznam zůstal otevřený po každém z 5 výběrů (${stayed}/5)`);
    ok(f && (f.edges || []).length === 5, `A6: vybráno 5 hran (${JSON.stringify(f && f.edges)})`);
    // B07e: najetí na řádek zvýrazní hranu v softwarovém náhledu (změní obraz plátna)
    const cv = p.locator('canvas').first();
    await p.mouse.move(5, 300);
    await p.waitForTimeout(500);
    const a = await cv.screenshot();
    await p.locator('[data-entity-row="3"]').hover();
    await p.waitForTimeout(700);
    const bshot = await cv.screenshot();
    ok(!a.equals(bshot), 'B07e: najetí na řádek změní náhled (zvýraznění hrany)');
    await p.screenshot({ path: S + 'a6-list.png' });
    await p.getByRole('button', { name: 'Hotovo', exact: true }).click().catch(() => {});
    await closeForm();
  });

  // ── A8 + B10e: rychlé psaní během přepočtu ──
  await step('a8', async () => {
    await load([BOX]);
    await tree('Kvádr 1').click();
    await p.waitForTimeout(1500); await idle();
    await p.evaluate(() => { window.__seen = new Set(); const mo = new MutationObserver(() => { const s = document.querySelector('[data-form-status]'); if (s) window.__seen.add(s.getAttribute('data-form-status')); if (document.querySelector('[data-form-computing]')) window.__seen.add('label'); }); mo.observe(document.body, { subtree: true, childList: true, attributes: true }); window.__mo = mo; });
    const inputs = p.locator('input');
    const idx = await inputs.evaluateAll((els) => els.findIndex((e) => e.value === '40'));
    const inp = inputs.nth(idx);
    const top0 = (await p.locator('[data-form-status]').boundingBox()).y;
    await inp.click(); await inp.press('Control+a');
    // znaky s odstupem kolem prahu živého potvrzení (450 ms) – formulář se mezi znaky přestavuje
    await inp.pressSequentially('123456', { delay: 470 });
    await p.waitForTimeout(1500); await idle();
    const val = await inp.inputValue();
    ok(val === '123456', `A8: v poli zůstalo vše napsané (${val})`);
    const bx = (await getDoc()).features.find((f) => f.type === 'box');
    ok(bx && bx.size[0] === 123456, `A8: hodnota došla do prvku (${bx && bx.size[0]})`);
    const top1 = (await p.locator('[data-form-status]').boundingBox()).y;
    ok(Math.abs(top1 - top0) < 1, `A8: okénko stavu nic neposunulo (${top0} → ${top1})`);
    const seen = await p.evaluate(() => [...window.__seen]);
    ok(seen.includes('computing') && seen.includes('label'), `B10e: při přepočtu stav „Počítám…“ (${seen.join(',')})`);
    await closeForm();
  });

  // ── GUI-B06: Zrcadlení – Poloha roviny ──
  await step('b06', async () => {
    await load([{ ...BOX, size: [5, 10, 10] }, { id: 'm', name: 'Zrcadlení 1', type: 'mirror', plane: 'XZ', offset: 0, keepOriginal: true }]);
    await tree('Zrcadlení 1').click();
    await p.waitForTimeout(1500); await idle();
    const lab = p.getByText(/Poloha roviny \(Y\)/).first();
    ok(await lab.isVisible().catch(() => false), 'GUI-B06: pole „Poloha roviny (Y)“');
    ok(!(await p.getByText(/Posunutí roviny/).first().isVisible().catch(() => false)), 'GUI-B06: žádné druhé pole „Posunutí roviny“');
    const inputs = p.locator('input');
    const idx = await inputs.evaluateAll((els) => { const l = [...document.querySelectorAll('label, span, p')].find((x) => /^Poloha roviny \(Y\)/.test(x.textContent || '')); const inp = l && (l.closest('label') || l.parentElement).querySelector('input'); return els.indexOf(inp); });
    const inp = inputs.nth(idx);
    await inp.fill('20'); await inp.press('Tab');
    await p.waitForTimeout(1500); await idle();
    const st = await p.evaluate(() => window.mncad.status ? window.mncad.status() : null).catch(() => null);
    const m = (await getDoc()).features.find((f) => f.type === 'mirror');
    ok(m && m.offset === 20, `GUI-B06: hodnota pole = poloha roviny Y=20 (${m && m.offset})`);
    const info = await run('info');
    ok(/40/.test(String(info)), `GUI-B06: model sahá do Y=40 (kopie za rovinou Y=20) – ${String(info).replace(/\s+/g, ' ').slice(0, 140)} ${st ? '' : ''}`);
    await closeForm();
  });

  // ── QA2-12: skica – výběr po Zpět nesmaže Znovu ──
  await step('qa212', async () => {
    await load([]);
    await p.getByRole('button', { name: 'Tvorba', exact: true }).click().catch(() => {});
    await p.getByRole('button', { name: /^Skica/ }).first().click().catch(() => {});
    await p.getByRole('button', { name: /Rovina XY/ }).click({ timeout: 4000 }).catch(() => {});
    let opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false);
    if (!opened) { await p.keyboard.press('s'); opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false); }
    ok(opened, 'QA2-12: skicář otevřený');
    const c = await p.locator('[data-sketch-canvas]').boundingBox();
    const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    const ents = async () => ((await getDoc()).features.filter((f) => f.type === 'sketch').pop() || { entities: [] }).entities.length;
    await p.keyboard.press('l'); await p.waitForTimeout(150);
    await p.mouse.click(cx - 150, cy - 80); await p.mouse.click(cx + 150, cy - 80);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('l'); await p.waitForTimeout(150);
    await p.mouse.click(cx - 150, cy + 80); await p.mouse.click(cx + 150, cy + 80);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const n2 = await ents();
    await p.keyboard.press('Control+z'); await p.waitForTimeout(500);
    const n1 = await ents();
    // klik na první úsečku (výběr bez posunu)
    await p.mouse.click(cx, cy - 80); await p.waitForTimeout(400);
    await p.keyboard.press('Control+y'); await p.waitForTimeout(500);
    let n3 = await ents();
    if (n3 !== n2) { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(500); n3 = await ents(); }
    ok(n2 === 2 && n1 === 1 && n3 === 2, `QA2-12: po Zpět a kliknutí na entitu Znovu vrátí krok (entit ${n2} → ${n1} → ${n3})`);
    await p.screenshot({ path: S + 'qa212.png' });
    await p.keyboard.press('Escape');
  });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
