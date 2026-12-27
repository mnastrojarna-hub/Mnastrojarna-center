// Vlna 26, UI26-02/03/07/08: pás karet s velkými ikonami, posun, skupiny s naposledy použitou variantou, vysvětlivky všude.
//   A velikosti (≥ 48 / 32 px, písmo ≥ 13 px, dotyk ≥ 48 px, volba větších ikon), nic se nezalamuje ani nezmenšuje v úzkém okně
//   B posun pásu: šipky, kolečko, tažení myší (klik se nespustí), klávesnice, prst; zapnutý příkaz přijede do záběru
//   C skupiny: rozbalit šipkou / podržením / klávesnicí, varianta se spustí, zapamatuje a přežije načtení stránky
//   D vysvětlivky: nejpozději 0,5 s, uvnitř okna, nezakrývají tlačítko ani otevřenou nabídku, pohyblivý náhled; projetí všech
//     viditelných prvků na každé kartě a v panelech – každý vysvětlivku má; cs / en / de
//   E desetinná čárka i tečka: klikem vložený kvádr s 23,5 a 23.5 = stejný rozměr; snímky světlé / tmavé, PC / telefon
//   F verze: klik v patičce ukáže, zda je na npm novější verze (M26-02)
// Spuštění (produkční build):  scripts/zkouska.sh node e2e/cad-w26-gui.e2e.cjs <složka> [A,B,C,D,E]      (E2E_BASE, výchozí :3962)
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const S = path.resolve(process.argv[2] || '/tmp/e2e-w26-gui');
fs.mkdirSync(S, { recursive: true });
const ONLY = (process.argv[3] || 'A,B,C,D,E,F,G').split(',');
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3962').replace(/\/$/, '');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; return !!c; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const open = async (o, { theme = 'light', url = '/cad', ctx } = {}) => {
    const c = ctx ?? (await b.newContext(o));
    await c.addInitScript((t) => { const k = 'mn-cad-settings-v2'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.theme ??= t; s.startScreen = false; localStorage.setItem(k, JSON.stringify(s)); }, theme);
    const p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('dialog', (d) => d.dismiss().catch(() => {}));
    await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 200000 });
    await p.waitForFunction(() => !!window.mncad && !/Načítám jádro|Loading kernel|Kernel wird geladen/.test(document.body.innerText), null, { timeout: 200000 });
    await p.waitForTimeout(600);
    return { p, c };
  };
  const PC = { viewport: { width: 1440, height: 900 } };
  const tab = (p, n) => p.locator('nav, [role=tablist], header ~ div').getByRole('button', { name: n, exact: true }).first().click();
  const R = '[data-ribbon]';
  const box = (p) => p.evaluate(() => { const s = document.querySelector('[data-ribbon-strip]'); return { left: s.scrollLeft, sw: s.scrollWidth, cw: s.clientWidth, h: s.offsetHeight }; });
  const sizes = (p) => p.evaluate(() => [...document.querySelectorAll('[data-ribbon] [data-tip-id] button')].map((x) => { const i = x.querySelector('svg')?.getBoundingClientRect(); const r = x.getBoundingClientRect(); return { t: x.textContent, i: i ? Math.min(i.width, i.height) : 0, f: parseFloat(getComputedStyle(x).fontSize), h: r.height, w: r.width, big: x.classList.contains('flex-col'), b: !!x.querySelector('svg[data-icon-set="b"]') }; }));
  const tip = (p) => p.evaluate(() => { const t = document.querySelector('#cad-microtip'); if (!t || !t.offsetWidth || getComputedStyle(t).visibility === 'hidden') return null; const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, text: t.innerText, play: !!t.querySelector('[data-tip-preview] svg'), W: innerWidth, H: innerHeight }; });

  if (ONLY.includes('A')) {
    const { p, c } = await open(PC);
    for (const t of ['Tvorba', 'Plochy', 'Plech', 'Svařence', 'Nástroje', 'Zobrazení', 'Výkres', 'Data']) {
      await tab(p, t); await p.waitForTimeout(250);
      const l = await sizes(p);
      const bad = l.filter((x) => x.i < (x.big ? 47.5 : 31.5) || x.f < 13);
      ok(l.length > 0 && !bad.length, `${t}: ${l.length} tlačítek, hlavní ikony 48 px, vedlejší 32 px, popisky ≥ 13 px${bad.length ? ' – ' + JSON.stringify(bad.slice(0, 3)) : ''}`);
      const old = l.filter((x) => !x.b);
      ok(!old.length, `${t}: všechny ikony jsou z nové sady${old.length ? ' – chybí ' + old.map((x) => x.t) : ''}`);
      await p.screenshot({ path: path.join(S, `pas-${t}.png`), clip: { x: 0, y: 0, width: 1440, height: 210 } });
    }
    await tab(p, 'Tvorba');
    const wide = await box(p), sw = (await sizes(p)).map((x) => x.w | 0).join();
    await p.setViewportSize({ width: 760, height: 800 }); await p.waitForTimeout(400);
    const nar = await box(p);
    ok(nar.h === wide.h && (await sizes(p)).map((x) => x.w | 0).join() === sw && nar.sw > nar.cw, `úzké okno: výška ${nar.h} px i šířky tlačítek beze změny, obsah se posouvá`);
    await p.setViewportSize(PC.viewport);
    await p.keyboard.press('Control+,');
    await p.getByRole('button', { name: /^Zobrazení/ }).last().click().catch(() => {});
    await p.getByRole('button', { name: 'Největší', exact: true }).click();
    await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(400);
    const h = await sizes(p);
    ok(h.every((x) => x.i >= (x.big ? 75 : 51) && x.f >= 18), 'Nastavení › Zobrazení › Velikost ikon: největší = 76 / 52 px, písmo 18 px');
    await p.screenshot({ path: path.join(S, 'pas-nejvetsi.png') });
    await c.close();
    const t = await open({ ...devices['Pixel 7'] });
    const l = await sizes(t.p);
    ok(l.every((x) => x.h >= 47.5 && x.w >= 47.5 && x.i >= 31.5), `telefon: dotyková plocha každého tlačítka ≥ 48 px (nejmenší ${Math.min(...l.map((x) => Math.min(x.h, x.w))).toFixed(0)})`);
    await t.p.screenshot({ path: path.join(S, 'telefon.png') });
    await t.c.close();
  }

  if (ONLY.includes('B')) {
    const { p, c } = await open({ viewport: { width: 900, height: 800 } });
    ok((await p.locator('[data-ribbon-scroll="left"]').count()) === 0 && (await p.locator('[data-ribbon-scroll="right"]').isVisible()), 'na začátku jen šipka vpravo');
    await p.locator('[data-ribbon-scroll="right"]').click(); await p.waitForTimeout(700);
    const a1 = await box(p);
    ok(a1.left > 200 && (await p.locator('[data-ribbon-scroll="left"]').isVisible()), `šipka vpravo posune pás o ${a1.left | 0} px a objeví se šipka vlevo`);
    await p.mouse.move(450, 130); await p.mouse.wheel(0, -4000); await p.waitForTimeout(400);
    ok((await box(p)).left === 0, 'kolečko posouvá pás zpět na začátek');
    await p.mouse.wheel(0, 300); await p.waitForTimeout(400);
    ok((await box(p)).left > 100, 'kolečko dolů = doprava');
    await p.mouse.wheel(0, -4000); await p.waitForTimeout(400);
    const feats = () => p.evaluate(() => document.querySelectorAll('[data-props-form], [data-feature-form]').length);
    const n0 = await feats();
    const e = await p.locator(`${R} [data-tip-id="extrude"] button`).first().boundingBox();
    await p.mouse.move(e.x + 40, e.y + 30); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(e.x + 40 - i * 12, e.y + 30); await p.mouse.up(); await p.waitForTimeout(300);
    ok((await box(p)).left > 80 && (await feats()) === n0, 'tažení myší posune pás a tlačítko pod kurzorem nespustí');
    await p.locator(`${R} [data-tip-id] button`).first().focus();
    await p.keyboard.press('End'); await p.waitForTimeout(500);
    const end = await box(p);
    ok(end.left + end.cw >= end.sw - 40, 'klávesa End: poslední tlačítko v záběru');
    await p.keyboard.press('Home'); await p.waitForTimeout(500);
    ok((await box(p)).left < 5, 'klávesa Home: první tlačítko v záběru');
    const f0 = await p.evaluate(() => document.activeElement.textContent); await p.keyboard.press('ArrowRight');
    ok((await p.evaluate(() => document.activeElement.textContent)) !== f0, 'šipky přecházejí mezi tlačítky');
    // zapnutý příkaz přijede do záběru (skica: nástroj zapnutý klávesou, tlačítko je mimo)
    await p.evaluate(() => window.mncad.run('nový díl')); await p.waitForTimeout(500);
    await p.locator(`${R} [data-tip-id="sketch"] button`).click(); await p.locator('[data-cad-menu] [data-tip-id="xy"] button').click(); await p.waitForTimeout(1500);
    if (await p.locator(`${R} [data-variants="sketch/circle"]`).count()) {
      await p.locator('[data-ribbon-strip]').evaluate((x) => (x.scrollLeft = x.scrollWidth)); await p.waitForTimeout(200);
      await p.keyboard.press('c'); await p.waitForTimeout(700);
      const v = await p.locator(`${R} [data-variants="sketch/circle"]`).boundingBox();
      ok(v.x >= 0 && v.x + v.width <= 900, `zapnutý nástroj Kružnice (klávesa C) přijel do záběru (x = ${v.x | 0})`);
    } else ok(false, 'skica se neotevřela');
    await p.screenshot({ path: path.join(S, 'skica-uzka.png') });
    await c.close();
    const t = await open({ ...devices['Pixel 7'] });
    const cdp = await t.c.newCDPSession(t.p);
    const y = (await t.p.locator('[data-ribbon-strip]').boundingBox()).y + 40;
    const pt = (x) => [{ x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(250) });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(250 - i * 18) }); await t.p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.p.waitForTimeout(400);
    ok((await box(t.p)).left > 100, 'telefon: pás jde posunout prstem');
    await t.c.close();
  }

  if (ONLY.includes('C')) {
    const { p, c } = await open(PC);
    const key = 'create/prim';
    const cur = () => p.locator(`${R} [data-variants="${key}"] [data-tip-id]`).first().getAttribute('data-tip-id');
    ok((await cur()) === 'box', 'skupina Základní tělesa ukazuje Kvádr');
    await p.locator(`[data-variants-open="${key}"]`).click();
    ok((await p.locator('[data-cad-menu] [data-variant]').count()) >= 5, 'šipka rozbalí varianty s ikonou a větou');
    await p.locator('[data-cad-menu] [data-variant="cylinder"]').click(); await p.waitForTimeout(400);
    ok((await cur()) === 'cylinder', 'po použití Válce je na tlačítku Válec');
    await p.keyboard.press('Escape');
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForFunction(() => !!window.mncad, null, { timeout: 200000 }); await p.waitForTimeout(1500);
    ok((await cur()) === 'cylinder', 'naposledy použitá varianta přežije načtení stránky');
    const main = await p.locator(`${R} [data-variants="${key}"] [data-tip-id] button`).first().boundingBox();
    await p.mouse.move(main.x + 30, main.y + 30); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
    ok((await p.locator('[data-cad-menu] [data-variant]').count()) >= 5, 'podržení tlačítka rozbalí varianty a příkaz nespustí');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.locator(`${R} [data-variants="${key}"] [data-tip-id] button`).first().focus(); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    const k = await p.evaluate(() => document.activeElement.getAttribute('data-variant')); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok(k && (await cur()) === k, `klávesnice: šipka dolů, výběr, Enter → ${k}`);
    await c.close();
    const t = await open({ ...devices['Pixel 7'] });
    await t.p.locator(`[data-variants-open="${key}"]`).tap(); await t.p.waitForTimeout(400);
    const hs = await t.p.locator('[data-cad-menu] [data-variant]').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().height));
    ok(hs.length >= 5 && Math.min(...hs) >= 47.5, `telefon: varianty jako spodní list, řádky ${Math.min(...hs) | 0} px`);
    await t.p.screenshot({ path: path.join(S, 'telefon-varianty.png') });
    await t.p.locator('[data-cad-menu] [data-variant="sphere"]').tap(); await t.p.waitForTimeout(400);
    ok((await t.p.locator(`${R} [data-variants="${key}"] [data-tip-id]`).first().getAttribute('data-tip-id')) === 'sphere', 'telefon: klepnutí spustí a zapamatuje variantu');
    await t.c.close();
  }

  if (ONLY.includes('C')) {
    const { p, c } = await open(PC);
    await p.evaluate(() => window.mncad.run('nový díl\nkvádr 60 40 20')); await p.waitForTimeout(800);
    await p.locator(`${R} [data-tip-id="fillet"] button`).first().click(); await p.waitForTimeout(700);
    const form = p.getByRole('button', { name: /^OK/ }).first();
    const was = await form.isVisible();
    await p.locator('[data-variants-open="create/prim"]').click(); await p.waitForTimeout(200);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(was && !(await p.locator('[data-cad-menu]').count()) && (await form.isVisible()), 'Esc zavře jen rozbalenou nabídku, rozdělaný příkaz pod ní zůstane');
    await c.close();
  }

  if (ONLY.includes('D')) {
    for (const [url, tabs] of [['/cad', ['Tvorba', 'Zobrazení', 'Data']], ['/en/cad', ['Create']], ['/de/cad', ['Erstellen']]]) {
      const { p, c } = await open(PC, { url });
      await p.evaluate((n) => window.mncad.run(n), url === '/cad' ? 'nový díl\nkvádr 60 40 20' : 'new part\nbox 60x40x20').catch(() => {}); await p.waitForTimeout(800);
      if (url === '/cad') {
        const e = await p.locator(`${R} [data-tip-id="extrude"] button`).first().boundingBox();
        await p.mouse.move(700, 600); await p.waitForTimeout(500); await p.mouse.move(e.x + 20, e.y + 20);
        const t0 = Date.now(); let i = null; while (!(i = await tip(p)) && Date.now() - t0 < 3000) await p.waitForTimeout(20);
        const ms = Date.now() - t0;
        ok(i && ms <= 520, `vysvětlivka za ${ms} ms`);
        ok(i && i.play && /Vysunout/.test(i.text), 'je v ní název, zkratka, věta a pohyblivý náhled');
        ok(i && (i.y >= e.y + e.height - 1 || i.x >= e.x + e.width) && i.r <= i.W && i.b <= i.H, 'nezakrývá tlačítko a je celá v okně');
        // přejezd z prvku s obecnou vysvětlivkou (karta) přímo na tlačítko pásu – čekající bublina pásu se nesmí zrušit
        const k = await p.locator('[data-ribbon]').locator('xpath=preceding-sibling::*[1]').getByRole('button', { name: 'Plochy', exact: true }).boundingBox();
        await p.mouse.move(k.x + 9, k.y + 9); await p.waitForTimeout(900); await p.mouse.move(700, 500); await p.waitForTimeout(700); await p.mouse.move(k.x + 9, k.y + 9); await p.waitForTimeout(60); await p.mouse.move(e.x + 20, e.y + 20); await p.waitForTimeout(700);
        ok(/Vysunout/.test((await tip(p))?.text ?? ''), 'přejezd z karty přímo na tlačítko: vysvětlivka tlačítka se ukáže');
        await p.mouse.move(700, 600); await p.waitForTimeout(300);
        await p.locator('[data-variants-open="create/prim"]').click(); await p.waitForTimeout(200);
        await p.locator('[data-cad-menu] [data-variant="tube"]').hover(); await p.waitForTimeout(600);
        const m = await p.locator('[data-cad-menu]').last().boundingBox(); const j = await tip(p);
        ok(j && (j.x >= m.x + m.width - 1 || j.r <= m.x + 1), 'u otevřené nabídky stojí vedle ní, nepřekrývá ji');
        await p.screenshot({ path: path.join(S, 'vysvetlivka-nabidka.png') });
        await p.keyboard.press('Escape');
      }
      const miss = [];
      let n = 0;
      const sweep = async (where) => {
        const l = await p.evaluate(() => [...document.querySelectorAll('button, input, select, textarea, summary, [role=tab], [role=switch]')].filter((x) => !x.querySelector('button')).filter((x) => { const r = x.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && getComputedStyle(x).visibility !== 'hidden' && (() => { const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && (x.contains(t) || t.contains(x)); })(); }).map((x) => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, html: x.outerHTML.slice(0, 200), t: (x.title || x.closest('[title]')?.title || ''), l: (x.getAttribute('aria-label') || x.textContent || x.name || x.placeholder || x.tagName).trim().slice(0, 40) }; }));
        for (const e of l) {
          n++;
          if (e.t) continue; // `title` ukáže prohlížeč
          await p.mouse.move(e.x, e.y); let i = null; const t0 = Date.now();
          while (!(i = await tip(p)) && Date.now() - t0 < 900) await p.waitForTimeout(40);
          // prvek na spodní hraně posuvného dialogu mohl mezitím zajet pod patičku (změna textu nad ním) – pak pod myší není on
          if (!i && where.startsWith('Nastavení') && !(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.cad-dialog-obsah'), [e.x, e.y]))) continue;
          if (!i || i.text.trim().length < 8) miss.push(`${where}: ${e.l} ${e.html}`);
          await p.mouse.move(2, 700); await p.waitForTimeout(60);
        }
      };
      for (const t of tabs) { await tab(p, t); await p.waitForTimeout(300); await sweep(`${url} ${t}`); }
      if (url === '/cad') { await tab(p, 'Tvorba'); await p.locator(`${R} [data-tip-id="extrude"] button`).first().click(); await p.waitForTimeout(700); await sweep('formulář prvku'); await p.keyboard.press('Escape'); await p.keyboard.press('Control+,'); await p.waitForTimeout(500); await sweep('Nastavení'); }
      ok(n > 25 && !miss.length, `${url}: všech ${n} viditelných prvků má vysvětlivku${miss.length ? ' – chybí ' + miss.join(' | ') : ''}`);
      await c.close();
    }
  }

  if (ONLY.includes('E')) {
    for (const [v, o] of [['23,5', PC], ['23.5', { ...devices['Pixel 7'] }]]) {
      const { p, c } = await open(o);
      await p.evaluate(() => window.mncad.run('nový díl'));
      await p.locator(`${R} [data-variants="create/prim"] [data-tip-id] button`).first().click(); await p.waitForTimeout(700);
      const f = p.locator('input[inputmode="decimal"], input.font-mono').first();
      await f.fill(v); await f.press('Enter'); await p.waitForTimeout(500);
      await p.getByRole('button', { name: /^OK/ }).first().click().catch(() => {}); await p.waitForTimeout(1500);
      const d = JSON.stringify(await p.evaluate(() => window.mncad.getDocument()));
      ok(/23\.5\b/.test(d), `pole v menu přijme „${v}“ (kvádr má rozměr 23,5 mm)`);
      await c.close();
    }
    for (const theme of ['light', 'dark']) {
      const { p, c } = await open(PC, { theme });
      await p.evaluate(() => window.mncad.run('nový díl\nkvádr 60 40 20')); await p.waitForTimeout(1500);
      await p.waitForSelector('[data-validity]', { timeout: 20000 });
      await p.screenshot({ path: path.join(S, `pc-${theme}.png`) });
      const chip = await p.evaluate(() => { const v = document.querySelector('[data-validity]'); const g = (x) => { const c = getComputedStyle(x); return [c.backgroundColor, c.color, c.borderTopColor].join(' '); }; return [g(v), g([...v.parentElement.querySelectorAll('.backdrop-blur')].find((x) => x !== v))]; });
      ok(chip[0] === chip[1], `${theme}: štítek platnosti má stejný podklad i písmo jako sousední (${chip.join(' | ')})`);
      const arrow = await p.evaluate(() => { const x = document.querySelector('[data-ribbon-scroll="right"]'); return x && getComputedStyle(x).backgroundColor; });
      ok(/^rgb\(/.test(arrow || ''), `${theme}: šipka posunu je neprůhledná, nic pod ní neprosvítá (${arrow})`);
      await c.close();
      const t = await open({ ...devices['Pixel 7'] }, { theme });
      await t.p.screenshot({ path: path.join(S, `telefon-${theme}.png`) });
      await t.c.close();
    }
  }
  // G: úvodní obrazovka – Esc ji zavře (tlačítko „Pokračovat v práci [Esc]“); textový `výkres` hned po novém dílu výkres opravdu otevře
  if (ONLY.includes('G')) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(BASE + '/cad', { waitUntil: 'domcontentloaded', timeout: 240000 });
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    const start = p.getByText('Pokračovat v práci').first();
    await start.waitFor({ timeout: 60000 });
    await p.keyboard.press('Escape');
    ok(await start.waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false), 'Esc zavře úvodní obrazovku');
    await p.evaluate(() => sessionStorage.clear());
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    await start.waitFor({ timeout: 60000 });
    await p.evaluate(() => window.mncad.run('nový díl GuiV\nkvádr 40 30 10\nvýkres'));
    ok(await p.waitForSelector('[data-drawing-workspace] [data-title-panel]', { timeout: 60000 }).then(() => true, () => false), 'text „nový díl, kvádr, výkres“ otevře záložku výkresu');
    ok(!(await start.isVisible()), 'běh zavře úvodní obrazovku, i když dokument zapsal už příkaz uprostřed');
    await p.close();
  }

  if (ONLY.includes('F')) {
    const c = await b.newContext(PC);
    let v = '';
    await c.route('https://registry.npmjs.org/mncad', (r) => r.fulfill({ json: { 'dist-tags': { latest: '0.1.0-0123abcd' }, time: { '0.1.0-0123abcd': v } }, headers: { 'access-control-allow-origin': '*' } }));
    for (const [at, state, re] of [['2099-01-01T00:00:00Z', 'newer', /novější verze 0\.1\.0-0123abcd/], ['2020-01-01T00:00:00Z', 'older', /starší verze 0\.1\.0-0123abcd/]]) {
      v = at;
      const { p } = await open(PC, { ctx: c });
      await p.locator('[data-mncad-version]').click();
      await p.waitForSelector(`[data-version-info][data-npm-state="${state}"]`, { timeout: 8000 }).catch(() => {});
      ok(re.test(await p.locator('[data-version-info]').innerText()), `klik na verzi v patičce: npm ${state}`);
      await p.close();
    }
    await c.close();
  }
  ok(!errs.length, `žádná chyba stránky${errs.length ? ': ' + errs[0] : ''}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
