/* eslint-disable */
// Vlna 27, OK27: okno příkazu vlevo u stromu, pohledová kostka, výběr polem podle filtru, filtr jen půjčený příkazem.
// Všechno klikáním jako člověk; text jen založí výchozí tvar. E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w27-okna.e2e.cjs [složka]
const K = require('./lib/klik.cjs');
const { S, ok, step, wants } = K.suite('w27-okna', process.argv[2]);

const DIL = 'nový díl "Deska"\nkvádr 120 80 20\ndíra 10 skrz v 90 40\nválec 10 30 v 30 40 20';
const box = (p, s) => p.locator(s).first().boundingBox();
/** plocha pro prst: tlačítko i s neviditelným okrajem (::after), v měřítku kostky */
const prst = (p, s) => p.locator(s).first().evaluate((e) => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'), k = r.width / e.offsetWidth; const n = a.content === 'none' ? 0 : k; return { width: Math.max(r.width, (parseFloat(a.width) || 0) * n), height: Math.max(r.height, (parseFloat(a.height) || 0) * n) }; });
const canvas = (p) => box(p, 'main [data-gl-host] canvas');
const camDir = (p) => p.locator('[data-gl-host]').first().getAttribute('data-cam-dir');
const camUp = (p) => p.locator('[data-gl-host]').first().getAttribute('data-cam-up');
const filter = (p) => p.locator('footer select').first().inputValue();
const near = (a, b, t = 0.02) => a.split(',').every((x, i) => Math.abs(+x - b[i]) <= t);
/** příkaz z dané karty pásu */
const cmd = async (p, tab, id) => { await K.tab(p, tab); await K.ribbon(p, id); };
const settle = (p) => p.waitForTimeout(700);
const esc = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
/** kolik je vybráno (stavový řádek) */
const count = async (p) => { const m = /vybráno (\d+)/.exec((await p.locator('footer').innerText()).replace(/\s+/g, ' ')); return m ? +m[1] : 0; };
const kinds = (p) => p.evaluate(() => [...new Set(window.mncad.selection().map((x) => x.kind))].join(','));
/** co v okně přetéká do šířky (mimo prvky, které se schválně posouvají nebo zkracují třemi tečkami) */
const spill = (p, sel) => p.evaluate((sel) => {
  const out = [];
  for (const root of document.querySelectorAll(sel)) {
    if (!root.offsetParent && getComputedStyle(root).position !== 'fixed') continue;
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (!(el instanceof HTMLElement) || !el.clientWidth || el.scrollWidth <= el.clientWidth + 1) continue;
      const c = getComputedStyle(el);
      if (c.textOverflow === 'ellipsis' || el.matches('input, select, textarea, .sr-only, [data-scroll-x]') || el.closest('[data-scroll-x]')) continue;
      if (c.overflowX === 'visible' && el !== root) continue; // započítá se u předka, který obsah ořízne
      out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} ${el.scrollWidth}>${el.clientWidth}`);
    }
  }
  return out;
}, sel);
const drag = async (p, a, b, key) => { if (key) await p.keyboard.down(key); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await p.mouse.move(b[0], b[1], { steps: 4 }); await p.waitForTimeout(250); const label = await p.locator('[data-box-count]').first().innerText({ timeout: 1500 }).catch(() => ''); await p.mouse.up(); if (key) await p.keyboard.up(key); await p.waitForTimeout(500); return label; };
const { citelnost } = require('./lib/citelnost.cjs');
const OKNA = '[data-command-window], [data-okno-panel], [data-modal-backdrop] [role=dialog], [role=dialog]';
/** příkaz z kterékoli karty pásu */
async function anywhere(p, id) {
  const has = () => p.evaluate((i) => !!document.querySelector(`[data-ribbon] [data-tip-id="${i}"]`) || [...document.querySelectorAll('[data-ribbon] [data-variants]')].some((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((x) => x === i || x.endsWith('/' + i))), id);
  if (!(await has())) for (const t of ['Tvorba', 'Plochy', 'Plech', 'Svařence', 'Sestava', 'Nástroje', 'Zobrazení']) { if (!(await p.getByRole('button', { name: t, exact: true }).count())) continue; await K.tab(p, t); if (await has()) break; }
  await K.ribbon(p, id);
}
/** otevře postupně okna a v každém změří přetékání; na telefonu i velikost hlavních tlačítek */
async function sweep(p, ids, tag) {
  for (const id of ids) {
    try {
      await anywhere(p, id);
      await p.locator(OKNA).first().waitFor({ timeout: 8000 });
      await p.waitForTimeout(250);
      const o = await spill(p, OKNA);
      ok(!o.length, `${tag}: okno „${id}“ nepřetéká do šířky ${o.slice(0, 4).join(' | ')}`);
      const c = await citelnost(p, undefined, p.kind === 'tel');
      ok(c.texty > 0 && !c.kontrast.length && !c.dotyk.length, `${tag}: okno „${id}“ je čitelné (kontrast ≥ 4,5${p.kind === 'tel' ? ', dotyk ≥ 44 px' : ''}) ${JSON.stringify([...c.kontrast, ...c.dotyk].slice(0, 3)).replace('[]', '')}`);
      if (p.kind === 'tel') {
        const small = await p.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((r) => [...r.querySelectorAll('.cad-okno-btn, .cad-okno-ok, .cad-okno-storno, .cad-volba, .cad-seg-btn')]).filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent.trim() || b.title} ${Math.round(b.getBoundingClientRect().height)}`), OKNA);
        ok(!small.length, `${tag}: okno „${id}“ má tlačítka aspoň 44 px ${small.join(' | ')}`);
      }
    } catch (e) { ok(false, `${tag}: okno „${id}“: ${String(e.message).split('\n')[0]}`); }
    const x = p.locator('[role=dialog] [aria-label="Zavřít"]').first();
    if (await x.isVisible().catch(() => false)) await x.click().catch(() => {});
    await K.escAll(p);
    for (let i = 0; i < 4; i++) { const c = p.locator('[data-okno-panel] [data-panel-head] [aria-label="Zavřít"]').first(); if (!(await c.isVisible().catch(() => false))) break; await c.click(); await p.waitForTimeout(120); }
  }
}
const PRIKAZY = ['box', 'cylinder', 'hole', 'fillet', 'chamfer', 'shell', 'draft', 'pattern', 'mirror', 'transform', 'rib', 'thread', 'text', 'offsetFace', 'deleteFace', 'thicken', 'split', 'splitBodies', 'copyBody', 'combine', 'datum', 'datumAxis', 'datumPoint', 'csys', 'extrude', 'sweep', 'loft', 'revolve', 'measure', 'section', 'mass', 'compare', 'techCond', 'dfm', 'moldtools'];
const SESTAVA = ['clash', 'bom', 'motion', 'mass', 'measure', 'section', 'springBetween'];
/** klik doprostřed viditelné oblasti kostky (stejné místo, na které by klikl člověk) */
async function cube(p, dir) {
  const pt = await p.evaluate((d) => {
    for (const el of document.querySelectorAll(`[data-cube-dir="${d}"]`)) {
      const r = el.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      if (r.width && document.elementFromPoint(x, y)?.getAttribute('data-cube-dir') === d) return [x, y];
    }
    return null;
  }, dir);
  if (!pt) throw new Error(`oblast kostky ${dir} není vidět`);
  await K.pressAt(p, pt[0], pt[1]);
  await settle(p);
}

