// Vlna 24, kolo 6, stopa vk2 (výkres: stav HOTOVO, revize a přepočet) – cesta window.mncad (agent) i GUI (člověk):
//  R4O1-17        neprostavený prvek historie (koutový svar na vnější hraně) = otevřený bod výstupu: exportDrawing →
//                 „pracovní“, v GUI hláška exportu PDF „PRACOVNÍ – otevřené body … nepostavily“ (ne HOTOVO).
//  VER4-vp-R21    ⚠ detail bez kót a ⚠ Ø na soustředných kružnicích = otevřené body i v GUI exportu (výpočet listu jako text).
//  VER4-vp-R15b   posunutá díra: GUI tlačítko „Přepočítat výkres“ dá polohové kótě novou hodnotu (20 → 35, tolerance
//                 zůstane), kóta není osiřelá, GUI export HOTOVO.
//  R4O1-7         `výkres vydat A` po změně modelu = ✗ s radou `výkres vydat B`; GUI pruh „Vydat novou revizi B“ vydá B.
//  R4O1-15        list sestavy přední + iso: `výkres stav` = celkové rozměry 2/3 (ne 0/0), přední + horní = 3/3.
// Spuštění: E2E_BASE=http://localhost:3782 node e2e/cad-w24r6-vk2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3782').replace(/\/$/, '');

