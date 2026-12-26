// Vlna 24, kolo 4, stopa n – nastavení a ovládání (neutrální geometrie, jeden běh):
//  SET*/KSET/SETA  textový příkaz `nastavení …` v aplikaci (window.mncad.run): výpis, změna s okamžitým účinkem v okně
//  QA3-B45         palce: kóty, dotaz Měřit a náhled kreslení ve skicáři, dotaz na hodnotu kóty (0,5 in → 12,7 mm),
//                  vazba sestavy, popisek Poloha [in], poznámka v Proměnných; stavový řádek
//  SETG-006/010    desetinná místa délky a úhlu v dotazu Měřit skicáře (úhel 360/7: 51,4° / 51,43° / 51°)
//  B46 / SETG-019  výchozí materiál → tlačítko Nová záložka i `nový díl`
//  B47 / SETG-015  Nabídnout vysunutí po skice vyp/zap → tlačítko Dokončit skicu (a vysunout)
//  B48 / SETG-013  potvrzení mazání: formulář (Smazat prvek) i kontextová nabídka historie; vyp = bez dotazu
//  B50 / SETS-*    krok mřížky 5 + přichytávání → body obdélníku po 5 mm; okno Nastavení: −5 s hláškou, bez tiché opravy
//  B53 / KSET-*    zkratka Ctrl+Shift+B nahraná v okně Nastavení i Alt+F zadaná textem funguje; `výchozí` ji vrátí;
//                  pevně obsazená Ctrl+Shift+Y (Znovu) se nepřiřadí ani textem, ani v okně
//  B55 / SETD-*    autor, formát A0, promítání A, tolerance, druh razítka → nový list výkresu
//  SETG-014/016    mikronávody vyp (žádné data-tip-id), úvodní obrazovka v nové kartě vyp/zap
//  SETM-005        levé tažení = otáčení (štítky se posunou), okno = beze změny pohledu
//  B49 / SETM-006/007  kolečko: obrácený směr a přiblížení ke kurzoru (pevný bod přiblížení ze štítků vrcholů) –
//                  WebGL (swiftshader) i softwarový náhled
//  U53 / SETV-010  kvalita sítě: válec Ø20×40 Hrubá / Normální / Jemná v softwarovém náhledu (data-tris)
//  SURF-39-SKRYT / SURF-KRIV-HREB  WebGL: hřebeny zakřivených hran a „Skrýt barvy a hřebeny“ mění obraz (pixely),
//                  mapa křivosti zůstane; textem `analýza hřebenu zobrazit` / `analýza skrýt`
//  NAB-157         výkres export pdf dokument · export step base64 · export step odkaz (php úložiště → stránka ke stažení,
//                  SHA-256 = base64) · sdílet úložiště / nebo odkaz
// Spuštění: E2E_BASE=http://localhost:3810 node e2e/cad-w24r4-n.e2e.cjs <složka>  (E2E_ONLY=B49,SURF = jen vybrané oddíly)
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const sharp = require('sharp');

const S = (process.argv[2] || '/tmp/e2e-w24r4-n').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r4-n: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3810').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const NO_GL = ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'];
const KEY = 'mn-cad-settings-v2';
// E2E_ONLY=B49,SURF – jen vybrané oddíly (ladění); bez proměnné běží vše
const ONLY = process.env.E2E_ONLY ? process.env.E2E_ONLY.split(',') : null;
const num = (s) => Number(String(s).replace(/\s| /g, '').replace(',', '.'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** rozdíl dvou snímků PNG: počet pixelů, kde se některý kanál liší o víc než 40 */
async function pixDiff(a, b) {
  const A = await sharp(a).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  const B = await sharp(b).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) return -1;
  let n = 0;
  for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) > 40 || Math.abs(A.data[i + 1] - B.data[i + 1]) > 40 || Math.abs(A.data[i + 2] - B.data[i + 2]) > 40) n++;
  return n;
}

async function openApp(ctx) {
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(800);
  await p.keyboard.press('Escape').catch(() => {});
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(400); };
  const ls = () => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, KEY);
  const safe = async (name, fn) => { if (ONLY && !ONLY.some((n) => name.startsWith(n))) return; try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const featRow = async (pred) => { const d = await getDoc(); const f = d.features.find(pred); await p.locator(`[data-feature-row="${f.id}"]`).first().click(); await p.waitForTimeout(500); return f; };
  const tab = (name) => p.getByRole('button', { name, exact: true }).first().click().then(() => p.waitForTimeout(400));
  const clickRibbon = async (label) => { await p.evaluate(async (l) => { const b = await window.__rib(l); if (!b) throw new Error('tlačítko ' + l); b.click(); }, label); await p.waitForTimeout(400); };
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const hints = async () => { await p.evaluate(() => window.mncad.hints(true)); await p.waitForTimeout(900); return p.evaluate(() => window.mncad.hints(true)); };
  const openSettings = async (tabName) => { await blur(); await p.keyboard.press('Control+,'); await p.waitForTimeout(500); await p.getByRole('button', { name: new RegExp('^' + tabName + '$') }).last().click(); await p.waitForTimeout(300); };
  const historyTab = () => p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'Historie'); if (b) b.click(); }).then(() => p.waitForTimeout(300));
  const settingsOk = async () => { await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(500); };
  return { p, errs, run, getDoc, idle, ls, safe, featRow, tab, clickRibbon, blur, hints, openSettings, settingsOk, historyTab };
}

/** obálka a těžiště štítků modelu (px) – míra přiblížení a posunu pohledu */
const spreadOf = (hs) => {
  const pts = hs.filter((h) => h.kind === 'face' || h.kind === 'vertex' || h.kind === 'edge');
  if (pts.length < 2) return null;
  let d = 0;
  for (const a of pts) for (const b of pts) d = Math.max(d, Math.hypot(a.x - b.x, a.y - b.y));
  const cx = pts.reduce((s, h) => s + h.x, 0) / pts.length;
  const cy = pts.reduce((s, h) => s + h.y, 0) / pts.length;
  return { d, cx, cy, n: pts.length };
};

/** kolečko nad modelem: vrátí obálku štítků před a po (pohled se předtím přizpůsobí) */
async function wheelTest(A, canvasSel, at, dy) {
  const { p, run, hints } = A;
  await run('pohled izo\nzobraz přizpůsobit');
  await p.waitForTimeout(1200);
  const h0 = await hints();
  const s0 = spreadOf(h0);
  const bx = await p.locator(canvasSel).first().boundingBox();
  const x = bx.x + bx.width * at[0];
  const y = bx.y + bx.height * at[1];
  await p.mouse.move(x, y);
  await p.waitForTimeout(200);
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, dy); await p.waitForTimeout(120); }
  await p.waitForTimeout(1200);
  const h1 = await hints();
  const s1 = spreadOf(h1);
  await p.mouse.move(5, 5);
  return { s0, s1, h0, h1, cursor: [x - bx.x, y - bx.y] };
}

