// Vlna 24, kolo 4, stopa m – GUI v produkčním sestavení s WebGL (swiftshader), neutrální geometrie:
//  TV-039 / TG2-CS-ROVINA  souřadný systém: formulář vypíše počátek a osy X, Y, Z; rámec se kreslí ve 3D okně;
//                          Skica → „… – rovina XY“ založí skicu na rovině XY rámce (asociativně)
//  NAV-03 / NAV-04 / NAV-07 panel Proměnné: přejmenovat, zrušit vazbu (ponechá aktuální hodnotu), smazat použitou
//  MIRROR-05               Zrcadlit prvky – Všechny dosavadní prvky jen nad zakládajícím prvkem: náhled + zrcadlení
//  NFC-01 / NFC-03         Formařské nástroje → Chlazení: kanály mimo díl odmítnuty; Vložit do sestavy = nová sestava s dílem
//  QA3-U77 / V76           2D polární pole Asociativní = jedno vložení s parametry v panelu vlastností; Esc v kontextové nabídce
// Spuštění: E2E_BASE=http://localhost:3804 node e2e/cad-w24r4-m.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
let sharp = null;
try { sharp = require('sharp'); } catch { /* bez sharp porovná PNG po bajtech */ }
const S = (process.argv[2] || '/tmp/e2e-w24r4-m').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w24r4-m: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://localhost:3804').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel|Lade den OpenCascade/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };
const num = (s) => Number(String(s).replace(/\s| /g, '').replace(',', '.'));
const docOf = (name, features) => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features });
const sk = (id, name, plane, entities) => ({ id, name, type: 'sketch', plane: { kind: 'base', name: plane, offset: 0 }, entities });
/** počet pixelů, které se liší (sharp), jinak 0 / 1 podle shody bajtů PNG */
const pixelDiff = async (a, b) => {
  if (!sharp) return a.equals(b) ? 0 : 1;
  const [ra, rb] = await Promise.all([sharp(a).raw().toBuffer({ resolveWithObject: true }), sharp(b).raw().toBuffer({ resolveWithObject: true })]);
  if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) return Infinity;
  const ch = ra.info.channels;
  let n = 0;
  for (let i = 0; i < ra.data.length; i += ch) {
    if (Math.abs(ra.data[i] - rb.data[i]) + Math.abs(ra.data[i + 1] - rb.data[i + 1]) + Math.abs(ra.data[i + 2] - rb.data[i + 2]) > 24) n++;
  }
  return n;
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  let acceptDialogs = false;
  const dialogs = [];
  p.on('dialog', (d) => { dialogs.push(d.message()); (acceptDialogs ? d.accept() : d.dismiss()).catch(() => {}); });
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const body = () => p.locator('body').innerText();
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(500); };
  const vol = async () => num(((await p.locator('[data-volume-chip]').first().innerText().catch(() => '')).match(/[\d  ,.]+/) || [''])[0]);
  const tab = async (name) => { await p.getByRole('button', { name, exact: true }).first().click(); await p.waitForTimeout(400); };
  const ribbon = async (label) => { await p.evaluate((l) => { const b = [...document.querySelectorAll('[data-ribbon] button')].find((x) => (x.getAttribute('aria-label') || x.innerText).replace('▼', '').trim() === l); if (!b) throw new Error('tlačítko ' + l); b.click(); }, label); await p.waitForTimeout(400); };
  const featRow = (id) => p.locator(`[data-feature-row="${id}"]`).first();
  const load = async (name, features) => { await p.keyboard.press('Escape').catch(() => {}); await run(JSON.stringify(docOf(name, features))); await p.waitForTimeout(1200); await idle(); };
  const safe = async (name, fn) => {
    if (ONLY && !ONLY.has(name)) return;
    try { await fn(); } catch (e) {
      const at = (String(e && e.stack || '').match(/cad-w24r4-m\.e2e\.cjs:(\d+)/) || [])[1];
      ok(false, `${name}: výjimka (ř. ${at}) ${String(e && e.message || e).split('\n')[0].slice(0, 300)}`);
      await p.screenshot({ path: S + `fail-${name}.png` }).catch(() => {});
      await p.keyboard.press('Escape').catch(() => {});
    }
  };

  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  await start(p);
  await p.keyboard.press('Escape').catch(() => {});
  const gl = (await p.locator('[data-gl-host]').count()) > 0 && !/WebGL není dostupné/.test(await body());
  ok(gl, 'WebGL je k dispozici (3D okno s data-gl-host, bez softwarového zobrazení)');

  // ═══ TV-039 / TG2-CS-ROVINA ═══
  await safe('csys', async () => {
    await run('nový díl "Rámec M"\nkvádr 60 40 10\nprvek csys origin={"kind":"xyz","p":[10,5,10]} xDir={"kind":"vector","v":[1,1,0]} zDir={"kind":"vector","v":[0,0,1]} size=40\nzobraz iso\nzobraz přizpůsobit');
    await idle();
    let d = await getDoc();
    const cs = d.features.find((f) => f.type === 'csys');
    ok(!!cs, `TV-039: souřadný systém založen (${cs && cs.name})`);
    // rámec ve 3D okně: snímek se souřadným systémem a po jeho potlačení se liší (osy se kreslí)
    const host = p.locator('[data-gl-host]').first();
    await p.mouse.move(5, 5);
    await p.waitForTimeout(800);
    const a1 = await host.screenshot();
    await p.waitForTimeout(600);
    const a2 = await host.screenshot();
    const noise = await pixelDiff(a1, a2);
    await run(`potlačit "${cs.name}"`);
    await idle(); await p.waitForTimeout(800);
    const b1 = await host.screenshot();
    const diff = await pixelDiff(a1, b1);
    fs.writeFileSync(S + 'csys-zobrazen.png', a1); fs.writeFileSync(S + 'csys-potlacen.png', b1);
    ok(diff > Math.max(40, noise * 4), `TV-039: rámec souřadného systému se kreslí ve 3D okně s WebGL (rozdíl ${diff} px, šum ${noise} px)`);
    await run(`zapnout "${cs.name}"`);
    await idle();
    // formulář: počátek a výsledné osy
    await featRow(cs.id).click(); await p.waitForTimeout(1500);
    const info = await p.getByText(/souřadný systém: počátek/).first().innerText().catch(() => '');
    ok(/počátek 10; 5; 10/.test(info) && /osa X 0[,.]71; 0[,.]71; 0/.test(info) && /osa Y -0[,.]71; 0[,.]71; 0/.test(info) && /osa Z 0; 0; 1/.test(info), `TV-039: formulář vypíše počátek a osy X, Y, Z („${info}“)`);
    await p.screenshot({ path: S + 'csys-formular.png' });
    await p.getByRole('button', { name: /^Storno/ }).first().click().catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
    await p.waitForTimeout(500);
    // Skica → „Souřadný systém 1 – rovina XY“
    await tab('Tvorba');
    await ribbon('Skica');
    const item = p.getByText(`${cs.name} – rovina XY`, { exact: true }).first();
    ok(await item.isVisible().catch(() => false), `TG2-CS-ROVINA: nabídka Skica nabízí „${cs.name} – rovina XY“`);
    await p.screenshot({ path: S + 'csys-skica-nabidka.png' });
    await item.click();
    await p.waitForTimeout(1500);
    d = await getDoc();
    const skf = d.features.filter((f) => f.type === 'sketch').pop();
    const pl = skf && skf.plane;
    const near = (u, v) => !!u && u.every((x, i) => Math.abs(x - v[i]) < 1e-6);
    ok(!!skf && skf.planeDef && skf.planeDef.kind === 'datum' && skf.planeDef.featureId === cs.id, `TG2-CS-ROVINA: skica svázaná s rámcem (planeDef ${JSON.stringify(skf && skf.planeDef)})`);
    ok(!!pl && pl.kind === 'custom' && near(pl.origin, [10, 5, 10]) && near(pl.normal, [0, 0, 1]) && near(pl.xDir, [Math.SQRT1_2, Math.SQRT1_2, 0]), `TG2-CS-ROVINA: rovina skici = XY rámce (počátek, normála Z, osa X rámce) (${JSON.stringify(pl)})`);
    await p.screenshot({ path: S + 'csys-skica.png' });
    await p.keyboard.press('Escape').catch(() => {});
    await p.waitForTimeout(400);
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ═══ NAV-03 / NAV-07 / NAV-04 ═══
  await safe('vars', async () => {
    await run('nový díl "Proměnné M"\nkvádr 60 40 10\nproměnná delka = 100\nupravit "Kvádr 1" size.0==delka size.1==delka/2');
    await idle();
    ok(Math.abs((await vol()) - 50) < 0.05, `NAV: výchozí těleso 100 × 50 × 10 = 50 cm³ (${await vol()})`);
    await tab('Nástroje');
    await ribbon('Proměnné');
    await p.waitForTimeout(500);
    // NAV-03: přejmenovat delka → L
    const nameIn = p.getByLabel('Název proměnné').first();
    await nameIn.fill('L'); await nameIn.press('Enter');
    await idle();
    let d = await getDoc();
    const bvals = Object.values(d.bindings || {}).sort();
    ok(d.variables.length === 1 && d.variables[0].name === 'L' && JSON.stringify(bvals) === JSON.stringify(['L', 'L/2']), `NAV-03: proměnná přejmenována a vazby přepsány (${JSON.stringify(d.bindings)})`);
    ok(!/Neznámá proměnná/.test(await body()) && Math.abs((await vol()) - 50) < 0.05, `NAV-03: žádná neznámá proměnná, těleso dál 50 cm³ (${await vol()})`);
    await p.screenshot({ path: S + 'nav03.png' });
    // NAV-07: Zrušit vazbu size.1 = L/2 → zůstane 50
    const clicked = await p.evaluate(() => {
      const bt = [...document.querySelectorAll('button[title="Zrušit vazbu"]')].find((x) => /size\.1/.test(x.parentElement && x.parentElement.innerText || ''));
      if (!bt) return false;
      bt.click();
      return true;
    });
    ok(clicked, 'NAV-07: v panelu je tlačítko Zrušit vazbu u size.1');
    await idle();
    d = await getDoc();
    const box = d.features.find((f) => f.type === 'box');
    ok(JSON.stringify(Object.keys(d.bindings || {})) === JSON.stringify([`${box.id}:size.0`]) && box.size[1] === 50 && Math.abs((await vol()) - 50) < 0.05, `NAV-07: vazba zrušena, ponechána aktuální hodnota 50 (size ${JSON.stringify(box.size)}, ${await vol()} cm³)`);
    // NAV-04: smazat použitou L → dotaz, dosazení 100
    acceptDialogs = true;
    const nd = dialogs.length;
    await p.locator('tr:has(input[aria-label="Název proměnné"]) button[title="Smazat"]').first().click();
    await idle();
    acceptDialogs = false;
    d = await getDoc();
    const box2 = d.features.find((f) => f.type === 'box');
    ok(dialogs.length === nd + 1 && /používá/.test(dialogs[nd] || ''), `NAV-04: smazání použité proměnné se zeptá („${(dialogs[nd] || '').slice(0, 90)}“)`);
    ok((d.variables || []).length === 0 && Object.values(d.bindings || {}).every((e) => !/\bL\b/.test(e)) && box2.size[0] === 100 && box2.size[1] === 50 && Math.abs((await vol()) - 50) < 0.05, `NAV-04: proměnná smazána, dosazeno 100, těleso 100 × 50 (${JSON.stringify(box2.size)}, ${await vol()} cm³)`);
    ok(!/Neznámá proměnná/.test(await body()), 'NAV-04: žádná nevyřešená vazba');
    await p.screenshot({ path: S + 'nav04.png' });
  });

  // ═══ MIRROR-05 ═══
  await safe('mirror', async () => {
    await load('Zrcadlo M', [
      sk('s', 'Skica 1', 'XY', [{ id: 'r', type: 'rect', cx: 0, cy: 0, w: 20, h: 20, r: 0, angle: 0 }]),
      { id: 'x', name: 'Základ', type: 'extrude', sketchId: 's', distance: 10, symmetric: false, reverse: false, mode: 'new' },
      { id: 'm', name: 'Zrcadlit prvky 1', type: 'ext', ext: 'adv.mirrorFeatures', data: { all: true, plane: 'YZ', offset: 30 } },
    ]);
    const v = await vol();
    ok(Math.abs(v - 8) < 0.05, `MIRROR-05: Všechny nad samotným základem zrcadlí základ jako ruční výběr → 2 × 4 cm³ (${v})`);
    ok(!/Před zrcadlením tu nejsou žádné prvky/.test(await body()), 'MIRROR-05: žádná chyba „bez prvků“');
    await p.locator('aside button', { hasText: /^Historie$/ }).first().click().catch(() => {}); await p.waitForTimeout(300);
    await p.locator('aside').first().getByText('Zrcadlit prvky 1', { exact: true }).first().click(); await p.waitForTimeout(1500); await idle();
    const pv = await p.locator('[data-mirror-all-preview]').innerText().catch(() => '');
    ok(/Zahrne: Základ/.test(pv) && /jako při ručním výběru/.test(pv), `MIRROR-05: náhled volby Všechny vysvětlí zrcadlení zakládajícího prvku (${pv.slice(0, 200)})`);
    await p.screenshot({ path: S + 'mirror05.png' });
    await p.getByRole('button', { name: /^Storno/ }).first().click().catch(() => {});
    await p.waitForTimeout(400);
  });

  // ═══ NFC-01 / NFC-03 ═══
  await safe('cooling', async () => {
    await run('nový díl "Deska M"\nkvádr 120 80 10');
    await idle();
    const n0 = (await getDoc()).features.length;
    const v0 = await vol();
    await tab('Nástroje');
    await p.getByRole('button', { name: /Formařské nástroje/ }).first().click(); await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Chlazení', exact: true }).last().click(); await p.waitForTimeout(500);
    // NFC-01: výchozí hloubka 15 mm pod spodní plochou desky Z 0…10 → kanály díl minou
    await p.getByRole('button', { name: 'Vrtat do dílu (negativ)', exact: true }).first().click();
    await p.waitForTimeout(1200); await idle();
    let d = await getDoc();
    ok(/Kanály by díl celé minuly/.test(await body()), 'NFC-01: Vrtat do dílu mimo díl → hláška ✗ s důvodem');
    ok(d.kind !== 'assembly' && d.features.length === n0 && Math.abs((await vol()) - v0) < 1e-6, `NFC-01: žádný nový prvek, objem beze změny (${d.features.length} prvků, ${await vol()} cm³)`);
    await p.screenshot({ path: S + 'nfc01.png' });
    // NFC-03: Vložit do sestavy → nová sestava s dílem i okruhem, díl zůstane
    await p.getByRole('button', { name: 'Vložit do sestavy', exact: true }).first().click();
    await p.waitForTimeout(2500); await idle();
    d = await getDoc();
    ok(d.kind === 'assembly' && (d.components || []).length === 2, `NFC-03: nová sestava se 2 komponentami (${d.kind}, ${(d.components || []).length})`);
    ok((d.components || []).some((c) => c.source && c.source.kind === 'part' && c.source.doc.name === 'Deska M' && c.fixed), 'NFC-03: díl „Deska M“ je v sestavě (ukotvený)');
    ok((d.components || []).some((c) => c.source && c.source.kind === 'part' && c.source.doc.name !== 'Deska M'), 'NFC-03: okruh chlazení je druhá komponenta');
    await p.screenshot({ path: S + 'nfc03.png' });
    const tabs = await p.locator('button[aria-label^="Zavřít "]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
    ok(tabs.includes('Zavřít Deska M'), `NFC-03: záložka dílu zůstala (${tabs.join(' | ')})`);
    await p.locator('button', { hasText: /^Deska M$/ }).first().click().catch(() => {});
    await p.waitForTimeout(1500);
    const d2 = await getDoc();
    ok(d2.kind !== 'assembly' && d2.name === 'Deska M' && d2.features.length === n0, `NFC-03: díl s historií beze změny (${d2.kind}, ${d2.features && d2.features.length})`);
  });

  // ═══ QA3-U77 + V76 ═══
  await safe('u77', async () => {
    await run('2d nový POLEM');
    await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
    await p.waitForTimeout(800);
    const draft = (s) => p.evaluate((s) => window.mncad.draft(s), s);
    const ents = async () => (await getDoc()).draft.entities;
    const prompt = async () => (await p.textContent('[data-draft-prompt]').catch(() => '')) || '';
    const logText = async () => (await p.textContent('[data-draft-log]').catch(() => '')) || '';
    const cmd = async (t) => { await p.fill('[data-draft-input]', t); await p.press('[data-draft-input]', 'Enter'); await p.waitForTimeout(250); };
    const view = async () => JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view'));
    const scr = async (X, Y) => { const v = await view(); const bb = await p.locator('[data-draft-canvas]').boundingBox(); return [bb.x + (X - v.cx) * v.scale + v.w / 2, bb.y + v.h / 2 - (Y - v.cy) * v.scale]; };
    const clickW = async (X, Y, opt = {}) => { const [x, y] = await scr(X, Y); await p.mouse.move(x - 2, y + 2); await p.mouse.move(x, y); await p.mouse.click(x, y, opt); await p.waitForTimeout(250); };
    const panel = async () => p.locator('[data-props-panel]').first().getAttribute('data-props-panel').catch(() => null);
    // kontextová nabídka 2D (plovoucí, i zúžená na obecné položky) – vždy obsahuje „Vybrat vše“
    const menuVisible = async () => p.locator('div.fixed').filter({ hasText: 'Vybrat vše' }).first().isVisible().catch(() => false);
    await draft('kružnice 10,0 2; zoom okno -20,-20 20,20');
    await p.waitForTimeout(300);
    const id = (await ents())[0].id;
    await cmd(`pole-polární ${id}`);
    await cmd('0,0'); await cmd('6'); await cmd('360'); await cmd('ano');
    ok(/Polární pole 6 položek po 60/.test(await prompt()), `U77: výzva shrne pole („${await prompt()}“)`);
    const assoc = p.locator('[data-kw="associative"]').first();
    ok((await assoc.count()) === 1, 'U77: výzva polárního pole nabízí Asociativní');
    await assoc.click(); await p.waitForTimeout(600);
    let E = await ents();
    const ins = E.find((e) => e.type === 'insert');
    ok(E.length === 1 && ins && ins.arr && ins.arr.kind === 'polar' && ins.arr.items.length === 5, `U77: jedno vložení s polárním polem 6 položek (${JSON.stringify(ins && ins.arr && { kind: ins.arr.kind, items: ins.arr.items.length })})`);
    ok(/asociativní polární pole 6 položek/.test(await logText()), 'U77: protokol ohlásí asociativní pole a jak ho rozložit');
    // V76: vybrat kopii → pravý klik → Esc zavře nabídku (výběr zůstane), druhý Esc zruší výběr (nabídka nezůstane)
    await clickW(7, 8.660);
    ok((await panel()) === '1', `U77: klik na kopii vybere vložení pole (panel ${await panel()})`);
    ok(await p.locator('[data-field="arr.n"]').first().isVisible().catch(() => false), 'U77: panel vlastností nabízí počet položek pole');
    ok(/Úhel vyplnění/.test(await p.locator('[data-props-panel]').first().innerText()) && /Střed pole/.test(await p.locator('[data-props-panel]').first().innerText()), 'U77: panel vlastností nabízí úhel vyplnění a střed pole');
    await p.screenshot({ path: S + 'u77-panel.png' });
    await clickW(7, 8.660, { button: 'right' });
    ok((await menuVisible()) && (await p.getByText(/^Smazat \(1\)$/).first().isVisible().catch(() => false)), 'V76: pravý klik na kopii otevřel kontextovou nabídku s položkami výběru');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(!(await menuVisible()), 'V76: první Esc nabídku zavřel');
    ok((await panel()) === '1', `V76: výběr po prvním Esc zůstal (${await panel()})`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(!(await menuVisible()) && (await panel()) !== '1', `V76: druhý Esc zrušil výběr a žádná nabídka nezůstala (panel ${await panel()})`);
    await p.screenshot({ path: S + 'v76-esc.png' });
    // změna počtu položek v panelu
    await clickW(7, 8.660);
    const nIn = p.locator('[data-field="arr.n"]').first();
    await nIn.fill('8'); await nIn.press('Enter'); await p.waitForTimeout(500);
    E = await ents();
    const ins2 = E.find((e) => e.type === 'insert');
    ok(E.length === 1 && ins2.arr.n === 8 && ins2.arr.items.length === 7, `U77: počet 8 v panelu přepočte položky (${ins2.arr.n}, ${ins2.arr.items.length})`);
    await p.screenshot({ path: S + 'u77-n8.png' });
    // rozložit = samostatné kopie
    await draft(`rozložit ${ins2.id}`);
    await p.waitForTimeout(400);
    E = await ents();
    ok(E.length === 8 && E.every((e) => e.type === 'circle'), `U77: rozložit dá 8 samostatných kružnic (${E.map((e) => e.type).join(',')})`);
  });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { ok(false, 'výjimka: ' + (e && e.stack ? e.stack : e)); });