const FRAME = ['nový díl "Rám E17"', 'kvádr 100 10 50', 'kvádr 10 60 50 v 0 10 0', 'svar koutový 4 hrany svislé', 'výkres A3 na šířku pohledy přední,horní,levý', 'výkres dokótovat'].join('\n');
const SHAFT = ['nový díl "Hřídel E21"', 'válec 40 80', 'válec 26 40 v 0 0 80', 'srazit 1 hrany horní', 'výkres A3 měřítko 1:1 pohledy přední,horní', 'kótovat nic', 'výkres kóta průměr pohled horní střed 0 0 r 20', 'výkres kóta průměr pohled horní střed 0 0 r 13', 'výkres detail přední v 13 120 poloměr 5', 'výkres dokótovat'].join('\n');
const BLOCK = ['nový díl "Blok E15"', 'kvádr 80 50 15', 'díra 10 skrz v 20 25 15', 'výkres nepředepsané ISO 2768-mK', 'výkres A3 na šířku pohledy přední,horní', 'kótovat nic', 'výkres kóta vodorovně pohled horní 0 0 80 0', 'výkres kóta svisle pohled horní 0 0 0 50', 'výkres kóta svisle pohled přední 0 0 0 15', 'výkres kóta průměr pohled horní střed 20 25 r 5 odsazení 12', 'výkres kóta vodorovně pohled horní 0 25 20 25', 'výkres kóta svisle pohled horní 20 0 20 25', 'výkres tolerance a5 ±0,05', 'výkres vydat A'].join('\n');
const ASM = (views, k) => [`nový díl "Deska E18${k}"`, 'kvádr 100 60 10', 'výkres A3 na šířku pohledy přední,horní', 'výkres dokótovat', `nový díl "Sloupek E18${k}"`, 'kvádr 20 20 50', 'výkres A3 na šířku pohledy přední,horní', 'výkres dokótovat', `nová sestava "Stojan E18${k}"`, `vložit "Deska E18${k}" ukotvit jako "Z"`, `vložit "Sloupek E18${k}" v 40 20 10 jako "S"`, `výkres A2 na šířku pohledy ${views}`, 'výkres kusovník ano', 'výkres stav'].join('\n');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.showSaveFilePicker = undefined; });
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
  const exp = (f) => p.evaluate(async (f) => { try { const r = await window.mncad.exportDrawing(f); return { ok: true, state: r.state, check: r.check }; } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; } }, f);
  const lines = (log, re) => log.split('\n').filter((l) => re.test(l)).join(' | ').slice(0, 400);
  const pdfBtn = p.getByRole('button', { name: 'PDF', exact: true }).first();
  /** otevře výkresové prostředí, stáhne PDF a vrátí hlášku exportu (PRACOVNÍ / HOTOVO / ✗) */
  const guiExport = async (shot) => {
    await run('výkres');
    await p.waitForTimeout(2500); await idle();
    await pdfBtn.waitFor({ timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), pdfBtn.click()]);
    await p.waitForFunction(() => /PRACOVNÍ – otevřené body|HOTOVO pro výrobu/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
    const body = await p.locator('body').innerText();
    if (shot) await p.screenshot({ path: S + shot });
    return { dl: !!dl, body, note: (/(PRACOVNÍ – otevřené body|HOTOVO pro výrobu)[^\n]*/.exec(body) || [''])[0] };
  };
  const close = async () => { await run('výkres zavřít'); await p.waitForTimeout(1200); };

  // ── R4O1-17: neprostavený svar = otevřený bod (agent i GUI) ──
  let log = String(await run(FRAME));
  await idle();
  log = String(await run('stav')); // model se v prohlížeči počítá ve vlákně jádra – výsledek prvků až ve stavu
  ok(/\(\d+ ✓, 1 ✗\)/.test(log) || /se nepostavil/.test(log), `R4O1-17: svar na vnější hraně se nepostaví (${lines(log, /✗|nepostavil/).slice(0, 160)})`);
  let pdf = await exp('pdf');
  let open = (pdf.state && pdf.state.open) || [];
  ok(pdf.ok && pdf.state.state === 'pracovní' && open.some((o) => /nepostavily/.test(o)), `R4O1-17: exportDrawing – stav ${pdf.state && pdf.state.state}, body: ${open.map((o) => o.slice(0, 80)).join(' | ') || pdf.msg}`);
  let g = await guiExport('vk2-gui-failed.png');
  ok(g.dl && /PRACOVNÍ – otevřené body/.test(g.note) && /nepostavily/.test(g.note) && !/HOTOVO pro výrobu/.test(g.body), `GUI R4O1-17: export PDF = PRACOVNÍ s neprostaveným prvkem (${g.note.slice(0, 200)})`);
  await close();

  // ── VER4-vp-R21: detail bez kót a Ø na soustředných kružnicích = otevřené body i v GUI ──
  log = String(await run(SHAFT));
  await idle();
  pdf = await exp('pdf');
  open = (pdf.state && pdf.state.open) || [];
  ok(pdf.ok && pdf.state.state === 'pracovní' && open.some((o) => /detail A nemá jedinou kótu/.test(o)) && open.some((o) => /soustředných/.test(o)), `VER4-vp-R21: exportDrawing – stav ${pdf.state && pdf.state.state}, body ${open.length}`);
  g = await guiExport('vk2-gui-detail.png');
  ok(g.dl && /PRACOVNÍ – otevřené body/.test(g.note) && /detail A nemá jedinou kótu/.test(g.note) && /soustředných/.test(g.note), `GUI VER4-vp-R21: export PDF = PRACOVNÍ s detailem bez kót (${g.note.slice(0, 220)})`);
  await close();

  // ── VER4-vp-R15b + R4O1-7: posunutá díra, GUI přepočet a revize ──
  log = String(await run(BLOCK));
  await idle();
  ok(/rev\. A/.test(log) && !/^\s*✗/m.test(log), `R15b: díl s polohovou kótou díry vydán jako rev. A (${lines(log, /^\s*✗|rev\. A/).slice(0, 160)})`);
  log = String(await run('upravit "Díra 1" position=35;25;15'));
  await idle();
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  const rc = p.locator('[data-drawing-recompute="sheet"]').first();
  await rc.waitFor({ timeout: 30000 }).catch(() => {});
  ok(await rc.isVisible().catch(() => false), 'GUI R15b: po posunutí díry pruh „Model se změnil – Přepočítat výkres“');
  await p.screenshot({ path: S + 'vk2-gui-outdated.png' });
  await rc.click();
  await p.waitForFunction(() => !document.querySelector('[data-drawing-recompute="sheet"]'), null, { timeout: 60000 }).catch(() => {});
  await idle(); await p.waitForTimeout(1500);
  log = String(await run('výkres stav'));
  ok(/a5 35 ±0,05/.test(log) && !/zanikla/.test(log) && !/osiřel/.test(log), `GUI R15b: po „Přepočítat výkres“ má polohová kóta novou hodnotu 35 ±0,05, ne osiřelá (${lines(log, /a5 |zanikla|osiřel/).slice(0, 200)})`);
  log = String(await run('výkres vydat A'));
  ok(/^\s*✗/m.test(log) && /rev\. A už byla vydána z modelu/.test(log) && /výkres vydat B/.test(log), `R4O1-7: \`výkres vydat A\` po změně modelu = ✗ s radou (${lines(log, /^\s*✗/).slice(0, 240)})`);
  const issueNew = p.locator('[data-issue-new]').first();
  await issueNew.waitFor({ timeout: 20000 }).catch(() => {});
  const nextRev = await issueNew.getAttribute('data-issue-new').catch(() => null);
  ok(nextRev === 'B', `GUI R4O1-7: pruh nabízí novou revizi (${nextRev}), ne totéž písmeno`);
  if (nextRev) await issueNew.click();
  await p.waitForTimeout(1500);
  log = String(await run('výkres stav'));
  ok(/rev\. B/.test(log) && !/nese rev\. A, která byla vydána z modelu/.test(log), `GUI R4O1-7: po kliknutí vydáno jako rev. B (${lines(log, /rev\. [AB]/).slice(0, 200)})`);
  await run('výkres zavřít'); await p.waitForTimeout(1200);
  g = await guiExport('vk2-gui-ready.png');
  ok(g.dl && /HOTOVO pro výrobu/.test(g.note) && !/PRACOVNÍ – otevřené body/.test(g.body), `GUI R15b: po přepočtu a rev. B export PDF = HOTOVO (${g.note.slice(0, 200)})`);
  await close();

  // ── R4O1-15: celkové rozměry listu sestavy po osách ──
  log = String(await run(ASM('přední,iso', 'a')));
  await idle();
  ok(/celkové rozměry 2\/3/.test(log) && !/celkové rozměry 0\/0/.test(log), `R4O1-15: sestava přední + iso = celkové rozměry 2/3 (${lines(log, /celkové rozměry/).slice(0, 200)})`);
  log = String(await run(ASM('přední,horní', 'b')));
  await idle();
  ok(/celkové rozměry 3\/3/.test(log), `R4O1-15: sestava přední + horní = celkové rozměry 3/3 (${lines(log, /celkové rozměry/).slice(0, 200)})`);

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