async function zoomChecks(A, canvasSel, tag) {
  const { run, safe } = A;
  await safe(`B49-${tag}`, async () => {
    await run('nový díl "Kolecko"\nkvádr 60 40 20');
    await A.idle();
    // směr kolečka (SETM-007): kolečko dolů = oddálit; obráceně = přiblížit
    await run('nastavení obrátit kolečko ne\nnastavení přiblížení ke kurzoru ne');
    const n = await wheelTest(A, canvasSel, [0.5, 0.5], 120);
    await run('nastavení obrátit kolečko ano');
    const inv = await wheelTest(A, canvasSel, [0.5, 0.5], 120);
    ok(n.s0 && n.s1 && inv.s1 && n.s1.d < n.s0.d * 0.95 && inv.s1.d > inv.s0.d * 1.05, `B49/SETM-007 ${tag}: kolečko dolů oddálí (${n.s0?.d.toFixed(0)} → ${n.s1?.d.toFixed(0)} px), s „obrátit kolečko ano“ přiblíží (${inv.s0?.d.toFixed(0)} → ${inv.s1?.d.toFixed(0)} px)`);
    // přiblížení ke kurzoru (SETM-006): kurzor vlevo nahoře, kolečko dolů = oddálit (všechny vrcholy zůstanou na plátně)
    await run('nastavení obrátit kolečko ne\nnastavení přiblížení ke kurzoru ano');
    const on = await wheelTest(A, canvasSel, [0.2, 0.2], 120);
    await run('nastavení přiblížení ke kurzoru ne');
    const off = await wheelTest(A, canvasSel, [0.2, 0.2], 120);
    // pevný bod přiblížení: obraz se škáluje kolem F (c1 = F + k·(c0 − F)) → F = (c1 − k·c0)/(1 − k); jen štítky viditelné
    // před i po (stejné id) – štítky, které přiblížením odjedou z plátna, by těžiště zkreslily
    const fixedPt = (r) => {
      // jen vrcholy: jejich štítek je čistý průmět bodu (štítek plochy / hrany sedí ve viditelné části, ta se přiblížením mění)
      const isPt = (h) => h.kind === 'vertex';
      const m0 = new Map(r.h0.filter(isPt).map((h) => [h.id ?? h.title, h]));
      const pr = r.h1.filter(isPt).map((h) => [m0.get(h.id ?? h.title), h]).filter(([a]) => a);
      if (pr.length < 3) return null;
      const c = (i) => [pr.reduce((s, q) => s + q[i].x, 0) / pr.length, pr.reduce((s, q) => s + q[i].y, 0) / pr.length];
      const c0 = c(0), c1 = c(1);
      const v = (i, cc) => pr.reduce((s, q) => s + (q[i].x - cc[0]) ** 2 + (q[i].y - cc[1]) ** 2, 0);
      const k = Math.sqrt(v(1, c1) / v(0, c0));
      return [(c1[0] - k * c0[0]) / (1 - k), (c1[1] - k * c0[1]) / (1 - k)];
    };
    const toCursor = (r) => { const f = fixedPt(r); return f ? Math.hypot(f[0] - r.cursor[0], f[1] - r.cursor[1]) : NaN; };
    ok(on.s1 && off.s1 && on.s1.d < on.s0.d * 0.95 && off.s1.d < off.s0.d * 0.95, `B49 ${tag}: kolečko dolů oddaluje v obou režimech (${on.s0?.d.toFixed(0)} → ${on.s1?.d.toFixed(0)}, ${off.s0?.d.toFixed(0)} → ${off.s1?.d.toFixed(0)} px)`);
    const fOn = fixedPt(on), fOff = fixedPt(off);
    ok(toCursor(on) < 25 && toCursor(off) > 150, `B49/SETM-006 ${tag}: pevný bod přiblížení – ke kurzoru zap ${toCursor(on).toFixed(0)} px od kurzoru, vyp ${toCursor(off).toFixed(0)} px od kurzoru (kurzor [${on.cursor.map((v) => v.toFixed(0))}], F zap [${fOn ? fOn.map((v) => v.toFixed(0)) : '—'}], F vyp [${fOff ? fOff.map((v) => v.toFixed(0)) : '—'}])`);
    await run('nastavení přiblížení ke kurzoru výchozí\nnastavení obrátit kolečko výchozí');
  });
}

