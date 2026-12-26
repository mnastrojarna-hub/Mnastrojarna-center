// Vlna 24, kolo 2, stopa x3 – GUI regrese obsluhy 2D výkresu (QA3-U84…U111):
//  U84 filtr bloků bez shody ≠ prázdný katalog · U93 nápověda aktuální hladiny · U96 neprůhledné záhlaví hladin
//  U91 Zamknout hladinu objektu bez předvýběru = klikací výzva · U92 vypnutí aktuální hladiny s upozorněním
//  U94 Měřítko čar z nabídky · U95 HEX barva s vysvětlením · U101 Enter na tlačítku neopakuje příkaz
//  U99 Esc po provedené části = „Ukončeno – změny zůstávají“ · U103 tloušťka čar kótovacího stylu výběrem
//  U100 rozpor razítka v panelu atributů · U108 přesah papíru v panelu tisku · U110 / U111 DPI s vysvětlením a limitem
//  U105 vložení výkresu → hned Přesunout s náhledem · U104 zrušené uložení = zpráva o zrušení
// Spuštění: E2E_BASE=http://localhost:3719 node e2e/cad-w24r2-x3.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w24r2-x3').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await start(p);
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.mncad.run('2d nový X3'));
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await p.waitForTimeout(600);
  const draft = (s) => p.evaluate((s) => window.mncad.draft(s), s);
  const doc = () => p.evaluate(() => window.mncad.getDocument().draft);
  const body = () => p.locator('body').innerText();
  const logText = () => p.locator('[data-draft-log]').innerText();
  const cmd = async (t) => { const i = p.locator('[data-draft-input]'); await i.click(); await i.fill(t); await i.press('Enter'); await p.waitForTimeout(350); };
  const tab = async (t) => { await p.locator(`[data-draft-tab="${t}"]`).click(); await p.waitForTimeout(250); };
  const rbtn = (label) => p.locator('[data-ribbon] button').filter({ hasText: label }).first();

  // ── U84: filtr správce bloků ──
  let r = await draft('čára 0,0 10,0; blok QA_A 0,0 e1');
  ok(r.ok, 'blok QA_A vytvořen');
  await tab('blocks');
  await rbtn('Správce bloků').click();
  await p.waitForSelector('[data-blocks-panel]');
  await p.locator('[data-blocks-panel] input').first().fill('NENI_BLOK');
  await p.waitForTimeout(250);
  const bp = await p.locator('[data-blocks-panel]').innerText();
  ok((await p.locator('[data-blocks-nomatch]').count()) === 1 && !/nemá žádné bloky/.test(bp), `U84 filtr bez shody: „Žádný blok neodpovídá filtru“, ne prázdný katalog (${bp.slice(0, 90).replace(/\n/g, ' ')})`);
  await p.locator('[data-blocks-panel] input').first().fill('QA_');
  await p.waitForTimeout(250);
  ok((await p.locator('[data-block-row="QA_A"]').count()) === 1, 'U84 po změně filtru se blok vrátí');

  // ── U93 / U96 / U92 / U95: správce hladin ──
  let many = 'hladina nová L00';
  for (let i = 1; i < 90; i++) many += `; hladina nová L${String(i).padStart(2, '0')}`;
  await draft(many);
  await draft('hladina nová CUR; hladina aktuální CUR');
  await tab('layers');
  await rbtn('Správce hladin').click();
  await p.waitForSelector('[data-layer-panel]');
  const curRow = p.locator('[data-layer-row="CUR"]');
  ok((await curRow.locator('[data-layer-current]').getAttribute('title')) === 'Aktuální hladina', 'U93 ikona aktuální hladiny: „Aktuální hladina“');
  ok((await p.locator('[data-layer-row="L05"] [data-layer-current]').getAttribute('title')) === 'Nastavit jako aktuální hladinu', 'U93 ostatní: „Nastavit jako aktuální hladinu“ (bez nepravdivého dvojkliku)');
  ok(/přejmenovat/.test((await p.locator('[data-layer-row="L05"] td').nth(1).getAttribute('title')) || ''), 'U93 název: „Dvojklik = přejmenovat“');
  // U96: posun seznamu – v místě záhlaví je záhlaví, ne řádek
  const scroller = p.locator('[data-layer-panel] .overflow-auto').first();
  await scroller.evaluate((el) => { el.scrollTop = 333; });
  await p.waitForTimeout(250);
  const hit = await p.evaluate(() => {
    const th = [...document.querySelectorAll('[data-layer-panel] thead th')].find((x) => /barva/i.test(x.textContent || ''));
    const rc = th.getBoundingClientRect();
    const el = document.elementFromPoint(rc.left + 6, rc.top + rc.height / 2);
    return { inHead: !!el?.closest('thead'), z: getComputedStyle(th.closest('thead')).zIndex };
  });
  ok(hit.inHead && hit.z === '10', `U96 záhlaví BARVA při posunu nepřekryté řádkem (${JSON.stringify(hit)})`);
  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await p.waitForTimeout(200);
  // U92: vypnutí aktuální hladiny v panelu → upozornění
  await curRow.locator('[data-layer-on]').click();
  await p.waitForTimeout(400);
  ok(/aktuální hladina „CUR“ je vypnutá/.test(await body()), 'U92 vypnutí aktuální hladiny v panelu upozorní');
  await curRow.locator('[data-layer-on]').click();
  // U95: HEX barva
  await curRow.locator('[data-layer-color]').click();
  await p.waitForSelector('[data-color-picker]');
  await p.locator('[data-hex-input]').fill('#GGGGGG');
  await p.waitForTimeout(150);
  ok((await p.locator('[data-hex-error]').count()) === 1 && (await p.locator('[data-hex-ok]').isDisabled()), 'U95 #GGGGGG: chyba s požadovaným tvarem, OK neaktivní');
  ok(/#RRGGBB/.test(await p.locator('[data-hex-error]').innerText()), 'U95 hláška uvádí #RRGGBB');
  await p.locator('[data-hex-input]').fill('#abc');
  await p.waitForTimeout(150);
  ok((await p.locator('[data-hex-error]').count()) === 0, 'U95 #abc přijato (jako v náhledu)');
  await p.locator('[data-hex-ok]').click();
  await p.waitForTimeout(300);
  ok((await doc()).layers.find((l) => l.name === 'CUR').color === '#aabbcc', 'U95 #abc uloženo jako #aabbcc');

  // ── U91: Zamknout hladinu objektu bez předvýběru → klikací výzva ──
  await draft('kružnice 0,0 5; vyber nic');
  await rbtn('Zamknout hladinu objektu').click();
  await p.waitForTimeout(300);
  const pr = await p.locator('[data-draft-prompt]').innerText();
  ok(/jehož hladinu zamknout/.test(pr), `U91 bez předvýběru výzva k výběru objektu (${pr})`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  // ── U94: Měřítko čar z nabídky ──
  await rbtn('Měřítko čar').click();
  await p.waitForTimeout(250);
  await p.locator('[data-cad-menu] button').filter({ hasText: /^LTSCALE 2$/ }).first().click();
  await p.waitForTimeout(400);
  ok((await doc()).vars.ltscale === 2, 'U94 Měřítko čar → LTSCALE 2 klikem');

  // ── U101: Enter na zaostřeném tlačítku neopakuje poslední příkaz ──
  await cmd('čára');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  await p.locator('[data-draft-tab="draw"]').focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  const pr2 = (await p.locator('[data-draft-prompt]').innerText()).trim();
  ok(!/bod/i.test(pr2), `U101 Enter na tlačítku nespustí znovu Čáru (výzva: „${pr2}“)`);
  await p.keyboard.press('Escape');

  // ── U99: Esc po nakreslené úsečce ──
  await cmd('čára');
  await cmd('100,100');
  await cmd('120,100');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  ok(/Ukončeno – provedené změny zůstávají/.test(await logText()), 'U99 Esc po vytvoření části: „Ukončeno – provedené změny zůstávají“');

  // ── U103: tloušťka kótovacích čar výběrem ──
  await tab('annotate');
  await rbtn('Kótovací styly').click();
  await p.waitForSelector('[data-annot-styles]');
  await p.locator('select[data-dimvar="dimlwd"]').selectOption('0.5');
  await p.waitForTimeout(300);
  await p.locator('select[data-dimvar="dimlwe"]').selectOption('ByLayer');
  await p.waitForTimeout(300);
  const ds = (await doc()).dimStyles.find((d) => d.name === 'ISO-25') || (await doc()).dimStyles[0];
  ok(ds.dimlwd === 0.5 && ds.dimlwe === 'ByLayer', `U103 DIMLWD 0,5 a DIMLWE DleHladiny z panelu (${ds.dimlwd}, ${ds.dimlwe})`);
  ok((await p.locator('select[data-dimvar="dimclrd"]').count()) === 1, 'U103 i barva kótovacích čar výběrem');

  // ── U100: razítko – ruční FORMAT v rozporu s papírem ──
  await draft('rozvržení nové R1 A3');
  await p.waitForTimeout(500);
  const lay = (await doc()).layouts.find((l) => l.name === 'R1');
  const tb = lay.entities.find((e) => e.type === 'insert' && (e.attribs || []).some((a) => a.tag === 'FORMAT'));
  await draft(`upravit-atributy ${tb.id} FORMAT=A5`);
  await draft(`vyber ${tb.id}`);
  await tab('blocks');
  await rbtn('Správce bloků').click();
  await p.waitForTimeout(400);
  ok((await p.locator('[data-att-mismatch="FORMAT"]').count()) === 1, 'U100 panel atributů: FORMAT ruční hodnota ≠ papír');
  await p.locator('[data-att-restore="FORMAT"]').click();
  await p.waitForTimeout(500);
  const tb2 = (await doc()).layouts.find((l) => l.name === 'R1').entities.find((e) => e.id === tb.id);
  ok(tb2.attribs.find((a) => a.tag === 'FORMAT').value === 'A3', 'U100 Obnovit automaticky → A3');
  await draft('rozvržení model');
  await p.waitForTimeout(400);

  // ── U108 / U110 / U111: panel tisku ──
  await draft('kružnice 0,0 50; čára -200,0 200,0');
  await tab('output');
  await rbtn('Tisk / PDF').click();
  await p.waitForSelector('[data-plot-panel]');
  await p.locator('select[data-plot="target"]').selectOption('model');
  await p.locator('select[data-plot="scale"]').selectOption('10:1');
  await p.waitForTimeout(600);
  ok((await p.locator('[data-plot-outside]').count()) === 1, 'U108 pevné měřítko 10:1: upozornění „objektů přesahuje papír“');
  await p.locator('[data-plot-fit]').click();
  await p.waitForTimeout(600);
  ok((await p.locator('[data-plot-outside]').count()) === 0, 'U108 Vejít na papír upozornění odstraní');
  await p.locator('select[data-plot="format"]').selectOption('png');
  await p.locator('select[data-plot="size"]').selectOption('A4');
  await p.waitForTimeout(400);
  await p.locator('[data-plot-dpi]').fill('29');
  await p.waitForTimeout(200);
  ok(/Nejméně 30 DPI/.test(await p.locator('[data-plot-dpi-info]').innerText()) && (await p.locator('[data-plot-go]').isDisabled()) && (await p.locator('[data-plot-dpi]').inputValue()) === '29', 'U110 DPI 29: hodnota zůstane, vysvětlení „Nejméně 30 DPI“, Tisk neaktivní');
  await p.locator('[data-plot-dpi]').fill('1200');
  await p.waitForTimeout(300);
  const lim = await p.locator('[data-plot-dpi-info]').innerText();
  ok(/nejvýš \d+ DPI/.test(lim) && (await p.locator('[data-plot-go]').isDisabled()), `U111 1200 DPI na A4: limit v panelu před exportem (${lim})`);
  await p.locator('[data-plot-dpi]').fill('300');
  await p.waitForTimeout(300);
  ok(/PNG \d+×\d+ px/.test(await p.locator('[data-plot-dpi-info]').innerText()) && !(await p.locator('[data-plot-go]').isDisabled()), 'U111 300 DPI: odhad px, Tisk aktivní');

  // ── U105: Vložit výkres → hned Přesunout ──
  const src = await draft('export dxf');
  const file = src.results.find((x) => x.data && x.data.file).data.file;
  const fpath = path.join(S, 'vlozit.dxf');
  fs.writeFileSync(fpath, file.text);
  await tab('output');
  const fc = p.waitForEvent('filechooser', { timeout: 15000 });
  await rbtn('Vložit výkres').click();
  const chooser = await fc;
  await chooser.setFiles(fpath);
  await p.waitForTimeout(3000);
  const pr3 = await p.locator('[data-draft-prompt]').innerText();
  ok(/základní bod/i.test(pr3), `U105 po vložení výkresu běží Přesunout s výzvou bodu (${pr3})`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  // ── U104: zrušené uložení exportu ──
  await p.evaluate(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });
    window.showSaveFilePicker = async () => { throw new DOMException('zrušeno', 'AbortError'); };
  });
  await cmd('export dxf');
  await p.waitForTimeout(800);
  ok(/uložení „.*“ zrušeno – soubor nevznikl/.test(await logText()), 'U104 Storno dialogu uložení: zpráva o zrušení');

  await p.screenshot({ path: S + 'w24r2-x3-final.png' });
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: výjimka ' + (e && e.stack || e)); process.exitCode = 1; process.exit(1); });
