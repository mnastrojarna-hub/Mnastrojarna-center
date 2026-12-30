// Vlna 24, kolo 4, stopa ux – audit ovládání U1–U12 (K11) skutečnou myší, klávesnicí a dotykem (WebGL přes swiftshader).
// Neutrální geometrie a názvy (kvádry, díry, obdélník ve skice). PC 1500×950 a telefon 390×844 (dotyk).
//  U1  poloha klikem: Díra / Kruhové pole / Pomocná rovina – výběr klikem první, souřadnice až pod „Přesně…“ (zavřené),
//      odvozená rovina neukazuje nepoužitá pole počátku a normály
//  U2  3D okno: popisek kandidáta pod kurzorem (i/n), Tab / Alt+kolečko přepíná, klik vybere zvolený, zakrytá plocha,
//      lupa v rohu, komponenty za sebou v sestavě; telefon: opakované klepnutí = další kandidát
//  U3  Zaoblení: 5 hran ze seznamu bez znovuotevření, seznam drží posun, najetí na řádek zvýrazní hranu (WebGL)
//  U4  30 znaků do pole Text během přepočtu – nic se neztratí, okénko stavu se nehýbe
//  U5  skica → nabídnuté vysunutí → Rotovat: vysunutí se samo nepotvrdí; 2D: rozdělaná úsečka při přepnutí nástroje
//  U6  Vysunutí / Díra: Do vzdálenosti 37 → Skrz vše (pole zmizí) → zpět = 37
//  U7  hláška jádra ve formuláři bez textových příkazů
//  U8  dlouhý přepočet: „Počítám prvek…“, staré hodnoty šedé, Zrušit vrátí změnu
//  U9  výkres: nástroj Kóta pozná Ø a délku, tolerance H7 z nabídky – jen myší
//  U10 Nový výkres z pásu karet: formát a měřítko, pohledy, hlavička s tolerancí z Nastavení, Co chybí + Doplnit vše
//  U11 výchozí z kontextu: materiál dílu v hlavičce, třída závitu 6H / 6g z nabídky, H7 první v nabídce uložení
//  U12 vlastní závit klikem (Ø a stoupání z nabídky) = totéž označení jako textem
// Stopa ux2 (kroky ux2-*, m-ux2-*): U1 Střed začátku šroubovice klikem do modelu (souřadnice jen pod „Přesně…“), poloha
//   komponenty dvěma kliky (bod komponenty → cílové místo); U7 tři kola → hláška listu radí tlačítko „Tabulky všech kol“;
//   U12 Sestava › Značka svaru: klik na hranu spoje + na druhou komponentu → značka, chyba u hrany mimo spoj, výkres sestavy
//   nakreslí značku, smazání; telefon 390 px klepnutím (dialog se při výběru sbalí)
// Spuštění: E2E_BASE=http://localhost:3812 node e2e/cad-w24r4-ux.e2e.cjs <složka>   (ONLY=regex omezí kroky)
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const docOf = (features, extra = {}) => ({ app: 'mnastrojarna-cad', version: 2, name: 'UX test', material: 'ocel', features, ...extra });
const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' };
const HOLE = { id: 'h', name: 'Díra 1', type: 'hole', position: [10, 10, 10], axis: 'Z', flip: false, diameter: 5, depth: 0, cbDiameter: 0, cbDepth: 0 };

async function open(b, ctxOpts) {
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText(/Pokračovat v práci/);
  if (await c0.isVisible({ timeout: 5000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(800);
  if (await c0.isVisible().catch(() => false)) await c0.click();
  const run = (t) => p.evaluate((t) => window.mcad.run(t), t);
  const idle = () => p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mcad.getDocument());
  const sel = () => p.evaluate(() => window.mcad.selection());
  const load = async (features, extra) => { await p.keyboard.press('Escape').catch(() => {}); await run(JSON.stringify(docOf(features, extra))); await p.waitForTimeout(1200); await idle(); await p.waitForTimeout(400); };
  const tree = (name) => p.locator('aside').first().getByText(name, { exact: true }).first();
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const closeForm = async () => { if (await okBtn().isVisible().catch(() => false)) { await okBtn().click().catch(() => {}); await p.waitForTimeout(600); } await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300); };
  const step = async (name, fn) => {
    if (ONLY && !ONLY.test(name)) return;
    try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); }
  };
  const pt = (q) => p.evaluate((q) => window.mcadTest.screenOfPoint(q), q);
  const scr = (comp, kind, i) => p.evaluate(([c, k, i]) => window.mcadTest.screenOf(c, k, i), [comp, kind, i]);
  const tip = () => p.evaluate(() => { const t = document.querySelector('[data-pick-tip]'); return t ? { text: t.getAttribute('data-pick-tip'), n: Number(t.getAttribute('data-pick-count')) } : null; });
  const loupe = () => p.evaluate(() => document.querySelector('[data-loupe]')?.getAttribute('data-loupe') || null);
  return { ctx, p, errs, run, idle, getDoc, sel, load, tree, closeForm, step, pt, scr, tip, loupe };
}

/** popis kandidátu → druh a index (Vrchol V3 → vertex 2) */
const parseDesc = (s) => {
  const m = /^(Vrchol V|Hrana E|Plocha F)(\d+)/.exec(s || '');
  return m ? { kind: m[1].startsWith('Vrchol') ? 'vertex' : m[1].startsWith('Hrana') ? 'edge' : 'face', index: Number(m[2]) - 1 } : null;
};
const sameEntity = (selEntry, d) => !!selEntry && !!d && selEntry.kind === d.kind && selEntry.index === d.index;

