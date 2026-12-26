// Vlna 24, kolo 2, stopa m1 (sestava: vazby, pole, komponenty) – GUI regrese na neutrální sestavě:
//  U120 Otočit (flip) jen u vazeb, kde něco obrací · B98 editace poměru 0 odmítnuta u pole · U118 obrácený interval mezí odmítnut
//  U115 Změnit u 1. kroku nesmaže další výběry · U123 jeden Esc zavře průvodce i z pole · U122 roztečný průměr hřebene
//  B115 pole s nulovou roztečí odmítnuto · U148 osa kruhového pole z plochy (tlačítko) · U149 text zrcadlení · U150 karta komponenty
//  U151 odklon nerovnoběžných ploch · U135 rada pro posuv + otáčení · U116 sbalení seznamu exportů · U113 název instance nového dílu
// Spuštění: E2E_BASE=http://localhost:3715 node e2e/cad-w24r2-m1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 180000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const run = (p, t) => p.evaluate((t) => window.mncad.run(t), t);
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());

const part = (id, name, feat) => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', kind: 'part', features: [{ id: id + 'f', name: 'Těleso 1', mode: 'new', position: [0, 0, 0], ...feat }] });
const P = (position, rotation = [0, 0, 0]) => ({ position, rotation });
const comp = (id, name, doc, placement, extra = {}) => ({ id, name, source: { kind: 'part', doc }, placement, group: 'Díly', color: '#b9c2cc', ...extra });
const BASEP = part('z', 'Zakladna', { type: 'box', size: [100, 80, 10], centered: false });
const PIN = part('c', 'Cep', { type: 'cylinder', radius: 10, height: 40, axis: 'Z' });
const WHEEL = part('k', 'Kolo', { type: 'cylinder', radius: 20, height: 10, axis: 'Z' });
const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'E2E m1', material: 'ocel', features: [], kind: 'assembly',
  components: [comp('Z', 'Zakladna', BASEP, P([0, 0, 0]), { fixed: true }), comp('C', 'Cep', PIN, P([50, 40, 10])), comp('K', 'Kolo', WHEEL, P([150, 40, 0])), comp('S', 'Sikmy', PIN, P([50, 40, 60], [30, 20, 10]))],
  mates: [
    { id: 'mA', name: 'MezUhlu', type: 'limitAngle', a: { compId: 'C', face: 1 }, b: { compId: 'Z', face: 5 }, min: 0, max: 30 },
    { id: 'mD', name: 'MezVzd', type: 'limitDistance', a: { compId: 'C', face: 2 }, b: { compId: 'Z', face: 5 }, min: -100, max: 100 },
    { id: 'mG', name: 'Prevod', type: 'gear', a: { compId: 'C', face: 0 }, b: { compId: 'K', face: 0 }, value: 2 },
  ],
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 }); await start(p);
  await run(p, JSON.stringify(DOC));
  await p.waitForTimeout(6000);
  const tree = p.locator('aside').first();
  const kin = async (mode, group) => { const btn = p.locator(`[data-mate-mode="${mode}"]`).first(); if (!(await btn.isVisible().catch(() => false))) await p.locator(`[data-mate-group="${group}"] > button`).first().click(); await btn.click(); await p.waitForTimeout(500); };
  const selected = async (name) => (await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name;
  const select = async (name) => {
    for (let i = 0; i < 3 && !(await selected(name)); i++) { await tree.getByText(name, { exact: true }).first().click(); await p.waitForTimeout(800); }
  };

  // ── U120: flip ──
  ok((await p.locator('[data-mate-flip="mA"]').count()) === 0, 'U120: Mez úhlu nemá tlačítko Otočit (flip)');
  ok((await p.locator('[data-mate-flip="mD"]').count()) === 1, 'U120: Mez vzdálenosti tlačítko Otočit má');

  // ── B98: editace poměru 0 ──
  const gv = p.locator('[data-mate-value="mG"] input');
  await gv.click(); await gv.fill('0'); await gv.press('Enter'); await p.waitForTimeout(600);
  ok(/kladné číslo/.test(await p.locator('[data-mate-value="mG"]').innerText()), 'B98: poměr 0 při editaci odmítnut s vysvětlením u pole');
  ok((await getDoc(p)).mates.find((m) => m.id === 'mG').value === 2, 'B98: uložený poměr zůstal 2');
  await gv.press('Escape');

  // ── U118: min > max ──
  const lim = p.locator('[data-mate-limits="mD"] input');
  await lim.nth(0).click(); await lim.nth(0).fill('200'); await lim.nth(0).press('Enter'); await p.waitForTimeout(600);
  ok(/Minimum 200 je větší než maximum 100/.test(await p.locator('[data-mate-limits="mD"]').innerText()), 'U118: obrácený interval odmítnut se srozumitelnou větou');
  ok((await getDoc(p)).mates.find((m) => m.id === 'mD').min === -100, 'U118: uložené minimum beze změny');
  await lim.nth(0).press('Escape');
  await p.screenshot({ path: S + 'vazby.png' });

  // ── U115 + U123: průvodce Symetricky ──
  await select('Cep');
  await kin('symmetric', 'advanced');
  const pick = async (slot) => { const row = p.locator(`[data-ent-list="${slot}"] [data-ent-row]`).first(); await row.waitFor({ timeout: 60000 }); await row.click(); await p.waitForTimeout(400); };
  await pick('a'); await pick('b'); await pick('c');
  ok((await p.locator('[data-kin-chosen]').count()) === 3, 'U115: tři vybrané kroky');
  await p.locator('[data-kin-chosen="a"] button').click(); await p.waitForTimeout(400);
  ok((await p.locator('[data-kin-chosen="b"]').count()) === 1 && (await p.locator('[data-kin-chosen="c"]').count()) === 1, 'U115: Změnit u 1. kroku ponechá 2. a 3. výběr');
  await pick('a');
  ok((await p.locator('[data-kin-chosen]').count()) === 3, 'U115: po novém výběru 1. kroku zase tři vybrané');
  await p.locator('[data-mate-picker] [data-kin-chosen="b"] button').focus();
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok((await p.locator('[data-mate-picker]').count()) === 0, 'U123: jeden Esc ze zaměřeného ovládání zavře průvodce');

  // ── U122: hřeben – roztečný průměr ──
  await select('Cep');
  await kin('rack', 'mechanical');
  await pick('a'); await pick('b');
  const dIn = p.getByLabel('Roztečný průměr', { exact: true });
  await dIn.waitFor({ timeout: 20000 });
  await dIn.click(); await dIn.fill('30'); await dIn.press('Enter'); await p.waitForTimeout(600);
  const vIn = p.getByLabel('Posuv hřebenu na otáčku', { exact: true });
  ok(Math.abs(parseFloat((await vIn.inputValue()).replace(',', '.')) - 94.2478) < 1e-3, `U122: roztečný průměr 30 → posuv 94,2478 (${await vIn.inputValue()})`);
  ok(/veďte další vazbou/.test(await p.locator('[data-mate-picker]').innerText()), 'U122: průvodce radí vedení hřebene');
  await p.locator('[data-mate-cancel]').click(); await p.waitForTimeout(300);

  // ── B115 / U148 / U149: pole a zrcadlení ──
  await select('Cep');
  const sp = p.getByLabel('Rozteč', { exact: true });
  await sp.click(); await sp.fill('0'); await sp.press('Enter'); await p.waitForTimeout(500);
  ok(/Rozteč lineárního pole je 0/.test(await p.locator('[data-pattern-issue]').innerText().catch(() => '')) && (await p.locator('[data-pattern-create]').isDisabled()), 'B115: nulová rozteč odmítnuta, Vytvořit pole neaktivní');
  await p.getByRole('button', { name: 'Kruhové', exact: true }).click(); await p.waitForTimeout(300);
  ok((await p.locator('[data-pattern-axis-pick]').count()) === 1, 'U148: kruhové pole má Osa a střed z plochy v modelu');
  const mirrorNote = p.locator('[data-mirror-note]');
  ok(/přesný zrcadlový obraz/.test(await mirrorNote.innerText()), 'U149: výchozí režim vysvětlí zrcadlení tvaru');
  await p.locator('[data-mirror-mode-opt="position"]').click();
  ok(/tvar dílu se nezrcadlí/.test(await mirrorNote.innerText()), 'U149: režim Jen poloha vysvětlí zrcadlení umístění');
  await p.locator('[data-mirror-mode-opt="geometry"]').click();
  await p.locator('[data-pattern-axis-pick]').click(); await p.waitForTimeout(300);
  ok(/Klikněte na plochu v modelu/.test(await p.locator('[data-pattern-axis-pick]').innerText()), 'U148: výběr osy z plochy zapnutý');
  // klik na válcovou plochu v modelu: osa a střed pole z plochy (zkouší body pohledu, dokud se střed nezmění)
  const centerVals = () => p.locator('p:has-text("Střed osy") + div input').evaluateAll((els) => els.map((e) => e.value));
  // největší plátno = 3D okno; válec „Cep“ je ve výchozím pohledu uprostřed vlevo od středu okna (snímek pole-osa.png)
  const bb = await p.locator('canvas').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height })).sort((a, b) => b.width * b.height - a.width * a.height)[0]);
  let center = await centerVals();
  const pts = [[0.43, 0.43], [0.42, 0.5], [0.44, 0.38], [0.4, 0.45], [0.45, 0.47]];
  for (const [fx, fy] of pts) {
    if (!center.every((v) => v === '0')) break;
    if (!/Klikněte na plochu/.test(await p.locator('[data-pattern-axis-pick]').innerText().catch(() => ''))) await p.locator('[data-pattern-axis-pick]').click().catch(() => {});
    await p.mouse.click(bb.x + bb.width * fx, bb.y + bb.height * fy);
    await p.waitForTimeout(800);
    center = await centerVals();
  }
  await p.screenshot({ path: S + 'pole-osa.png' });
  const axisVals = await p.locator('[data-pattern-axis] input').evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
  ok(center[0] === '50' && center[1] === '40' && axisVals.slice(-3).join(';') === '0;0;1', `U148: klik na válec převzal střed osy (${center.join(';')}) a osu (${axisVals.join(';')})`);
  if (/Klikněte na plochu/.test(await p.locator('[data-pattern-axis-pick]').innerText().catch(() => ''))) await p.keyboard.press('Escape');

  // ── U151: Vzdálenost z nerovnoběžných ploch ──
  await select('Sikmy');
  await p.locator('[data-mate-mode="distance"]').first().click(); await p.waitForTimeout(400);
  const frow = async (step) => { const row = p.locator(`[data-face-list="${step}"] [data-face-row]`).first(); await row.waitFor({ timeout: 60000 }); await row.click(); await p.waitForTimeout(500); };
  await frow('a');
  await p.locator('select').filter({ has: p.locator('option', { hasText: 'Zakladna' }) }).first().selectOption({ label: 'Zakladna' }).catch(() => {});
  await frow('b');
  const skew = p.locator('[data-mate-skew]');
  ok((await skew.count()) === 1 && /nejsou rovnoběžné/.test(await skew.innerText()), 'U151: text neslibuje zachování polohy u nerovnoběžných ploch');
  await p.screenshot({ path: S + 'skew.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.locator('[data-mate-cancel]').click().catch(() => {});

  // ── U150: karta komponenty ──
  await select('Kolo');
  const card = () => p.locator('text=/Komponenta · /').first().innerText().catch(() => '');
  ok(/Komponenta · Kolo/.test(await card()), 'U150: karta ukazuje vybranou komponentu');
  const nm = p.getByLabel('Název', { exact: true }).first();
  await nm.click(); await nm.fill('Kolo hnací'); await nm.press('Enter'); await p.waitForTimeout(1200);
  ok(/Komponenta · Kolo hnací/.test(await card()), `U150: karta se obnoví po přejmenování (${await card()})`);

  // ── U116: seznam exportů se sbalí ──
  await p.evaluate(() => window.mncad.exportFile('stl')).catch(() => null);
  ok(await p.locator('[data-export-list]').isVisible().catch(() => false), 'U116: po exportu seznam Exporty viditelný');
  await p.waitForTimeout(7000);
  ok((await p.locator('[data-export-list]').count()) === 0 && (await p.locator('[data-outputs-chip]').first().isVisible()), 'U116: dokončené exporty sbalené (nezakrývají panel)');
  await p.locator('[data-outputs-chip]').first().click(); await p.waitForTimeout(300); // R26: seznam je v Přehledu v pruhu souborů
  ok(await p.locator('[data-export-history]').isVisible(), 'U116: Přehled exporty ukáže');
  await p.locator('[data-outputs-chip]').first().click();

  // ── U135: motor posuvu na Souososti s rotačním motorem ──
  const sLog = await run(p, 'sestava vazba souosost "Cep" Ø20 "Kolo hnací" Ø40').catch((e) => 'ERR ' + e.message);
  if (!/✓ vazba/.test(String(sLog))) console.log('souosost: ' + String(sLog).slice(0, 600));
  await p.waitForTimeout(1500);
  const conc = (await getDoc(p)).mates.find((m) => m.type === 'concentric');
  if (conc) {
    await run(p, 'pohyb motor rotační "Cep" 0..360 krok 30').catch((e) => console.log('motor: ' + e.message));
    await p.waitForTimeout(1500);
    if (!(await p.locator('[data-motion-panel]').isVisible().catch(() => false))) await p.getByText('Pohybová studie', { exact: true }).first().click().catch(() => {});
    await p.waitForTimeout(1500);
    const panel = p.locator('[data-motion-panel]');
    if (await panel.isVisible().catch(() => false)) {
      await panel.locator('[data-motor-new]').click(); await p.waitForTimeout(300);
      await panel.locator('[data-motor-kind="linear"]').click(); await p.waitForTimeout(300);
      await panel.locator('[data-motor-mate]').selectOption(conc.id).catch(() => {});
      await p.waitForTimeout(500);
      ok((await panel.locator('[data-motor-other-dof]').count()) === 1, 'U135: rada – posuv a otáčení dvěma vazbami');
    } else ok(false, 'U135: panel Pohybová studie se neotevřel');
  } else ok(false, 'U135: vazba Souosost nevznikla');

  // ── U113: nový díl v sestavě převezme název ──
  await run(p, JSON.stringify(DOC)); await p.waitForTimeout(4000);
  await p.locator('[data-ribbon-group="Vložit"]').getByText('Nový díl', { exact: true }).first().click();
  const banner = p.locator('[data-back-to-asm]');
  await banner.waitFor({ timeout: 10000 });
  const name = p.getByLabel('Název dokumentu');
  await name.click(); await name.fill('Vlozka R2'); await p.keyboard.press('Tab'); await p.waitForTimeout(600);
  await banner.click(); await p.waitForTimeout(2500);
  const d = await getDoc(p);
  ok((d.components || []).some((c) => c.name === 'Vlozka R2'), 'U113: instance nového dílu převzala název dílu');
  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