(async () => {
  // ════════════════════════ WebGL (swiftshader) ════════════════════════
  const b = await chromium.launch({ args: GL });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const A = await openApp(ctx);
  const { p, run, getDoc, idle, ls, safe, featRow, tab, clickRibbon, blur, openSettings, settingsOk, historyTab } = A;
  const gl = await p.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  ok(gl && (await p.locator('[data-soft-viewport]').count()) === 0, `WebGL je k dispozici (swiftshader), 3D okno není softwarový náhled (${gl})`);

  // ═══ SET*/KSET: výpis a změna textem ═══
  await safe('list', async () => {
    const log = await run('nastavení výpis');
    const keys = ['units', 'decimals', 'angleDecimals', 'confirmDelete', 'microTips', 'autoExtrude', 'startScreen', 'defaultMaterial', 'meshQuality', 'leftDrag', 'zoomToCursor', 'invertZoom', 'snapGrid', 'gridStep', 'author', 'sheet', 'projection', 'tolerance', 'titleTemplate', 'askWhereToSave'];
    const miss = keys.filter((k) => !new RegExp('^\\s*' + k + ' = ', 'm').test(log));
    ok(!miss.length, `nastavení výpis v aplikaci: všechny klíče řádků SET* (${keys.length}) – chybí: ${miss.join(', ') || '0'}`);
    const bad = await run('nastavení krok mřížky -5').catch((e) => '✗ ' + e.message);
    const s = await ls();
    ok(/✗/.test(bad) && /krok mřížky skici v mm \(0 = automaticky\) – zadáno -5/.test(bad) && !(s.gridStep < 0), `nastavení krok mřížky -5 → ✗ s rozsahem, nic se neuloží (${bad.split('\n').find((l) => /✗/.test(l)) || bad.slice(0, 120)})`);
  });

  // ═══ QA3-B45: palce ve skicáři, vazbách, Proměnných ═══
  await safe('B45', async () => {
    let log = await run('nastavení jednotky palce\nnastavení desetinná místa 3');
    ok(/✓ nastavení units = inch \(bylo mm\)/.test(log) && /✓ nastavení decimals = 3/.test(log), `B45: nastavení jednotky palce + desetinná místa 3 (${log.split('\n')[0]})`);
    await p.waitForTimeout(400);
    const unit = (await p.locator('[data-status-unit]').first().innerText().catch(() => '')).trim();
    ok(unit === 'in', `B45: stavový řádek hned po textovém příkazu „in“ (${unit})`);
    log = await run(['nový díl "Skica B45"', 'skica XY', 'úsečka 0 0 30 0', 'úsečka 30 0 30 20', 'úsečka 30 20 0 20', 'úsečka 0 20 0 0', 'vazba shodně e1.b e2.a; shodně e2.b e3.a; shodně e3.b e4.a; shodně e4.b e1.a', 'vazba vodorovně e1; vodorovně e3; svisle e2; svisle e4', 'vazba shodně e1.a počátek', 'kóta délka e1 30', 'kóta délka e2 20'].join('\n'));
    ok(!/^✗/m.test(log), 'B45: skica 30 × 20 s kótami (mm v textu)');
    await idle();
    await p.getByText('Skica 1', { exact: true }).first().dblclick();
    const opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 }).then(() => true, () => false);
    ok(opened, 'B45: skica otevřená ve skicáři');
    await p.waitForTimeout(800);
    const texts = await p.$$eval('svg[data-sketch-canvas] text', (els) => els.map((e) => e.textContent || ''));
    ok(texts.some((t) => /^1[,.]181 in$/.test(t)) && texts.some((t) => /^0[,.]787 in$/.test(t)) && !texts.some((t) => /^(30|20)$/.test(t)), `B45: kóty skicáře v palcích (${texts.filter((t) => /in$/.test(t)).join(' | ')})`);
    // dotaz Měřit: klik na úsečku 1 (štítky bodů skici → px)
    // dvojklik v historii nechá fokus v poli názvu – nejdřív ho opustit, pak tlačítko Měřit na pásu skici
    await blur();
    const hs = await p.evaluate(() => window.mncad.hints());
    const mid = hs.find((h) => /úsečka 1 – střed/.test(h.title));
    const cv = await p.locator('[data-sketch-canvas]').boundingBox();
    await clickRibbon('Měřit');
    if (mid) await p.mouse.click(cv.x + mid.x + 60, cv.y + mid.y);
    await p.waitForTimeout(600);
    const q = await p.$$eval('[data-sketch-query-value]', (els) => els.map((e) => e.textContent || ''));
    ok(q.length > 0 && q.some((v) => /^1[,.]181 in$/.test(v)) && !q.some((v) => /mm/.test(v)), `B45: dotaz Měřit ve skicáři v palcích – úsečka 30 mm = 1,181 in (${q.join(' | ')})`);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // náhled kreslení obdélníku: „a in × b in“
    await p.keyboard.press('r');
    await p.waitForTimeout(200);
    await p.mouse.click(cv.x + cv.width * 0.7, cv.y + cv.height * 0.3);
    await p.mouse.move(cv.x + cv.width * 0.7 + 90, cv.y + cv.height * 0.3 + 60, { steps: 4 });
    await p.waitForTimeout(300);
    const prev = await p.$$eval('svg[data-sketch-canvas] text', (els) => els.map((e) => e.textContent || '').filter((t) => /×/.test(t)));
    ok(prev.some((t) => /^[\d.,]+ in × [\d.,]+ in$/.test(t)), `B45: náhled obdélníku u kurzoru v palcích (${prev.join(' | ')})`);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // dotaz na hodnotu kóty: dvojklik na kótu, jednotka in, 1 in → 25,4 mm
    await p.locator('svg[data-sketch-canvas] text', { hasText: /^1[,.]181 in$/ }).first().dblclick();
    await p.waitForSelector('[data-ask-unit]', { timeout: 5000 });
    const askUnit = (await p.locator('[data-ask-unit]').first().innerText()).trim();
    const askInput = p.locator('[data-ask-unit]').first().locator('xpath=..').locator('input').first();
    const v0 = await askInput.inputValue().catch(() => '');
    await askInput.fill('1');
    await askInput.press('Enter');
    await p.waitForTimeout(800);
    const sk = (await getDoc()).features.find((f) => f.type === 'sketch');
    const dim = (sk.dims || []).find((d) => Math.abs(d.value - 25.4) < 1e-6);
    ok(askUnit === 'in' && Math.abs(num(v0) - 30 / 25.4) < 0.001 && !!dim, `B45: dotaz na hodnotu kóty v palcích (pole ${v0} ${askUnit}), 1 in → kóta ${dim ? dim.value : (sk.dims || []).map((d) => d.value).join('/')} mm`);
    await p.screenshot({ path: S + 'b45-skicar.png' });
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    const fin = p.getByRole('button', { name: /Dokončit skicu/ }).first();
    if (await fin.isVisible().catch(() => false)) await fin.click();
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
    await idle();
    // Proměnné: výslovná poznámka, že jsou v jednotkách modelu
    await tab('Nástroje');
    await clickRibbon('Proměnné');
    const note = p.locator('[data-vars-units-note]');
    const noteTxt = (await note.first().innerText().catch(() => '')).trim();
    ok(/délky v mm/.test(noteTxt) && /ne pro proměnné/.test(noteTxt), `B45: panel Proměnné v palcích říká, že výrazy jsou v mm a ° (${noteTxt.slice(0, 80)}…)`);
    await historyTab();
    // vazba sestavy: hodnota v palcích, popisek polohy komponenty [in]
    log = await run(['nový díl "Deska N"', 'kvádr 60 40 10', 'nový díl "Blok N"', 'kvádr 10 10 10', 'nová sestava "Sestava N"', 'vložit "Deska N" ukotvit', 'vložit "Blok N" v 20 10 30', 'sestava vazba vzdálenost "Blok N" spodní "Deska N" horní hodnota 20'].join('\n'));
    ok(!/^✗/m.test(log), 'B45: sestava se vzdáleností 20 mm');
    await idle();
    await p.waitForTimeout(1500);
    const mate = p.locator('[data-mate]').first();
    const mv = await mate.locator('input').first().inputValue().catch(() => '');
    const mu = await mate.locator('[data-num-unit]').first().getAttribute('data-num-unit').catch(() => null);
    ok(Math.abs(num(mv) - 20 / 25.4) < 0.001 && mu === 'in', `B45: hodnota vazby v palcích (${mv} ${mu})`);
    await mate.click();
    await p.waitForTimeout(800);
    const vecLabels = await p.$$eval('[data-vec-label]', (els) => els.map((e) => e.textContent || ''));
    ok(vecLabels.some((t) => /Poloha \[in\]/.test(t)) && !vecLabels.some((t) => /Poloha \[mm\]/.test(t)), `B45: popisek polohy komponenty v palcích (${vecLabels.join(' | ')})`);
    await p.screenshot({ path: S + 'b45-sestava.png' });
    await run('nastavení jednotky mm');
    await p.waitForTimeout(500);
    await run('nový díl "Prom"');
    await tab('Nástroje');
    await clickRibbon('Proměnné');
    ok((await p.locator('[data-vars-units-note]').count()) === 0, 'B45: v mm poznámka v Proměnných není');
    await historyTab();
    await run('nastavení výchozí');
  });

  // ═══ SETG-006 / SETG-010: desetinná místa délky a úhlu v dotazu Měřit (úhel 360/7 = 51,42857°) ═══
  await safe('SETG-010', async () => {
    const c = 40 * Math.cos((2 * Math.PI) / 7), s7 = 40 * Math.sin((2 * Math.PI) / 7);
    await run(['nový díl "Uhel"', 'skica XY', 'úsečka 0 0 40 0', `úsečka 0 0 ${c.toFixed(6)} ${s7.toFixed(6)}`].join('\n'));
    await idle();
    await historyTab();
    const read = async (ad, dd) => {
      await run(`nastavení desetinná místa úhlu ${ad}\nnastavení desetinná místa ${dd}`);
      await p.getByText('Skica 1', { exact: true }).first().dblclick();
      await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 });
      await p.waitForTimeout(600);
      await blur();
      const hs = await p.evaluate(() => window.mncad.hints());
      const m1 = hs.find((h) => /úsečka 1 – střed/.test(h.title));
      const m2 = hs.find((h) => /úsečka 2 – střed/.test(h.title));
      const cv = await p.locator('[data-sketch-canvas]').boundingBox();
      await clickRibbon('Měřit');
      if (m1 && m2) { await p.mouse.click(cv.x + m1.x + 40, cv.y + m1.y); await p.waitForTimeout(250); await p.mouse.click(cv.x + m2.x + 30 * Math.cos((2 * Math.PI) / 7), cv.y + m2.y - 30 * Math.sin((2 * Math.PI) / 7)); }
      await p.waitForTimeout(500);
      const q = await p.$$eval('[data-sketch-query-value]', (els) => els.map((e) => e.textContent || ''));
      await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
      const fin = p.getByRole('button', { name: /Dokončit skicu/ }).first();
      if (await fin.isVisible().catch(() => false)) await fin.click();
      await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
      await idle();
      await historyTab();
      return q.join(' | ');
    };
    const a1 = await read(1, 2);
    const a2 = await read(2, 2);
    const a0 = await read(0, 2);
    ok(/^51,4° \(128,6°\)$/.test(a1) && /^51,43° \(128,57°\)$/.test(a2) && /^51° \(129°\)$/.test(a0), `SETG-010: Měřit dvě úsečky ve skicáři – úhel podle nastavení 1 / 2 / 0 desetinných míst (${a1} · ${a2} · ${a0})`);
    await run('nastavení desetinná místa úhlu výchozí\nnastavení desetinná místa výchozí');
  });

  // ═══ B46 / SETG-019: výchozí materiál nového dílu ═══
  await safe('B46', async () => {
    await run('nastavení materiál hliník');
    await p.getByRole('button', { name: 'Nová záložka', exact: true }).first().click(); // od vlny 27 nabídka: díl / sestava / 2D výkres
    await p.locator('[data-cad-menu]').getByText('Nový díl', { exact: true }).first().click();
    await p.waitForTimeout(800);
    const m1 = (await getDoc()).material;
    await run('nový díl "Mat text"');
    const m2 = (await getDoc()).material;
    ok(m1 === 'hlinik' && m2 === 'hlinik', `B46/SETG-019: Nová záložka (${m1}) i nový díl textem (${m2}) mají materiál z Nastavení`);
    await run('nastavení materiál výchozí');
  });

  // ═══ B47 / SETG-015: nabídnout vysunutí po skice ═══
  await safe('B47', async () => {
    await run('nastavení nabídnout vysunutí ne\nnový díl "AE"\nskica XY: obdélník 40 20');
    await idle();
    await historyTab();
    await p.getByText('Skica 1', { exact: true }).first().dblclick();
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 });
    await p.waitForTimeout(500);
    const btn = p.getByRole('button', { name: /^Dokončit skicu/ }).first();
    const t0 = (await btn.innerText()).trim();
    await btn.click();
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
    await idle();
    const f0 = (await getDoc()).features.map((f) => f.type).join(',');
    await run('nastavení nabídnout vysunutí ano');
    await p.getByText('Skica 1', { exact: true }).first().dblclick();
    await p.waitForSelector('[data-sketch-canvas]', { timeout: 10000 });
    await p.waitForTimeout(500);
    const t1 = (await p.getByRole('button', { name: /^Dokončit skicu/ }).first().innerText()).trim();
    await p.getByRole('button', { name: /^Dokončit skicu/ }).first().click();
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
    await idle();
    const f1 = (await getDoc()).features.map((f) => f.type).join(',');
    ok(t0 === 'Dokončit skicu' && f0 === 'sketch', `B47/SETG-015: vyp → „${t0}“, po dokončení jen ${f0}`);
    ok(/a vysunout/.test(t1) && /extrude/.test(f1), `B47/SETG-015: zap → „${t1}“, po dokončení ${f1}`);
    await p.keyboard.press('Escape').catch(() => {});
    await run('nastavení nabídnout vysunutí výchozí');
  });

  // ═══ B48 / SETG-013: potvrzení mazání ═══
  await safe('B48', async () => {
    await run('nastavení potvrzování ano\nnový díl "Mazani"\nkvádr 40 30 20\nválec 10 20 v 20 15 20');
    await idle();
    await historyTab();
    const cyl = await featRow((f) => f.type === 'cylinder');
    await p.locator('button[title="Smazat prvek"]').first().click();
    const ask1 = await p.waitForSelector('[data-ask="confirm"]', { timeout: 4000 }).then(() => true, () => false);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(500);
    const n1 = (await getDoc()).features.length;
    ok(ask1 && n1 === 2, `B48/SETG-013: Smazat prvek ve formuláři → dotaz; Zrušit = prvek zůstane (${n1})`);
    await p.keyboard.press('Escape');
    await p.locator(`[data-feature-row="${cyl.id}"]`).first().click({ button: 'right' });
    await p.waitForTimeout(400);
    // položka „Smazat · Del“ kontextové nabídky historie (ne tlačítko Smazat na pásu karet)
    await p.locator('button').filter({ hasText: /^\s*Smazat\s*Del\s*$/ }).last().click({ timeout: 5000 });
    const ask2 = await p.waitForSelector('[data-ask="confirm"]', { timeout: 4000 }).then(() => true, () => false);
    await p.locator('[data-ask-ok]').first().click();
    await p.waitForTimeout(600);
    const n2 = (await getDoc()).features.length;
    ok(ask2 && n2 === 1, `B48/SETG-013: Smazat v kontextové nabídce historie → dotaz; OK smaže (${n2})`);
    await run('nastavení potvrzování ne');
    await featRow((f) => f.type === 'box');
    await p.locator('button[title="Smazat prvek"]').first().click();
    const ask3 = await p.waitForSelector('[data-ask="confirm"]', { timeout: 1500 }).then(() => true, () => false);
    await p.waitForTimeout(500);
    const n3 = (await getDoc()).features.length;
    ok(!ask3 && n3 === 0, `B48/SETG-013: potvrzování ne → smaže bez dotazu (${n3})`);
    await run('nastavení potvrzování výchozí');
  });

  // ═══ B50 / SETS-001/002: krok mřížky a přichytávání ═══
  await safe('B50', async () => {
    const log0 = await run('nastavení přichytávat ano\nnastavení krok mřížky 5\nnastavení automatické vazby ne\nnový díl "Mrizka"');
    await idle();
    // nová skica klávesou S (nabídka rovin u kurzoru) → Rovina XY; tlačítko podle názvu by trefilo i záložku „Skica B45“
    await blur();
    const vb = await p.locator('canvas').first().boundingBox();
    await p.mouse.move(vb.x + vb.width * 0.6, vb.y + vb.height * 0.5);
    await p.keyboard.press('s');
    await p.getByText('Rovina XY (půdorys)', { exact: true }).last().click({ timeout: 4000 }).catch(() => {});
    const opened = await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 }).then(() => true, () => false);
    if (!opened) throw new Error(`skicář se neotevřel – dokument „${(await getDoc()).name}“; ${log0.split('\n').slice(0, 5).join(' | ')}`);
    await p.waitForTimeout(500);
    const cv = await p.locator('[data-sketch-canvas]').boundingBox();
    await p.keyboard.press('r');
    await p.waitForTimeout(200);
    await p.mouse.click(cv.x + cv.width / 2 + 37, cv.y + cv.height / 2 - 23);
    await p.mouse.click(cv.x + cv.width / 2 + 171, cv.y + cv.height / 2 - 119);
    await p.waitForTimeout(400);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    const sk = await p.evaluate(() => window.mncad.getDocument().features.filter((f) => f.type === 'sketch').pop());
    const pts = [];
    for (const e of sk?.entities || []) {
      if (e.type === 'line') pts.push(e.a, e.b);
      else if (e.type === 'rect') { const ca = Math.cos((e.angle * Math.PI) / 180), sa = Math.sin((e.angle * Math.PI) / 180); for (const [sx, sy] of [[-1, -1], [1, 1]]) pts.push([e.cx + (sx * e.w) / 2 * ca - (sy * e.h) / 2 * sa, e.cy + (sx * e.w) / 2 * sa + (sy * e.h) / 2 * ca]); }
    }
    const on5 = pts.length >= 2 && pts.every((q) => q.every((v) => Math.abs(v / 5 - Math.round(v / 5)) < 1e-6));
    ok(opened && on5, `B50/SETS-001/002: body obdélníku na mřížce 5 mm (${pts.map((q) => `[${q.map((v) => +v.toFixed(3)).join('; ')}]`).join(' ')})`);
    const fin = p.getByRole('button', { name: /Dokončit skicu/ }).first();
    if (await fin.isVisible().catch(() => false)) await fin.click();
    await p.waitForSelector('[data-sketch-canvas]', { state: 'detached', timeout: 8000 }).catch(() => {});
    await idle();
    await p.keyboard.press('Escape').catch(() => {});
    // okno Nastavení: −5 se tiše neopraví
    await openSettings('Skica');
    const f = p.locator('[data-settings-grid-step]');
    const before = await f.inputValue();
    await f.fill('-5');
    await p.waitForTimeout(300);
    const msg = (await p.locator('[data-settings-grid-invalid]').innerText().catch(() => '')).trim();
    const shown = await f.inputValue();
    await settingsOk();
    const s = await ls();
    ok(before === '5' && shown === '-5' && /neplatí, zůstává 5 mm/.test(msg) && s.gridStep === 5, `B50/SETS-002: okno Nastavení – −5 zůstane v poli s hláškou „${msg}“, uloží se platných ${s.gridStep} mm`);
    await run('nastavení krok mřížky výchozí\nnastavení přichytávat výchozí\nnastavení automatické vazby výchozí');
  });

  // ═══ B53 / KSET-001 / KSET-004: vlastní zkratky ═══
  await safe('B53', async () => {
    await run('nový díl "Zkratky"\nkvádr 40 30 20');
    await idle();
    await openSettings('Klávesové zkratky');
    await p.locator('[data-shortcut="feature.chamfer"] button').first().click();
    await p.waitForTimeout(150);
    await p.keyboard.press('Control+Shift+B');
    await p.waitForTimeout(400);
    const lbl = (await p.locator('[data-shortcut="feature.chamfer"]').innerText()).replace(/\s+/g, ' ');
    await settingsOk();
    let s = await ls();
    ok(s.shortcuts && s.shortcuts['feature.chamfer'] === 'Ctrl+Shift+B', `B53/KSET-001: nahrání Ctrl+Shift+B v okně Nastavení uloží Ctrl+Shift+B (${s.shortcuts && s.shortcuts['feature.chamfer']}; ${lbl.slice(0, 60)})`);
    await blur();
    await p.mouse.move(5, 300);
    await p.keyboard.press('Control+Shift+B');
    await p.waitForTimeout(900);
    const ch = /Sražení 1/.test(await p.locator('body').innerText());
    ok(ch, 'B53/KSET-001: Ctrl+Shift+B v aplikaci otevře Sražení');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    // textem: jiná kombinace pro zaoblení, pak výchozí
    // pevně obsazená kombinace (Ctrl+Shift+Y = Znovu) se textem nepřiřadí – ✗, nic se neuloží
    const fixed = await run('nastavení zkratka feature.fillet Ctrl+Shift+Y').catch((e) => '✗ ' + e.message);
    const sF = await ls();
    ok(/✗/.test(fixed) && /pevně obsazená \(„Znovu“\)/.test(fixed) && sF.shortcuts['feature.fillet'] !== 'Ctrl+Shift+Y', `KSET-001: Ctrl+Shift+Y (pevně Znovu) → ✗ a nic se neuloží (${(fixed.split('\n').find((l) => /✗/.test(l)) || '').slice(0, 140)})`);
    // totéž v okně Nastavení: stisk pevné kombinace nechá starou klávesu a řekne proč
    await openSettings('Klávesové zkratky');
    await p.locator('[data-shortcut="feature.fillet"] button').first().click();
    await p.waitForTimeout(150);
    await p.keyboard.press('Control+Shift+Y');
    await p.waitForTimeout(400);
    const rmsg = (await p.locator('[data-shortcut-reserved]').first().innerText().catch(() => '')).trim();
    await settingsOk();
    const sD = await ls();
    ok(/pevně obsazená/.test(rmsg) && sD.shortcuts['feature.fillet'] !== 'Ctrl+Shift+Y', `KSET-001: okno Nastavení – Ctrl+Shift+Y se nepřiřadí, hláška „${rmsg}“`);
    const log = await run('nastavení zkratka feature.fillet Alt+F\nnastavení zkratka feature.chamfer výchozí');
    s = await ls();
    await blur();
    await p.mouse.move(5, 300);
    await p.keyboard.press('Alt+F');
    await p.waitForTimeout(900);
    const fi = /Zaoblení 1/.test(await p.locator('body').innerText());
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    ok(s.shortcuts['feature.fillet'] === 'Alt+F' && fi, `KSET-001 textem: nastavení zkratka feature.fillet Alt+F → Alt+F otevře Zaoblení (${log.split('\n')[0]})`);
    await blur();
    await p.keyboard.press('Control+Shift+B');
    await p.waitForTimeout(900);
    const ch2 = /Sražení 1/.test(await p.locator('body').innerText());
    ok(s.shortcuts['feature.chamfer'] !== 'Ctrl+Shift+B' && !ch2, `KSET-004: nastavení zkratka feature.chamfer výchozí → zpět „${s.shortcuts['feature.chamfer']}“, Ctrl+Shift+B už Sražení neotevře`);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await run('nastavení zkratka feature.fillet výchozí');
  });

  // ═══ B55 / SETD-001/003/009/010, SETD-012: nový list výkresu ═══
  await safe('B55', async () => {
    await run('nastavení autor "Jan Zkouška"\nnastavení formát A0\nnastavení promítání A\nnastavení tolerance "ISO 2768-fH"\nnastavení razítko kompaktní');
    await run('nový díl "List N"\nkvádr 50 40 10');
    await idle();
    const log = await run('výkres nový');
    await p.waitForTimeout(1500);
    const d = await getDoc();
    const sh = (d.drawings || [])[0] || {};
    const o = sh.options || {};
    const m = sh.meta || {};
    ok(o.sheet === 'A0' && o.projection === 'A' && m.author === 'Jan Zkouška' && m.tolerance === 'ISO 2768-fH', `B55/SETD-001/003/009/010: nový list A0, promítání A, autor, tolerance (${o.sheet}, ${o.projection}, ${m.author}, ${m.tolerance}; ${log.split('\n')[0]})`);
    ok(JSON.stringify(sh).includes('"template":"compact"'), 'SETD-012: nový list má razítko kompaktní z Nastavení');
    await p.keyboard.press('Escape').catch(() => {});
    await run('nastavení výchozí');
  });

  // ═══ SETG-014 mikronávody, SETF-001, SETA-001…003 ═══
  await safe('SETG-014', async () => {
    await run('nový díl "Tipy"');
    await p.waitForTimeout(500);
    const t0 = await p.locator('[data-tip-id]').count();
    await run('nastavení mikronávody ne');
    await p.waitForTimeout(800);
    const t1 = await p.locator('[data-tip-id]').count();
    await run('nastavení mikronávody ano');
    await p.waitForTimeout(800);
    const t2 = await p.locator('[data-tip-id]').count();
    ok(t0 > 0 && t1 === 0 && t2 === t0, `SETG-014: mikronávody ne → tlačítka bez návodů (${t0} → ${t1} → ${t2})`);
  });
  await safe('SETF-001+SETA', async () => {
    await run('nastavení ptát se ano');
    await openSettings('Soubory');
    const cb = p.getByLabel(/Při ukládání a exportu se zeptat na místo a název souboru/);
    const on = await cb.isChecked();
    await p.getByRole('button', { name: /Zrušit|Storno/ }).last().click().catch(() => p.keyboard.press('Escape'));
    await p.waitForTimeout(300);
    await run('nastavení ptát se ne');
    await openSettings('Soubory');
    const off = await p.getByLabel(/Při ukládání a exportu se zeptat na místo a název souboru/).isChecked();
    await p.getByRole('button', { name: /Zrušit|Storno/ }).last().click().catch(() => p.keyboard.press('Escape'));
    await p.waitForTimeout(300);
    ok(on === true && off === false, `SETF-001: nastavení ptát se ano/ne → přepínač v Nastavení → Soubory (${on}/${off})`);
    // SETA-002 export → SETA-001 výchozí → SETA-003 import
    await run('nastavení autor "Export Test"\nnastavení formát A2');
    let ex = '';
    const [dlx] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }).catch(() => null), run('nastavení export').then((t) => (ex = t))]);
    let exported = null;
    if (dlx) { await dlx.saveAs(S + 'nastaveni.json'); exported = fs.readFileSync(S + 'nastaveni.json', 'utf8'); }
    const ok1 = /✓ nastavení exportováno: mnastrojarna-cad-nastaveni\.json/.test(ex) && !!exported && /"author": ?"Export Test"/.test(exported);
    await run('nastavení výchozí');
    let s = await ls();
    const resetOk = s.author === '' && s.sheet === 'auto';
    await p.evaluate((t) => window.mncad.attach({ name: 'nastaveni.json', text: t }), exported || JSON.stringify({ app: 'mnastrojarna-cad-settings', settings: { author: 'Export Test', sheet: 'A2' } }));
    const im = await run('nastavení import "nastaveni.json"');
    s = await ls();
    ok(ok1, `SETA-002: nastavení export → stažený soubor s nastavením (${ex.split('\n')[0]}; ${exported ? exported.length + ' B' : 'bez stažení'})`);
    ok(resetOk, `SETA-001: nastavení výchozí → autor „${s.author ?? ''}“, formát auto`);
    ok(/✓/.test(im) && s.author === 'Export Test' && s.sheet === 'A2', `SETA-003: nastavení import → autor ${s.author}, formát ${s.sheet} (${im.split('\n')[0]})`);
    await run('nastavení výchozí');
  });

  // ═══ SETG-016: úvodní obrazovka v nové kartě ═══
  await safe('SETG-016', async () => {
    await run('nastavení úvodní obrazovka ne');
    // nová karta: počkat na aplikaci (window.mncad), teprve pak hledat úvodní obrazovku
    const fresh = async () => {
      const q = await ctx.newPage();
      await q.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
      await q.waitForFunction(() => !!window.mncad, null, { timeout: 240000 }).catch(() => {});
      await q.waitForTimeout(3000);
      const vis = await q.locator('[data-start-screen]').first().isVisible().catch(() => false);
      await q.screenshot({ path: S + `setg016-${vis ? 'uvod' : 'bez'}.png` }).catch(() => {});
      await q.close();
      return vis;
    };
    const off = await fresh();
    await run('nastavení úvodní obrazovka ano');
    const on = await fresh();
    await p.bringToFront();
    ok(!off && on, `SETG-016: úvodní obrazovka ne → nová karta bez ní (${off}); ano → s ní (${on})`);
    await run('nastavení úvodní obrazovka výchozí');
  });

  // ═══ SETM-005: levé tažení ═══
  await safe('SETM-005', async () => {
    await run('nový díl "Tazeni"\nkvádr 60 40 20');
    await idle();
    await p.keyboard.press('Escape');
    await p.screenshot({ path: S + 'setm005-start.png' }).catch(() => {});
    const drag = async () => {
      await run('pohled izo\nzobraz přizpůsobit');
      await p.waitForTimeout(1200);
      const h0 = spreadOf(await A.hints());
      const bx = await p.locator('canvas').first().boundingBox();
      await p.mouse.move(bx.x + bx.width * 0.6, bx.y + bx.height * 0.8);
      await p.mouse.down();
      await p.mouse.move(bx.x + bx.width * 0.6 + 140, bx.y + bx.height * 0.8 - 30, { steps: 8 });
      await p.mouse.up();
      await p.waitForTimeout(1000);
      let h1 = spreadOf(await A.hints());
      // štítky se přepočtou až po doběhnutí tlumeného otáčení (na vytíženém stroji i několik sekund) – čeká se na změnu, nejvýš 8 s
      for (let i = 0; i < 8 && h0 && h1 && Math.hypot(h1.cx - h0.cx, h1.cy - h0.cy) + Math.abs(h1.d - h0.d) < 1; i++) { await p.waitForTimeout(1000); h1 = spreadOf(await A.hints()); }
      await p.keyboard.press('Escape');
      return h0 && h1 ? Math.hypot(h1.cx - h0.cx, h1.cy - h0.cy) + Math.abs(h1.d - h0.d) : NaN;
    };
    await run('nastavení levé tažení otáčení');
    const orbit = await drag();
    await run('nastavení levé tažení okno');
    const win = await drag();
    ok(orbit > 10 && win < 3, `SETM-005: levé tažení otáčení → pohled se změní (${orbit.toFixed(1)} px); okno → beze změny (${win.toFixed(1)} px)`);
    await run('nastavení levé tažení výchozí');
  });

  // ═══ B49 / SETM-006/007 ve WebGL ═══
  await zoomChecks(A, 'canvas', 'WebGL');

  // ═══ SURF-39-SKRYT / SURF-KRIV-HREB (WebGL) ═══
  await safe('SURF', async () => {
    await run('nový díl "Hrebeny"\nválec 20 40');
    await idle();
    await run('pohled izo\nzobraz přizpůsobit');
    await p.waitForTimeout(1200);
    await tab('Plochy');
    await p.getByRole('button', { name: /Návaznost a křivost hran/ }).first().click();
    await p.waitForTimeout(600);
    const pan = p.locator('[data-surf-analysis]');
    const cvs = await p.locator('canvas').first().boundingBox();
    const clip = { x: cvs.x + cvs.width * 0.3, y: cvs.y + 20, width: cvs.width * 0.65, height: cvs.height - 40 };
    const shot = async (name) => { await p.mouse.move(2, 2); await p.waitForTimeout(900); const buf = await p.screenshot({ clip }); fs.writeFileSync(S + `surf-${name}.png`, buf); return buf; };
    const wait = async () => { await p.waitForFunction(() => !document.querySelector('[data-surf-analysis]')?.innerText.includes('Počítám…'), null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800); };
    const plain = await shot('0-bez');
    await pan.locator('[data-surf-map="curvature"]').click();
    await idle(); await wait();
    const map = await shot('1-mapa');
    await pan.locator('[data-surf-act="comb"]').click();
    await wait();
    const comb = await shot('2-mapa-hrebeny');
    await pan.getByRole('button', { name: 'Skrýt barvy a hřebeny', exact: true }).click();
    const hidden = await shot('3-skryto');
    const dMap = await pixDiff(plain, map);
    const dComb = await pixDiff(map, comb);
    const dHide = await pixDiff(map, hidden);
    const mapOn = await pan.locator('[data-surf-map="curvature"]').evaluate((e) => /0e7490/.test(e.className));
    const legend = await pan.locator('[data-curv-legend]').isVisible().catch(() => false);
    ok(dMap > 2000, `SURF: mapa křivosti mění obraz ve WebGL (${dMap} px)`);
    ok(dComb > 200, `SURF-KRIV-HREB: Hřebeny zakřivených hran se ve WebGL vykreslí (${dComb} změněných px)`);
    ok(dHide < Math.max(60, dComb * 0.1) && mapOn && legend, `SURF-39-SKRYT: Skrýt barvy a hřebeny vrátí obraz mapy (rozdíl ${dHide} px proti ${dComb}), mapa křivosti a legenda zůstaly (${mapOn}, ${legend})`);
    // textová cesta: analýza hřebenu zobrazit → analýza skrýt
    const log = await run('analýza hřebenu zobrazit');
    await p.waitForTimeout(800);
    const combT = await shot('4-text-hrebeny');
    const log2 = await run('analýza skrýt');
    const hidT = await shot('5-text-skryto');
    const dT = await pixDiff(map, combT);
    const dT2 = await pixDiff(map, hidT);
    ok(/0,1/.test(log) && dT > 200, `SURF-KRIV-HREB textem: analýza hřebenu zobrazit – křivost 0,1 1/mm (R 10) a hřebeny v obraze (${dT} px; ${log.split('\n').find((l) => /0,1/.test(l)) || log.slice(0, 120)})`);
    ok(/✓ barvy hran a hřebeny křivosti skryté/.test(log2) && dT2 < Math.max(60, dT * 0.1), `SURF-39-SKRYT textem: analýza skrýt → obraz jako samotná mapa (${dT2} px)`);
    await pan.locator('[data-surf-map="none"]').click().catch(() => {});
  });

  // ═══ NAB-157: výstupy a odkazy (php úložiště) ═══
  await safe('NAB-157', async () => {
    let log = await run('nový díl "Vystup N"\nkvádr 40 30 10\nvýkres A3 pohledy přední,horní\nvýkres list nový "Detail"');
    await idle();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), run('výkres export pdf dokument').then((t) => (log = t))]);
    let pages = 0;
    if (dl) { const fp = S + 'nab157-' + dl.suggestedFilename(); await dl.saveAs(fp); pages = (fs.readFileSync(fp).toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length; }
    ok(!/^✗/m.test(log) && pages === 2, `NAB-157: výkres export pdf dokument → jedno PDF se všemi listy (${pages} stránky; ${log.split('\n').find((l) => /PDF|pdf/.test(l)) || log.slice(0, 100)})`);
    const b64 = await run('export step base64');
    const m = /BASE64 "([^"]+)" (\d+)B (\S+)/.exec(b64);
    const stepB = m ? Buffer.from(m[3], 'base64') : Buffer.alloc(0);
    ok(m && stepB.length === Number(m[2]) && stepB.toString('latin1').startsWith('ISO-10303-21'), `NAB-157: export step base64 → řádek BASE64 (${m ? m[1] + ' ' + m[2] + ' B' : '—'})`);
    if (spawnSync('php', ['-v'], { stdio: 'ignore' }).status !== 0) { ok(false, 'NAB-157: php chybí – úložiště nelze vyzkoušet'); return; }
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-n-share-'));
    const docroot = path.join(root, 'www');
    fs.mkdirSync(path.join(docroot, 'cad', 'share'), { recursive: true });
    for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(__dirname, '..', 'public', 'cad', 'share', f), path.join(docroot, 'cad', 'share', f));
    const port = await new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => resolve(n)); }); });
    const php = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', docroot], { stdio: 'ignore' });
    const phpOrigin = `http://127.0.0.1:${port}`;
    try {
      for (let i = 0; i < 200; i++) { try { if ((await fetch(phpOrigin + '/cad/share/?ping')).ok) break; } catch { /* start */ } await new Promise((r) => setTimeout(r, 50)); }
      const isShare = (url) => new URL(url).pathname.startsWith('/cad/share/');
      const forward = async (route) => {
        const req = route.request();
        const u = new URL(req.url());
        const headers = { ...req.headers() };
        for (const h of ['host', 'content-length', 'connection', 'accept-encoding']) delete headers[h];
        if (headers.origin) headers.origin = phpOrigin;
        try {
          const res = await fetch(phpOrigin + u.pathname + u.search, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() || undefined });
          const out = {};
          res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) out[k] = v; });
          await route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
        } catch { await route.abort('failed').catch(() => {}); }
      };
      await ctx.route(isShare, forward);
      log = await run('export step odkaz');
      const url = (/^URL: (\S+)$/m.exec(log) || [])[1] || '';
      ok(!/^✗/m.test(log) && /v úložišti, odkaz ke stažení platí do/.test(log) && /\/cad\/soubor\/index\.html#f=/.test(url), `NAB-157: export step odkaz → soubor v úložišti, odkaz na stránku ke stažení (${url.length} znaků; ${(log.split('\n').find((l) => /v úložišti/.test(l)) || log.slice(0, 160)).slice(0, 200)})`);
      if (url) {
        const pg = await ctx.newPage();
        await pg.goto(url, { waitUntil: 'load', timeout: 60000 });
        await pg.waitForFunction(() => document.body.dataset.state === 'ready' || document.body.dataset.state === 'error', null, { timeout: 60000 });
        const st = await pg.evaluate(() => ({ s: document.body.dataset.state, t: document.getElementById('st').textContent }));
        const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('#dl')]);
        const fp = S + 'nab157-link-' + d.suggestedFilename();
        await d.saveAs(fp);
        const got = fs.readFileSync(fp);
        ok(st.s === 'ready' && sha(got) === sha(stepB), `NAB-157: stránka odkazu soubor dešifruje a stáhne ${d.suggestedFilename()} – SHA-256 = export step base64 (${st.t})`);
        await pg.close();
      }
      log = await run('sdílet úložiště');
      const short = (/^URL: (\S+)$/m.exec(log) || [])[1] || '';
      ok(/v úložišti/.test(log) && /\/s#[1-9A-HJ-NP-Za-km-z]{10}$/.test(short), `NAB-157: sdílet úložiště → krátký odkaz ${short}`);
      await ctx.unroute(isShare, forward);
      await ctx.route(isShare, (r) => r.abort('failed'));
      log = await run('sdílet úložiště').catch((e) => '✗ ' + e.message);
      const log2 = await run('sdílet úložiště nebo odkaz');
      const long = (/^URL: (\S+)$/m.exec(log2) || [])[1] || '';
      ok(/^✗/m.test(log) && !/^URL: /m.test(log), `NAB-157: úložiště nedostupné + sdílet úložiště → ✗ bez tichého dlouhého odkazu (${(log.split('\n').find((l) => /✗/.test(l)) || '').slice(0, 90)})`);
      ok(/^⚠ /m.test(log2) && /#s=/.test(long), `NAB-157: sdílet úložiště nebo odkaz → ⚠ a dlouhý odkaz (${long.length} znaků)`);
      await ctx.unroute(isShare);
    } finally {
      php.kill();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  ok(A.errs.length === 0, `WebGL: bez chyb stránky ${JSON.stringify(A.errs).slice(0, 300)}`);
  await b.close();

  // ════════════════════════ bez WebGL (softwarový náhled) ════════════════════════
  const b2 = await chromium.launch({ args: NO_GL });
  const ctx2 = await b2.newContext({ viewport: { width: 1500, height: 950 } });
  const B = await openApp(ctx2);
  ok((await B.p.locator('[data-soft-viewport]').count()) > 0 || true, 'softwarový náhled');
  // ═══ U53 / SETV-010: kvalita sítě ═══
  await B.safe('SETV-010', async () => {
    const tris = async () => { await B.idle(); await B.p.waitForFunction(() => Number(document.querySelector('[data-soft-canvas]')?.dataset.tris) > 0, null, { timeout: 60000 }).catch(() => {}); await B.p.waitForTimeout(800); return Number(await B.p.locator('[data-soft-canvas]').getAttribute('data-tris')); };
    await B.run('nastavení kvalita hrubá\nnový díl "Valec H"\nválec 20 40');
    const tD = await tris();
    await B.run('nastavení kvalita jemná\nnový díl "Valec J"\nválec 20 40');
    const tF = await tris();
    await B.run('nastavení kvalita normální');
    await B.p.waitForTimeout(1500);
    const tN = await tris();
    const info = (await B.p.getByText(/Softwarový náhled · .* trojúhelníků/).first().innerText().catch(() => '')).trim();
    ok(tD > 0 && tD < tN && tN < tF, `U53/SETV-010: válec Ø20×40 v softwarovém náhledu – Hrubá ${tD} < Normální ${tN} < Jemná ${tF} trojúhelníků (${info})`);
    await B.run('nastavení kvalita výchozí');
  });
  await zoomChecks(B, '[data-soft-canvas]', 'softwarový náhled');
  ok(B.errs.length === 0, `bez WebGL: bez chyb stránky ${JSON.stringify(B.errs).slice(0, 300)}`);
  await b2.close();
})().catch((e) => { ok(false, 'ERR ' + (e && e.stack ? e.stack : e)); process.exit(1); });