(async () => {
  const b = await K.chromium.launch({ args: K.GL });

  if (wants('pc')) {
    const p = await K.openCad(b, 'pc');
    await K.run(p, DIL);
    await K.pressAt(p, 700, 880).catch(() => {});

    await step('pc-okno', p, async () => {
      await cmd(p, 'Tvorba', 'hole');
      const w = await box(p, '[data-command-window]'), t = await box(p, 'aside'), c = await box(p, '[data-viewcube]'), cv = await canvas(p);
      ok(Math.abs(w.x - (t.x + t.width)) < 2, `okno stojí hned vedle stromu (strom končí ${Math.round(t.x + t.width)}, okno začíná ${Math.round(w.x)})`);
      ok(cv.x >= w.x + w.width - 2 && c.x > w.x + w.width, 'okno nezakrývá model ani kostku');
      await p.screenshot({ path: `${S}01-okno-vlevo.png` });
      const g = await box(p, '[data-command-window] [data-sheet-grip]');
      await p.mouse.move(g.x + 90, g.y + 12); await p.mouse.down(); await p.mouse.move(g.x + 300, g.y + 70, { steps: 5 }); await p.mouse.move(g.x + 420, g.y + 110, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
      const f = await box(p, '[data-command-window]');
      ok(Math.abs(f.x - w.x - 330) < 6, `tažením za hlavičku se okno přesune (${Math.round(w.x)} → ${Math.round(f.x)})`);
      ok((await canvas(p)).width > cv.width + 200, 'uvolněné místo dostane model');
      await K.escAll(p);
      await cmd(p, 'Tvorba', 'fillet');
      const f2 = await box(p, '[data-command-window]');
      ok(Math.abs(f2.x - f.x) < 2 && Math.abs(f2.y - f.y) < 2, 'další příkaz se otevře na zapamatovaném místě');
      const g2 = await box(p, '[data-command-window] [data-sheet-grip]');
      await p.mouse.dblclick(g2.x + 90, g2.y + 12); await p.waitForTimeout(400);
      ok((await p.locator('[data-command-window]').getAttribute('data-command-window')) === 'home', 'dvojklik na hlavičku okno vrátí ke stromu');
      await K.escAll(p);
    });

    await step('pc-okno-uzke', p, async () => {
      await p.setViewportSize({ width: 820, height: 900 }); await p.waitForTimeout(400);
      await cmd(p, 'Tvorba', 'box');
      const w = await box(p, '[data-command-window]'), c = await box(p, '[data-viewcube]');
      ok(w.x < 100 && w.x + w.width < c.x, `v úzkém okně je příkaz vlevo a kostku nezakrývá (${Math.round(w.x + w.width)} < ${Math.round(c.x)})`);
      await K.escAll(p);
      await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(400);
    });

    await step('pc-kostka', p, async () => {
      await p.locator('[data-cube-home]').click(); await settle(p);
      await cube(p, '0,0,1');
      ok(near(await camDir(p), [0, 0, 1]), 'klik na Horní = pohled shora');
      for (const [arrow, dir, back] of [['right', [1, 0, 0], 'up'], ['left', [-1, 0, 0], 'up'], ['down', [0, -1, 0], 'up'], ['up', [0, 1, 0], 'up']]) {
        await p.locator(`[data-cube-arrow="${arrow}"]`).click(); await settle(p);
        const d = await camDir(p);
        ok(near(d, dir), `shora jedním klikem na šipku ${arrow} → ${dir} (${d})`);
        await p.locator(`[data-cube-arrow="${back}"]`).click(); await settle(p);
        ok(near(await camDir(p), [0, 0, 1]), 'šipkou nahoru zase shora');
      }
      await p.screenshot({ path: `${S}03-kostka-shora.png` });
      for (const side of ['0,-1,0', '1,0,0']) {
        await p.locator('[data-cube-home]').click(); await settle(p); await cube(p, side);
        const up0 = await camUp(p), seen = new Set([up0]);
        for (let i = 0; i < 4; i++) {
          await p.locator('[data-cube-roll="cw"]').click(); await settle(p); seen.add(await camUp(p));
          const tilt = await p.evaluate(() => { const l = document.querySelector('[data-cube-face]'); const el = l && document.querySelector(`[data-cube-side="${l.getAttribute('data-cube-face')}"] .cad-cube-label > span`); if (!el) return 999; const r = el.getBoundingClientRect(); return r.width > r.height ? 0 : 90; });
          ok(tilt === 0, `popisek strany je po pootočení ${i + 1} vodorovně`);
          ok(near(await camDir(p), side.split(',').map(Number)), 'pootočení nemění stranu');
        }
        ok(seen.size === 4 && (await camUp(p)) === up0, `čtyři pootočení o 90° = zpět (${[...seen].join(' | ')})`);
      }
      await p.locator('[data-cube-home]').click(); await settle(p);
      await cube(p, '1,-1,1'); ok(near(await camDir(p), [0.577, -0.577, 0.577]), 'klik na roh = pohled přes roh');
      await cube(p, '0,-1,1'); ok(near(await camDir(p), [0, -0.707, 0.707]), 'klik na hranu = pohled přes hranu');
      const c = await box(p, '[data-viewcube]'), d0 = await camDir(p);
      await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2 + 40, c.y + c.height / 2 + 10, { steps: 6 }); await p.mouse.up(); await settle(p);
      const d1 = await camDir(p);
      ok(d1 !== d0 && !near(d1, [0, 0, 1]), `tažením za kostku se model otáčí (${d0} → ${d1})`);
      await p.locator('[data-cube-home]').click(); await settle(p);
    });

    await step('pc-pole', p, async () => {
      const c = await canvas(p);
      const all = [[c.x + 40, c.y + 150], [c.x + c.width - 40, c.y + c.height - 60]];
      const want = { all: 'face', feature: 'feature', face: 'face', edge: 'edge', vertex: 'vertex', body: 'body' };
      for (const [f, k] of Object.entries(want)) {
        await esc(p);
        await p.locator('footer select').first().selectOption(f);
        const label = await drag(p, ...all);
        for (let i = 0; i < 20 && !(await count(p)); i++) await p.waitForTimeout(250);
        const n = await count(p);
        ok(n > 0 && (await kinds(p)) === k, `filtr ${f}: tažením vybráno ${n} (${await kinds(p)}), u rámečku „${label}“`);
      }
      await p.locator('footer select').first().selectOption('face'); await esc(p);
      // rámeček přes půlku dílu: zprava doleva bere i dotčené plochy, zleva doprava jen celé uvnitř
      const half = [[c.x + 40, c.y + 200], [c.x + c.width / 2, c.y + c.height - 60]];
      await drag(p, half[0], half[1]); const inside = await count(p); await esc(p);
      await drag(p, half[1], half[0]); const touched = await count(p);
      ok(touched > inside && touched > 0, `zprava doleva vybere i dotčené (${touched}) proti uvnitř (${inside})`);
      await esc(p);
      const left = [[c.x + 40, c.y + 200], [c.x + c.width / 2 + 5, c.y + c.height - 60]].reverse(), right = [[c.x + c.width - 40, c.y + 200], [c.x + c.width / 2 + 5, c.y + c.height - 60]];
      await drag(p, ...left); const a = await count(p); await drag(p, ...right, 'Control'); const ab = await count(p);
      ok(ab > a, `Ctrl k výběru přidá (${a} → ${ab})`);
      await p.screenshot({ path: `${S}05-pole.png` });
      await esc(p); await p.locator('footer select').first().selectOption('all');
    });

    await step('pc-filtr', p, async () => {
      ok((await filter(p)) === 'all', 'před měřením filtr Vše');
      await cmd(p, 'Nástroje', 'measure');
      await p.locator('[data-filter-row]').getByRole('button', { name: 'Hrana', exact: true }).click();
      ok((await filter(p)) === 'edge', 'v měření se vybírají hrany');
      const h = await p.evaluate(() => { const c = document.querySelector('[data-gl-host] canvas').getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height / 2]; });
      await K.pressAt(p, h[0], h[1]);
      await p.screenshot({ path: `${S}06-mereni.png` });
      await esc(p);
      ok((await filter(p)) === 'all', 'po Esc se filtr vrátil na Vše');
      // nápověda u kurzoru nesmí zakrýt naměřenou hodnotu na modelu
      await cmd(p, 'Nástroje', 'measure'); await p.locator('[data-filter-row]').getByRole('button', { name: 'Plocha', exact: true }).click();
      await K.pressAt(p, h[0], h[1]); await p.locator('[data-measure-label]').first().waitFor({ timeout: 15000 });
      const seen = []; // popisek leží nejspíš jinde než klik – kurzor na něj najede přímo
      const lab = await box(p, '[data-measure-label]');
      for (const [dx, dy] of [[-4, -4], [0, 0], [lab.width / 2, lab.height / 2], [-10, lab.height]]) {
        await p.mouse.move(lab.x + dx, lab.y + dy, { steps: 3 }); await p.waitForTimeout(350);
        const r = await p.evaluate(() => { const t = document.querySelector('[data-pick-tip]')?.getBoundingClientRect(); return t ? [...document.querySelectorAll('[data-measure-label]')].some((e) => { const l = e.getBoundingClientRect(); return l.width && t.left < l.right && t.right > l.left && t.top < l.bottom && t.bottom > l.top; }) : null; });
        if (r !== null) seen.push(r);
      }
      ok(seen.length > 0 && !seen.includes(true), `nápověda u kurzoru nezakrývá naměřenou hodnotu (${seen.length}× ukázaná)`);
      await p.screenshot({ path: `${S}06-mereni-hodnota.png` }); await esc(p);
      await cmd(p, 'Nástroje', 'measure'); await p.locator('[data-filter-row]').getByRole('button', { name: 'Bod', exact: true }).click();
      await cmd(p, 'Nástroje', 'measure'); await p.waitForTimeout(300);
      ok((await filter(p)) === 'all', 'po vypnutí měření tlačítkem taky');
      await p.locator('footer select').first().selectOption('face');
      await cmd(p, 'Nástroje', 'measure'); await p.locator('[data-filter-row]').getByRole('button', { name: 'Hrana', exact: true }).click(); await esc(p);
      ok((await filter(p)) === 'face', 'filtr zvolený mimo měření po něm zůstane');
      await cmd(p, 'Tvorba', 'hole'); await p.locator('footer select').first().selectOption('vertex'); await K.escAll(p);
      ok((await filter(p)) === 'face', 'stejně se vrací po každém jiném příkazu');
      // zámek
      await cmd(p, 'Nástroje', 'measure'); await p.locator('[data-filter-row]').getByRole('button', { name: 'Hrana', exact: true }).click();
      await p.locator('[data-filter-row] [data-filter-lock]').click(); await esc(p);
      ok((await filter(p)) === 'edge' && (await p.locator('footer [data-filter-lock]').getAttribute('aria-pressed')) === 'true', 'zamčený filtr po měření zůstane a zámek je vidět dole');
      await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }); await p.waitForTimeout(800); await K.escAll(p);
      ok((await filter(p)) === 'edge', 'zámek si program pamatuje i po novém otevření');
      await p.locator('footer [data-filter-lock]').click();
      await K.run(p, DIL); // nové načtení stránky začalo prázdným dílem
    });
    await step('pc-lista', p, async () => {
      await K.escAll(p); await p.locator('[data-cube-home]').click(); await settle(p);
      const v = await box(p, '[data-visbar]'), c = await canvas(p), q = await box(p, '[data-viewcube]');
      ok(Math.abs(v.x + v.width / 2 - c.x - c.width / 2) < 14 && v.y - c.y < 12, 'lišta zobrazení je uprostřed nahoře nad modelem');
      ok(v.x + v.width < q.x, 'lišta nezakrývá kostku');
      const vis = (id) => p.locator(`[data-vis="${id}"]`);
      const pickMenu = async (name) => { await p.locator('[data-cad-menu]').getByRole('button', { name }).first().click(); await K.idle(p); await p.waitForTimeout(250); };
      await vis('color').click(); await pickMenu('Modrá');
      ok((await K.doc(p)).color === '#4f81bd', 'bez výběru obarví celý díl');
      await p.locator('footer select').first().selectOption('face');
      const at = [c.x + c.width / 2 + 60, c.y + c.height / 2 + 10]; await K.pressAt(p, at[0], at[1]); await p.waitForTimeout(400);
      await vis('color').click(); await pickMenu('Červená');
      ok(Object.values((await K.doc(p)).faceColors ?? {}).includes('#e03930'), 'vybraná plocha dostane vlastní barvu');
      await p.screenshot({ path: `${S}04-lista.png` });
      await esc(p);
      await vis('style').click(); await pickMenu('Drátový');
      ok(/Drátový/.test(await vis('style').getAttribute('title')), 'styl zobrazení jde změnit z lišty');
      await vis('style').click(); await pickMenu('Stínovaný s hranami');
      for (const id of ['transparent', 'section', 'hide']) {
        await vis(id).click(); await p.waitForTimeout(300);
        ok((await vis(id).getAttribute('aria-pressed')) === 'true', `${id}: zapnuto je na liště vidět`);
        await vis(id).click(); await p.waitForTimeout(300);
        ok((await vis(id).getAttribute('aria-pressed')) === 'false', `${id}: druhým klikem zpět`);
      }
      await vis('filter').click(); await pickMenu('Hrana');
      ok((await filter(p)) === 'edge', 'filtr na liště a dole je tentýž');
      await vis('flip').click();
      ok((await p.locator('[data-visbar]').getAttribute('data-visbar')) === 'closed', 'lišta jde sbalit');
      await vis('flip').click();
      await p.locator('footer select').first().selectOption('all');
    });
    await step('cislo-ramecek', p, async () => {
      await K.escAll(p); await cmd(p, 'Plech', 'sheet.shape');
      const f = p.locator('[data-shape-form] [data-num-box] input').first(); await f.scrollIntoViewIfNeeded(); await f.focus(); await p.waitForTimeout(300);
      const r = await p.evaluate(() => { const e = document.activeElement, h = document.querySelector('[data-num-hint]'), n = h.parentElement.querySelector('[data-num-box]').getBoundingClientRect(); return { out: getComputedStyle(e).outlineStyle, box: getComputedStyle(e.parentElement).boxShadow, gap: h.getBoundingClientRect().top - n.bottom }; });
      ok(r.out === 'none' && r.box !== 'none', `pole s jednotkou má jediný rámeček (${r.box})`);
      ok(r.gap >= 4, `vysvětlivka se nedotýká pole (mezera ${Math.round(r.gap)} px)`);
      await p.locator('[data-shape-form]').screenshot({ path: `${S}13-staceny-tvar.png` });
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    });
    await step('pc-okna', p, async () => { await K.run(p, 'skica XY: obdélník 40 30 v 20 15\nskica XY odsazení 60: obdélník 20 10 v 10 10'); await sweep(p, PRIKAZY, 'PC'); });
    ok(p.errs.length === 0, `PC bez chyb stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }

  if (wants('sestava')) {
    const p = await K.openCad(b, 'pc', { viewport: { width: 1536, height: 864 } });
    await K.run(p, `${DIL}\nnový díl "Čep"\nválec 9 50\nnová sestava "Ukázka"\nvložit "Deska" v 0 0 0 ukotvit\nvložit "Čep" v 90 40 -10\nvložit "Čep" v 30 40 60`);
    await p.waitForTimeout(1500);
    await step('sestava-pole', p, async () => {
      ok((await filter(p)) === 'component', 'sestava začíná s filtrem Komponenta');
      const c = await canvas(p);
      for (const [f, k] of [['component', 'component'], ['subasm', 'component'], ['body', 'body'], ['face', 'face'], ['edge', 'edge'], ['vertex', 'vertex']]) {
        await esc(p); await p.locator('footer select').first().selectOption(f);
        const cc = await canvas(p);
        const label = await drag(p, [cc.x + 40, cc.y + 190], [cc.x + cc.width - 40, cc.y + cc.height - 60]);
        ok((await count(p)) > 0 && (await kinds(p)) === k, `sestava, filtr ${f}: vybráno ${await count(p)} (${await kinds(p)}), u rámečku „${label}“`);
      }
      await esc(p); await p.locator('footer select').first().selectOption('component');
      await cmd(p, 'Nástroje', 'measure');
      ok((await filter(p)) === 'all', 'měření v sestavě začíná s filtrem Vše');
      await esc(p);
      ok((await filter(p)) === 'component', 'po měření je v sestavě zase Komponenta');
    });
    await step('sestava-komponenta', p, async () => {
      await p.locator('aside').first().getByText(/Čep/).first().click(); await p.waitForTimeout(600);
      const w = await box(p, '[data-command-window]'), t = await box(p, 'aside');
      ok(Math.abs(w.x - (t.x + t.width)) < 2, 'okno Komponenta stojí taky vlevo u stromu');
      const o = await spill(p, '[data-command-window]');
      ok(!o.length, `okno Komponenta nepřetéká do šířky ${o.join(' | ')}`);
      await p.screenshot({ path: `${S}02-komponenta.png` });
    });
    await step('sestava-uhne', p, async () => {
      await K.escAll(p); await anywhere(p, 'motion');
      const m = '[data-okno-panel]'; await p.locator(m).first().waitFor();
      await p.locator('aside').first().getByText(/Čep/).first().click(); await p.waitForTimeout(500);
      const w = await box(p, '[data-command-window]'), q = await box(p, m);
      ok(q.x >= w.x + w.width - 1, `otevřený panel uhne oknu komponenty (${Math.round(q.x)} ≥ ${Math.round(w.x + w.width)})`);
      await p.screenshot({ path: `${S}02-panel-uhne.png` });
      await anywhere(p, 'section'); await anywhere(p, 'techCond'); await p.waitForTimeout(600);
      const kryti = () => p.evaluate(() => { const l = [...document.querySelectorAll('[data-okno-panel], [data-command-window]')].map((e) => [e.dataset.oknoPanel ?? 'příkaz', e.getBoundingClientRect()]).filter(([, r]) => r.width); const out = []; l.forEach(([a, x], i) => l.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${a} × ${b}`); })); return { n: l.length, out }; });
      const k1 = await kryti(); await p.screenshot({ path: `${S}02-okna-vedle-sebe.png` });
      ok(k1.n >= 4 && !k1.out.length, `${k1.n} otevřených oken se nepřekrývá ${k1.out.join(', ')}`);
      await K.escAll(p); await p.waitForTimeout(500);
      await p.locator('aside').first().getByText(/Čep/).first().click(); await p.waitForTimeout(700);
      const k2 = await kryti();
      ok(k2.n >= 4 && !k2.out.length, `ani když uhýbají naráz oknu komponenty (${k2.n}) ${k2.out.join(', ')}`);
      // co se nevešlo, je sbalené do hlavičky a kliknutím se rozbalí (a místo uvolní zase jiné)
      const m1 = p.locator('.cad-panel[data-mini]').first();
      if (await m1.count()) {
        const id = await m1.getAttribute('data-okno-panel'); await m1.locator('[data-okno-rozbalit]').click(); await p.waitForTimeout(500);
        const k3 = await kryti();
        ok(!(await p.locator(`[data-okno-panel="${id}"][data-mini]`).count()) && !k3.out.length, `sbalené okno ${id} se rozbalí a nic nezakryje ${k3.out.join(', ')}`);
        await p.screenshot({ path: `${S}02-okna-rozbaleno.png` });
      }
      // panel s chybou sbalený do hlavičky má značku; rozbalením je chyba vidět
      const zn = await p.evaluate(() => [...document.querySelectorAll('.cad-panel[data-mini]')].map((e) => ({ id: e.dataset.oknoPanel, ma: [...e.querySelectorAll('[data-vystraha], [role=alert]')].some((x) => x.textContent.trim()), znacka: !!e.querySelector('[data-okno-znacka]')?.offsetParent })));
      ok(zn.every((x) => x.ma === x.znacka), `sbalené hlavičky mají značku právě když je uvnitř chyba nebo varování (${JSON.stringify(zn)})`);
      const m2 = p.locator('.cad-panel:not([data-mini])').first();
      await m2.evaluate((e) => { const x = document.createElement('p'); x.dataset.vystraha = 'chyba'; x.textContent = 'zkušební chyba'; e.querySelector('.cad-panel-obsah').append(x); e.dispatchEvent(new Event('mncad-okno-sbalit')); }); await p.waitForTimeout(300);
      ok(await p.locator('.cad-panel[data-mini] [data-okno-znacka="chyba"]').first().isVisible(), 'chyba uvnitř sbaleného panelu je v hlavičce označená'); await p.screenshot({ path: `${S}02-okna-znacka.png` });
      await p.evaluate(() => document.querySelectorAll('p[data-vystraha]').forEach((x) => x.textContent === 'zkušební chyba' && x.remove()));
      for (const x of await p.locator('[data-okno-panel] [data-panel-head] [aria-label="Zavřít"]').all().then((l) => l.reverse())) await x.click();
      await K.escAll(p);
    });
    await step('sestava-okna', p, async () => { await K.escAll(p); await sweep(p, SESTAVA, 'sestava'); });
    ok(p.errs.length === 0, `sestava bez chyb stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }

  if (wants('tel')) {
    const p = await K.openCad(b, 'tel');
    await K.run(p, DIL);
    await step('tel-kostka', p, async () => {
      for (const s of ['[data-cube-home]']) { const r = await prst(p, s); ok(r.width >= 43.5 && r.height >= 43.5, `dotyková plocha ${s} ${Math.round(r.width)}×${Math.round(r.height)}`); }
      await cube(p, '0,0,1');
      ok(near(await camDir(p), [0, 0, 1]), 'prstem na Horní = pohled shora');
      const r = await prst(p, '[data-cube-arrow="right"]'); ok(r.width >= 43.5 && r.height >= 43.5, `šipka na sousední stranu ${Math.round(r.width)}×${Math.round(r.height)}`);
      await p.screenshot({ path: `${S}tel-kostka.png` });
      await p.locator('[data-cube-arrow="right"]').tap(); await settle(p);
      ok(near(await camDir(p), [1, 0, 0]), 'prstem na šipku = pravá strana');
      await p.locator('[data-cube-home]').tap(); await settle(p);
    });
    await step('tel-okno', p, async () => {
      await cmd(p, 'Tvorba', 'hole');
      const w = await box(p, '[data-command-window]'), c = await canvas(p);
      ok(w.x === 0 && w.width === 390 && w.y - c.y > 150, `na telefonu je okno spodní list a nad ním zbývá ${Math.round(w.y - c.y)} px modelu`);
      ok(Math.abs(c.y + c.height - w.y) < 2, 'obraz modelu končí nad listem, nic z modelu není schované za ním');
      const o = await spill(p, '[data-command-window]'); ok(!o.length, `okno na telefonu nepřetéká do šířky ${o.join(' | ')}`);
      const di = p.locator('[data-command-window]').getByLabel('Průměr', { exact: true }).first();
      // opravdu viditelný: na horním i dolním okraji pole leží pole samo, ne poznámka ani tlačítko přes něj
      const vis = await di.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top + 3, r.bottom - 3].map((y) => { const t = document.elementFromPoint(r.left + 20, y); return !!t && (t === e || !!t.closest('[data-num-box]')?.contains(e)); }); });
      ok(vis.every(Boolean), `průměr díry je vidět celý hned po otevření, bez posouvání (${vis})`);
      const dv = await di.inputValue(); ok(!dv.includes('.'), `číslo v poli má desetinnou čárku („${dv}“)`);
      await p.screenshot({ path: `${S}tel-okno.png` });
      await K.escAll(p);
    });
    await step('tel-lista', p, async () => {
      ok((await p.locator('[data-visbar]').getAttribute('data-visbar')) === 'closed', 'na telefonu začíná lišta sbalená');
      await p.locator('[data-vis="flip"]').tap(); await p.waitForTimeout(250);
      const small = await p.evaluate(() => [...document.querySelectorAll('[data-visbar] button')].filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).length);
      const v = await box(p, '[data-visbar]'), q = await box(p, '[data-viewcube]');
      ok(!small && v.x + v.width <= q.x, 'rozbalená má tlačítka aspoň 44 px a nezakrývá kostku');
      await p.screenshot({ path: `${S}tel-lista.png` });
      await p.locator('[data-vis="flip"]').tap();
    });
    await step('tel-okna', p, async () => { await K.run(p, 'skica XY: obdélník 40 30 v 20 15\nskica XY odsazení 60: obdélník 20 10 v 10 10'); await sweep(p, PRIKAZY, 'telefon'); });
    await step('tel-komponenta', p, async () => {
      // vložení dílu do sestavy: okno se otevře nízko, vložený díl je vidět, hláška a nápověda se nekryjí
      await K.run(p, 'nová sestava "Ukázka"\nvložit "Deska" v 0 0 0 ukotvit\nnový díl "Čep"\nválec 10 30');
      const vse = p.locator('[data-lista-vse]').first(); if (await vse.isVisible().catch(() => false)) { await vse.tap(); await p.waitForTimeout(300); } // telefon: řádek dokumentu je až ve všech lištách
      const to = p.locator('[data-to-asm]').first(); await to.scrollIntoViewIfNeeded(); await to.click();
      const m = p.locator('[data-cad-menu] button').filter({ hasText: 'Do sestavy: Ukázka' }).first(); await m.waitFor({ timeout: 4000 }).then(() => m.click(), () => {});
      await p.locator('[data-command-window]').waitFor({ timeout: 20000 });
      const kryje = () => p.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(); const v = (q) => { const e = document.querySelector(q); return !!e && getComputedStyle(e).opacity !== '0'; }; const t = v('[data-toast]') && r('[data-toast]'), n = r('#cad-microtip'), w = r('[data-command-window]'); const x = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; return { hlaska: !!t, tip: !!n, tn: x(t, n), tw: x(t, w), nw: x(n, w) }; });
      const vady = []; let hlaska = false;
      for (let k = 0; k < 12; k++) { const q = await kryje(); hlaska ||= q.hlaska; if (q.tn || q.tw || q.nw) vady.push(JSON.stringify(q)); if (k === 3) await p.screenshot({ path: `${S}tel-vlozeno.png` }); await p.waitForTimeout(150); }
      ok(hlaska && !vady.length, `po vložení se hláška, nápověda a okno nekryjí ${vady.slice(0, 2).join(' ')}`);
      const vidi = await p.evaluate(() => { const c = window.mncad.getDocument().components[1].placement.position; const q = window.mncadTest.screenOfPoint([c[0], c[1], c[2] + 15]); return { x: q.x, y: q.y }; });
      const w = await box(p, '[data-command-window]'), c = await canvas(p);
      ok(w.height < 190 && c.height > 280, `okno Komponenta začíná nízko (${Math.round(w.height)} px), na model zbývá ${Math.round(c.height)} px`);
      ok(vidi.x > 0 && vidi.x < 390 && vidi.y > c.y && vidi.y < w.y, `vložený díl je nad oknem vidět (${Math.round(vidi.x)}, ${Math.round(vidi.y)}; okno od ${Math.round(w.y)})`);
      ok(await p.locator('[data-command-window] .cad-okno-hlavni').isVisible(), 'hlavní tlačítko Upravit díl je vidět i v nízkém okně');
      await p.screenshot({ path: `${S}tel-komponenta.png` });
      await p.locator('[data-low-toggle]').tap(); await p.waitForTimeout(300);
      const o = await spill(p, '[data-command-window]');
      ok((await box(p, '[data-command-window]')).height > 300 && !o.length, `rozbalené okno Komponenta nepřetéká do šířky ${o.join(' | ')}`);
      await p.locator('[data-low-toggle]').tap(); await p.waitForTimeout(300);
      ok((await box(p, '[data-command-window]')).height < 190, 'šipkou se zase sbalí');
      await K.escAll(p);
    });
    // výstraha a tlačítko k ní nesmí zmizet v nízkém okně, na záložce ani ve sbaleném formuláři (brána 52053994531)
    await step('tel-vystraha', p, async () => {
      await K.run(p, 'nový díl "Nosník"\nkvádr 100 40 10\nnová sestava "Rám"\nvložit "Nosník" ukotvit\nnová sestava "Hala"\nvložit "Rám" ukotvit\nzáložka "Rám"\nvložit "Nosník" v 0 50 0\nzáložka "Hala"'); await K.escAll(p);
      const q = await p.evaluate(() => window.mncadTest.screenOfPoint([50, 20, 10]));
      await p.touchscreen.tap(q.x, q.y); await p.locator('[data-command-window]').waitFor(); await p.waitForTimeout(500);
      const vidi = () => p.evaluate(() => { const w = document.querySelector('[data-command-window]').getBoundingClientRect(); const v = (s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 20 && r.height >= 14 && r.top >= w.top && r.bottom <= w.bottom + 1 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }; return { nizke: document.querySelector('[data-command-window]').hasAttribute('data-low'), text: v('[data-copy-stale="asm"]'), tlacitko: v('[data-refresh-btn="sub"]'), vyska: Math.round(w.height), poloha: !!document.querySelector('[data-command-window] input')?.offsetParent }; });
      const v = await vidi();
      ok(v.nizke && v.text && v.tlacitko && !v.poloha && v.vyska < 300, `nízké okno ukáže „Podsestava je starší“ i Obnovit (${JSON.stringify(v)})`);
      await p.waitForTimeout(900); ok((await p.locator('#cad-microtip:visible').count()) === 0, 'tel-vystraha: po klepnutí nevisí bublina nápovědy přes okno'); await p.screenshot({ path: `${S}tel-vystraha.png` });
      await anywhere(p, 'section'); await p.waitForTimeout(300);
      ok(await p.locator('.cad-list-zal:visible').filter({ hasText: 'Komponenta' }).locator('[data-okno-znacka="pozor"]').isVisible(), 'schované okno s varováním má na záložce značku');
      await p.screenshot({ path: `${S}tel-vystraha-zalozka.png` });
      await p.locator('.cad-list-zal:visible').filter({ hasText: 'Komponenta' }).tap(); await p.waitForTimeout(300);
      await p.locator('[data-refresh-btn="sub"]').tap(); await p.waitForTimeout(600); await K.idle(p);
      ok(!(await p.locator('[data-copy-stale]').count()) && !(await p.locator('[data-okno-znacka]:visible').count()), 'Obnovit z nízkého okna zabere a značka zmizí');
      await K.escAll(p); for (let i = 0; i < 4; i++) { const x = p.locator('.cad-panel:visible [data-panel-head] [aria-label="Zavřít"]').first(); if (!(await x.isVisible().catch(() => false))) break; await x.tap(); await p.waitForTimeout(200); }
      // formulář s chybou sbalený kvůli klepání do modelu
      await K.run(p, 'nový díl "Chyba"\nkvádr 30 20 10'); await cmd(p, 'Tvorba', 'box'); await p.waitForTimeout(600);
      // odebrání úplně mimo těleso: formulář hlásí chybu nebo upozornění
      const w = p.locator('[data-command-window]'); await w.locator('button').filter({ hasText: /^Odebrat/ }).first().tap(); await K.idle(p);
      const x = w.locator('input[aria-label="X"]').nth(1); await w.locator('details').filter({ has: p.locator('input[aria-label="X"]') }).last().locator('summary').first().tap();
      await x.fill('500'); await x.press('Enter'); await K.idle(p); await p.waitForTimeout(1000);
      const hl = p.locator('[data-form-status] [data-vystraha]').first();
      ok(await hl.isVisible().catch(() => false), `odebrání mimo těleso formulář ohlásí (${(await p.locator('[data-form-status]').first().innerText()).slice(0, 80)})`);
      await K.peek(p, true); await p.waitForTimeout(300);
      ok(!(await x.isVisible()) && (await hl.isVisible().catch(() => false)), 'hlášení zůstane vidět i ve sbaleném formuláři'); await p.screenshot({ path: `${S}tel-vystraha-formular.png` }); await K.peek(p, false);
      await K.escAll(p);
    });
    // body dolů: nápověda u prstu je celá vidět a nic nekryje (měření na telefonu)
    await step('tel-mereni', p, async () => {
      await K.run(p, DIL);
      const videt = [], vady = [];
      for (const [fx, fy] of [[0.42, 0.52], [0.6, 0.6], [0.55, 0.66], [0.36, 0.5], [0.5, 0.55]]) {
        if (videt.length || (await p.locator('[data-filter-row]').count())) await K.escAll(p);
        if (!(await p.locator('[data-filter-row]').count())) await cmd(p, 'Nástroje', 'measure');
        const c = await canvas(p);
        await p.touchscreen.tap(c.x + c.width * fx, c.y + c.height * fy); await p.waitForTimeout(900);
        const q = await p.evaluate(() => {
          const t = document.querySelector('[data-pick-tip]'); if (!t) return null;
          const r = t.getBoundingClientRect(), m = document.querySelector('.cad-obraz').getBoundingClientRect();
          const x = [...document.querySelectorAll('[data-viewcube], [data-visbar], [data-okno-pevne], [data-okno-panel], [data-measure-label]')].filter((e) => { const o = e.getBoundingClientRect(); return o.width && r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom; });
          return { ven: r.left < m.left || r.right > m.right + 0.5 || r.top < m.top || r.bottom > m.bottom + 0.5, rez: t.scrollWidth > t.clientWidth + 1, kryje: x.map((e) => [...e.attributes].find((a) => /^data-/.test(a.name))?.name), text: t.textContent };
        });
        if (q) { videt.push(q.text); if (q.ven || q.rez || q.kryje.length) vady.push(JSON.stringify(q)); }
      }
      ok(videt.length >= 3 && !vady.length, `nápověda při měření prstem je celá vidět a nic nekryje (${videt.length}×) ${vady.slice(0, 2).join(' ')}`);
      await p.screenshot({ path: `${S}tel-mereni.png` });
      await K.escAll(p);
    });
    // víc otevřených oken: jeden list, ostatní jako záložky; hláška nekryje okno ani lištu nad ním
    await step('tel-listy', p, async () => {
      await K.run(p, 'nový díl "Čep"\nválec 10 30\nnová sestava "Listy"\nvložit "Deska" v 0 0 0 ukotvit\nvložit "Čep" v 90 40 10'); await K.escAll(p);
      const stav = () => p.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === 'visible'; };
        const l = [...document.querySelectorAll('.cad-panel, .cad-okno')].filter(vis);
        const t = [...document.querySelectorAll('.cad-list-zal')].filter(vis);
        return { listy: l.map((e) => e.dataset.oknoPanel ?? 'příkaz'), zal: t.map((e) => e.textContent.trim()), on: t.filter((e) => e.getAttribute('aria-selected') === 'true').map((e) => e.textContent.trim()), male: t.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length, ikon: t.filter((e) => e.querySelector('svg, img')).length };
      });
      const vady = []; let hlasek = 0;
      const hlaska = async () => { for (let i = 0; i < 8; i++) { const q = await p.evaluate(() => { const t = document.querySelector('[data-toast]'); if (!t || getComputedStyle(t).opacity === '0') return null; const r = t.getBoundingClientRect(); const main = t.offsetParent, a = main.getBoundingClientRect(); return [...main.children, ...document.querySelectorAll('.cad-okno')].filter((e) => { if (e === t || e.contains(t) || e.matches('.cad-obraz')) return false; const o = e.getBoundingClientRect(), c = getComputedStyle(e); return o.width && o.width * o.height < 0.6 * a.width * a.height && c.visibility !== 'hidden' && c.opacity !== '0' && r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom; }).map((e) => { const o = e.getBoundingClientRect(); return `„${t.textContent.slice(0, 40)}“ ${[r.left, r.top, r.right, r.bottom].map(Math.round)} × ${e.dataset.oknoPanel ?? [...e.attributes].map((x) => x.name).find((n) => /^data-/.test(n))} ${[o.left, o.top, o.right, o.bottom].map(Math.round)}`; }); }); if (q) { hlasek++; vady.push(...q); } await p.waitForTimeout(150); } };
      await anywhere(p, 'section'); let q = await stav();
      ok(q.listy.join() === 'section' && !q.zal.length, `jediné okno je bez záložek (${JSON.stringify(q)})`);
      await anywhere(p, 'clash'); await hlaska(); await anywhere(p, 'motion'); await hlaska(); await anywhere(p, 'techCond'); await hlaska(); q = await stav();
      ok(q.listy.join() === 'techCond' && q.zal.length === 4 && q.ikon === 4 && q.on.length === 1, `čtyři okna = jeden list a čtyři záložky s ikonou (${JSON.stringify(q)})`);
      ok(!q.male, 'záložky mají aspoň 44 px');
      ok(hlasek > 0 && !vady.length, `hlášky nekryjí okna ani lišty (${hlasek}× změřeno) ${vady.slice(0, 4).join(' ')}`);
      await p.waitForTimeout(900); ok((await p.locator('#cad-microtip:visible').count()) === 0, 'tel-vic-oken: po klepnutí nevisí bublina nápovědy přes okno'); await p.screenshot({ path: `${S}tel-vic-oken.png` });
      await p.locator('.cad-list-zal:visible').filter({ hasText: 'Řez' }).tap(); await p.waitForTimeout(250);
      ok((await stav()).listy.join() === 'section', 'klepnutí na záložku ukáže její okno');
      await p.screenshot({ path: `${S}tel-vic-oken-rez.png` });
      await p.locator('[data-okno-panel="section"] [data-panel-head] [aria-label="Zavřít"]').tap(); await p.waitForTimeout(250); q = await stav();
      ok(q.listy.join() === 'techCond' && q.zal.length === 3, `zavření vrátí předchozí okno (${JSON.stringify(q)})`);
      // komponenta (okno příkazu) se zařadí mezi listy stejně
      await p.evaluate(() => window.mncad.run('vybrat "Čep"')).catch(() => {});
      const cc = await canvas(p); const s = await p.evaluate(() => { const c = window.mncad.getDocument().components[1].placement.position; return window.mncadTest.screenOfPoint([c[0], c[1], c[2] + 15]); });
      if (s.y > cc.y && s.y < cc.y + cc.height) { await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(900); q = await stav(); ok(q.listy.length === 1 && q.zal.length >= 4, `po klepnutí na díl je pořád jeden list (${JSON.stringify(q)})`); await p.screenshot({ path: `${S}tel-listy-komponenta.png` }); }
      for (let i = 0; i < 6; i++) { const x = p.locator('.cad-panel:visible [data-panel-head] [aria-label="Zavřít"], .cad-okno:visible .cad-okno-hlava [aria-label="Zavřít"]').first(); if (!(await x.isVisible().catch(() => false))) break; await x.tap(); await p.waitForTimeout(200); }
      ok(!(await stav()).listy.length, 'po zavření všech nezůstane žádný list');
    });
    ok(p.errs.length === 0, `telefon bez chyb stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})().catch((e) => { console.log('FAIL: ' + (e.stack || e)); process.exit(1); });
