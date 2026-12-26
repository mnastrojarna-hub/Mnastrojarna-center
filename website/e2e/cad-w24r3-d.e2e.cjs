// Vlna 24, kolo 3, stopa d (úplnost kót, kontroly listu) – GUI regrese:
//  K1-6-GUI / Q-U12b  panel „Kontrola kót – co chybí“: řádky chybějících položek, klik = zvýraznění v pohledu,
//                     „Doplnit“ u řádku, „Doplnit vše“ → nic nechybí (n/n).
//  B07a / Q-U12c      nástroj Kóta: soustředné kružnice Ø12 / Ø14 – popis kandidáta „(i/n) – Tab další“, Tab přepne na druhou.
//  B07b               střed kružnice má přednost a vlastní značku (data-dim-center), popis „Střed kružnice“.
//  B07f               pole kóty po vložení: „✓ Kóta vložena“ (data-dim-box-state="placed"), Enter potvrdí.
//  C11                značka drsnosti do volné plochy (střed díry) se nevloží – hláška; na obrysu se otevře formulář.
//  C1                 detail bez kót = řádek v panelu; kóta v detailu (výkres kóta … pohled detail A) ho odstraní.
//  Q-U12b             pole vložené kóty mimo geometrii; další klik bez Enteru pokračuje další kótou.
//  Q-U12d             ruční měřítko, ve kterém se pohledy nevejdou → pruh s „Měřítko podle listu“ jedním klikem.
//  B08 / K1-7         panel na listu sestavy: „Kontrola listu sestavy“ a co chybí (výkresy dílů).
//  Q-U11              Kusovník › Výrobní dokumentace: nejdřív plán (nic se nezaloží), „Založit výkresy“ založí i díl mimo záložku.
// Spuštění: E2E_BASE=http://localhost:3743 node e2e/cad-w24r3-d.e2e.cjs <složka>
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
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const body = () => p.locator('body').innerText();
  const hoverText = () => p.evaluate(() => document.querySelector('[data-dim-hover]')?.textContent || '');
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  const openDrawing = async (script) => {
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    return String(log);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
  };
  /** bod modelu (x, y) v půdorysu → px obrazovky (umístění pohledů z atributu data-views) */
  const topMap = async () => {
    const g = await p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
    const v = g.views.find((x) => x.key === 'top');
    return (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k];
  };

  // ═════════════ K1-6-GUI / Q-U12b: panel „Co chybí“ ═════════════
  await step('co-chybi', async () => {
    const log = await openDrawing('nový díl "Deska D"\nkvádr 100 60 20\ndíra 12 skrz v 30 30 zahloubení 14 3\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres');
    const bad = log.split('\n').filter((l) => /^✗ /.test(l) && !/kót|neúpln/.test(l));
    ok(!bad.length, `díl a list bez kót založeny (✗ mimo chybějící kóty: ${bad.join(' | ').slice(0, 200) || 'žádné'})`);
    await openCheck();
    const dc = p.locator('[data-dim-check]').first();
    ok((await dc.getAttribute('data-dim-incomplete')) === '1', `panel: list bez kót je neúplný (velikosti ${await dc.getAttribute('data-dim-size')}, polohy ${await dc.getAttribute('data-dim-pos')})`);
    const rows0 = await p.locator('[data-dim-missing] [data-dim-miss]').count();
    ok(rows0 >= 3 && (await p.locator('[data-dim-missing]').count()) === 1, `K1-6: blok „Co chybí“ s řádky položek (${rows0})`);
    ok((await p.locator('[data-dim-add-all]').count()) === 1, 'K1-6: tlačítko „Doplnit vše“');
    // klik na řádek → zvýraznění v pohledu
    const firstRow = p.locator('[data-dim-focus-row]').first();
    const fid = await firstRow.getAttribute('data-dim-focus-row');
    await firstRow.click(); await p.waitForTimeout(500);
    const foc = p.locator('[data-dim-focus]');
    ok((await foc.count()) === 1 && (await foc.getAttribute('data-dim-focus')) === fid, `K1-6: klik na řádek zvýrazní položku v pohledu (${fid} → ${await foc.getAttribute('data-dim-focus-view').catch(() => '?')})`);
    ok((await p.locator(`[data-dim-miss="${fid}"][data-dim-focused="1"]`).count()) === 1, 'K1-6: řádek je označený jako zvýrazněný');
    await p.screenshot({ path: S + 'co-chybi-focus.png' });
    // „Doplnit“ u jednoho řádku
    const fillBtn = p.locator('[data-dim-fill]').first();
    const fillId = await fillBtn.getAttribute('data-dim-fill');
    const ann0 = ((await getDoc()).drawings?.[0]?.annotations || []).length;
    await fillBtn.click(); await p.waitForTimeout(1500);
    const rows1 = await p.locator('[data-dim-missing] [data-dim-miss]').count();
    const ann1 = ((await getDoc()).drawings?.[0]?.annotations || []).length;
    ok(rows1 < rows0 && ann1 > ann0 && (await p.locator(`[data-dim-miss="${fillId}"]`).count()) === 0, `Q-U12b: „Doplnit“ u řádku ${fillId} přidá kótu (poznámek ${ann0} → ${ann1}, řádků ${rows0} → ${rows1})`);
    // „Doplnit vše“ → nic nechybí
    await p.locator('[data-dim-add-all]').click();
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 60000 }).catch(() => {});
    const sz = await dc.getAttribute('data-dim-size'); const ps = await dc.getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc.getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `K1-6: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}, nic nechybí${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    ok((await p.locator('[data-dim-missing] [data-dim-miss]').count()) === 0 && /Co chybí: nic/.test(await p.locator('[data-dim-missing]').innerText().catch(() => '')), 'K1-6: „Co chybí: nic“, žádné řádky');
    await p.screenshot({ path: S + 'co-chybi-hotovo.png' });
    // C4: Ø soustředných kružnic dal dokótování do podélného pohledu – žádné ⚠ dia-concentric
    ok((await p.locator('[data-dim-sheet-issue="drawing.dia-concentric"]').count()) === 0, 'C4: díra se zahloubením (Ø12 + Ø14 na společné ose) nehlásí Ø na soustředných kružnicích');
    await p.getByRole('button', { name: /Skrýt kontrolu kót/ }).first().click().catch(() => {});
  });

  // ═════════════ B07a/b/f, Q-U12c: nástroj Kóta – kandidáti, střed, pole kóty ═════════════
  await step('kota', async () => {
    const T = await topMap();
    await p.locator('[data-drawing-workspace] header p').first().click().catch(() => {});
    await p.keyboard.press('d'); await p.waitForTimeout(300);
    const move = async (x, y) => { const [cx, cy] = T(x, y); await p.mouse.move(cx, cy); await p.waitForTimeout(200); };
    // střed díry
    await move(30.15, 30.1);
    let h = await hoverText();
    ok(/^Střed kružnice/.test(h) && (await p.locator('[data-dim-center]').count()) >= 1, `B07b: u středu díry „${h}“ a značka středu`);
    // mezi Ø12 a Ø14 (r 6 / 7): dva kandidáti, Tab přepne
    await move(30 + 6.5, 30);
    h = await hoverText();
    const m1 = /Kružnice: (Ø\d+)/.exec(h);
    ok(/\(1\/\d+\) – Tab další/.test(h) && !!m1, `B07a: soustředné kružnice – popis kandidáta „${h}“`);
    await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    const h2 = await hoverText();
    const m2 = /Kružnice: (Ø\d+)/.exec(h2);
    ok(!!m1 && !!m2 && m1[1] !== m2[1] && /\(2\/\d+\)/.test(h2), `B07a: Tab přepne na druhou kružnici („${h}“ → „${h2}“)`);
    await p.screenshot({ path: S + 'kota-tab.png' });
    // Q-U12c: u rohu desky vrchol před hranou
    await move(0.4, 59.7);
    h = await hoverText();
    ok(/^Bod/.test(h) && /vrchol/.test(h), `Q-U12c: u rohu vybere vrchol („${h}“)`);
    // vložit kótu vybrané kružnice: klik, umístění → pole „✓ Kóta vložena“
    await move(30 + 6.5, 30);
    await p.keyboard.press('Tab'); await p.waitForTimeout(250);
    const want = (/Kružnice: (Ø\d+)/.exec(await hoverText()) || [])[1];
    const [cx, cy] = T(30 + 6.5, 30); await p.mouse.click(cx, cy); await p.waitForTimeout(300);
    await move(70, 52);
    const [px, py] = T(70, 52); await p.mouse.click(px, py); await p.waitForTimeout(500);
    const box = p.locator('[data-dim-box]');
    ok((await box.count()) === 1 && (await box.getAttribute('data-dim-box-state')) === 'placed' && /✓ Kóta vložena/.test(await box.innerText()), `B07f: pole kóty „✓ Kóta vložena“ (${(await box.innerText().catch(() => '')).split('\n').slice(0, 2).join(' · ')})`);
    ok(!!want && (await p.locator('[data-dim-box-title]').innerText()).includes(want.replace('Ø', '')), `B07a: vložená kóta je přepnutá kružnice ${want}`);
    await p.screenshot({ path: S + 'kota-vlozena.png' });
    await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok((await box.count()) === 0, 'B07f: Enter pole zavře');
    // Q-U12b: další kóta bez Enteru – pole nepřekrývá výkres a další klik rovnou pokračuje výběrem
    await move(30 + 6.5, 30); await p.mouse.click(cx, cy); await p.waitForTimeout(300);
    const [qx, qy] = T(70, 40); await p.mouse.move(qx, qy); await p.waitForTimeout(150); await p.mouse.click(qx, qy); await p.waitForTimeout(500);
    const r = await box.boundingBox().catch(() => null);
    const [hx, hy] = T(30 + 6.5, 30);
    ok(!!r && (await box.getAttribute('data-dim-box-state')) === 'placed' && !(hx >= r.x && hx <= r.x + r.width && hy >= r.y && hy <= r.y + r.height), `Q-U12b: pole vložené kóty mimo kótovanou geometrii (pole ${r ? Math.round(r.x) + ',' + Math.round(r.y) : '–'})`);
    const nAnn = ((await getDoc()).drawings?.[0]?.annotations || []).length;
    await move(30 + 6.5, 30); await p.mouse.click(hx, hy); await p.waitForTimeout(400);
    ok((await box.count()) === 0 && /Kružnice vybrána/.test(await body()), 'Q-U12b: klik do výkresu bez Enteru zavře pole a rovnou vybere další kružnici');
    const [zx, zy] = T(70, 30); await p.mouse.move(zx, zy); await p.waitForTimeout(150); await p.mouse.click(zx, zy); await p.waitForTimeout(500);
    const nAnn2 = ((await getDoc()).drawings?.[0]?.annotations || []).length;
    ok(nAnn2 === nAnn + 1, `Q-U12b: druhá kóta vložena bez Enteru (${nAnn} → ${nAnn2})`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  });

  // ═════════════ C11: drsnost jen na obrys ═════════════
  await step('drsnost', async () => {
    const T = await topMap();
    await p.locator('[data-drawing-workspace] header p').first().click().catch(() => {});
    await p.keyboard.press('r'); await p.waitForTimeout(300);
    const n0 = ((await getDoc()).drawings?.[0]?.annotations || []).filter((a) => a.type === 'roughness').length;
    const [cx, cy] = T(30, 30); await p.mouse.move(cx, cy); await p.mouse.click(cx, cy); await p.waitForTimeout(500);
    const t = await body();
    ok(/Značku drsnosti klikněte na obrys plochy nebo na odkaz/.test(t), 'C11: klik do volné plochy (střed díry) → hláška, nic se nevloží');
    const n1 = ((await getDoc()).drawings?.[0]?.annotations || []).filter((a) => a.type === 'roughness').length;
    ok(n1 === n0, `C11: značek drsnosti beze změny (${n0} → ${n1})`);
    const [ex, ey] = T(60, 60.3); await p.mouse.move(ex, ey); await p.mouse.click(ex, ey); await p.waitForTimeout(600);
    const formUp = await p.evaluate(() => document.activeElement && document.activeElement.tagName === 'INPUT');
    ok(formUp, 'C11: klik u obrysu otevře formulář drsnosti');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await closeDrawing();
  });

  // ═════════════ C1: detail bez kót v panelu ═════════════
  await step('detail', async () => {
    await openDrawing('nový díl "Čep D"\nskica XY: čára 0 0 0 20 30 20 30 17 34 17 34 20 60 20 60 0\nrotovat osa X\nvýkres A3 na šířku pohledy přední,pravý\nvýkres detail přední v 32 18 poloměr 6\nvýkres');
    await openCheck();
    const it = p.locator('[data-dim-sheet-issue="drawing.detail-without-dims"]');
    ok((await it.count()) === 1 && /detail A nemá jedinou kótu/.test(await it.innerText()), `C1: panel – detail bez kót (${(await it.innerText().catch(() => '')).slice(0, 80)})`);
    await p.getByRole('button', { name: /Skrýt kontrolu kót/ }).first().click().catch(() => {});
    await closeDrawing();
    const log2 = await openDrawing('výkres kóta vodorovně pohled detail A 30 20 34 20\nvýkres');
    ok(/kóta 4 \(detail A/.test(log2), `C1: kóta v detailu příkazem – ${(/kóta 4[^\n]*/.exec(log2) || [''])[0].slice(0, 90)}`);
    await openCheck();
    ok((await p.locator('[data-dim-sheet-issue="drawing.detail-without-dims"]').count()) === 0, 'C1: po kótě v detailu hlášení zmizí');
    await p.getByRole('button', { name: /Skrýt kontrolu kót/ }).first().click().catch(() => {});
    await closeDrawing();
  });

  // ═════════════ Q-U12d: měřítko přes razítko – přeskládat jedním klikem ═════════════
  await step('meritko', async () => {
    await openDrawing('nový díl "Velká D"\nkvádr 400 300 20\nvýkres A4 měřítko 1:1 pohledy přední,horní\nvýkres');
    const w = p.locator('[data-fit-warning]');
    await w.waitFor({ timeout: 30000 }).catch(() => {});
    ok((await w.count()) === 1 && (await p.locator('[data-fit-fix="scale"]').count()) === 1, `Q-U12d: pruh „pohledy se nevejdou“ s tlačítkem (${(await w.innerText().catch(() => '')).replace(/\n/g, ' ')})`);
    await p.screenshot({ path: S + 'meritko-pruh.png' });
    await p.locator('[data-fit-fix="scale"]').click(); await p.waitForTimeout(2500);
    const d = await getDoc();
    ok((await w.count()) === 0 && d.drawings?.[0]?.options?.scale === 'auto', `Q-U12d: jedním klikem měřítko podle listu, pruh zmizel (scale=${d.drawings?.[0]?.options?.scale})`);
    await closeDrawing();
  });

  // ═════════════ B08 / K1-7 + Q-U11: list sestavy a výrobní dokumentace ═════════════
  await step('sestava', async () => {
    const log = await run('nový díl "Deska P"\nkvádr 50 30 10\nnový díl "Kolík P"\nválec 5 20\nnová sestava "Sestava P"\nvložit "Deska P" ukotvit\nvložit "Kolík P" v 10 10 10\nzavřít záložku "Kolík P"\nzáložka "Sestava P"');
    ok(!/^✗ /m.test(String(log)), 'sestava se dvěma díly, Kolík P jen jako kopie v sestavě');
    await openDrawing('výkres A3 na šířku pohledy přední,horní\nvýkres');
    await openCheck();
    const line = await p.locator('[data-dim-asm-line]').first().innerText().catch(() => '');
    const miss = await p.locator('[data-dim-asm-missing]').first().innerText().catch(() => '');
    ok(/Kontrola listu sestavy: celkové rozměry \d+\/\d+ · kusovník/.test(line) && /výkresy vyráběných dílů 0\/2/.test(line), `B08: panel listu sestavy – „${line.slice(0, 160)}“`);
    ok(/výkres dílu: .*Deska P/.test(miss) && /Kolík P/.test(miss), `B08: co chybí – „${miss.replace(/\n/g, ' ').slice(0, 160)}“`);
    await p.screenshot({ path: S + 'sestava-panel.png' });
    await closeDrawing();
    await p.locator('button', { hasText: /^Kusovník/ }).first().click();
    const pd = p.locator('[data-part-drawings]').first();
    await pd.waitFor({ timeout: 20000 });
    await pd.click();
    const plan = p.locator('[data-part-drawings-plan]');
    await plan.waitFor({ timeout: 60000 });
    const pt = await plan.innerText();
    ok(/plán \(nic se nezakládá\)/.test(pt) && /Plán: založit výkres 2 dílům: .*Kolík P/.test(pt) && /Vynechá se:/.test(pt), `Q-U11: plán předem – ${pt.split('\n').slice(0, 3).join(' | ')}`);
    const tabs0 = await p.locator('button[aria-label^="Zavřít "]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
    ok(!tabs0.includes('Zavřít Kolík P'), 'Q-U11: plán nic nezaložil ani neotevřel');
    await p.screenshot({ path: S + 'vyrobni-plan.png' });
    await p.locator('[data-part-drawings-go]').click();
    await p.waitForFunction(() => /Založeno \(2/.test(document.body.innerText), null, { timeout: 180000 }).catch(() => {});
    const t = await body();
    ok(/Založeno \(2/.test(t) && /Otevřeno z kopie v sestavě \(1\) – díl nebyl v záložce: Kolík P/.test(t), 'Q-U11: „Založit výkresy“ – oba díly, Kolík P otevřen z kopie v sestavě');
    await p.screenshot({ path: S + 'vyrobni-zalozeno.png' });
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
