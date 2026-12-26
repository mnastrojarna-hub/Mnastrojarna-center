// Vlna 24, kolo 4, stopa a2 (textové cesty k ovladačům oken a panelů) – GUI s WebGL (swiftshader):
//  ZO-015     zobraz perspektiva / pravoúhlá → stavový řádek i 3D okno (data-projection, data-projection-gl), uloží se
//  ZO-018     zobraz pozadí grafit / modré → Nastavení (bg), položka nabídky Pozadí aktivní
//  ZO-019     zobraz myš solidworks / zw3d → nápověda myši ve stavovém řádku, Nastavení (mouse)
//  NA-003     filtr plocha / filtr vše → tlačítko pásu „Filtr: Plocha“
//  TV-035     vyber F3 + smazat výběr → prvek Odstranit plochu (jako tlačítko Smazat)
//  CAT-002…6  katalog hledat / kategorie / oblíbené přidat|odebrat / nedávné – sdílí oblíbené a nedávné s oknem Normálie
//  KEY-039    skica 24 × 12 s kótou odsazenou nad obrys: pravé tlačítko → Zobrazit vše → hodnota 24 je na plátně
//  SK-BG-001…4 podklad textem nad podkladem vloženým ve skicáři: kalibrovat, posun, převést (PDF), strana, odebrat
// Spuštění: E2E_BASE=http://localhost:3808 node e2e/cad-w24r4-a2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