(async () => {
  const b = await chromium.launch({ args: GL });

  // ═══════════════════════════ PC (myš a klávesnice) ═══════════════════════════
  {
    const { ctx, p, errs, run, idle, getDoc, sel, load, tree, closeForm, step, pt, scr, tip, loupe } = await open(b, { viewport: { width: 1500, height: 950 } });
    const gl = await p.evaluate(() => !!document.querySelector('canvas') && !!document.createElement('canvas').getContext('webgl2'));
    ok(gl, `WebGL je k dispozici (swiftshader) – ${gl}`);

    // ── U1: Díra – poloha klikem, XYZ pod „Přesně…“ ──
    await step('u1-hole', async () => {
      await load([BOX, HOLE]);
      await tree('Díra 1').click(); await p.waitForTimeout(1200); await idle();
      const pick = p.locator('[data-reflist-pick]').first();
      const exact = p.locator('[data-exact-xyz]').first();
      ok(await pick.isVisible(), 'U1 díra: výrazné „Přidat polohu klikem“ ve formuláři');
      const st = await exact.evaluate((d) => ({ open: d.open, inputs: [...d.querySelectorAll('input')].filter((i) => i.checkVisibility()).length, summary: d.querySelector('summary').textContent }));
      ok(!st.open && st.inputs === 0 && /Přesně/.test(st.summary) && /10; 10; 10/.test(st.summary), `U1 díra: souřadnice schované pod „Přesně…“ (zavřeno, ${st.inputs} viditelných polí, „${st.summary.trim()}“)`);
      const order = await p.evaluate(() => { const a = document.querySelector('[data-reflist-pick]'); const x = document.querySelector('[data-exact-xyz]'); return !!(a && x && (a.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)); });
      ok(order, 'U1 díra: výběr klikem je ve formuláři před souřadnicemi');
      const bb = await pick.boundingBox();
      ok(bb && bb.height >= 26, `U1 díra: tlačítko výběru klikem je výrazné (${bb && Math.round(bb.height)} px)`);
      // výběr polohy klikem do modelu (vrchol kvádru) – bez psaní čísel
      await pick.click(); await p.waitForTimeout(400);
      const c = await pt([30, 10, 10]);
      if (c) { await p.mouse.move(c.x, c.y); await p.waitForTimeout(250); await p.mouse.click(c.x, c.y); await p.waitForTimeout(1200); await idle(); }
      const h = (await getDoc()).features.find((f) => f.type === 'hole');
      ok(!!c && (h.points || []).length >= 1, `U1 díra: poloha přidaná klikem do modelu (${JSON.stringify(h.points || [])})`);
      ok(!(await p.locator('[data-exact-xyz]').count()), 'U1 díra: s polohou klikem se pole souřadnic vůbec neukazuje');
      await p.keyboard.press('Escape'); await closeForm();
      // otevřít „Přesně…“ jde vždy (poslední možnost)
      await load([BOX, HOLE]);
      await tree('Díra 1').click(); await p.waitForTimeout(1000);
      await p.locator('[data-exact-xyz] summary').first().click(); await p.waitForTimeout(300);
      const n = await p.locator('[data-exact-xyz] input').evaluateAll((e) => e.filter((i) => i.checkVisibility()).length);
      ok(n === 3, `U1 díra: „Přesně…“ otevře X, Y, Z (${n} pole)`);
      await closeForm();
    });

    // ── U1: Kruhové pole – osa odkazem, střed pod „Přesně…“; Pomocná rovina odvozená ──
    await step('u1-pattern-datum', async () => {
      await load([BOX, HOLE, { id: 'pc', name: 'Pole 1', type: 'pattern', featureId: 'h', kind: 'circular', count: 4, angle: 360, axis: 'Z', center: [20, 10, 0] },
        { id: 'dp', name: 'Rovina 1', type: 'datum', origin: [0, 0, 15], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: 'base', name: 'XY', offset: 15 } }]);
      await tree('Pole 1').click(); await p.waitForTimeout(1200); await idle();
      const ax = p.locator('[data-pattern-axis-ref]').first();
      ok(await ax.isVisible(), `U1 pole: „Zadat osu odkazem…“ je první volba (${(await ax.innerText()).slice(0, 60)})`);
      const ex = await p.locator('[data-exact-xyz]').first().evaluate((d) => ({ open: d.open, s: d.querySelector('summary').textContent }));
      ok(!ex.open && /20; 10; 0/.test(ex.s), `U1 pole: střed pod „Přesně…“ (${ex.s.trim()})`);
      const before = await p.evaluate(() => { const a = document.querySelector('[data-pattern-axis-ref]'); const x = document.querySelector('[data-exact-xyz]'); return !!(a.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING); });
      ok(before, 'U1 pole: odkaz na osu před souřadnicemi');
      await closeForm();
      await tree('Rovina 1').click(); await p.waitForTimeout(1200); await idle();
      const der = p.locator('[data-datum-derived]').first();
      ok(await der.isVisible(), `U1 rovina: odvozená rovina – počátek a normála jen informace („${(await der.innerText()).replace(/\s+/g, ' ').slice(0, 90)}“)`);
      ok(!(await p.locator('[data-exact-xyz]').count()) && !(await p.getByRole('button', { name: /^⟂ [XYZ]$/ }).count()), 'U1 rovina: žádná nepoužitá pole počátku / normály ani ⟂ X/Y/Z');
      await closeForm();
    });

    // ── U2: kandidáti pod kurzorem ve 3D ──
    await step('u2-corner', async () => {
      await load([BOX]);
      await p.mouse.move(5, 500); await p.waitForTimeout(200);
      const c = await pt([40, 20, 10]) || await pt([40, 0, 10]) || await pt([0, 20, 10]);
      ok(!!c, 'U2: roh kvádru je na obrazovce');
      await p.mouse.move(c.x + 1, c.y + 1); await p.mouse.move(c.x, c.y); await p.waitForTimeout(450);
      const t1 = await tip();
      ok(!!t1 && t1.n >= 3 && /\(1\/\d+\) – Tab nebo Alt\+kolečko = další/.test(t1.text), `U2: popisek u kurzoru s pořadím („${t1 && t1.text}“, ${t1 && t1.n} kandidátů)`);
      ok(/^Vrchol V\d+/.test(t1 && t1.text), `U2: v rohu je první kandidát vrchol (${t1 && t1.text})`);
      const lp = await loupe();
      ok(!!lp, `U2: v hustém místě (roh) se ukáže lupa (${lp})`);
      await p.screenshot({ path: S + 'u2-roh.png' });
      await p.keyboard.press('Tab'); await p.waitForTimeout(250);
      const t2 = await tip();
      ok(/\(2\/\d+\)/.test(t2 && t2.text) && t2.text !== t1.text, `U2: Tab přepne na dalšího kandidáta („${t2 && t2.text}“)`);
      await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(200);
      ok(/\(1\/\d+\)/.test((await tip()).text), 'U2: Shift+Tab zpět na prvního');
      await p.keyboard.down('Alt'); await p.mouse.wheel(0, 120); await p.keyboard.up('Alt'); await p.waitForTimeout(250);
      const t3 = await tip();
      ok(/\(2\/\d+\)/.test(t3 && t3.text), `U2: Alt+kolečko přepne kandidáta („${t3 && t3.text}“)`);
      const want = parseDesc(t3.text);
      await p.mouse.click(c.x, c.y); await p.waitForTimeout(500);
      const s = await sel();
      ok(s.length === 1 && sameEntity(s[0], want), `U2: klik vybere přepnutého kandidáta (${t3.text.split(' (')[0]} → ${JSON.stringify(s.map((x) => x.kind + (x.index ?? '')))})`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    });

    await step('u2-hidden-face', async () => {
      await load([{ ...BOX, size: [40, 40, 10] }]);
      await p.evaluate(() => window.mcad.clearSelection && window.mcad.clearSelection());
      // horní plocha (z = 10) uprostřed – za ní je spodní plocha (zakrytá, z kamery odvrácená)
      const c = await pt([20, 20, 10]);
      await p.mouse.move(c.x + 2, c.y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(450);
      const t1 = await tip();
      ok(!!t1 && /^Plocha F\d+/.test(t1.text) && t1.n === 2 && !(await loupe()), `U2: uprostřed plochy 2 kandidáti, bez lupy („${t1 && t1.text}“)`);
      await p.keyboard.press('Tab'); await p.waitForTimeout(250);
      const t2 = await tip();
      ok(/zakrytá/.test(t2 && t2.text), `U2: Tab nabídne zakrytou plochu za ní („${t2 && t2.text}“)`);
      const want = parseDesc(t2.text);
      await p.mouse.click(c.x, c.y); await p.waitForTimeout(500);
      const s = await sel();
      ok(s.length === 1 && sameEntity(s[0], want) && !sameEntity(s[0], parseDesc(t1.text)), `U2: klik vybere zakrytou plochu (${JSON.stringify(s.map((x) => x.kind + (x.index ?? '')))})`);
      // bez Tabu klik vybere výchozí (přední) plochu – dosavadní chování
      await p.keyboard.press('Escape'); await p.mouse.move(c.x + 30, c.y + 10); await p.waitForTimeout(200);
      await p.mouse.move(c.x, c.y); await p.waitForTimeout(300); await p.mouse.click(c.x, c.y); await p.waitForTimeout(400);
      const s2 = await sel();
      ok(s2.length === 1 && sameEntity(s2[0], parseDesc(t1.text)), `U2: bez Tabu klik vybere přední plochu jako dřív (${JSON.stringify(s2.map((x) => x.kind + (x.index ?? '')))})`);
      // Tab mimo 3D okno (kurzor nad panelem) dál přechází mezi poli
      await p.mouse.move(5, 500); await p.waitForTimeout(200);
      await p.keyboard.press('Escape');
    });

    await step('u2-asm', async () => {
      await run(['nový díl "Deska U"', 'kvádr 200 200 10', 'nový díl "Blok U"', 'kvádr 20 20 20', 'nová sestava "Sestava U"', 'vložit "Deska U" ukotvit', 'vložit "Blok U" v 90 90 10'].join('\n'));
      await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(600);
      const c = await pt([100, 100, 30]);
      ok(!!c, 'U2 sestava: horní plocha bloku je na obrazovce');
      await p.mouse.move(c.x + 2, c.y); await p.mouse.move(c.x, c.y); await p.waitForTimeout(500);
      const t1 = await tip();
      ok(!!t1 && /Blok U/.test(t1.text), `U2 sestava: popisek jmenuje komponentu („${t1 && t1.text}“)`);
      const seen = [t1.text];
      for (let i = 1; i < (t1.n || 1); i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(200); seen.push((await tip()).text); }
      ok(seen.some((x) => /Deska U/.test(x) && /zakrytá/.test(x)), `U2 sestava: Tab projde i komponentou za ní (${seen.map((x) => x.split(' (')[0]).join(' | ')})`);
      await p.screenshot({ path: S + 'u2-sestava.png' });
      await p.mouse.move(5, 500); await p.keyboard.press('Escape');
    });

    // ── U3: seznam hran Zaoblení zůstane otevřený, drží posun; WebGL zvýraznění ──
    await step('u3', async () => {
      await load([BOX, { ...HOLE, position: [6, 6, 10], diameter: 3 }, { id: 'pl3', name: 'Pole 1', type: 'pattern', featureId: 'h', kind: 'linear', count: 5, spacing: 7, direction: [1, 0, 0], count2: 2, spacing2: 8, direction2: [0, 1, 0] }]); // víc hran → seznam s posunem
      await p.getByRole('button', { name: /^Zaoblení/ }).first().click();
      await p.waitForTimeout(1500); await idle();
      await p.locator('[data-pick-list]').first().click();
      await p.locator('[data-entity-row]').first().waitFor({ timeout: 15000 });
      const list = p.locator('[data-entity-list]');
      let stayed = 0;
      for (const i of [0, 2, 5, 7, 9]) {
        await p.locator(`[data-entity-row="${i}"] input`).click();
        await p.waitForTimeout(1200); await idle();
        if (await list.isVisible().catch(() => false)) stayed++;
      }
      const sc = await list.evaluate((l) => { const el = [l, ...l.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (!el) return null; el.scrollTop = el.scrollHeight; return { top: el.scrollTop }; });
      if (sc) {
        const last = (await p.locator('[data-entity-row]').count()) - 1;
        await p.locator(`[data-entity-row="${last}"] input`).click(); await p.waitForTimeout(1200); await idle();
        const top2 = await list.evaluate((l) => { const el = [l, ...l.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)); return el ? el.scrollTop : -1; });
        ok(Math.abs(top2 - sc.top) < 2 && (await list.isVisible()), `U3: seznam drží posun po výběru (${sc.top} → ${top2})`);
        await p.locator(`[data-entity-row="${last}"] input`).click(); await p.waitForTimeout(1200); await idle();
      } else console.log('   (U3: seznam 12 hran se vejde bez posunu – posun nelze ověřit)');
      const f = (await getDoc()).features.find((x) => x.type === 'fillet');
      ok(stayed === 5 && f && (f.edges || []).length === 5, `U3: 5 hran bez znovuotevření seznamu (${stayed}/5, hrany ${JSON.stringify(f && f.edges)})`);
      const cv = p.locator('canvas').first();
      await p.mouse.move(5, 300); await p.waitForTimeout(400);
      const a = await cv.screenshot();
      await p.locator('[data-entity-row="3"]').hover(); await p.waitForTimeout(700);
      const bshot = await cv.screenshot();
      ok(!a.equals(bshot), 'U3: najetí na řádek zvýrazní hranu ve 3D (WebGL)');
      await p.getByRole('button', { name: 'Hotovo', exact: true }).click().catch(() => {});
      await closeForm();
    });

    // ── U4: 30 znaků během přepočtu ──
    await step('u4', async () => {
      await load([BOX, { id: 't', name: 'Text 1', type: 'text', text: 'A', height: 6, depth: 1, plane: 'XY', position: [20, 10], angle: 0, mode: 'add' }]);
      await tree('Text 1').click(); await p.waitForTimeout(1500); await idle();
      await p.evaluate(() => { window.__seen = new Set(); const mo = new MutationObserver(() => { const s = document.querySelector('[data-form-status]'); if (s) window.__seen.add(s.getAttribute('data-form-status')); }); mo.observe(document.body, { subtree: true, childList: true, attributes: true }); });
      const inp = p.locator('input[maxlength="120"]').first();
      const top0 = (await p.locator('[data-form-status]').boundingBox()).y;
      const TXT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123';
      await inp.click(); await inp.press('Control+a'); await inp.press('Backspace');
      await inp.pressSequentially(TXT, { delay: 90 });
      await p.waitForTimeout(1500); await idle();
      const val = await inp.inputValue();
      ok(val === TXT, `U4: v poli všech 30 znaků (${val.length}: ${val})`);
      const t = (await getDoc()).features.find((f) => f.type === 'text');
      ok(t && t.text === TXT, `U4: text došel do prvku (${t && t.text})`);
      const top1 = (await p.locator('[data-form-status]').boundingBox()).y;
      ok(Math.abs(top1 - top0) < 1, `U4: okénko stavu se nepohnulo (${top0} → ${top1})`);
      const seen = await p.evaluate(() => [...window.__seen]);
      ok(seen.includes('computing'), `U4: během psaní se přepočítávalo (${seen.join(',')})`);
      await closeForm();
    });

    // ── U5: skica → nabídka vysunutí → Rotovat ──
    await step('u5', async () => {
      await load([]);
      await p.keyboard.press('Control+,'); await p.waitForTimeout(600);
      const tg = p.locator('label', { hasText: 'Po dokončení skici rovnou nabídnout vysunutí' }).first();
      const on = await tg.locator('input').isChecked();
      if (!on) await tg.click();
      await p.getByRole('button', { name: 'OK', exact: true }).last().click(); await p.waitForTimeout(500);
      await p.getByRole('button', { name: 'Tvorba', exact: true }).click().catch(() => {});
      await p.getByRole('button', { name: /^Skica/ }).first().click();
      await p.getByRole('button', { name: /Rovina XY/ }).click({ timeout: 4000 }).catch(() => {});
      await p.waitForSelector('[data-sketch-canvas]', { timeout: 8000 });
      const c = await p.locator('[data-sketch-canvas]').boundingBox();
      const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
      await p.keyboard.press('r'); await p.waitForTimeout(150);
      await p.mouse.click(cx - 120, cy - 60); await p.waitForTimeout(150); await p.mouse.click(cx + 120, cy + 60); await p.waitForTimeout(300);
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.getByRole('button', { name: /Dokončit skicu/ }).first().click();
      await p.waitForTimeout(800);
      await p.getByRole('button', { name: /^Vysunout/ }).first().click(); // skica se nevysouvá sama (OP28), jen zůstane vybraná
      await p.waitForTimeout(1500); await idle();
      const d1 = await getDoc();
      ok(d1.features.some((f) => f.type === 'extrude'), `U5: vysunutí je rozpracované (${d1.features.map((f) => f.type).join(',')})`);
      await p.getByRole('button', { name: /^Rotovat/ }).first().click();
      await p.waitForTimeout(1500); await idle();
      const d2 = await getDoc();
      ok(!d2.features.some((f) => f.type === 'extrude') && d2.features.some((f) => f.type === 'revolve'), `U5: Rotovat zahodí nepotvrzené vysunutí (${d2.features.map((f) => f.type).join(',')})`);
      await closeForm();
      await p.keyboard.press('Escape');
    });

    // ── U6: hodnota přežije změnu režimu ──
    await step('u6', async () => {
      await load([]);
      await run('skica XY: obdélník 40 20\nvysunout 20');
      await p.waitForTimeout(1200); await idle();
      await tree('Vysunutí 1').click(); await p.waitForTimeout(1200); await idle();
      const extSel = p.locator('select:has(option[value="throughAll"])').first();
      const dist = p.getByLabel(/^Vzdálenost/).first();
      await dist.fill('37'); await dist.press('Enter'); await p.waitForTimeout(1200); await idle();
      await extSel.selectOption('throughAll'); await p.waitForTimeout(1200); await idle();
      ok(!(await p.getByLabel(/^Vzdálenost/).count()), 'U6 vysunutí: „Skrz vše“ – pole Vzdálenost (neúčinné) se skryje');
      await extSel.selectOption('blind'); await p.waitForTimeout(1200); await idle();
      const v = await p.getByLabel(/^Vzdálenost/).first().inputValue();
      const e = (await getDoc()).features.find((f) => f.type === 'extrude');
      ok(v === '37' && e.distance === 37, `U6 vysunutí: zpět „Do vzdálenosti“ = 37 (pole ${v}, prvek ${e.distance})`);
      await closeForm();
      // Díra: hloubka 12 → Skrz → Do hloubky = 12
      await load([BOX, { ...HOLE, depth: 12, end: { kind: 'blind', d: 12 } }]);
      await tree('Díra 1').click(); await p.waitForTimeout(1200); await idle();
      const hs = p.locator('select:has(option[value="throughAll"])').first();
      await hs.selectOption('throughAll'); await p.waitForTimeout(1200); await idle();
      await hs.selectOption('blind'); await p.waitForTimeout(1200); await idle();
      const h = (await getDoc()).features.find((f) => f.type === 'hole');
      ok(h.depth === 12, `U6 díra: Skrz → Do hloubky vrátí 12 (hloubka ${h.depth}, ukončení ${JSON.stringify(h.end)})`);
      await closeForm();
    });

    // ── U7: hláška jádra ve formuláři ──
    await step('u7', async () => {
      await load([BOX, { id: 'f', name: 'Zaoblení 1', type: 'fillet', radius: 30, edges: [0, 1] }]);
      await tree('Zaoblení 1').click(); await p.waitForTimeout(1500); await idle();
      await p.waitForTimeout(1500); await idle();
      const st = p.locator('[data-form-status]').first();
      const kind = await st.getAttribute('data-form-status');
      if (process.env.DEBUG) console.log('   ladění U7:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[data-form-status]')].map((x) => x.getAttribute('data-form-status') + ':' + x.innerText.slice(0, 60) + ':' + (x.parentElement && x.parentElement.innerText.slice(0, 80))))));
      if (kind === 'ok') console.log('   (U7 ladění: ' + String(await run('stav')).split('\n').filter((l) => /Zaoblení|✗|⚠/.test(l)).join(' | ').slice(0, 300) + ')');
      const text = (await st.innerText()).trim();
      ok((kind === 'error' || kind === 'warning') && /nelze provést/.test(text), `U7: nemožné zaoblení hlásí formulář, ne „v pořádku“ (${kind}: „${text.slice(0, 140)}“)`);
      ok(!/upravit\s+"|vyber\s+[FEV]\d|window\.mcad|příkazem|`/.test(text), 'U7: hláška bez textových příkazů');
      await closeForm();
    });

    // ── U8: dlouhý přepočet, šedé hodnoty, Zrušit ──
    await step('u8', async () => {
      // díry se zahloubením 10 × 20 → 20 × 20 (400 = nejvíc kusů pole) – přepočet trvá déle než 0,8 s
      await load([{ ...BOX, size: [300, 300, 6] }, { ...HOLE, position: [5, 5, 6], diameter: 3, kind: 'counterbore', cbDiameter: 5, cbDepth: 1 },
        { id: 'pl', name: 'Pole 1', type: 'pattern', featureId: 'h', kind: 'linear', count: 10, spacing: 7, direction: [1, 0, 0], count2: 20, spacing2: 7, direction2: [0, 1, 0] }]);
      await p.waitForTimeout(1000); await idle();
      await tree('Pole 1').click(); await p.waitForTimeout(1200); await idle();
      const inputs = p.locator('input');
      const idx = await inputs.evaluateAll((els) => els.findIndex((e) => e.value === '10' && e.checkVisibility()));
      const inp = inputs.nth(idx);
      await p.evaluate(() => { window.__u8 = { chip: '', stale: false }; const mo = new MutationObserver(() => { const c = document.querySelector('[data-compute]'); if (c) window.__u8.chip = c.innerText; if (document.querySelector('[data-info-chips][data-stale="1"]')) window.__u8.stale = true; }); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); });
      await inp.fill('20'); await inp.press('Enter');
      const chip = await p.waitForSelector('[data-compute-cancel]', { timeout: 30000 }).then(() => true, () => false);
      const u8 = await p.evaluate(() => window.__u8);
      ok(chip && /Počítám/.test(u8.chip), `U8: ukazatel výpočtu „${u8.chip.replace(/\s+/g, ' ').slice(0, 80)}“`);
      ok(u8.stale, 'U8: staré hodnoty (objem, rozměry) jsou během výpočtu šedé');
      await p.screenshot({ path: S + 'u8-pocitam.png' });
      if (chip) await p.locator('[data-compute-cancel]').click();
      await p.waitForTimeout(800);
      const body = await p.locator('body').innerText();
      ok(/Výpočet zrušen/.test(body), `U8: po Zrušit hláška „${(body.match(/Výpočet zrušen[^\n]*/) || [''])[0].slice(0, 100)}“`);
      await idle(); await p.waitForTimeout(800);
      const pl = (await getDoc()).features.find((f) => f.type === 'pattern');
      ok(pl && pl.count === 10, `U8: zrušení vrátí poslední změnu (počet ${pl && pl.count})`);
      await closeForm();
    });

    // ── U11 + U12 ve formulářích závitu ──
    await step('u11-u12-thread', async () => {
      await load([BOX, { ...HOLE, kind: 'tapped', thread: 'M8', diameter: 6.8, depth: 0 }]);
      await tree('Díra 1').click(); await p.waitForTimeout(1200); await idle();
      const cls = p.locator('[data-thread-class]').first();
      ok((await cls.getAttribute('data-thread-class')) === '6H' && /6H – výchozí/.test(await cls.locator('option:checked').innerText()), `U11: díra M8 – třída 6H předvyplněná z kontextu (${await cls.getAttribute('data-thread-class')})`);
      await cls.selectOption('5H'); await p.waitForTimeout(1200); await idle();
      ok((await getDoc()).features.find((f) => f.type === 'hole').threadClass === '5H', 'U11: jiná třída (5H) z nabídky došla do prvku');
      // U12: vlastní závit klikem – Ø18 a stoupání 1,5 z nabídky ISO 261
      await p.locator('[data-custom-thread-open]').first().click(); await p.waitForTimeout(300);
      const dIn = p.getByLabel('Jmenovitý Ø').first();
      await dIn.fill('18'); await dIn.press('Enter'); await p.waitForTimeout(800); await idle();
      const pitchSel = p.locator('[data-custom-thread-pitch]').first();
      const opts = await pitchSel.locator('option').allInnerTexts();
      ok(opts.some((o) => /^2,5 \(hrubé\)/.test(o)) && opts.some((o) => /^1,5 \(jemné\)/.test(o)), `U12: stoupání Ø18 z řady ISO 261 (${opts.join(' | ')})`);
      await pitchSel.selectOption('1.5'); await p.waitForTimeout(1200); await idle();
      const h = (await getDoc()).features.find((f) => f.type === 'hole');
      ok(h.thread === 'M18×1,5', `U12: vlastní závit klikem → „${h.thread}“ (stejné jako textem „díra … závit M18×1,5“)`);
      await closeForm();
      // vnější závit: 6g
      await load([{ id: 'c', name: 'Válec 1', type: 'cylinder', radius: 6, height: 30, position: [0, 0, 0], axis: 'Z', mode: 'new' },
        { id: 'th', name: 'Závit 1', type: 'thread', designation: 'M12', position: [0, 0, 0], axis: 'Z', length: 20, modeled: false, internal: false }]);
      await tree('Závit 1').click(); await p.waitForTimeout(1200); await idle();
      const c2 = p.locator('[data-thread-class]').first();
      ok((await c2.getAttribute('data-thread-class')) === '6g', `U11: vnější závit – třída 6g předvyplněná (${await c2.getAttribute('data-thread-class')})`);
      ok(await p.locator('[data-custom-thread-open]').first().isVisible(), 'U12: vlastní závit klikem i ve formuláři Závit');
      await closeForm();
    });

    // ── U10 + U11 + U9: výkres jen myší ──
    await step('u10-u9', async () => {
      // Nastavení → Výkres: nepředepsané tolerance (nastavení firmy)
      await p.keyboard.press('Control+,'); await p.waitForTimeout(600);
      await p.getByRole('button', { name: /^Výkres$/ }).last().click(); await p.waitForTimeout(400);
      const tolIn = p.getByLabel('Nepředepsané tolerance', { exact: true }).last();
      const tol0 = await tolIn.inputValue();
      await tolIn.fill('ISO 2768-fH'); await p.waitForTimeout(200);
      await p.getByRole('button', { name: 'OK', exact: true }).last().click(); await p.waitForTimeout(500);
      await load([{ ...BOX, size: [100, 60, 20] }, { ...HOLE, position: [30, 30, 20], diameter: 12 }], { materialName: 'Konstrukční ocel UX' });
      await p.getByRole('button', { name: 'Výkres', exact: true }).first().click().catch(() => {});
      await p.getByRole('button', { name: /^Nový výkres/ }).first().click();
      await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
      await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
      await p.waitForTimeout(2500);
      const fmt = await p.locator('[data-sheet]').getAttribute('data-sheet-format');
      const views = JSON.parse((await p.locator('[data-sheet]').getAttribute('data-views')) || '[]');
      ok(/^A\d/.test(fmt || '') && /\d+:\d+|1:1/.test(fmt || ''), `U10: formát a měřítko navržené samy (${fmt})`);
      ok(views.length >= 2, `U10: pohledy založené samy (${views.map((v) => v.key).join(', ')})`);
      const texts = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent || ''));
      ok(texts.some((x) => /ISO 2768-fH/.test(x)), 'U10: hlavička s obecnými tolerancemi z Nastavení (ISO 2768-fH)');
      const mat = await p.locator('[data-title-field="material"]').first().inputValue().catch(() => '');
      ok(mat === 'Konstrukční ocel UX' || texts.some((x) => /Konstrukční ocel UX/.test(x)), `U11: materiál v hlavičce z dílu („${mat}“)`);
      await p.screenshot({ path: S + 'u10-vykres.png' });
      // Co chybí: list bez kót (Kóty: Žádné) → řádky, klik na řádek; na konci Doplnit vše
      await p.locator('[data-drawing-workspace]').getByRole('button', { name: 'Žádné', exact: true }).first().click().catch(() => {});
      await p.waitForTimeout(1500);
      const cb = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
      if (await cb.isVisible({ timeout: 15000 }).catch(() => false)) await cb.click();
      await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
      const rows = await p.locator('[data-dim-missing] [data-dim-miss]').count();
      ok(rows >= 1, `U10: panel „Co chybí“ s řádky (${rows})`);
      const fr = p.locator('[data-dim-focus-row]').first();
      if (await fr.count()) { await fr.click(); await p.waitForTimeout(400); }
      ok((await fr.count()) > 0, 'U10: řádek „Co chybí“ jde kliknout (zvýraznění v pohledu)');
      // U9: Kóta jen myší – nejdřív průměr díry (pozná Ø), pak délka hrany
      const T = await (async () => {
        const g = await p.evaluate(() => { const s = document.querySelector('[data-sheet] > div svg'); const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, k: r.width / Number(s.getAttribute('viewBox').split(' ')[2]), views: JSON.parse(document.querySelector('[data-sheet]').getAttribute('data-views')) }; });
        const v = g.views.find((x) => x.key === 'top');
        return (x, y) => [g.l + (v.px + (x - v.x0) * v.s) * g.k, g.t + (v.py + (-y - v.y0) * v.s) * g.k];
      })();
      const n0 = ((await getDoc()).drawings?.[0]?.annotations || []).length;
      await p.locator('[data-drawing-workspace] header p').first().click().catch(() => {});
      await p.keyboard.press('d'); await p.waitForTimeout(300);
      const hv = () => p.evaluate(() => document.querySelector('[data-dim-hover]')?.textContent || '');
      let [x, y] = T(30 + 6, 30); await p.mouse.move(x, y); await p.waitForTimeout(250);
      const h1 = await hv();
      ok(/Kružnice: Ø12/.test(h1), `U9: Kóta pozná kružnici díry („${h1}“)`);
      await p.mouse.click(x, y); await p.waitForTimeout(300);
      [x, y] = T(70, 52); await p.mouse.move(x, y); await p.mouse.click(x, y); await p.waitForTimeout(600);
      await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      [x, y] = T(50, 0); await p.mouse.move(x, y); await p.waitForTimeout(250);
      const h2 = await hv();
      await p.mouse.click(x, y); await p.waitForTimeout(300);
      [x, y] = T(50, -12); await p.mouse.move(x, y); await p.mouse.click(x, y); await p.waitForTimeout(600);
      await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const anns = ((await getDoc()).drawings?.[0]?.annotations || []).slice(n0);
      const txt = JSON.stringify(anns);
      ok(anns.length >= 2 && /diameter|Ø|"kind":"circle"/.test(txt), `U9: kóta průměru vložená myší (${anns.length} nových, hrana: „${h2}“)`);
      ok(anns.some((a) => a.type === 'dim' && !/diameter|radius/.test(JSON.stringify(a))) || /100/.test(txt), 'U9: kóta délky hrany vložená týmž nástrojem');
      // úhel: týž nástroj, dvě hrany (spodní a levá) → kóta úhlu
      const nA = ((await getDoc()).drawings?.[0]?.annotations || []).length;
      await p.keyboard.press('d'); await p.waitForTimeout(300);
      [x, y] = T(50, 0); await p.mouse.move(x, y); await p.waitForTimeout(200); await p.mouse.click(x, y); await p.waitForTimeout(300);
      [x, y] = T(0, 30); await p.mouse.move(x, y); await p.waitForTimeout(200); await p.mouse.click(x, y); await p.waitForTimeout(300);
      const hint2 = await p.locator('[data-drawing-workspace]').innerText().then((t) => (t.match(/Dvě hrany vybrány[^\n]*/) || [''])[0]);
      [x, y] = T(14, 14); await p.mouse.move(x, y); await p.waitForTimeout(200); await p.mouse.click(x, y); await p.waitForTimeout(600);
      await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const angA = ((await getDoc()).drawings?.[0]?.annotations || []).slice(nA);
      ok(angA.length === 1 && /angle|°|"90"/i.test(JSON.stringify(angA[0])), `U9: dvě hrany → kóta úhlu týmž nástrojem (${hint2.slice(0, 50)}… → ${JSON.stringify(angA[0] || {}).slice(0, 120)})`);
      // tolerance z nabídky: řádek kóty Ø → H7 kliknutím
      const rows2 = p.locator('[data-ann-row]').filter({ has: p.locator('[data-fit-open]') });
      let r = null; for (let i = 0; i < await rows2.count(); i++) if (/Ø/.test(await rows2.nth(i).innerText())) { r = rows2.nth(i); break; }
      ok(!!r, 'U9: kóta průměru má tlačítko tolerance / uložení');
      if (r) {
        const bt = r.locator('[data-fit-open]').first(); await bt.scrollIntoViewIfNeeded(); await bt.click();
        await p.waitForSelector('[data-fit-picker]', { timeout: 5000 });
        const prefs = await p.locator('[data-fit-picker] [data-fit-pref]').evaluateAll((e) => e.map((x) => x.getAttribute('data-fit-pref')));
        ok(prefs[0] === 'H7', `U11: uložení díry – H7 první v nabídce (${prefs.slice(0, 4).join(' ')})`);
        await p.locator('[data-fit-picker] [data-fit-pref="H7"]').click(); await p.waitForTimeout(1200);
        ok((await bt.getAttribute('data-tol-current')) === 'H7', `U9: H7 kliknutím z nabídky (${await bt.getAttribute('data-tol-current')})`);
      }
      // Doplnit vše (dokótovat jedním klikem)
      const all = p.locator('[data-dim-add-all]').first();
      if (await all.isVisible().catch(() => false)) { await all.click(); await p.waitForTimeout(2500); }
      const inc = await p.locator('[data-dim-check]').first().getAttribute('data-dim-incomplete').catch(() => '?');
      ok(inc !== '1', `U10: „Doplnit vše“ dokótuje list (neúplný: ${inc})`);
      await p.screenshot({ path: S + 'u9-koty.png' });
      await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
      await p.waitForTimeout(600);
      // vrátit nastavení
      await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
      await p.getByRole('button', { name: /^Výkres$/ }).last().click(); await p.waitForTimeout(300);
      await p.getByLabel('Nepředepsané tolerance', { exact: true }).last().fill(tol0);
      await p.getByRole('button', { name: 'OK', exact: true }).last().click(); await p.waitForTimeout(400);
    });

    // ═════ stopa ux2 (vlna 24, kolo 4): U1 bod rozšíření a poloha komponenty klikem, U7 tabulky všech kol, U12 značka svaru v sestavě ═════
    const canvasAt = (h) => p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [h.x, h.y]);
    const selectComp = async (name) => {
      for (let i = 0; i < 3; i++) {
        if ((await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name) return true;
        await tree(name).click().catch(() => {}); await p.waitForTimeout(900);
      }
      return (await p.getByLabel('Název', { exact: true }).first().inputValue().catch(() => '')) === name;
    };
    const ribbonBtn = async (group) => {
      // Značka svaru sestavy je od vlny 26 ve skupině Svařenec / odvozený díl ▼
      const btn = p.locator(group === 'Svary' ? '[data-ribbon] [data-tip-id="asmWeld"] button' : `[data-ribbon-group="${group}"] button`).first();
      if (!(await btn.isVisible().catch(() => false))) await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
      await p.waitForTimeout(300);
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      return btn;
    };

    // ── U1: Šroubovice – „Střed začátku odkazem“ klikem do modelu, souřadnice jen doplněk ──
    await step('ux2-u1-ext', async () => {
      await load([BOX, { id: 'hx', name: 'Šroubovice 1', type: 'ext', ext: 'surf.helix', data: { radius: 6, pitch: 4, turns: 2, position: [12, 10, 10], axis: { kind: 'axis', axis: 'Z' }, lefthand: false } }]);
      await tree('Šroubovice 1').click(); await p.waitForTimeout(1200); await idle();
      const ex = p.locator('[data-ext-vec-exact="position"] [data-exact-xyz]').first();
      const st = await ex.evaluate((d) => ({ open: d.open, s: d.querySelector('summary').textContent, n: [...d.querySelectorAll('input')].filter((i) => i.checkVisibility()).length }));
      ok(!st.open && st.n === 0 && /12; 10; 10/.test(st.s), `U1 šroubovice: Střed začátku jen pod „Přesně…“ (zavřeno, ${st.n} viditelných polí, „${st.s.trim()}“)`);
      const order = await p.evaluate(() => {
        const lab = [...document.querySelectorAll('span')].find((s) => (s.textContent || '').startsWith('Střed začátku odkazem'));
        const x = document.querySelector('[data-ext-vec-exact="position"]');
        return !!(lab && x && (lab.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
      ok(order, 'U1 šroubovice: pole „Střed začátku odkazem“ (výběr klikem) je ve formuláři před souřadnicemi');
      const pickBtn = p.locator('xpath=//span[starts-with(normalize-space(.), "Střed začátku odkazem")]/following-sibling::div[1]//button[1]').first();
      await pickBtn.scrollIntoViewIfNeeded(); await pickBtn.click(); await p.waitForTimeout(400);
      const c = await pt([40, 20, 10]) || await pt([40, 0, 10]);
      if (c) { await p.mouse.move(c.x, c.y); await p.waitForTimeout(250); await p.mouse.click(c.x, c.y); await p.waitForTimeout(1500); await idle(); }
      const f = (await getDoc()).features.find((x) => x.id === 'hx');
      const ref = f && f.data && f.data.positionRef;
      ok(!!c && !!ref && (ref.index === undefined || ref.index >= 0), `U1 šroubovice: střed začátku vybraný klikem na vrchol (${JSON.stringify(ref || null).slice(0, 80)})`);
      ok(await p.locator('[data-ext-vec-by-ref="position"]').first().isVisible().catch(() => false) && !(await p.locator('[data-ext-vec-exact="position"]').count()), 'U1 šroubovice: s odkazem se souřadnice neukazují („podle odkazu výše“)');
      await p.screenshot({ path: S + 'ux2-u1-sroubovice.png' });
      await closeForm();
    });

    // ── U1: poloha komponenty kliknutím (bod komponenty → cílové místo) ──
    await step('ux2-u1-place', async () => {
      const log = await run(['nový díl "Deska P"', 'kvádr 60 40 10', 'nový díl "Blok P"', 'kvádr 10 10 10', 'nová sestava "Sestava P"', 'vložit "Deska P" ukotvit', 'vložit "Blok P" v 80 0 0'].join('\n'));
      ok(!/^✗/m.test(String(log)), 'U1 poloha: sestava Deska P + Blok P');
      await idle(); await p.waitForTimeout(2500);
      ok(await selectComp('Blok P'), 'U1 poloha: komponenta Blok P vybraná ve stromu');
      const box = p.locator('[data-comp-place]').first();
      await box.waitFor({ timeout: 20000 }); await box.scrollIntoViewIfNeeded();
      const pos0 = (await getDoc()).components.find((x) => x.name === 'Blok P').placement.position;
      await p.locator('[data-asm-pick="place-from"]').click(); await p.waitForTimeout(300);
      let from = null;
      for (let i = 0; i < 8 && !from; i++) { const h = await scr('Blok P', 'vertex', i); if (h && await canvasAt(h)) { await p.mouse.move(h.x, h.y); await p.waitForTimeout(150); await p.mouse.click(h.x, h.y); await p.waitForTimeout(800); from = h; } }
      const fromTxt = await p.locator('[data-comp-place-from]').innerText();
      ok(!!from && /bod komponenty: \[?-?\d/.test(fromTxt), `U1 poloha: 1. bod komponenty klikem (${fromTxt})`);
      await p.locator('[data-asm-pick="place-to"]').click(); await p.waitForTimeout(300);
      let to = null;
      for (let i = 0; i < 8 && !to; i++) { const h = await scr('Deska P', 'vertex', i); if (h && await canvasAt(h)) { await p.mouse.move(h.x, h.y); await p.waitForTimeout(150); await p.mouse.click(h.x, h.y); await p.waitForTimeout(1200); to = h; } }
      await idle();
      const pos1 = (await getDoc()).components.find((x) => x.name === 'Blok P').placement.position;
      const want = from && to ? pos0.map((v, k) => v + to.p[k] - from.p[k]) : null;
      ok(!!want && pos1.every((v, k) => Math.abs(v - want[k]) < 1e-3), `U1 poloha: komponenta posunutá o vektor bod → cíl (${pos0.join(' ')} → ${pos1.join(' ')}, čekáno ${want && want.map((v) => Math.round(v * 1e3) / 1e3).join(' ')})`);
      ok(await p.locator('[data-comp-place-result]').isVisible().catch(() => false), `U1 poloha: výsledek u tlačítek („${await p.locator('[data-comp-place-result]').innerText().catch(() => '')}“)`);
      await p.screenshot({ path: S + 'ux2-u1-poloha.png' });
      await p.keyboard.press('Escape');
    });

    // ── U7: 3 kola v dílu – hláška listu radí tlačítko, tlačítko vypíše tabulky všech kol ──
    await step('ux2-u7-gears', async () => {
      const log = await run(['nový díl "Kola UX"', 'kolo čelní m 2 z 20 b 10', 'kolo čelní m 2 z 30 b 10', 'kolo čelní m 2 z 40 b 10'].join('\n'));
      ok(!/^✗/m.test(String(log)), 'U7: díl se třemi koly');
      await idle(); await p.waitForTimeout(1500);
      await p.getByRole('button', { name: 'Výkres', exact: true }).first().click().catch(() => {});
      await p.getByRole('button', { name: /^Nový výkres/ }).first().click();
      await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
      await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
      await p.waitForFunction(() => /Tabulka ozubení: v dílu je/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 60000 }).catch(() => {});
      const body = await p.locator('[data-drawing-workspace]').innerText();
      const chip = (body.match(/Tabulka ozubení: v dílu je[^\n]*/) || [''])[0];
      ok(/tlačítkem „Tabulky všech kol“ v panelu výkresu/.test(chip) && !/kolo tabulka vše/.test(body), `U7: hláška listu radí tlačítko, ne příkaz („${chip}“)`);
      const btn = p.locator('[data-gear-tables-all-btn]').first();
      await btn.scrollIntoViewIfNeeded();
      ok(/Tabulky všech kol \(3\)/.test(await btn.innerText()), `U7: tlačítko v panelu výkresu („${await btn.innerText()}“)`);
      await btn.click(); await p.waitForTimeout(500);
      const t = await p.locator('[data-gear-tables-all]').innerText();
      ok(/z20/.test(t) && /z30/.test(t) && /z40/.test(t), `U7: tabulky všech tří kol vypsané (${t.split('\n').length} řádků)`);
      await p.screenshot({ path: S + 'ux2-u7-kola.png' });
      await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
      await p.waitForTimeout(600);
    });

    // ── U12: značka svaru v sestavě – klik na hranu spoje a na druhou komponentu, výkres sestavy ──
    await step('ux2-u12-weld', async () => {
      const log = await run(['nový díl "Deska W"', 'kvádr 100 50 10', 'nový díl "Žebro W"', 'kvádr 10 50 40', 'nová sestava "Rám W"', 'vložit "Deska W" ukotvit', 'vložit "Žebro W" v 45 0 10'].join('\n'));
      ok(!/^✗/m.test(String(log)), 'U12: sestava Deska W + Žebro W (dotýkají se)');
      await idle(); await run('zobraz přizpůsobit'); await p.waitForTimeout(2500);
      await p.keyboard.press('Escape');
      const rb = await ribbonBtn('Svary');
      ok(/Značka svaru/.test(await rb.innerText()), `U12: pás karet Sestava › Svary › „${(await rb.innerText()).trim()}“`);
      await rb.click(); await p.waitForTimeout(500);
      const dlg = p.locator('[data-asm-weld]').first();
      await dlg.waitFor({ timeout: 10000 });
      // panel stranou od modelu (tažením za záhlaví), ať klik do modelu nepadne na dialog
      const pb = await dlg.evaluate((el) => { const r = el.closest('.absolute').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; });
      const cv = await p.evaluate(() => { const r = [...document.querySelectorAll('canvas')].map((c) => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: r.x, y: r.y, width: r.width, height: r.height }; });
      await p.mouse.move(pb.x + 60, pb.y + 12); await p.mouse.down(); await p.mouse.move(cv.x + cv.width - pb.w - 10 + 60, cv.y + 10, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
      await p.locator('[data-weld-field="size"]').fill('5'); await p.keyboard.press('Tab');
      await p.locator('[data-weld-field="process"]').selectOption('135');
      const prev = await p.locator('[data-weld-preview]').innerText();
      ok(/a5/.test(prev) && /135/.test(prev), `U12: náhled značky z voleb dialogu („${prev}“)`);
      let okEdge = null; let far = null; const tried = [];
      // od posledních hran (nahoře žebra – mimo spoj, chyba v dialogu) k hranám spoje dole
      for (let i = 11; i >= 0 && !okEdge; i--) {
        const h = await scr('Žebro W', 'edge', i);
        if (!h || !(await canvasAt(h))) continue;
        await p.locator('[data-asm-pick="weld-a"]').click(); await p.waitForTimeout(250);
        await p.mouse.move(h.x, h.y); await p.waitForTimeout(150); await p.mouse.click(h.x, h.y); await p.waitForTimeout(700);
        const aLab = await p.locator('[data-weld-a]').getAttribute('data-weld-a').catch(() => null);
        if (!aLab) { await p.keyboard.press('Escape'); continue; }
        let hb = null;
        for (let j = 0; j < 6 && !hb; j++) { const x = await scr('Deska W', 'face', j); if (x && await canvasAt(x)) hb = x; }
        await p.locator('[data-asm-pick="weld-b"]').click(); await p.waitForTimeout(250);
        await p.mouse.move(hb.x, hb.y); await p.waitForTimeout(150); await p.mouse.click(hb.x, hb.y); await p.waitForTimeout(700);
        const bSel = await p.locator('[data-weld-b-comp]').inputValue();
        await p.locator('[data-weld-ok]').click();
        await p.waitForFunction(() => !!document.querySelector('[data-weld-result]') && !/Ověřuji/.test(document.querySelector('[data-weld-ok]').innerText), null, { timeout: 60000 });
        const r = await p.locator('[data-weld-result]').getAttribute('data-weld-result');
        const rt = await p.locator('[data-weld-result]').innerText();
        tried.push(`${aLab}:${r}`);
        if (r === 'ok') okEdge = { aLab, bSel, rt };
        else if (/neleží u komponenty/.test(rt)) far = far || rt;
        else ok(false, `U12: nečekaná chyba dialogu u ${aLab}: ${rt}`);
      }
      ok(!!far, `U12: hrana mimo spoj = chyba v dialogu, ne tichá oprava („${(far || '').slice(0, 110)}“)`);
      ok(!!okEdge, `U12: klik na hranu spoje + klik na desku → značka přidána (${tried.join(', ')}; „${okEdge && okEdge.rt}“)`);
      const d = await getDoc();
      const w = (d.asmWelds || [])[0];
      const ids = Object.fromEntries(d.components.map((c) => [c.name, c.id]));
      ok(!!w && w.a === ids['Žebro W'] && w.b === ids['Deska W'] && okEdge && w.ref === okEdge.aLab && w.sym.size === 5 && w.sym.process === '135', `U12: data značky = výběr klikem a volby dialogu (${JSON.stringify(w && { a: w.a === ids['Žebro W'], b: w.b === ids['Deska W'], ref: w.ref, size: w.sym.size, process: w.sym.process })})`);
      ok((await p.locator('[data-weld-list]').getAttribute('data-weld-list')) === '1', 'U12: seznam značek sestavy v dialogu (1)');
      const txt = String(await run('sestava svary'));
      const wl = txt.split('\n').find((l) => /Koutový/.test(l)) || '';
      ok(/Žebro W × #1 Deska W · Koutový a5 135/.test(wl), `U12: totéž v textu (${wl.trim()})`);
      await p.screenshot({ path: S + 'ux2-u12-dialog.png' });
      // výkres sestavy: značka na listu
      await p.getByRole('button', { name: 'Výkres', exact: true }).first().click().catch(() => {});
      await p.getByRole('button', { name: /^Nový výkres/ }).first().click();
      await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
      await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
      await p.waitForTimeout(2500);
      const texts = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => (t.textContent || '').trim()));
      ok(texts.includes('a5') && texts.some((x) => /^135$|\b135\b/.test(x)), `U12: výkres sestavy nakreslí značku (a5: ${texts.includes('a5')}, 135: ${texts.some((x) => /\b135\b/.test(x))})`);
      await p.screenshot({ path: S + 'ux2-u12-vykres.png' });
      await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
      await p.waitForTimeout(800);
      if (!(await p.locator('[data-asm-weld]').count())) { const rb2 = await ribbonBtn('Svary'); await rb2.click(); await p.waitForTimeout(500); }
      await p.locator('[data-weld-del="1"]').click(); await p.waitForTimeout(800);
      ok(!((await getDoc()).asmWelds || []).length && !(await p.locator('[data-weld-list]').count()), 'U12: Smazat v seznamu značku odebere');
      await p.locator('[data-asm-weld]').locator('xpath=ancestor::div[contains(@class,"absolute")][1]').getByRole('button', { name: 'Zavřít' }).first().click().catch(() => {});
    });

    // ── U5 ve 2D: rozdělaná úsečka se při přepnutí nástroje nepotvrdí ──
    await step('u5-2d', async () => {
      await run('2d nový "UX 2D"');
      await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 }); await p.waitForTimeout(800);
      const ents = async () => ((await getDoc()).draft || { entities: [] }).entities.length;
      const n0 = await ents();
      const bb = await p.locator('[data-draft-canvas]').boundingBox();
      await p.locator('[data-draft-workspace]').getByRole('button', { name: /^Úsečka/ }).first().click(); await p.waitForTimeout(200);
      await p.mouse.click(bb.x + bb.width * 0.4, bb.y + bb.height * 0.5); await p.waitForTimeout(200);
      await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); await p.waitForTimeout(200);
      await p.locator('[data-draft-workspace]').getByRole('button', { name: /^Kružnice/ }).first().click(); await p.waitForTimeout(300);
      await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const n1 = await ents();
      ok(n1 === n0, `U5 2D: rozdělaná úsečka se přepnutím na Kružnici nepotvrdila (${n0} → ${n1})`);
      // dokončená úsečka (2 body) se uloží
      await p.locator('[data-draft-workspace]').getByRole('button', { name: /^Úsečka/ }).first().click(); await p.waitForTimeout(200);
      await p.mouse.click(bb.x + bb.width * 0.4, bb.y + bb.height * 0.5); await p.waitForTimeout(150);
      await p.mouse.click(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); await p.waitForTimeout(150);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      ok((await ents()) === n0 + 1, `U5 2D: dvěma kliky nakreslená úsečka zůstane (${await ents()})`);
      await p.screenshot({ path: S + 'u5-2d.png' });
    });

    ok(!errs.length, `PC: bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
    await ctx.close();
  }

  // ═══════════════════════════ telefon 390×844 (dotyk) ═══════════════════════════
  {
    const { ctx, p, errs, load, sel, step, pt, tip, getDoc, idle } = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await step('m-u2-tap', async () => {
      await load([BOX]);
      const c = await pt([40, 20, 10]) || await pt([40, 0, 10]) || await pt([0, 20, 10]);
      ok(!!c && c.x > 0 && c.x < 390, `telefon U2: roh kvádru na obrazovce (${c && Math.round(c.x)},${c && Math.round(c.y)})`);
      if (process.env.DEBUG) await p.evaluate(() => { window.__ev = []; const cv = document.querySelector('canvas'); for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'pointerleave', 'touchstart', 'touchend']) cv.addEventListener(t, (e) => window.__ev.push(t + ':' + (e.pointerId ?? '') + ':' + Math.round(performance.now())), true); });
      await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(600);
      const s1 = await sel();
      await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(500);
      const s2 = await sel();
      const t = await tip();
      ok(s1.length === 1 && s2.length === 1 && JSON.stringify(s1[0]) !== JSON.stringify(s2[0]), `telefon U2: druhé klepnutí na totéž místo vybere dalšího kandidáta (${s1.map((x) => x.kind + x.index)} → ${s2.map((x) => x.kind + x.index)})`);
      ok(!!t && /\(2\/\d+\) – klepněte znovu = další/.test(t.text), `telefon U2: popisek „${t && t.text}“`);
      await p.screenshot({ path: S + 'm-u2.png' });
      const under = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + (e.closest('[data-cad-menu]') ? ' (lišta)' : '') : '—'; }, [c.x, c.y]);
      ok(under === 'CANVAS', `telefon U2: místo klepnutí po výběru nic nezakrývá (inspektor ani lišta) – pod prstem ${under}`);
      // další klepnutí jde dál po seznamu kandidátů (podle entity – po výběru se pořadí může změnit)
      const descs = [t.text.split(' (')[0]];
      for (let i = 0; i < 2; i++) {
        await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(500);
        const ti = await tip(); const si = await sel();
        const d = ti && ti.text.split(' (')[0];
        ok(!!d && !descs.includes(d) && si.length === 1 && sameEntity(si[0], parseDesc(d)), `telefon U2: klepnutí ${i + 3} – nový kandidát „${ti && ti.text}“ je vybraný (${si.map((x) => x.kind + x.index)})`);
        await p.waitForTimeout(300);
        descs.push(d);
      }
      if (process.env.DEBUG) console.log('   ladění dotyk:', (await p.evaluate(() => window.__ev)).join(' '));
    });
    await step('m-u1-hole', async () => {
      await load([BOX, HOLE]);
      const tb = p.getByRole('button', { name: 'Správce historie' }).first();
      if (await tb.isVisible().catch(() => false)) { await tb.tap(); await p.waitForTimeout(500); }
      await p.getByText('Díra 1', { exact: true }).first().tap(); await p.waitForTimeout(1500); await idle();
      const pick = p.locator('[data-reflist-pick]').first();
      if (!(await pick.isVisible().catch(() => false))) await pick.scrollIntoViewIfNeeded().catch(() => {});
      const bb = await pick.boundingBox();
      ok(!!bb && bb.height >= 26 && bb.x >= 0 && bb.x + bb.width <= 391, `telefon U1: „Přidat polohu klikem“ viditelné a dost velké (${bb ? Math.round(bb.width) + '×' + Math.round(bb.height) : '–'})`);
      const st = await p.locator('[data-exact-xyz]').first().evaluate((d) => ({ open: d.open })).catch(() => null);
      ok(!!st && !st.open, 'telefon U1: souřadnice zavřené pod „Přesně…“');
      const w = await p.evaluate(() => document.documentElement.scrollWidth);
      ok(w <= 391, `telefon: bez vodorovného posunu stránky (${w} px)`);
      await p.screenshot({ path: S + 'm-u1.png' });
      const h = (await getDoc()).features.find((f) => f.type === 'hole');
      ok(!!h, 'telefon: dokument s dírou načten');
    });
    // ── ux2 U12 na telefonu: Značka svaru klepnutím (dialog se při výběru sbalí, aby prst dosáhl na díl) ──
    await step('m-ux2-u12-weld', async () => {
      const run = (t) => p.evaluate((t) => window.mcad.run(t), t).then(String);
      const scr = (comp, kind, i) => p.evaluate(([c, k, i]) => window.mcadTest.screenOf(c, k, i), [comp, kind, i]);
      const canvasAt = (h) => p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [h.x, h.y]);
      const log = await run(['nový díl "Deska M"', 'kvádr 100 50 10', 'nový díl "Žebro M"', 'kvádr 10 50 40', 'nová sestava "Rám M"', 'vložit "Deska M" ukotvit', 'vložit "Žebro M" v 45 0 10'].join('\n'));
      ok(!/^✗/m.test(log), 'telefon U12: sestava Deska M + Žebro M');
      // Správce historie otevřený z předchozího kroku zakrývá model – zavřít ho jako uživatel (týmž tlačítkem)
      const cover = () => p.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; const e = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2); return e ? (e.closest('aside') ? 'aside' : e.tagName) : '—'; });
      const cov0 = await cover();
      if (cov0 !== 'CANVAS') { const tb = p.getByRole('button', { name: 'Správce historie' }).first(); if (await tb.isVisible().catch(() => false)) { await tb.tap(); await p.waitForTimeout(600); } }
      const cov1 = await cover();
      ok(cov1 === 'CANVAS', `telefon U12: model volný ke klepnutí (${cov0} → ${cov1})`);
      await idle(); await run('zobraz přizpůsobit'); await p.waitForTimeout(2500);
      let btn = p.locator('[data-ribbon] [data-tip-id="asmWeld"] button').first();
      if (!(await btn.isVisible().catch(() => false))) { await p.getByRole('button', { name: 'Sestava', exact: true }).first().tap().catch(() => {}); await p.waitForTimeout(400); }
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      await btn.tap(); await p.waitForTimeout(600);
      const dlg = p.locator('[data-asm-weld]').first();
      await dlg.waitFor({ timeout: 10000 });
      const pb = await dlg.evaluate((el) => { const r = el.closest('.absolute').getBoundingClientRect(); return { x: r.x, r: r.right, w: r.width }; });
      ok(pb.x >= 0 && pb.r <= 390, `telefon U12: dialog se vejde na šířku (${Math.round(pb.x)}…${Math.round(pb.r)} px)`);
      const hA = await p.locator('[data-asm-pick="weld-a"]').boundingBox();
      const hOk = await p.locator('[data-weld-ok]').boundingBox();
      ok(hA && hA.height >= 38 && hOk && hOk.height >= 40, `telefon U12: velká tlačítka (výběr ${hA && Math.round(hA.height)} px, Přidat ${hOk && Math.round(hOk.height)} px)`);
      let okEdge = null; let compactSeen = false; const tried = [];
      for (let i = 0; i < 12 && !okEdge; i++) {
        await p.locator('[data-asm-pick="weld-a"]').tap(); await p.waitForTimeout(350);
        compactSeen = compactSeen || (await p.locator('[data-weld-compact="1"]').count()) > 0;
        const h = await scr('Žebro M', 'edge', i);
        if (!h || !(await canvasAt(h))) { tried.push(`E${i + 1}:${h ? 'zakrytá' : 'mimo'}`); await p.locator('[data-asm-pick="weld-a"]').tap(); await p.waitForTimeout(200); continue; }
        await p.touchscreen.tap(h.x, h.y); await p.waitForTimeout(800);
        const aLab = await p.locator('[data-weld-a]').getAttribute('data-weld-a').catch(() => null);
        if (!aLab) { tried.push(`E${i + 1}:nevybrána`); if (await p.locator('[data-asm-pick="weld-a"][data-asm-pick-active]').count()) await p.locator('[data-asm-pick="weld-a"]').tap(); continue; }
        await p.locator('[data-asm-pick="weld-b"]').tap(); await p.waitForTimeout(350);
        let hb = null;
        for (let j = 0; j < 6 && !hb; j++) { const x = await scr('Deska M', 'face', j); if (x && await canvasAt(x)) hb = x; }
        if (!hb) { ok(false, 'telefon U12: deska není k klepnutí (zakrytá)'); break; }
        await p.touchscreen.tap(hb.x, hb.y); await p.waitForTimeout(800);
        await p.locator('[data-weld-ok]').tap();
        await p.waitForFunction(() => !!document.querySelector('[data-weld-result]') && !/Ověřuji/.test(document.querySelector('[data-weld-ok]').innerText), null, { timeout: 60000 }).catch(() => {});
        const r = await p.locator('[data-weld-result]').getAttribute('data-weld-result').catch(() => null);
        tried.push(`${aLab}:${r}`);
        if (r === 'ok') okEdge = aLab;
      }
      ok(compactSeen, 'telefon U12: během výběru v modelu se dialog sbalí na tlačítka výběru');
      ok(!!okEdge, `telefon U12: klepnutí na hranu spoje + na desku → značka přidána (${tried.join(', ')})`);
      const w = ((await getDoc()).asmWelds || [])[0];
      ok(!!w && w.ref === okEdge && w.sym.kind === 'fillet' && w.sym.size === 4, `telefon U12: značka uložená (${JSON.stringify(w && { ref: w.ref, kind: w.sym.kind, size: w.sym.size })})`);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth);
      ok(sw <= 391, `telefon U12: bez vodorovného posunu stránky (${sw} px)`);
      await p.screenshot({ path: S + 'm-ux2-u12.png' });
      if (await p.locator('[data-weld-del="1"]').count()) {
        await p.locator('[data-weld-del="1"]').scrollIntoViewIfNeeded().catch(() => {});
        await p.locator('[data-weld-del="1"]').tap(); await p.waitForTimeout(800);
      }
      ok(!!okEdge && !((await getDoc()).asmWelds || []).length, 'telefon U12: Smazat klepnutím značku odebere');
    });
    ok(!errs.length, `telefon: bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
    await ctx.close();
  }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
