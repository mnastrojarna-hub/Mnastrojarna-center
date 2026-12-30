// Vlna 26, stopa vzhled – celkový vzhled CADu, přístupnost a stránka pro AI asistenty (produkční sestavení, bez sítě ven):
//  A  UI26-04  kontrast WCAG AA ve světlém i tmavém motivu: hlavní obrazovka, formulář prvku, Nastavení, výkres; pozadí scény podle motivu
//  B  UI26-05  telefon 390 × 844: dotykové plochy ≥ 44 px, nic nepřetéká, dialog i s tlačítky na obrazovce, strom, Nastavení
//  C  UI26-05  každé tlačítko má název pro čtečku; pohledová kostka i dialog jdou ovládat klávesnicí, výběr je vidět
//  D  PL26-08  stránka pro asistenty cs / en / de: verze z latest.json, příkaz ke zkopírování, QR, kontrast, telefon; cesta z CADu
// Spuštění: E2E_BASE=http://127.0.0.1:4044 [ONLY=A,B] node e2e/cad-w26-vzhled.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-vzhled').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w26-vzhled: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4044').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const run = (p, t) => p.evaluate((t) => window.mcad.run(t), t).then((r) => (typeof r === 'string' ? r : JSON.stringify(r)));

/** viditelné texty a jejich kontrast proti skutečnému pozadí (stejné měření jako cad-w25-gui216) */
const contrastScan = (p, root) => p.evaluate((sel) => {
  const parse = (s) => { const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/.exec(s); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0]; };
  const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((q, r) => r - q); return (x + 0.05) / (y + 0.05); };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3]));
  const bgOf = (el) => {
    const stack = [];
    for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage)) return null; const c = parse(cs.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    let acc = [255, 255, 255];
    const bodyBg = parse(getComputedStyle(document.body).backgroundColor); if (bodyBg[3] > 0) acc = bodyBg.slice(0, 3);
    for (let i = stack.length - 1; i >= 0; i--) acc = over(stack[i], acc);
    return acc;
  };
  const rootEl = sel ? document.querySelector(sel) : document.body;
  const out = { n: 0, fails: [] };
  if (!rootEl) return out;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement;
    if (!el || seen.has(el) || !t.textContent.trim()) continue;
    seen.add(el);
    if (el.closest('[data-sheet], canvas, svg, [aria-hidden="true"], button:disabled, [data-mcad-light], [data-logo]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity < 0.5) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.75) continue; // zešedlé (nedostupné) prvky
    const cta = el.closest('[data-share-cta]'); // přechod: měří se nejsvětlejší barva
    const bg = cta ? (getComputedStyle(cta).backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse).sort((a, b) => L(b) - L(a))[0]?.slice(0, 3) : bgOf(el); if (!bg) continue; // text na obrázku / přechodu – měří se ručně
    const fg = parse(cs.color); const f = over(fg, bg);
    const ratio = cr(f, bg);
    out.n++;
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) out.fails.push(`${ratio.toFixed(2)} „${t.textContent.trim().slice(0, 40)}“ ${cs.color} na rgb(${bg.map(Math.round).join(',')}) <${el.tagName.toLowerCase()} class="${(el.getAttribute('class') || '').slice(0, 90)}">`);
  }
  return out;
}, root);
const aa = async (p, name, min, root) => { const r = await contrastScan(p, root); ok(r.n >= min && !r.fails.length, `${name}: ${r.n} textů, pod AA ${r.fails.length}${r.fails.length ? ' · ' + r.fails.slice(0, 8).join(' · ') : ''}`); };

