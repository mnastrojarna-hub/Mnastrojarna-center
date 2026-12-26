// Vlna 24, kolo 2, stopa x1 – GUI regrese samostatného 2D editoru (neutrální geometrie):
//  B75 Správce hladin: Nová → přepsat název → Enter → hned Nastavit aktuální použije nový název.
//  B64 Styly poznámek: odmítnutá hodnota DIMTXT −1 nezůstane v poli ani po přepnutí na jiný styl.
//  B86 Stránka: Escape v názvu rozvržení zahodí rozepsaný název, Enter potvrdí.
//  B69 Upravit šrafu → Úhel: první bod kliknutím, pak číslo z klávesnice; nové Úhel + klik začne nový první bod.
//  B90 TEXT: rozepsaný příkaz (řádek už na plátně) se před uložením / exportem (bariéra rozepsaných změn) ukončí a text
//      je v dokumentu.
//  B82 Úprava bloku: Zahodit → Zpět / Znovu nevrátí odmítnutou geometrii.
// Spuštění: E2E_BASE=http://localhost:3717 node e2e/cad-w24r2-x1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r2-x1').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await start(p);
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.mncad.run('2d nový W24R2'));
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await p.waitForTimeout(800);
  const draft = (t) => p.evaluate((t) => window.mncad.draft(t), t);
  const doc = async () => (await p.evaluate(() => window.mncad.getDocument())).draft;
  const input = p.getByLabel('Příkazový řádek');
  const cmd = async (t, wait = 300) => { await input.click(); await input.fill(t); await input.press('Enter'); await p.waitForTimeout(wait); };
  const prompt = async () => (await p.textContent('[data-draft-prompt]').catch(() => '')) || '';
  const dbox = async () => p.locator('[data-draft-canvas]').boundingBox();
  const view = async () => JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view'));
  const scr = async (X, Y) => { const v = await view(); const bb = await dbox(); return [bb.x + (X - v.cx) * v.scale + v.w / 2, bb.y + v.h / 2 - (Y - v.cy) * v.scale]; };
  const clickW = async (X, Y) => { const [x, y] = await scr(X, Y); await p.mouse.move(x - 2, y + 2); await p.mouse.move(x, y); await p.mouse.click(x, y); await p.waitForTimeout(250); };

  // ═══ B75 ═══
  await cmd('hladina', 600);
  await p.waitForSelector('[data-layer-panel]', { timeout: 10000 });
  await p.click('[data-layer-new]');
  const ln = p.locator('[data-layer-name-input]');
  await ln.waitFor({ timeout: 5000 });
  await ln.fill('QA_OFFSET');
  await ln.press('Enter');
  await p.waitForTimeout(300);
  await p.locator('[data-layer-panel]').getByRole('button', { name: 'Nastavit aktuální', exact: true }).click();
  await p.waitForTimeout(400);
  let d = await doc();
  ok(d.layers.some((l) => l.name === 'QA_OFFSET') && !d.layers.some((l) => l.name === 'Hladina1'), 'B75: hladina přejmenována na QA_OFFSET');
  ok(d.vars.clayer === 'QA_OFFSET', `B75: Nastavit aktuální hned po přejmenování → aktuální QA_OFFSET (${d.vars.clayer})`);
  await p.screenshot({ path: S + 'b75.png' });

  // ═══ B64 ═══
  await draft('kótovací-styl nový QA_A z ISO-25; kótovací-styl nový QA_B z ISO-25');
  await cmd('kótovací-styl', 600);
  await p.waitForSelector('[data-annot-styles]', { timeout: 10000 });
  await p.click('[data-dimstyle="QA_A"]');
  await p.waitForTimeout(200);
  const dimtxt = p.locator('[data-dimvar="dimtxt"]');
  const v0 = await dimtxt.inputValue();
  await dimtxt.fill('-1');
  await dimtxt.press('Enter');
  await p.waitForTimeout(400);
  ok((await dimtxt.inputValue()) === v0, `B64: odmítnutá hodnota −1 se v poli QA_A nedrží (${await dimtxt.inputValue()} = ${v0})`);
  await p.click('[data-dimstyle="QA_B"]');
  await p.waitForTimeout(300);
  ok((await dimtxt.inputValue()) === v0, `B64: po přepnutí na QA_B pole ukazuje hodnotu QA_B (${await dimtxt.inputValue()})`);
  d = await doc();
  ok(d.dimStyles.filter((s) => /^QA_/.test(s.name)).every((s) => String(s.dimtxt) === v0), 'B64: oba styly mají v dokumentu platnou DIMTXT');
  await p.screenshot({ path: S + 'b64.png' });

  // ═══ B86 ═══
  await draft('rozvržení nové QA_A3 A3');
  await draft('rozvržení nastavit QA_A3');
  await p.waitForTimeout(500);
  await p.locator('[data-draft-panel-tabs]').getByRole('button', { name: 'Stránka', exact: true }).click();
  const lname = p.locator('[data-layout-name]');
  await lname.waitFor({ timeout: 10000 });
  await lname.fill('QA_CANCEL');
  await lname.press('Escape');
  await p.waitForTimeout(400);
  d = await doc();
  ok(d.layouts.some((l) => l.name === 'QA_A3') && !d.layouts.some((l) => l.name === 'QA_CANCEL'), 'B86: Escape název rozvržení neuloží');
  ok((await lname.inputValue()) === 'QA_A3', `B86: pole po Escape ukazuje původní název (${await lname.inputValue()})`);
  await lname.fill('QA_OK');
  await lname.press('Enter');
  await p.waitForTimeout(400);
  d = await doc();
  ok(d.layouts.some((l) => l.name === 'QA_OK'), 'B86: Enter název potvrdí');
  await draft('rozvržení model');
  await p.waitForTimeout(400);

  // ═══ B69 ═══
  await draft('obdélník 0,0 40,20; šrafa 20,10 ""; zoom okno -10,-10 60,40');
  await p.waitForTimeout(400);
  d = await doc();
  const hid = d.entities.find((e) => e.type === 'hatch').id;
  await cmd(`upravit-šrafu ${hid}`);
  await cmd('úhel');
  await clickW(5, 5); // první bod
  await cmd('30'); // číslo místo druhého bodu
  ok(/volb/i.test(await prompt()), `B69: po čísle zpět v nabídce voleb („${await prompt()}“)`);
  await cmd('úhel');
  await clickW(30, 5); // nový první bod – nesmí dokončit se starým bodem
  ok(/úhel/i.test(await prompt()), `B69: po kliknutí nového prvního bodu dál výzva úhlu („${await prompt()}“)`);
  await clickW(40, 15); // druhý bod → 45°
  await cmd('');
  await p.waitForTimeout(300);
  d = await doc();
  const ang = d.entities.find((e) => e.id === hid).angle;
  ok(Math.abs(ang - 45) < 1, `B69: úhel z nového prvního bodu = 45° (${ang})`);
  await p.screenshot({ path: S + 'b69.png' });

  // ═══ B90 ═══
  const n0 = (await doc()).entities.length;
  await cmd('text 0,30 2.5 0');
  await cmd('RADEK1');
  ok(/text/i.test(await prompt()), `B90: TEXT dál čeká na další řádek („${await prompt()}“)`);
  // uložení / export / každé volání window.mncad nejdřív zapíše rozepsané změny – tady getDocument
  d = await doc();
  ok(d.entities.length === n0 + 1 && d.entities.some((e) => e.type === 'text' && e.s === 'RADEK1'), `B90: dokument po bariéře obsahuje rozepsaný text (${d.entities.length} vs ${n0 + 1})`);
  ok(!/text/i.test(await prompt()), `B90: příkaz TEXT ukončen („${await prompt()}“)`);
  ok(/rozpracovaný příkaz/i.test(await p.locator('[data-draft-cmdline]').innerText()), 'B90: protokol hlásí ukončení rozpracovaného příkazu');

  // ═══ B82 ═══
  await draft('kružnice 200,0 3; blok QA_MOUNT 200,0 poslední smazat; vložit QA_MOUNT 200,0 1 1 0; vložit QA_MOUNT 220,0 1 1 0');
  await p.waitForTimeout(300);
  await cmd('upravit-blok QA_MOUNT', 600);
  await p.waitForSelector('[data-bedit-bar]', { timeout: 10000 });
  d = await doc();
  const bc = d.blocks.find((x) => x.name === 'QA_MOUNT').entities.find((e) => e.type === 'circle');
  await cmd(`nastavit ${bc.id} r 4`);
  d = await doc();
  ok(d.blocks.find((x) => x.name === 'QA_MOUNT').entities.find((e) => e.type === 'circle').r === 4, 'B82: v editoru bloku R4');
  await p.locator('[data-bedit-bar]').getByRole('button', { name: 'Zahodit', exact: true }).click();
  await p.waitForTimeout(500);
  const r = async () => (await doc()).blocks.find((x) => x.name === 'QA_MOUNT')?.entities.find((e) => e.type === 'circle')?.r;
  ok((await r()) === 3, 'B82: po Zahodit R3');
  await p.evaluate(() => window.mncad.undo(1));
  await p.waitForTimeout(500);
  const ru = await r();
  ok(ru !== 4, `B82: Zpět po Zahodit nevrátí odmítnuté R4 – relace bloku je jedna zahozená transakce, Zpět vrátí krok před ní (${ru})`);
  await p.evaluate(() => window.mncad.undo(1));
  await p.waitForTimeout(500);
  ok((await r()) !== 4, `B82: ani další Zpět nevrátí R4 (${await r()})`);
  await p.evaluate(() => window.mncad.redo(2));
  await p.waitForTimeout(500);
  ok((await r()) === 3, `B82: Znovu → R3 (${await r()})`);
  await p.screenshot({ path: S + 'b82.png' });

  ok(!errs.length, `bez chyb stránky (${errs.join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
