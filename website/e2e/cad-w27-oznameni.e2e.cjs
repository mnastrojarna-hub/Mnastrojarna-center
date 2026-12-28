// Vlna 27 (OK27-07 až 10): společný zásobník průběhů a oznámení – klikáním na PC i telefonu. Více exportů za sebou, export +
// ukládání sestavy + výpočet, 2D výkres, otázka, chyba, pruh sdíleného dokumentu. Překryv se měří průnikem obdélníků všech dvojic
// a dosažitelnost tlačítek přes elementFromPoint.
//   E2E_BASE=… node e2e/cad-w27-oznameni.e2e.cjs   (ONLY=pc | tel | název kroku, E2E_SHOTS=složka)
const zlib = require('zlib');
const { chromium } = require('playwright');
const K = require('./lib/klik.cjs');
const { fakeCloud } = require('./lib/fake-cloud.cjs');
const { ok, step, wants } = K.suite('w27-oznameni');
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS + '/' : '';

const DIL = 'nový díl "Ukázka"\nskica XY: obdélník 80 60 v 40 30\nvysunout 20';
/** dialog „Uložit jako“ jako u člověka; `hold` = zápis stojí, dokud ho zkouška nepustí (souběh je tak jistý, ne náhodný) */
const SOUBORY = () => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false });
  const f = (window.__fs = { zapsano: [], stoji: false, fronta: [], chyba: false, pusti: () => f.fronta.splice(0).forEach((r) => r()) });
  window.showSaveFilePicker = async (o) => {
    const name = o?.suggestedName || 'x';
    return { name, kind: 'file', getFile: async () => new File([new Uint8Array(f.zapsano.includes(name) ? 9 : 0)], name), remove: async () => {}, createWritable: async () => ({ write: async () => { if (f.stoji) await new Promise((r) => f.fronta.push(r)); if (f.chyba) throw new Error('disk je plný'); f.zapsano.push(name); }, close: async () => {} }) };
  };
};
/** všechny dvojice: průnik > 1 px = vada; tlačítka zásobníku i kostka a přiblížení musí jít zmáčknout */
const prekryv = (p) => p.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.opacity !== '0' && c.display !== 'none'; };
  const z = document.querySelector('[data-task-stack]');
  const okno = z.getBoundingClientRect();
  const cut = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  const items = [];
  for (const e of z.querySelectorAll('[data-toast], [data-slow-card], [data-cloud-card="ask"], [data-light-bar], [data-io-done], .cad-zas-hlava, .cad-zas-radek')) {
    if (!vis(e)) continue;
    const q = cut(e.getBoundingClientRect()); // co je odrolované, není vidět
    const list = e.closest('.cad-zas-seznam, .cad-zas-otazka')?.getBoundingClientRect() ?? okno;
    q.t = Math.max(q.t, list.top, okno.top); q.b = Math.min(q.b, list.bottom, okno.bottom);
    if (q.b - q.t > 1) items.push({ n: 'zásobník: ' + e.textContent.trim().slice(0, 24), ...q });
  }
  const area = document.querySelector('[data-draft-main]') ?? document.querySelector('main[data-sheet]') ?? document.querySelector('.cad-obraz').parentElement;
  const plocha = area.getBoundingClientRect();
  const mimo = '[data-viewcube], [data-visbar], [data-command-window], [data-okno-panel], [data-motion-player], [data-zoom-bar], [data-drawing-zoom], [data-info-chips] > :not([data-chips-values]), [data-chips-values] > *, [data-draft-props], [data-info-bars], [data-ribbon], [data-outputs-panel]';
  for (const e of document.querySelectorAll(mimo)) if (vis(e) && (area.contains(e) || !document.querySelector('[data-draft-main], main[data-sheet]') || e.matches('[data-info-bars]'))) items.push({ n: [...e.attributes].map((a) => a.name).find((a) => a.startsWith('data-')) ?? e.className.slice(0, 20), ...cut(e.getBoundingClientRect()) });
  const vady = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const [a, b] = [items[i], items[j]];
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 1 && h > 1 && (a.n.startsWith('zásobník') || b.n.startsWith('zásobník') || a.n === 'data-info-bars' || b.n === 'data-info-bars')) vady.push(`${a.n} × ${b.n} (${Math.round(w)}×${Math.round(h)})`);
  }
  let tl = 0;
  for (const b of [...z.querySelectorAll('button'), ...area.querySelectorAll('[data-viewcube] button, [data-zoom-bar] button, [data-drawing-zoom] button'), ...document.querySelectorAll('[data-info-bars] button')]) {
    if (!vis(b)) continue;
    const r = b.getBoundingClientRect();
    const list = b.closest('.cad-zas-seznam, .cad-zas-otazka')?.getBoundingClientRect();
    if (list && (r.top < list.top - 1 || r.bottom > list.bottom + 1)) continue; // odrolované
    tl++;
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    // odvrácené strany kostky kryje kostka sama; vada je jen, když přes tlačítko leží zásobník nebo pruh (a naopak)
    const jejich = b.closest('[data-task-stack], [data-info-bars]');
    if (jejich ? !(e && (b.contains(e) || e.contains(b))) : !!e?.closest('[data-task-stack], [data-info-bars]')) vady.push(`tlačítko „${(b.getAttribute('aria-label') || b.textContent).slice(0, 30)}“ zakrývá ${e?.tagName} ${String(e?.className?.baseVal ?? e?.className).slice(0, 40)}`);
  }
  if (items.some((x) => x.n.startsWith('zásobník')) && (okno.left < plocha.left - 1 || okno.right > plocha.right + 1 || okno.top < plocha.top - 1 || okno.bottom > plocha.bottom + 1)) vady.push('zásobník přesahuje pracovní plochu');
  if (document.documentElement.scrollWidth > innerWidth + 1) vady.push('stránka přetéká do šířky');
  return { vady, radku: items.filter((x) => x.n.startsWith('zásobník')).length, prvku: items.length, tl, vyska: Math.round(okno.height), podil: okno.height / innerHeight };
});
const radky = (p) => p.evaluate(() => [...document.querySelectorAll('.cad-zas-radek')].map((e) => ({ t: e.querySelector('.cad-zas-nazev').textContent, s: e.dataset.stav, k: e.querySelector('.cad-zas-krok').textContent, y: Math.round(e.getBoundingClientRect().top) })));
/** všechna taková tlačítka jsou celá uvnitř zásobníku a jdou zmáčknout */
const videt = (p, q) => p.evaluate((s) => { const z = document.querySelector('[data-task-stack]').getBoundingClientRect(); const a = [...document.querySelectorAll(s)]; return a.length > 0 && a.every((b) => { const r = b.getBoundingClientRect(); return r.top >= z.top - 1 && r.bottom <= z.bottom + 1 && [r.top + 3, r.bottom - 3].every((y) => b.contains(document.elementFromPoint(r.left + r.width / 2, y))); }); }, q);
const cisto = async (p, co, tel = p.kind === 'tel') => {
  await p.waitForTimeout(350);
  const q = await prekryv(p);
  ok(!q.vady.length && q.radku > 0, `${co}: nic se nepřekrývá (v zásobníku ${q.radku}, celkem ${q.prvku} prvků, ${q.tl} tlačítek) ${q.vady.slice(0, 4).join(' | ')}`);
  if (tel) ok(q.podil <= 0.335, `${co}: zásobník nezabírá víc než třetinu výšky (${Math.round(q.podil * 100)} %)`);
  return q;
};
const soubor = async (p, re) => { await K.press(p, p.getByRole('button', { name: 'Soubor', exact: true }).first()); const m = p.locator('[data-cad-menu]').getByRole('button', { name: re }).first(); await m.scrollIntoViewIfNeeded(); await K.press(p, m); await p.waitForTimeout(250); };
const drz = (p, v) => p.evaluate((x) => { window.__fs.stoji = x; if (!x) window.__fs.pusti(); }, v);
/** mobil: po prvním příkazu se hlavička schová; člověk ji vrátí šipkou na konci řádku */
const vsechnyListy = async (p) => { const v = p.locator('[data-drawing-workspace]'); const b = ((await v.count()) ? v : p).locator('[data-lista-vse]').first(); if (await b.isVisible().catch(() => false)) { await K.press(p, b); await p.waitForTimeout(300); } };
const zapsano = (p) => p.evaluate(() => window.__fs.zapsano.slice());
const prazdno = (p, ms = 30000) => p.waitForFunction(() => !document.querySelector('.cad-zas-radek'), null, { timeout: ms }).then(() => true, () => false);
const uklid = async (p) => { await drz(p, false); for (let i = 0; i < 40 && (await p.locator('.cad-zas-radek:is([data-stav="run"], [data-stav="wait"])').count()); i++) { await p.evaluate(() => window.__fs.pusti()); await p.waitForTimeout(250); } for (let i = 0; i < 12; i++) { const x = p.locator('[data-stack-clear], [data-op-close]').first(); if (!(await x.count())) break; await K.press(p, x).catch(() => {}); await p.waitForTimeout(120); } };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const srv = await fakeCloud();
  let odkaz = '';
  for (const kind of ['pc', 'tel']) {
    if (process.env.ONLY && !['3d', 'mnoho', 'smes', 'vypocet', 'list', 'chyba', 'vykres', '2d', 'sdileny'].some((n) => wants(`${kind}-${n}`))) continue;
    const p = await K.openCad(b, kind);
    await p.context().unroute((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost')).catch(() => {});
    await p.evaluate(SOUBORY);
    await p.evaluate((u) => { window.__mncadCloud = u; }, srv.url);
    const shot = (n) => (S ? p.screenshot({ path: `${S}${kind}-${n}.png` }) : null);
    await K.run(p, DIL);

    await step(`${kind}-3d`, p, async () => {
      await drz(p, true);
      await soubor(p, /STEP AP214/); await soubor(p, /^STL/); await soubor(p, /OBJ/);
      await p.waitForFunction(() => window.__fs.fronta.length > 0, null, { timeout: 60000 });
      let r = await radky(p);
      ok(r.length === 3 && /OBJ/.test(r[0].t) && /STEP/.test(r[2].t), `tři exporty = tři řádky, nejnovější nahoře (${r.map((x) => `${x.t} ${x.s}`).join(' | ')})`);
      ok(r[2].s === 'run' && /\d+ %/.test(r[2].k) && r.slice(0, 2).every((x) => x.s === 'wait'), `první běží s procenty, další čekají (${r[2].k})`);
      ok(r.every((x) => /Ukazka\.(step|stl|obj)/i.test(x.t)), 'každý řádek říká formát a název souboru');
      const pred = r[2].y;
      const poradi = r.map((x) => x.t.split(',')[0]).join();
      await cisto(p, 'tři exporty'); await shot('3d-tri-exporty');
      // stránka se kvůli průběhu nepřekresluje víc než 4× za sekundu
      const n = await p.evaluate(() => new Promise((res) => { let k = 0; const o = new MutationObserver(() => k++); o.observe(document.querySelector('[data-task-stack]'), { subtree: true, childList: true, characterData: true }); setTimeout(() => (o.disconnect(), res(k)), 2000); }));
      ok(n <= 10, `průběh se kreslí nejvýš 4× za sekundu (${n} změn za 2 s)`);
      await p.evaluate(() => { window.__fs.stoji = false; window.__fs.pusti(); });
      await p.waitForFunction(() => document.querySelectorAll('.cad-zas-radek[data-stav="done"]').length === 3, null, { timeout: 60000 });
      r = await radky(p);
      ok(r.map((x) => x.t.split(',')[0]).join() === poradi, 'pořadí řádků se po dokončení nezměnilo');
      ok(!(await p.locator('[data-toast]').count()), 'totéž neříká ještě druhá hláška');
      const f = await zapsano(p);
      ok(f.length === 3 && /step$/i.test(f[0]) && /stl$/i.test(f[1]) && /obj$/i.test(f[2]), `všechny tři soubory jsou zapsané ve svém pořadí (${f.join(', ')})`);
      ok(Math.abs(r[2].y - pred) <= 1, `hotový řádek neuskočil (${pred} → ${r[2].y})`);
      ok((await p.locator('[data-op-action="save"]').count()) === 3, 'hotové řádky nabízejí Uložit znovu');
      await cisto(p, 'hotové exporty'); await shot('3d-hotovo');
      await p.waitForTimeout(600);
      await K.press(p, p.locator('.cad-zas-radek [data-op-action="save"]').last());
      await p.waitForFunction(() => window.__fs.zapsano.length === 4, null, { timeout: 5000 });
      ok(true, 'Uložit znovu soubor zapsalo');
      await p.mouse.move(3, 3);
      ok(await prazdno(p, 12000), 'hotové řádky po chvíli samy zmizí');
    });

    await step(`${kind}-mnoho`, p, async () => {
      await drz(p, true);
      for (const re of [/STEP AP214/, /^STL/, /OBJ/, /3MF/, /BREP/]) await soubor(p, re);
      await p.waitForFunction(() => window.__fs.fronta.length > 0, null, { timeout: 60000 });
      const h = p.locator('[data-stack-toggle]');
      ok(/Běží 5 úloh/.test(await h.innerText()) && (await p.locator('.cad-zas-radek').count()) === 1, `pět úloh se sbalí a ukáže tu, která běží („${await h.innerText()}“)`);
      await cisto(p, 'pět úloh sbalených'); await shot('mnoho-sbalene');
      await K.press(p, h);
      ok((await p.locator('.cad-zas-radek').count()) === 5 && (await h.getAttribute('aria-expanded')) === 'true', 'rozbalí se na pět řádků');
      await p.waitForTimeout(400);
      ok(await videt(p, '.cad-zas-radek[data-stav="run"] button'), 'běžící úloha je v rozbaleném seznamu vidět i se Zrušit');
      await cisto(p, 'pět úloh rozbalených'); await shot('mnoho');
      if (kind === 'pc') { await h.focus(); await p.keyboard.press('Enter'); ok((await h.getAttribute('aria-expanded')) === 'false', 'sbalit a rozbalit jde klávesnicí'); await p.keyboard.press('Enter'); }
      // Zrušit jedné čekající úlohy ostatní nezastaví
      const pred = (await zapsano(p)).length;
      await K.press(p, p.locator('.cad-zas-radek', { hasText: '3mf' }).getByRole('button', { name: /^Zrušit/ }));
      await drz(p, false);
      await p.waitForFunction((n) => window.__fs.zapsano.length === n + 4, pred, { timeout: 60000 });
      const f = (await zapsano(p)).slice(pred);
      ok(!f.some((x) => /3mf$/i.test(x)) && f.length === 4, `zrušený se nezapsal, čtyři ostatní ano (${f.join(', ')})`);
      await uklid(p);
    });

    await step(`${kind}-chyba`, p, async () => {
      await p.evaluate(() => { window.__fs.chyba = true; });
      await soubor(p, /^STL/);
      const r = p.locator('.cad-zas-radek[data-stav="error"]');
      await r.waitFor({ timeout: 60000 });
      await p.evaluate(() => { window.__fs.chyba = false; });
      ok(/disk je plný/.test(await r.innerText()), 'řádek říká, co se nepovedlo');
      await p.mouse.move(3, 3); await p.waitForTimeout(9000);
      ok(await r.isVisible(), 'chyba zůstává, dokud ji člověk nezavře');
      await cisto(p, 'chyba'); await shot('chyba');
      await K.press(p, r.locator('[data-op-close]'));
      ok(await prazdno(p, 3000), 'po zavření zmizí');
    });

    await step(`${kind}-smes`, p, async () => {
      // export + ukládání sestavy zároveň, k tomu otázka
      await K.run(p, 'nová sestava "Sestava"\nvložit "Ukázka" v 0 0 0 ukotvit\nvložit "Ukázka" v 120 0 0');
      await drz(p, true);
      await soubor(p, /STEP AP214/);
      await p.waitForFunction(() => window.__fs.fronta.length > 0, null, { timeout: 60000 });
      await soubor(p, /Rychlé znovuotevření sestavy/);
      const otazka = p.locator('[data-cloud-card="ask"]');
      await otazka.waitFor();
      ok((await p.locator('.cad-zas-radek[data-stav="run"]').count()) === 1 && (await p.locator('.cad-zas-radek').first().isVisible()), 'otázka průběh exportu nezakryla');
      await p.waitForTimeout(400);
      ok(await videt(p, '[data-cloud-card="ask"] .flex-wrap > button') && (await videt(p, '.cad-zas-radek button')), 'všechny odpovědi i Zrušit u exportu jsou celé vidět bez posouvání');
      await cisto(p, 'otázka a export'); await shot('otazka-a-export');
      const ano = otazka.getByRole('button', { name: /^Ano, do cloudu|^Ano, do tohoto/ }).first();
      await ano.scrollIntoViewIfNeeded(); await K.press(p, ano);
      await p.locator('[data-cloud-card="done"], [data-cloud-card="busy"]').first().waitFor({ timeout: 20000 });
      await p.locator('[data-cloud-card="done"]').waitFor({ timeout: 60000 });
      const r = await radky(p);
      ok(r.length === 2 && r.some((x) => x.s === 'run') && /cloudu|počítači/.test(r.find((x) => x.s === 'done')?.k ?? ''), `export běží a uložená sestava má svůj řádek (${r.map((x) => `${x.t.slice(0, 30)} ${x.s}`).join(' | ')})`);
      await cisto(p, 'export a uložení sestavy'); await shot('export-a-cloud');
      await uklid(p);
      ok(await prazdno(p, 3000), 'po zavření je zásobník prázdný');
    });

    if (kind === 'pc') await step('pc-vypocet', p, async () => {
      // export stojí v zápisu a člověk mezitím změní hloubku závitu: výpočet má vlastní řádek; závit je dlouhý, aby výpočet trval vteřiny
      // (krátký byl hotový za 0,8 s a na pomalém stroji ho zkouška nestihla zahlédnout)
      await K.run(p, 'nový díl "Zavit"\nválec 20 90\nprvek surf.helixSweep profile=thread60 radius=9 depth=0.8 pitch=1.5 turns=48 mode=cut');
      await drz(p, true);
      await soubor(p, /^STL/);
      await p.waitForFunction(() => window.__fs.fronta.length > 0, null, { timeout: 60000 });
      await p.locator('[data-feature-row]').last().click();
      const f = p.getByLabel('Hloubka závitu').first();
      await f.fill('0,82'); await f.press('Tab');
      await p.locator('.cad-zas-radek[data-compute]').waitFor({ timeout: 20000 });
      const r = await radky(p);
      ok(r.length === 2 && /^Počítám/.test(r[0].t) && /STL/.test(r[1].t) && r.every((x) => x.s === 'run'), `výpočet a export běží vedle sebe, každý ve svém řádku (${r.map((x) => `${x.t} ${x.k}`).join(' | ')})`);
      await cisto(p, 'výpočet, export a okno prvku'); await shot('vypocet-a-export');
      await K.idle(p); await K.escAll(p);
      await uklid(p);
    });

    if (kind === 'tel') await step('tel-list', p, async () => {
      // formulář prvku je na telefonu spodní list přes většinu obrazu; řádek průběhu dřív zakryl jeho volby (Přidat, Odebrat)
      await K.run(p, DIL.replace('Ukázka', 'Formular')); // předchozí krok nechal otevřenou sestavu, ta kartu Tvorba nemá
      await drz(p, true);
      await soubor(p, /^STL/);
      await p.waitForFunction(() => window.__fs.fronta.length > 0, null, { timeout: 60000 });
      await K.tab(p, 'Tvorba'); await K.ribbon(p, 'cylinder'); await K.peek(p, false);
      await p.waitForTimeout(600);
      const q = await p.evaluate(() => {
        const z = document.querySelector('[data-task-stack]').getBoundingClientRect();
        const l = [...document.querySelectorAll('[data-bottom-sheet]')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.top < innerHeight);
        return { z: [z.top, z.bottom, z.height].map(Math.round), l: l.map((r) => Math.round(r.top)) };
      });
      ok(q.l.length > 0 && q.z[2] >= 44 && q.z[0] >= 0 && q.l.every((t) => q.z[1] <= t + 1), `průběh stojí nad otevřeným formulářem (průběh ${q.z[0]}–${q.z[1]}, formulář od ${q.l.join(', ')})`);
      await shot('list-a-prubeh');
      await K.press(p, p.getByRole('button', { name: 'Přidat', exact: true }).first());
      await K.escAll(p); await uklid(p);
    });

    await step(`${kind}-vykres`, p, async () => {
      await drz(p, false); await uklid(p); // zápis zadržený nezdařeným krokem by další příkaz zdržel navždy
      await K.run(p, DIL.replace('Ukázka', 'Vykres dil'));
      await K.run(p, 'výkres auto');
      await p.waitForTimeout(500); await vsechnyListy(p);
      if (!(await p.locator('[data-drawing-workspace]').count())) await K.press(p, p.locator('[data-member="drawing"], [data-family-strip] button, [data-family-phone] button').filter({ hasText: 'Výkres' }).first());
      await p.locator('[data-drawing-workspace]').waitFor({ timeout: 60000 });
      await vsechnyListy(p);
      await p.waitForFunction(() => !/Přepočítávám/.test(document.querySelector('[data-drawing-status]')?.textContent ?? 'Přepočítávám'), null, { timeout: 60000 });
      await uklid(p);
      const pred = (await zapsano(p)).length;
      await drz(p, true);
      const go = async (t) => {
        const uzky = p.locator('[data-narrow-export]');
        if (!/PDF/.test(t) && (await uzky.isVisible())) return uzky.selectOption(/DXF/.test(t) ? 'dxf' : 'svg');
        const btn = p.locator('[data-drawing-workspace]').getByRole('button', { name: t }).first();
        await btn.scrollIntoViewIfNeeded(); await K.press(p, btn);
      };
      await go(/^PDF/); await go(/^DXF/); await go(/^SVG/);
      await p.waitForFunction(() => window.__fs.fronta.length > 0 && document.querySelectorAll('.cad-zas-radek').length === 3, null, { timeout: 60000 }).catch(() => {});
      const r = await radky(p);
      ok(r.length === 3 && r.map((x) => x.t.slice(0, 3)).join() === 'SVG,DXF,PDF', `výkres: tři soubory = tři řádky (${r.map((x) => `${x.t} ${x.s}`).join(' | ')})`);
      await cisto(p, 'výkres'); await shot('vykres-tri');
      await drz(p, false);
      await p.waitForFunction((n) => window.__fs.zapsano.length === n + 3, pred, { timeout: 90000 });
      const f = (await zapsano(p)).slice(pred);
      ok(f.map((x) => x.split('.').pop()).join() === 'pdf,dxf,svg', `všechny tři soubory výkresu zapsané v pořadí (${f.join(', ')})`);
      await p.waitForFunction(() => !document.querySelector('.cad-zas-radek:is([data-stav="run"], [data-stav="wait"])'));
      ok((await p.locator('[data-op-action="open"]').count()) >= 1, 'PDF jde rovnou otevřít');
      ok((await p.evaluate(() => window.mncad.getDocument().outputs.filter((o) => o.what === 'drawing').length)) === 3, 'všechny tři exporty jsou v evidenci souborů');
      await cisto(p, 'výkres hotovo'); await shot('vykres-hotovo');
      await uklid(p);
    });

    await step(`${kind}-2d`, p, async () => {
      await p.keyboard.press('Escape');
      await K.run(p, 'nový výkres2d "Nacrt"').catch(() => '');
      if (!(await p.locator('[data-draft-main]').count())) await soubor(p, /Nový 2D výkres/);
      await p.locator('[data-draft-main]').waitFor({ timeout: 30000 });
      await K.run(p, 'úsečka 0,0 100,50').catch(() => '');
      const pred = (await zapsano(p)).length;
      await drz(p, true);
      await K.press(p, p.locator('[data-draft-tab="output"]'));
      await p.waitForTimeout(300);
      const go = async () => {
        const e = p.locator('[data-draft-workspace]').getByRole('button', { name: /^Uložit jako/ }).first();
        await e.scrollIntoViewIfNeeded(); await K.press(p, e); await p.waitForTimeout(300);
        const m = p.locator('[data-cad-menu]').getByRole('button', { name: /^DXF .*2018|^DWG .*2018/ });
        return m;
      };
      let m = await go(); await K.press(p, m.first()); await p.waitForTimeout(300);
      m = await go(); await K.press(p, m.last());
      await p.waitForFunction(() => window.__fs.fronta.length > 0 && document.querySelectorAll('.cad-zas-radek').length === 2, null, { timeout: 60000 }).catch(() => {});
      const r = await radky(p);
      ok(r.length === 2 && r[1].s === 'run' && r[0].s === 'wait', `2D: dva exporty = dva řádky (${r.map((x) => `${x.t} ${x.s}`).join(' | ')})`);
      await cisto(p, '2D výkres'); await shot('2d-dva');
      await drz(p, false);
      await p.waitForFunction((n) => window.__fs.zapsano.length === n + 2, pred, { timeout: 60000 });
      ok(true, `2D: oba soubory zapsané (${(await zapsano(p)).slice(pred).join(', ')})`);
      await p.waitForFunction(() => document.querySelectorAll('.cad-zas-radek[data-stav="done"]').length === 2);
      await cisto(p, '2D hotovo');
      await uklid(p);
    });

    await step(`${kind}-sdileny`, p, async () => {
      if (!odkaz) {
        await K.run(p, DIL.replace('Ukázka', 'Sdileny'));
        await soubor(p, /Sdílet odkazem…/);
        await p.waitForFunction(() => document.querySelector('[aria-label="Sdílený odkaz"]')?.value?.startsWith('http'), null, { timeout: 60000 });
        const url = await p.locator('[aria-label="Sdílený odkaz"]').inputValue();
        // odkaz se sestavou z mnoha importů: vlastní vymyšlené názvy
        const j = JSON.parse(zlib.inflateRawSync(Buffer.from(url.split('#s=1d.')[1], 'base64url')));
        Object.assign(j, { from: 'Konstrukce', origin: `origin=imported job=Z-1 journal=ab12cd34 n=3 geo=- dims=- rev=- imports=${Array.from({ length: 40 }, (_, i) => `DIL-${1000 + i}_UKAZKA.stp`).join(';')}` });
        odkaz = `${K.BASE()}/cad#s=1d.${zlib.deflateRawSync(Buffer.from(JSON.stringify(j))).toString('base64url')}`;
      }
      const q = await p.context().newPage();
      q.kind = kind;
      await q.goto(odkaz);
      const bar = q.locator('[data-info-bar="share"]');
      await bar.waitFor({ timeout: 120000 });
      await K.idle(q); await q.waitForTimeout(800);
      const h = (await bar.boundingBox()).height;
      ok(h <= (kind === 'tel' ? 46 : 36), `pruh sdíleného dokumentu je jeden nízký řádek (${Math.round(h)} px)`);
      const volne = async (co) => {
        const v = await q.evaluate(() => {
          const r = document.querySelector('[data-info-bars]').getBoundingClientRect();
          const zakryte = [...document.querySelectorAll('[data-viewcube], [data-visbar], [data-ribbon], header, aside')].filter((e) => { const o = e.getBoundingClientRect(); return o.width && o.top < r.bottom - 1 && o.bottom > r.top + 1 && o.left < r.right && o.right > r.left; }).map((e) => [...e.attributes].map((a) => a.name).join(' '));
          const presah = [...document.querySelectorAll('[data-info-bars] *')].filter((e) => { const o = e.getBoundingClientRect(); return o.width && (o.right > innerWidth + 1 || o.left < -1); }).length;
          return { zakryte, presah, siroka: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        ok(!v.zakryte.length && !v.presah && !v.siroka, `${co}: pruh nic nezakrývá a nepřetéká (${JSON.stringify(v)})`);
      };
      await volne('sdílený dokument');
      if (S) await q.screenshot({ path: `${S}${kind}-sdileny.png` });
      await K.press(q, bar.locator('[data-info-more]')); await q.waitForTimeout(400);
      ok(/S IMPORTEM: DIL-1000/.test(await bar.locator('[data-info-details]').innerText()) && (await bar.getByRole('button', { name: 'Ověřit' }).isVisible()), 'Podrobnosti ukážou původ i Ověřit');
      await volne('podrobnosti'); if (S) await q.screenshot({ path: `${S}${kind}-sdileny-podrobnosti.png` });
      await K.press(q, bar.locator('[data-info-more]'));
      await K.press(q, bar.getByRole('button', { name: 'Skrýt' })); await q.waitForTimeout(300);
      ok((await bar.count()) === 0 && (await q.evaluate(() => document.querySelector('[data-info-bars]').offsetHeight)) === 0, 'Skrýt pruh zavře a místo se vrátí');
      await q.close();
    });
    ok(!p.errs.length, `${kind}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
    await p.context().close();
  }
  await srv.close?.();
  await b.close();
})();
