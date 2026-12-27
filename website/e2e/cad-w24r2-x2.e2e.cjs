// Vlna 24, kolo 2, stopa x2 – GUI regrese obsluhy 2D výkresu (QA3-U56…U83):
//  U56/U58 Text → Styl: klikací seznam stylů, neznámý název = ✗ u výzvy, rozpracovaný text pokračuje
//  U73 zkosení s nemožným úhlem: důvod hned v protokolu, příkaz dál čeká na výběr
//  U78 Esc zavře kontextovou nabídku a výběr ponechá
//  U81/U63 přepínače voleb mají viditelný stav (☑ / aria-pressed)
//  U60/U61 editor textu: živý náhled formátu; po OK výzva hlásí čekající změny, Ctrl+Z zahodí jen je
//  U66 revizní obláček → Objekt → klik na úsečku = vysvětlení
//  U64/U65 panel kótovacích stylů: pojmenované volby kódů; odmítnuté smazání ponechá vybraný styl
//  U82 průhlednost v panelu vlastností
//  U69 vzorky barev přechodu, U67 katalog vzorů
// Spuštění: E2E_BASE=http://localhost:3718 node e2e/cad-w24r2-x2.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r2-x2').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1430, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await start(p);
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.mncad.run('2d nový W24R2'));
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await p.waitForTimeout(800);

  const draft = (s) => p.evaluate((s) => window.mncad.draft(s), s);
  const ents = () => p.evaluate(() => window.mncad.getDocument().draft.entities);
  const prompt = async () => (await p.textContent('[data-draft-prompt]').catch(() => '')) || '';
  const logText = async () => (await p.textContent('[data-draft-log]').catch(() => '')) || '';
  const cmd = async (t) => { await p.fill('[data-draft-input]', t); await p.press('[data-draft-input]', 'Enter'); await p.waitForTimeout(250); };
  const esc = async () => { await p.press('[data-draft-input]', 'Escape'); await p.waitForTimeout(200); };
  const dbox = async () => p.locator('[data-draft-canvas]').boundingBox();
  const view = async () => JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view'));
  const scr = async (X, Y) => { const v = await view(); const bb = await dbox(); return [bb.x + (X - v.cx) * v.scale + v.w / 2, bb.y + v.h / 2 - (Y - v.cy) * v.scale]; };
  const clickW = async (X, Y, opt = {}) => { const [x, y] = await scr(X, Y); await p.mouse.move(x - 2, y + 2); await p.mouse.move(x, y); await p.mouse.click(x, y, opt); await p.waitForTimeout(250); };
  const reset = async () => { await esc(); await draft('smazat vše'); await p.waitForTimeout(150); };

  // ─── U56 / U58: Text → Styl ───
  await cmd('text');
  await p.click('[data-kw="justify"]'); await p.waitForTimeout(150);
  await p.click('[data-kw="center"]'); await p.waitForTimeout(150);
  await p.click('[data-kw="style"]'); await p.waitForTimeout(200);
  ok(await p.locator('[data-choice="Standard"]').isVisible(), 'U58: výzva stylu nabízí klikací seznam (Standard)');
  await cmd('NEEXISTUJE');
  ok(/ve výkresu není/.test(await logText()), 'U56: neznámý styl = ✗ důvod v protokolu');
  ok(/textového stylu/.test(await prompt()), 'U56: výzva stylu zůstala (příkaz neskončil)');
  await p.screenshot({ path: S + 'u56-styl.png' });
  await p.click('[data-choice="Standard"]'); await p.waitForTimeout(200);
  ok(/bod zarovnání/.test(await prompt()), 'U56: po kliknutí na styl pokračuje zadání bodu (zarovnání zachováno)');
  await cmd('10,10'); await cmd('5'); await cmd('0'); await cmd('Ahoj'); await cmd('');
  let E = await ents();
  ok(E.some((e) => e.type === 'text' && e.s === 'Ahoj' && e.halign === 'center'), 'U56: text vznikl se zarovnáním Střed');
  await reset();

  // ─── U73: zkosení s nemožným úhlem – důvod hned ───
  await draft('úsečka 0,0 40,0; úsečka 0,0 0,40; zoom okno -20,-20 60,60');
  await p.waitForTimeout(300);
  E = await ents();
  await cmd('zkosit');
  await p.click('[data-kw="angle"]'); await p.waitForTimeout(150);
  await cmd('10'); await cmd('100');
  await clickW(30, 0); await clickW(0, 30);
  ok(/nevznikne/.test(await logText()), 'U73: „zkosení s tímto úhlem nevznikne“ hned po výběru');
  ok(/úsečk/i.test(await prompt()), 'U73: příkaz dál čeká na výběr úsečky');
  await p.screenshot({ path: S + 'u73-zkoseni.png' });
  await esc();
  await reset();

  // ─── U78: Esc zavře kontextovou nabídku, výběr zůstane ───
  // panel vlastností se od vlny 27 otevírá tlačítkem v rohu výkresu
  if (!(await p.locator('[data-props-panel]').count())) { await p.click('[data-draft-props]'); await p.waitForTimeout(300); }
  await draft('kružnice 0,0 10; zoom okno -30,-30 30,30');
  await p.waitForTimeout(300);
  await clickW(10, 0);
  await clickW(10, 0, { button: 'right' });
  const menu = p.locator('[role="menu"]').first();
  const menuOpen = await menu.isVisible().catch(() => false) || (await p.getByText('Vlastnosti', { exact: true }).count()) > 1;
  ok(menuOpen, 'U78: pravý klik otevřel kontextovou nabídku');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  ok(!(await p.getByText(/^Smazat \(1\)$/).isVisible().catch(() => false)), 'U78: první Esc nabídku zavřel');
  const selTxt = await p.locator('[data-props-panel]').getAttribute('data-props-panel').catch(() => null);
  ok(selTxt === '1', `U78: výběr po Esc zůstal (panel vlastností: ${selTxt})`);
  await p.screenshot({ path: S + 'u78-esc.png' });
  // ─── U82: průhlednost v panelu vlastností ───
  const tsel = p.locator('[data-prop-transparency]');
  ok(await tsel.isVisible(), 'U82: panel vlastností má pole Průhlednost');
  await tsel.selectOption('50'); await p.waitForTimeout(300);
  E = await ents();
  ok(E[0].transparency === 50, `U82: průhlednost entity nastavena na 50 % (${E[0].transparency})`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await reset();

  // ─── U81 / U63: stav přepínačů ───
  await cmd('přenést-vlastnosti');
  await p.click('[data-kw="settings"]'); await p.waitForTimeout(150);
  await p.click('[data-kw="none"]'); await p.waitForTimeout(150);
  ok((await p.getAttribute('[data-kw="color"]', 'aria-pressed')) === 'false', 'U81: Barva po Nic = vypnuto (aria-pressed=false)');
  await p.click('[data-kw="color"]'); await p.waitForTimeout(150);
  ok((await p.getAttribute('[data-kw="color"]', 'aria-pressed')) === 'true', 'U81: Barva po kliknutí = zapnuto');
  ok(/přenáší se: Barva/.test(await prompt()), 'U81: souhrn přenášených vlastností u výzvy');
  await p.screenshot({ path: S + 'u81-prepinace.png' });
  await esc();
  await cmd('drsnost');
  ok((await p.getAttribute('[data-kw="around"]', 'aria-pressed')) === 'false', 'U63: Dokola vypnuto');
  await p.click('[data-kw="around"]'); await p.waitForTimeout(150);
  ok((await p.getAttribute('[data-kw="around"]', 'aria-pressed')) === 'true', 'U63: Dokola po kliknutí zapnuto');
  await p.click('[data-kw="lay"]'); await p.waitForTimeout(150);
  ok(await p.locator('[data-choice="⊥"]').isVisible(), 'U63: značka stop ⊥ v klikací nabídce');
  await p.click('[data-choice="⊥"]'); await p.waitForTimeout(150);
  ok(/bod na povrchu/.test(await prompt()), 'U63: po výběru stop pokračuje výzva bodu');
  await esc();

  // ─── U60 / U61: editor textu ───
  await draft('odstavcový-text 0,0 50,20 "Prvni"; zoom okno -10,-30 80,40');
  await p.waitForTimeout(300);
  const mt = (await ents()).find((e) => e.type === 'mtext');
  await cmd('upravit-text');
  await cmd(mt.id);
  await p.waitForSelector('[data-annot-editor-text]', { timeout: 5000 });
  await p.fill('[data-annot-editor-text]', 'A {\\C1;cervena} \\Lpodtrzeno\\l');
  await p.waitForTimeout(200);
  const prev = p.locator('[data-annot-editor-preview]');
  ok(await prev.isVisible(), 'U60: živý náhled formátu pod editorem');
  const pv = await prev.innerText();
  ok(pv.includes('cervena') && !pv.includes('\\C1'), `U60: náhled bez řídicích kódů („${pv.trim()}“)`);
  ok(await prev.locator('span', { hasText: 'cervena' }).first().evaluate((e) => getComputedStyle(e).color === 'rgb(255, 0, 0)'), 'U60: barva ACI 1 v náhledu červená');
  await p.screenshot({ path: S + 'u60-nahled.png' });
  await p.click('[data-annot-editor-ok]'); await p.waitForTimeout(300);
  ok(/uloží se po dokončení/.test(await prompt()), 'U61: po OK výzva hlásí neuložené změny');
  ok(await p.locator('[data-kw="done"]').isVisible(), 'U61: klikací Dokončit');
  await p.focus('[data-draft-input]');
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  E = await ents();
  ok(E.some((e) => e.id === mt.id && e.s === 'Prvni'), 'U61: Ctrl+Z zahodil jen neuloženou úpravu, odstavec zůstal');
  ok(/neuložené změny/.test(await logText()), 'U61: hlášení o zahozených změnách');
  await reset();

  // ─── U66: obláček → Objekt → úsečka ───
  await draft('úsečka 0,0 40,0; zoom okno -20,-20 60,60');
  await p.waitForTimeout(300);
  await cmd('obláček');
  await p.click('[data-kw="object"]'); await p.waitForTimeout(150);
  ok(/uzavřenou hranici/.test(await prompt()), 'U66: výzva uvádí, co jde vybrat');
  await clickW(20, 0);
  ok(/tu nejde použít/.test(await logText()), 'U66: klik na úsečku = vysvětlení v protokolu');
  await esc();
  await reset();

  // ─── U69 / U67: šrafa ───
  await cmd('šrafa');
  await p.click('[data-kw="gradient"]'); await p.waitForTimeout(150);
  await p.click('[data-kw="linear"]').catch(() => cmd('')); await p.waitForTimeout(150);
  const sw = p.locator('[data-choice="1"] span').first();
  ok(await sw.isVisible(), 'U69: vzorky barev přechodu');
  await esc();
  await cmd('šrafa');
  await p.click('[data-kw="pattern"]'); await p.waitForTimeout(150);
  ok((await p.locator('[data-draft-choices] [data-choice]').count()) > 30 && (await p.locator('[data-choice="HEX"]').count()) === 1, 'U67: katalog všech vzorů včetně HEX');
  await esc();

  // ─── U64 / U65: panel kótovacích stylů ───
  await draft('úsečka 0,0 40,0; kóta-lineární 0,0 40,0 20,10; kótovací-styl nový QA_NOVY; kótovací-styl aktuální QA_NOVY');
  await p.waitForTimeout(300);
  await p.locator('[data-draft-panel-tabs]').getByText('Styly poznámek').click().catch(async () => { await cmd('kótovací-styl'); });
  await p.waitForSelector('[data-annot-styles]', { timeout: 5000 });
  const cur = (await p.evaluate(() => window.mncad.getDocument().draft.vars.dimstyle)) || '';
  const used = (await ents()).find((e) => e.type === 'dimension')?.style || 'ISO-25';
  ok(cur === 'QA_NOVY', `U65: aktuální styl QA_NOVY (${cur}), kóta používá ${used}`);
  await p.click(`[data-dimstyle="${used}"]`); await p.waitForTimeout(150);
  ok(await p.locator('select[data-dimvar="dimtad"] option', { hasText: 'nad čarou' }).count() === 1, 'U64: DIMTAD jako pojmenované volby');
  ok(await p.locator('select[data-dimvar="dimblk"] option', { hasText: 'otevřená 30°' }).count() === 1, 'U64: šipky s českými názvy');
  await p.click('[data-dimstyle-delete]'); await p.waitForTimeout(300);
  const selCls = await p.getAttribute(`[data-dimstyle="${used}"]`, 'class');
  ok(/border-brand/.test(selCls || ''), 'U65: po odmítnutém smazání zůstal vybraný používaný styl');
  await p.screenshot({ path: S + 'u65-styly.png' });

  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