const docOf = (name, features) => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features });
const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' };
// obrys 24 × 12 a kóta horní úsečky s hodnotou 20 mm nad obrysem (nález KEY-039)
const SK = {
  id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 },
  entities: [
    { id: 'e1', type: 'line', a: [0, 0], b: [24, 0] },
    { id: 'e2', type: 'line', a: [24, 0], b: [24, 12] },
    { id: 'e3', type: 'line', a: [24, 12], b: [0, 12] },
    { id: 'e4', type: 'line', a: [0, 12], b: [0, 0] },
  ],
  constraints: [],
  dims: [{ id: 'd1', type: 'length', refs: [{ e: 'e3', k: 'self' }], value: 24, driving: true, offset: [0, 20] }],
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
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
  const load = async (name, features) => { await p.keyboard.press('Escape').catch(() => {}); await run(JSON.stringify(docOf(name, features))); await p.waitForTimeout(1500); await idle(); };
  const settings = () => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('mn-cad-settings-v2') || '{}'); } catch { return {}; } });
  const ls = (k) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, k);
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };

  // ── ZO-015 / ZO-018 / ZO-019: volby karty Zobrazení textem (s WebGL) ──
  await step('zobraz', async () => {
    await load('Zobrazeni', [BOX]);
    ok((await p.locator('[data-gl-host]').count()) === 1, '3D okno běží ve WebGL (data-gl-host)');
    const proj = () => p.evaluate(() => [document.querySelector('[data-projection]')?.getAttribute('data-projection'), document.querySelector('[data-projection-gl]')?.getAttribute('data-projection-gl')]);
    let log = await run('zobraz perspektiva');
    await p.waitForTimeout(400);
    let pr = await proj();
    ok(pr[0] === 'persp' && pr[1] === 'persp' && (await settings()).ortho === false, `ZO-015: zobraz perspektiva → stavový řádek ${pr[0]}, 3D okno ${pr[1]} (${log.split('\n')[0]})`);
    ok(/✓ promítání: perspektiva/.test(log), `ZO-015: protokol „${log.split('\n')[0]}“`);
    log = await run('zobraz pravoúhlá');
    await p.waitForTimeout(400);
    pr = await proj();
    ok(pr[0] === 'ortho' && pr[1] === 'ortho' && (await settings()).ortho === true, `ZO-015: zobraz pravoúhlá → ${pr.join(' / ')} · Nastavení ortho=true`);
    await p.screenshot({ path: S + 'zobraz-pravouhla.png' });
    // pozadí
    log = await run('zobraz pozadí grafit');
    await p.waitForTimeout(300);
    ok((await settings()).bg === 'dark' && /✓ pozadí 3D okna: Grafit/.test(log), `ZO-018: zobraz pozadí grafit → Nastavení bg=${(await settings()).bg} (${log.split('\n')[0]})`);
    await p.screenshot({ path: S + 'zobraz-pozadi-grafit.png' });
    const bad = await run('zobraz pozadí fialové');
    ok(/✗/.test(bad) && /modré \| světlé \| grafit \| bílé/.test(bad) && (await settings()).bg === 'dark', `ZO-018: neznámá volba = ✗ s volbami, nic se nezmění (${bad.split('\n')[0].slice(0, 90)})`);
    await run('zobraz pozadí modré');
    ok((await settings()).bg === 'blue', 'ZO-018: zobraz pozadí modré vrátí výchozí');
    // myš
    const hint = () => p.locator('[data-mouse-hint]').first().textContent();
    const h0 = await hint();
    log = await run('zobraz myš solidworks');
    await p.waitForTimeout(300);
    const h1 = await hint();
    ok((await settings()).mouse === 'solidworks' && h1 !== h0, `ZO-019: zobraz myš solidworks → Nastavení mouse=solidworks, nápověda „${h1}“`);
    log = await run('zobraz myš zw3d');
    await p.waitForTimeout(300);
    ok((await settings()).mouse === 'zw3d' && (await hint()) === h0, `ZO-019: zobraz myš zw3d vrátí nápovědu „${await hint()}“`);
  });

  // ── NA-003: filtr výběru ──
  await step('filtr', async () => {
    // tlačítko Filtr je na kartě Nástroje
    await p.getByRole('button', { name: 'Nástroje', exact: true }).first().click().catch(() => {});
    await p.waitForTimeout(300);
    const btn = () => p.locator('[data-ribbon] button[aria-label^="Filtr:"]').first();
    const before = await btn().getAttribute('aria-label').catch(() => '');
    let log = await run('filtr plocha');
    await p.waitForTimeout(300);
    const lab = await p.locator('[data-ribbon] button[aria-label^="Filtr: Plocha"]').count();
    ok(lab >= 1 && /✓ filtr výběru: Plocha/.test(log), `NA-003: filtr plocha → tlačítko „Filtr: Plocha“ (předtím ${before}; ${log.split('\n')[0]})`);
    log = await run('filtr');
    ok(/= filtr výběru: Plocha · okno vybírá i skryté: ne/.test(log), `NA-003: filtr (výpis) „${log.split('\n')[0]}“`);
    const asmOnly = await run('filtr komponenta');
    ok(/✗/.test(asmOnly) && /jen v sestavě/.test(asmOnly), `NA-003: filtr komponenta v dílu ✗ (${asmOnly.split('\n')[0].slice(0, 80)})`);
    await run('filtr vše');
    await p.waitForTimeout(300);
    ok((await p.locator('[data-ribbon] button[aria-label^="Filtr: Vše"]').count()) >= 1, `NA-003: filtr vše vrátí „Filtr: Vše“ (${await btn().getAttribute('aria-label').catch(() => '')})`);
    await p.getByRole('button', { name: 'Tvorba', exact: true }).first().click().catch(() => {});
  });

  // ── TV-035: smazat výběr (tlačítko Smazat nad vybranou plochou) ──
  await step('smazat', async () => {
    await load('Smazat', [BOX]);
    const empty = await run('smazat výběr');
    ok(/✗/.test(empty) && /výběr je prázdný/.test(empty), `TV-035: prázdný výběr ✗ s návodem (${empty.split('\n')[0].slice(0, 80)})`);
    await run('vyber F3');
    await p.waitForTimeout(400);
    const log = await run('smazat výběr');
    await p.waitForTimeout(1200); await idle();
    const d = await getDoc();
    const df = d.features.find((f) => f.type === 'deleteFace');
    ok(!!df && JSON.stringify(df.faces) === '[2]', `TV-035: vyber F3 + smazat výběr → prvek Odstranit plochu ${df && JSON.stringify(df.faces)} (${log.split('\n')[0]})`);
    await p.screenshot({ path: S + 'smazat-vyber.png' });
  });

  // ── CAT-002…006: katalog normálií textem (oblíbené a nedávné sdílí s oknem Normálie) ──
  await step('katalog', async () => {
    let log = await run('katalog hledat m8x30');
    ok(/✓ katalog „m8x30“/.test(log) && /id iso4762/.test(log), `CAT-002: katalog hledat m8x30 (${log.split('\n').slice(0, 2).join(' | ').slice(0, 120)})`);
    log = await run('katalog kategorie');
    ok(/✓ katalog: \d+ kategorií/.test(log), `CAT-006: katalog kategorie (${log.split('\n')[0]})`);
    log = await run('katalog kategorie ložiska');
    ok(/✓ kategorie „Ložiska“: \d+ rodin/.test(log), `CAT-006: katalog kategorie ložiska (${log.split('\n')[0]})`);
    log = await run('katalog oblíbené přidat ISO 4762');
    ok(/přidána rodina/.test(log) && ((await ls('mn-cad-lib-fav')) || []).includes('iso4762'), `CAT-003: oblíbené přidat → úložiště okna Normálie ${JSON.stringify(await ls('mn-cad-lib-fav'))}`);
    log = await run('katalog oblíbené');
    ok(/✓ oblíbené rodiny: 1/.test(log) && /id iso4762/.test(log), `CAT-004: katalog oblíbené (${log.split('\n')[0]})`);
    await load('Katalog', [BOX]);
    log = await run('normálie M8x30');
    await p.waitForTimeout(800); await idle();
    log = await run('katalog nedávné');
    ok(/✓ nedávno použité/.test(log) && /M8×30/.test(log), `CAT-005: katalog nedávné po normálie M8x30 (${log.split('\n').slice(0, 2).join(' | ').slice(0, 120)})`);
    log = await run('katalog oblíbené odebrat iso4762');
    ok(/odebrána rodina/.test(log) && !((await ls('mn-cad-lib-fav')) || []).includes('iso4762'), 'CAT-003: oblíbené odebrat');
  });

  // ── KEY-039: Zobrazit vše ve skice zahrne hodnotu kóty ──
  await step('key039', async () => {
    await load('Kota', [SK]);
    await p.getByText('Skica 1', { exact: true }).first().dblclick().catch(() => {});
    const opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 }).then(() => true, () => false);
    ok(opened, 'KEY-039: Skica 1 otevřená ve skicáři');
    await p.waitForTimeout(600);
    const cv = p.locator('[data-sketch-canvas]');
    const labelIn = async () => p.evaluate(() => {
      const svg = document.querySelector('[data-sketch-canvas]');
      const r = svg.getBoundingClientRect();
      const t = [...svg.querySelectorAll('text')].find((x) => /^24([,.]0+)?$/.test((x.textContent || '').trim()));
      if (!t) return { found: false };
      const q = t.getBoundingClientRect();
      return { found: true, inside: q.top >= r.top && q.bottom <= r.bottom && q.left >= r.left && q.right <= r.right, top: Math.round(q.top - r.top), h: Math.round(r.height) };
    });
    // přiblížit, až hodnota kóty odjede z plátna (jako po soustředění jen na geometrii)
    const bx = await cv.boundingBox();
    const view0 = await cv.getAttribute('data-view');
    const [, cy0, sc0] = view0.split(' ').map(Number);
    const mid = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 - (6 - cy0) * sc0 };
    await p.mouse.move(mid.x, mid.y);
    for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(60); }
    await p.waitForTimeout(300);
    const zoomed = await labelIn();
    ok(zoomed.found === false || zoomed.inside === false, `KEY-039: po přiblížení je hodnota 24 mimo plátno (${JSON.stringify(zoomed)})`);
    // pravé tlačítko do volné oblasti (bod plátna ≥ 40 px od všech úseček obrysu, raději vně obrysu) → Zobrazit vše
    const [zcx, zcy, zsc, zw, zh] = (await cv.getAttribute('data-view')).split(' ').map(Number);
    const segs = SK.entities.map((e) => [e.a, e.b]);
    const dSeg = (q, [a, c]) => { const dx = c[0] - a[0]; const dy = c[1] - a[1]; const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
    let free = null;
    for (let y = 40; y < zh - 40 && !free; y += 20) for (let x = 40; x < zw - 40; x += 20) {
      const q = [zcx + (x - zw / 2) / zsc, zcy - (y - zh / 2) / zsc];
      const outside = q[0] < 0 || q[0] > 24 || q[1] < 0 || q[1] > 12;
      if (outside && Math.min(...segs.map((s) => dSeg(q, s))) * zsc >= 40) { free = { x, y }; break; }
    }
    free = free || { x: zw / 2, y: zh / 2 };
    await p.mouse.click(bx.x + free.x, bx.y + free.y, { button: 'right' });
    const item = p.getByText('Zobrazit vše', { exact: true }).first();
    await item.waitFor({ timeout: 4000 });
    await item.click();
    await p.waitForTimeout(400);
    const after = await labelIn();
    const [cx, cy, sc, w, h] = (await cv.getAttribute('data-view')).split(' ').map(Number);
    const yLabel = h / 2 - (32 - cy) * sc; // popisek kóty v mm [12; 32] → px plátna
    const yBottom = h / 2 - (0 - cy) * sc;
    ok(after.found && after.inside, `KEY-039: po Zobrazit vše je hodnota 24 celá na plátně (${JSON.stringify(after)})`);
    ok(yLabel > 9 && yBottom < h, `KEY-039: pohled zahrnuje obrys i kótu (popisek y=${yLabel.toFixed(0)} px, spodní hrana y=${yBottom.toFixed(0)} px z ${h}, cx=${cx}, měřítko ${sc.toFixed(2)})`);
    await p.screenshot({ path: S + 'key039-zobrazit-vse.png' });
    ok(near(cx, 12, 0.5), `KEY-039: střed pohledu na ose obrysu (cx=${cx.toFixed(2)})`);
    await p.keyboard.press('Escape').catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ── SK-BG-001…004: podklad skici textem ──
  await step('podklad', async () => {
    const finish = p.getByRole('button', { name: /Dokončit skicu|Hotovo/ }).first();
    if (await finish.isVisible().catch(() => false)) await finish.click().catch(() => {});
    await run('nový díl Podklad');
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Tvorba', exact: true }).click().catch(() => {});
    await p.getByRole('button', { name: /^Skica/ }).first().click().catch(() => {});
    await p.getByRole('button', { name: /Rovina XY/ }).click({ timeout: 4000 }).catch(() => {});
    let opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false);
    if (!opened) { await p.keyboard.press('s'); opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 6000 }).then(() => true, () => false); }
    ok(opened, 'SK-BG: nová skica otevřená');
    const ul = async () => { const d = await getDoc(); const s = d.features.filter((f) => f.type === 'sketch').pop() || {}; return { u: (d.underlays || {})[s.id] || null, s, d }; };
    const none = await run('podklad');
    ok(/nemá podklad/.test(none), `SK-BG: podklad bez podkladu → „${none.split('\n')[0]}“`);
    // obrázek 400 × 200 px se značkami v x = 50 a 350 px (300 px od sebe)
    const png = Buffer.from((await p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 200); g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(50, 100); g.lineTo(350, 100); g.moveTo(50, 80); g.lineTo(50, 120); g.moveTo(350, 80); g.lineTo(350, 120); g.stroke();
      return c.toDataURL('image/png');
    })).split(',')[1], 'base64');
    await p.setInputFiles('[data-sketch-underlay-file]', { name: 'podklad.png', mimeType: 'image/png', buffer: png });
    await p.waitForSelector('[data-sketch-underlay-img]', { timeout: 15000 }).catch(() => {});
    let { u } = await ul();
    ok(!!u && u.w === 400, `SK-BG: podklad vložen ve skicáři (${u && u.w}×${u && u.h} px)`);
    let log = await run('podklad');
    ok(/podklad.*podklad\.png/i.test(log), `SK-BG: podklad (výpis) „${log.split('\n')[0].slice(0, 110)}“`);
    // SK-BG-001: kalibrace dvěma body (pixely obrázku) na skutečnou vzdálenost
    log = await run('podklad kalibrovat px 50 100 px 350 100 délka 30');
    await p.waitForTimeout(300);
    ({ u } = await ul());
    ok(u && near(u.mmPerPx, 0.1, 1e-9), `SK-BG-001: kalibrace 300 px = 30 mm → ${u && u.mmPerPx} mm/px (${log.split('\n')[0].slice(0, 100)})`);
    // SK-BG-002: posun
    const x0 = u.x; const y0 = u.y;
    log = await run('podklad posun 5 -2');
    await p.waitForTimeout(300);
    ({ u } = await ul());
    ok(u && near(u.x - x0, 5, 1e-9) && near(u.y - y0, -2, 1e-9), `SK-BG-002: podklad posun 5 -2 → střed [${u && u.x}; ${u && u.y}]`);
    await p.screenshot({ path: S + 'podklad-text.png' });
    // SK-BG-004: převod čar jen u PDF – u obrázku ✗ s vysvětlením
    const imgConv = await run('podklad převést');
    ok(/✗/.test(imgConv) && /je obrázek, ne stránka PDF/.test(imgConv), `SK-BG-004: převést nad obrázkem ✗ (${imgConv.split('\n')[0].slice(0, 90)})`);
    // PDF s čarou, obdélníkem a kružnicí (2 strany)
    const { jsPDF } = require('jspdf');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    pdf.setLineWidth(0.3); pdf.line(20, 20, 120, 20); pdf.rect(30, 100, 50, 30); pdf.circle(200, 60, 25);
    pdf.addPage(); pdf.line(10, 10, 60, 10);
    await p.setInputFiles('[data-sketch-underlay-file]', { name: 'vykres.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) });
    await p.waitForFunction(() => Object.values(window.mncad.getDocument().underlays || {}).some((x) => x.page), null, { timeout: 60000 }).catch(() => {});
    ({ u } = await ul());
    ok(u && u.page === 1 && u.pages === 2, `SK-BG: PDF vloženo (strana ${u && u.page} z ${u && u.pages})`);
    const n0 = (await ul()).s.entities.length;
    log = await run('podklad převést');
    await p.waitForTimeout(500);
    const s1 = (await ul()).s;
    const added = s1.entities.slice(n0);
    ok(added.length === 3 && added.some((e) => e.type === 'circle' && near(e.r, 25, 0.05)) && added.some((e) => e.type === 'line'), `SK-BG-004: podklad převést → ${added.length} entit (${added.map((e) => e.type).join(', ')}; ${log.split('\n')[0].slice(0, 90)})`);
    log = await run('podklad strana 2');
    await p.waitForFunction(() => Object.values(window.mncad.getDocument().underlays || {}).some((x) => x.page === 2), null, { timeout: 30000 }).catch(() => {});
    ({ u } = await ul());
    ok(u && u.page === 2, `SK-BG: podklad strana 2 → strana ${u && u.page} (${log.split('\n')[0].slice(0, 80)})`);
    const tooFar = await run('podklad strana 5');
    ok(/✗/.test(tooFar) && /PDF má 2 stran/.test(tooFar), `SK-BG: podklad strana 5 ✗ (${tooFar.split('\n')[0].slice(0, 80)})`);
    // SK-BG-003: odebrat
    log = await run('podklad odebrat');
    await p.waitForTimeout(400);
    const fin = await ul();
    ok(!fin.u && (await p.locator('[data-sketch-underlay-img]').count()) === 0, `SK-BG-003: podklad odebrat → doc.underlays bez podkladu, obrázek zmizel (${log.split('\n')[0].slice(0, 80)})`);
    await p.screenshot({ path: S + 'podklad-odebran.png' });
  });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