/** viditelné ovládací prvky: bez názvu pro čtečku a (na telefonu) menší dotyková plocha než 44 × 44 px */
const controls = (p, root) => p.evaluate((sel) => {
  const out = { n: 0, noName: [], small: [] };
  const rootEl = sel ? document.querySelector(sel) : document.body;
  for (const e of rootEl.querySelectorAll('button, select, summary, input:not([type="hidden"]):not([type="file"]), textarea, [role="tab"], [role="menuitem"]')) {
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || e.closest('[aria-hidden="true"], nextjs-portal, .sr-only') || e.classList.contains('sr-only')) continue;
    out.n++;
    const id = e.getAttribute('aria-labelledby');
    const name = (e.getAttribute('aria-label') || (id && document.getElementById(id)?.textContent) || (e.labels && [...e.labels].map((l) => l.textContent).join(' ')) || (e.matches('select, input, textarea') ? '' : e.textContent) || e.title || e.closest('label')?.textContent || e.placeholder || '').trim();
    const tag = `<${e.tagName.toLowerCase()} "${(name || e.className || '').toString().slice(0, 60)}" ${Math.round(r.width)}×${Math.round(r.height)}>`;
    if (!name) out.noName.push(tag);
    if (e.matches('[data-cube-dir]')) continue; // strany, hrany a rohy kostky mají šikmou plochu; stejné pohledy jsou na šipkách 44 px kolem ní a v kartě Zobrazení
    let w = r.width; let h = r.height;
    const l = e.matches('input[type="checkbox"], input[type="radio"]') ? e.closest('label') : null;
    if (l) { const q = l.getBoundingClientRect(); w = q.width; h = q.height; }
    if (e.dataset.tap === 'wide') { const a = getComputedStyle(e, '::after'); w = Math.max(w, parseFloat(a.width) || 0); h = Math.max(h, parseFloat(a.height) || 0); }
    if (e.closest('[data-viewcube]')) { const a = getComputedStyle(e, '::after'); const k = r.width / e.offsetWidth; if (a.content !== 'none') { w = Math.max(w, parseFloat(a.width) * k || 0); h = Math.max(h, parseFloat(a.height) * k || 0); } } // nad otevřeným listem je kostka menší, plocha pro prst zůstává
    if (e.matches('input[type="range"], input[type="color"]')) continue;
    if (w < 43.5 || h < 43.5) out.small.push(tag);
  }
  return out;
}, root);
const names = async (p, where, root) => { const c = await controls(p, root); ok(c.n > 3 && !c.noName.length, `${where}: ${c.n} ovládacích prvků, bez názvu ${c.noName.length} ${c.noName.slice(0, 6).join(' ')}`); return c; };
const taps = async (p, where, root) => { const c = await names(p, where, root); ok(!c.small.length, `${where}: dotyková plocha pod 44 px: ${c.small.length} ${c.small.slice(0, 8).join(' ')}`); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 1, `${where}: stránka nepřetéká do šířky (${o} px)`); };
/** prvek je celý na obrazovce */
const inView = (p, l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.width > 0; });
const avg = (c) => { const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c || ''); return m ? (+m[1] + +m[2] + +m[3]) / 3 : -1; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (opts, url = '/cad') => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, locale: 'cs-CZ', ...opts });
    ctx.blocked = [];
    await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), async (r) => { ctx.blocked.push(r.request().url()); await r.abort(); });
    await ctx.addInitScript(() => { try { if (!localStorage.getItem('mn-cad-settings-v2')) localStorage.setItem('mn-cad-settings-v2', JSON.stringify({ startScreen: false })); } catch {} });
    const p = await ctx.newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('dialog', (d) => d.dismiss().catch(() => {}));
    await p.goto(BASE + url, { waitUntil: 'load', timeout: 300000 });
    if (url === '/cad') { await p.waitForFunction(() => !!window.mcad && !/Načítám jádro/.test(document.body.innerText), null, { timeout: 240000 }); await p.waitForTimeout(800); }
    return { ctx, p };
  };
  const safe = async (name, fn) => {
    if (ONLY && !ONLY.has(name)) return;
    try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); }
  };
  const part = async (p) => { await run(p, 'kvádr 100 60 20\ndíra 20 skrz v 50 30\nzaoblit 6 hrany svislé'); await p.waitForTimeout(1200); };
  const settings = async (p) => { await p.keyboard.press('Control+,'); const d = p.getByRole('dialog', { name: 'Nastavení' }); await d.waitFor({ timeout: 15000 }); await d.getByRole('button', { name: /^Zobrazení$/ }).click(); await p.waitForTimeout(300); return d; };

  for (const theme of ['light', 'dark']) await safe('A', async () => {
    const { ctx, p } = await open({ colorScheme: theme });
    const n = theme === 'light' ? 'A světlý' : 'A tmavý';
    await part(p);
    ok((await p.evaluate(() => document.documentElement.dataset.mcadTheme)) === theme, `${n}: motiv podle systému`);
    // pozadí scény podle motivu: barva v rohu 3D okna
    const bg = await p.evaluate(() => { for (let e = document.querySelector('main canvas')?.parentElement; e; e = e.parentElement) { const i = getComputedStyle(e).backgroundImage; if (/gradient/.test(i)) return i; } return ''; });
    const v = avg(bg);
    ok(theme === 'light' ? v > 180 : v > 0 && v < 110, `${n}: pozadí 3D okna podle motivu (${bg.slice(0, 90)})`);
    await p.screenshot({ path: `${S}a-${theme}-main.png` });
    await aa(p, `${n} hlavní obrazovka`, 40);
    await names(p, `${n} hlavní obrazovka`);
    await p.locator('aside').first().getByText(/Zaoblení 1/).first().click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${S}a-${theme}-form.png` });
    await aa(p, `${n} formulář prvku`, 50);
    await names(p, `${n} formulář prvku`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const d = await settings(p);
    await p.screenshot({ path: `${S}a-${theme}-settings.png` });
    await aa(p, `${n} Nastavení`, 10, '[role="dialog"]');
    ok(await d.getByText('Podle motivu').first().count() > 0, `${n}: Nastavení › Zobrazení nabízí pozadí „Podle motivu“`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await run(p, 'výkres auto');
    await p.locator('[data-sheet] > div').first().waitFor({ timeout: 120000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${S}a-${theme}-drawing.png` });
    await aa(p, `${n} výkres`, 20, '[data-drawing-workspace]');
    ok(!p.errs.length && !ctx.blocked.length, `${n}: bez chyb stránky a bez požadavků ven ${[...p.errs, ...ctx.blocked].slice(0, 3).join(' | ')}`);
    await ctx.close();
  });

  await safe('B', async () => {
    const { ctx, p } = await open(PHONE);
    await part(p);
    await p.screenshot({ path: `${S}b-main.png` });
    await taps(p, 'B hlavní obrazovka');
    for (const n of ['Poptat', 'Soubor']) ok(await inView(p, p.getByRole('button', { name: n }).first()), `B „${n}“ je celé na obrazovce`);
    // domeček a kostka se nepřekrývají středy
    const hit = await p.locator('[data-cube-home]').evaluate((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-cube-home]') === e; });
    ok(hit, 'B domeček vedle pohledové kostky jde trefit');
    await p.getByRole('button', { name: 'Správce historie' }).tap();
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${S}b-tree.png` });
    await taps(p, 'B strom prvků', 'aside');
    await p.locator('aside').first().getByText(/Zaoblení 1/).first().click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${S}b-form.png` });
    await taps(p, 'B formulář prvku');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const d = await settings(p);
    await p.screenshot({ path: `${S}b-settings.png` });
    await taps(p, 'B Nastavení', '[role="dialog"]');
    for (const n of ['Storno', 'OK']) ok(await inView(p, d.getByRole('button', { name: n, exact: true })), `B Nastavení: „${n}“ je na obrazovce`);
    await d.getByRole('button', { name: 'OK', exact: true }).tap();
    await p.waitForTimeout(300);
    ok((await p.getByRole('dialog').count()) === 0, 'B Nastavení se dotykem na OK zavře');
    await run(p, 'výkres auto');
    await p.locator('[data-sheet] > div').first().waitFor({ timeout: 120000 });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${S}b-drawing.png` });
    await taps(p, 'B výkres', '[data-drawing-workspace]');
    ok(!p.errs.length, `B bez chyb stránky ${p.errs.slice(0, 3).join(' | ')}`);
    await ctx.close();
  });

  await safe('C', async () => {
    const { ctx, p } = await open({});
    await part(p);
    const icons = await p.evaluate(() => [...document.querySelectorAll('svg[data-icon-set], svg[data-icon]')].filter((s) => s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label')).length);
    ok(icons === 0, `C obrázky ikon čtečka přeskočí (${icons} bez aria-hidden)`);
    // pohledová kostka klávesnicí
    const face = p.locator('[data-cube-dir][tabindex="0"]').first();
    await p.keyboard.press('Tab');
    await face.focus();
    const ring = await face.evaluate((e) => { const c = getComputedStyle(e); return `${c.outlineStyle} ${c.outlineWidth} ${c.boxShadow}`; });
    ok(!/^none 0px none$|^none .* none$/.test(ring), `C stěna kostky má viditelné označení při výběru klávesnicí (${ring})`);
    // dialog: fokus uvnitř, Esc zavře
    const d = await settings(p);
    ok(await d.evaluate((e) => e.contains(document.activeElement)), 'C fokus je po otevření Nastavení uvnitř dialogu');
    await p.keyboard.press('Tab');
    const vis = await p.evaluate(() => { const c = getComputedStyle(document.activeElement); return c.outlineStyle !== 'none' || c.boxShadow !== 'none'; });
    ok(vis, 'C prvek vybraný klávesou Tab je vidět');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    ok((await p.getByRole('dialog').count()) === 0, 'C Esc Nastavení zavře');
    // cesta z CADu na stránku pro asistenty: Nápověda i text
    await p.getByRole('button', { name: /Nápověda/ }).first().click();
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 20000 }), p.getByRole('menuitem', { name: /MCAD pro AI asistenty/ }).or(p.getByText('MCAD pro AI asistenty – instalace (web)')).first().click()]);
    ok(/\/cad\/asistenti/.test(pop.url()) || (await pop.waitForURL(/\/cad\/asistenti/, { timeout: 60000 }).then(() => true, () => false)), `C Nápověda › MCAD pro AI asistenty otevře stránku (${pop.url()})`);
    await pop.close();
    const t = await run(p, 'program asistenti');
    ok(/\/cad\/asistenti/.test(t), 'C text `program asistenti` vypíše adresu');
    await ctx.close();
  });

  await safe('D', async () => {
    const V = '0.1.0-0123abcd';
    for (const [url, head, tab] of [['/cad/asistenti', 'MCAD pro AI asistenty', 'Kopírovat'], ['/en/cad/assistants', 'MCAD for AI assistants', 'Copy'], ['/de/cad/assistenten', 'MCAD für KI-Assistenten', 'Kopieren']]) for (const phone of [false, true]) {
      const { ctx, p } = await open({ ...(phone ? PHONE : {}), permissions: ['clipboard-read', 'clipboard-write'] }, '/kontakt');
      await ctx.route('**/cad/cli/latest.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'last-modified': 'Fri, 25 Dec 2026 10:00:00 GMT' }, body: JSON.stringify({ version: V, tgz: `${V}/mncad-${V}.tgz` }) }));
      await p.goto(BASE + url, { waitUntil: 'load', timeout: 300000 });
      const n = `D ${url}${phone ? ' telefon' : ''}`;
      ok((await p.locator('h1').innerText()).toLowerCase().includes(head.toLowerCase()), `${n}: nadpis`);
      await p.waitForFunction((v) => document.querySelector('[data-latest-version]')?.getAttribute('data-latest-version') === v, V, { timeout: 20000 }).catch(() => {});
      ok((await p.locator('[data-latest-version]').innerText()).includes(V), `${n}: verze z latest.json (${await p.locator('[data-latest-version]').innerText()})`);
      const cmd = 'npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex'; // web je sám registr balíku, příkaz verzi nenese
      const box = p.locator('[data-assistant="codex"]');
      ok((await box.locator('[data-command]').first().innerText()).trim() === cmd, `${n}: příkaz pro Codex bere balík z webu MCADu`);
      await box.getByRole('button').filter({ hasText: tab }).first().click();
      await p.waitForTimeout(300);
      ok((await p.evaluate(() => navigator.clipboard.readText())) === cmd, `${n}: tlačítko „${tab}“ zkopíruje celý příkaz`);
      ok((await p.locator('[data-page-qr]').getAttribute('data-page-qr')) === `https://www.mnastrojarna.cz${url}`, `${n}: QR vede na tutéž stránku`);
      ok((await p.locator('[data-assistant="claude-desktop"] a[download]').getAttribute('href')) === '/cad/cli/mcad.mcpb', `${n}: stažení balíku pro Claude Desktop`);
      const tested = await p.locator('[data-tested]').evaluateAll((x) => x.map((e) => e.dataset.tested).join());
      ok(tested === 'install,package,install,install', `${n}: stav ověření u každého asistenta (${tested})`);
      ok((await p.locator('[data-cheat] svg[data-icon-set="b"]').count()) >= 12, `${n}: tahák má ikony ze sady`);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(o <= 1, `${n}: nepřetéká do šířky (${o} px)`);
      await aa(p, `${n} kontrast horní části`, 5, 'main');
      await p.locator('#assistants').scrollIntoViewIfNeeded();
      await p.waitForTimeout(900);
      await aa(p, `${n} kontrast návodu`, 5, 'main');
      await p.screenshot({ path: `${S}d-${url.split('/').pop()}${phone ? '-tel' : ''}.png` });
      ok(!p.errs.length, `${n}: bez chyb stránky ${p.errs.slice(0, 3).join(' | ')}`);
      await ctx.close();
    }
    // bez latest.json zůstane týž příkaz a stránka to řekne
    const { ctx, p } = await open({}, '/kontakt');
    await ctx.route('**/cad/cli/latest.json', (r) => r.fulfill({ status: 404, body: '' }));
    await p.goto(BASE + '/cad/asistenti', { waitUntil: 'load', timeout: 300000 });
    await p.waitForFunction(() => document.querySelector('[data-latest-version]')?.getAttribute('data-latest-version') === 'failed', null, { timeout: 20000 }).catch(() => {});
    ok((await p.locator('[data-latest-version]').innerText()) === 'verzi se nepodařilo zjistit' && (await p.locator('[data-assistant="codex"] [data-command]').first().innerText()).trim() === 'npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex', 'D bez latest.json: přiznaná neznámá verze a týž příkaz');
    await ctx.close();
    // návod má ikony z téže sady
    const g = await open({}, '/cad/dokumentace');
    const c = await g.p.locator('.doc h2 svg[data-icon-set="b"]').count();
    const r = await g.p.locator('.doc h3 svg[data-icon-set="b"], .doc td svg[data-icon-set="b"]').count();
    ok(c >= 26 && r > 80, `D návod: ikona u každé kapitoly (${c}) a u oddílů a řádků tabulek (${r})`);
    await g.ctx.close();
  });
  await b.close();
})();
