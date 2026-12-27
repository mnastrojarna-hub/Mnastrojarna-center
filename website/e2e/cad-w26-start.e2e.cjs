// Vlna 26 (UI26-09): úvodní obrazovka – myší, klávesnicí a prstem, PC / tablet / telefon, světlá i tmavá, cs/en/de.
//   AKCE      každá hlavní i vedlejší karta spustí svou funkci a obrazovku zavře; ukázkový model se postaví
//   OBRAZKY   všechny obrázky se načtou, hlavní ilustrace ≥ 96 px, vedlejší ≥ 48 px, jedna sada ≤ 300 kB
//   ROZVRZENI nic nepřetéká do strany (1366, 1920, tablet, telefon, 200 %), žádný osamělý prvek v řadě hlavních akcí
//   KONTRAST  texty ≥ 4,5 : 1 (velké ≥ 3 : 1) ve světlém i tmavém režimu
//   KLAVESY   Tab projde akce v pořadí s viditelným rámečkem, Enter spustí, dotykové cíle ≥ 44 px
//   PREKLAD   v en/de nezůstane český text
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w26-start.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-start').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-start: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const R = '[data-start-screen]';

async function open(b, opts = {}, path = '/cad') {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, ...opts });
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.errs = []; p.imgs = new Map();
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  p.on('response', async (r) => { const m = /\/cad\/start\/([\w-]+)\.webp/.exec(r.url()); if (m) p.imgs.set(m[1], { status: r.status(), size: (await r.body().catch(() => Buffer.alloc(0))).length }); });
  await p.goto(BASE + path, { waitUntil: 'load', timeout: 300000 });
  await p.locator(R).waitFor({ timeout: 120000 });
  return p;
}
const reopen = async (p) => {
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(() => sessionStorage.removeItem('mn-cad-started'));
  await p.reload({ waitUntil: 'load' }); await p.locator(R).waitFor({ timeout: 120000 }); await p.waitForTimeout(500);
};
/** texty s nedostatečným kontrastem (plná pozadí předků) */
const contrast = (p) => p.evaluate((sel) => {
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bad = [];
  for (const e of document.querySelectorAll(sel + ' *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.getClientRects().length || e.closest(':disabled')) continue;
    const cs = getComputedStyle(e);
    let q = e, bg = [255, 255, 255];
    while (q) { const c = rgb(getComputedStyle(q).backgroundColor); if (c.length === 3 || c[3] > 0.99) { bg = c; break; } q = q.parentElement; }
    const [a, d] = [lum(rgb(cs.color)), lum(bg)].sort((x, y) => y - x);
    const size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
    const k = (a + 0.05) / (d + 0.05);
    if (k < (big ? 3 : 4.5)) bad.push(`${e.textContent.trim().slice(0, 30)} ${k.toFixed(2)}`);
  }
  return bad;
}, R);
const layout = (p) => p.evaluate((sel) => {
  const root = document.querySelector(sel), W = root.clientWidth;
  const over = [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); }).map((e) => (e.textContent || e.tagName).trim().slice(0, 30));
  const cut = [...root.querySelectorAll('button span, h2, a')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.textContent.slice(0, 30));
  const act = [...root.querySelectorAll('[data-start-action]')];
  const pic = (e) => e.querySelector('img').getBoundingClientRect().width;
  const main = act.slice(0, 5), box = main.map((e) => e.getBoundingClientRect());
  const small = [...root.querySelectorAll('button, input:not([type=checkbox]), [role=button]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((e) => (e.textContent || e.tagName).slice(0, 25));
  // slovo rozlomené doprostřed („Dokumentac/e“) – spojovníkem dělí jen jazyky se slovníkem (de), čeština lámat nesmí
  const split = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t; (t = tw.nextNode()); ) for (const m of t.data.matchAll(/[\p{L}\d]{3,}/gu)) {
    const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
    if (new Set([...r.getClientRects()].filter((x) => x.width).map((x) => Math.round(x.top))).size > 1) split.push(m[0]);
  }
  return { over, cut, split, main: Math.min(...main.map(pic)), other: Math.min(...act.slice(5).map(pic)), right: Math.max(...box.map((r) => r.right)), left: Math.min(...box.map((r) => r.left)), lastRight: box[4].right, small, n: act.length };
}, R);

/** šifrované úložiště zapnuté a odemčené v této kartě (stejný formát jako vault.ts; klíč v sessionStorage) */
const enableVault = (p) => p.evaluate(async () => {
  const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('mnastrojarna-cad'));
  localStorage.setItem('mn-cad-vault-salt-v1', b64(crypto.getRandomValues(new Uint8Array(16))));
  localStorage.setItem('mn-cad-vault-check-v1', `v1.${b64(iv)}.${b64(ct)}`);
  localStorage.setItem('mn-cad-persist-v1', 'encrypted');
  sessionStorage.setItem('mn-cad-vault-key', b64(await crypto.subtle.exportKey('raw', k)));
});

(async () => {
  // každá část má vlastní prohlížeč (paměť); ONLY=pc|akce|klavesy|preklad|… jen část
  const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const launch = () => chromium.launch({ args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // ── rozvržení, obrázky, kontrast ──
  const VP = [
    ['pc-1366', { viewport: { width: 1366, height: 768 } }],
    ['pc-1920', { viewport: { width: 1920, height: 1080 } }],
    ['pc-200', { viewport: { width: 683, height: 384 }, deviceScaleFactor: 2 }],
    ['tablet', { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true }],
    ['telefon', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['telefon-200', { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }],
  ];
  for (const [name, o] of VP) for (const colorScheme of ['light', 'dark']) {
    if (ONLY && !ONLY.test(name)) continue;
    const b = await launch();
    const p = await open(b, { ...o, colorScheme });
    await p.locator(`${R} img`).last().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    for (const e of await p.locator('[data-start-example] img').all()) await e.scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    const L = await layout(p), T = `${name} ${colorScheme}`;
    ok(L.n === 14 && !L.over.length && !L.cut.length, `${T}: 14 akcí, nic nepřetéká ani se neořezává (${[...L.over, ...L.cut].slice(0, 3).join(' | ')})`);
    ok(!L.split.length, `${T}: žádné slovo se neláme uprostřed (${L.split.slice(0, 3).join(" | ")})`);
    ok(Math.abs(L.lastRight - L.right) < 2, `${T}: hlavní akce vyplní celou šířku, poslední karta není osamělá`);
    ok(L.main >= 96 && L.other >= 48, `${T}: ilustrace hlavních akcí ≥ 96 px (${Math.round(L.main)}), vedlejších ≥ 48 px (${Math.round(L.other)})`);
    ok(!L.small.length, `${T}: cíle ≥ 44 px (${L.small.slice(0, 3).join(' | ')})`);
    const bad = await contrast(p);
    ok(!bad.length, `${T}: kontrast AA (${bad.slice(0, 3).join(' | ')})`);
    const loaded = await p.evaluate((s) => [...document.querySelectorAll(s + ' img')].every((i) => i.complete && i.naturalWidth > 0), R);
    const kb = [...p.imgs.values()].reduce((a, x) => a + x.size, 0) / 1024;
    const wrong = [...p.imgs.keys()].filter((k) => k !== 'part-t' && k.endsWith('-t') !== (colorScheme === 'dark'));
    ok(loaded && kb > 50 && kb <= 300 && !wrong.length, `${T}: obrázky načtené, ${kb.toFixed(0)} kB, jen sada tohoto režimu (${wrong.join(',')})`);
    await p.locator(`${R} header`).scrollIntoViewIfNeeded();
    await p.evaluate((s) => { document.querySelector(s).children[1].scrollTop = 0; }, R);
    await p.screenshot({ path: `${S}${name}-${colorScheme}.png` });
    ok(!p.errs.length, `${T}: bez chyb stránky (${p.errs[0] || ''})`);
    await b.close();
  }
  // ── akce myší ──
  if (!ONLY || ONLY.test('akce')) {
    const b = await launch();
    const p = await open(b);
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    const gone = () => p.locator(R).waitFor({ state: 'detached', timeout: 15000 }).then(() => true, () => false);
    const click = (id) => p.locator(`[data-start-action="${id}"]`).click();
    const kind = () => p.evaluate(() => window.mncad.getDocument().kind || 'part');
    const EXPECT = {
      part: async () => (await gone()) && (await kind()) === 'part',
      asm: async () => (await gone()) && (await kind()) === 'assembly',
      draft: async () => (await gone()) && (await kind()) === 'draft',
      gears: async () => (await gone()) && (await p.locator('[data-gear-wizard], [data-gears]').first().waitFor({ timeout: 20000 }).then(() => true, () => p.getByText('Čelní').first().isVisible())),
      library: null,
      lib: async () => (await gone()) && (await p.getByRole('dialog').or(p.getByText(/Knihovna normálií/)).first().isVisible()),
      palette: async () => (await gone()) && (await p.getByPlaceholder(/Hledat příkaz/).isVisible()),
      agent: async () => (await gone()) && (await p.locator('textarea').first().waitFor({ timeout: 10000 }).then(() => true, () => false)),
      live: async () => (await gone()) && (await p.locator('[data-live-join]').or(p.getByText(/Živé sdílení není v této instalaci/)).first().waitFor({ timeout: 5000 }).then(() => true, () => false)),
      settings: async () => (await gone()) && (await p.getByText('Mikronávody u ikon').or(p.getByText('Nastavení')).first().isVisible()),
    };
    for (const [id, f] of Object.entries(EXPECT)) {
      if (!f) continue;
      await click(id); await p.waitForTimeout(700);
      ok(await f().catch(() => false), `akce ${id} se spustí a obrazovka zmizí`);
      await reopen(p);
    }
    for (const id of ['open', 'drawing']) {
      const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null), click(id)]);
      ok(!!fc && (await gone()), `akce ${id} otevře výběr souboru`);
      await reopen(p);
    }
    for (const id of ['docs', 'pdf']) {
      const [w] = await Promise.all([p.context().waitForEvent('page', { timeout: 10000 }).catch(() => null), click(id)]);
      ok(!!w && (await p.locator(R).isVisible()), `akce ${id} otevře novou záložku`);
      await w?.close().catch(() => {});
    }
    const tip = await p.locator('[data-start-action="part"]').getAttribute('title');
    ok(/Parametrická historie/.test(tip), 'celé vysvětlení akce je ve vysvětlivce');
    ok(/prohlížeč nic neukládá/.test(await p.locator('[data-start-privacy]').innerText()), 'ochrana dokumentace je na obrazovce');
    await p.locator('[data-start-privacy] summary').click();
    ok(/Nastavení → Soubory/.test(await p.locator('[data-start-privacy]').innerText()), 'rozbalené vysvětlení říká, kde zapnout šifrované úložiště');
    // ukázkový model se opravdu postaví
    await p.locator('[data-start-example="bolt"]').click();
    ok((await gone()) && (await p.waitForFunction(() => window.mncad.getDocument().features?.length > 1 && !window.mncad.progress(), null, { timeout: 120000 }).then(() => true, () => false)), 'ukázkový model Čep se otevře');
    ok(!p.errs.length, `akce: bez chyb stránky (${p.errs[0] || ''})`);
    await b.close();
  }
  // ── klávesnice ──
  if (!ONLY || ONLY.test('klavesy')) {
    const b = await launch();
    const p = await open(b);
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    await p.getByRole('button', { name: 'Pokračovat v práci' }).focus();
    const seen = [];
    let ring = true;
    for (let i = 0; i < 14; i++) {
      await p.keyboard.press('Tab');
      const f = await p.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return { id: e.dataset.startAction, ring: c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2 }; });
      seen.push(f.id); ring = ring && f.ring;
    }
    ok(seen.join() === 'part,asm,drawing,draft,open,gears,lib,palette,agent,assistants,live,settings,docs,pdf' && ring, `Tab projde akce v pořadí s viditelným rámečkem (${seen.join()})`);
    await p.locator('[data-start-action="asm"]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
    ok((await p.locator(R).count()) === 0 && (await p.evaluate(() => window.mncad.getDocument().kind)) === 'assembly', 'Enter na Nová sestava ji založí');
    await reopen(p);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    ok((await p.locator(R).count()) === 0, 'Esc obrazovku zavře (Pokračovat v práci)');
    await b.close();
  }
  // ── nedávné soubory s náhledem, zamčené úložiště, kód sdíleného dokumentu ──
  for (const colorScheme of ['light', 'dark']) {
    if (ONLY && !ONLY.test('nedavne')) continue;
    const b = await launch();
    const p = await open(b, { colorScheme, viewport: { width: 1366, height: 1100 } });
    await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
    const f = p.getByLabel('Kód sdíleného dokumentu');
    await f.fill('nesmysl'); await f.press('Escape'); await p.waitForTimeout(200);
    ok(await p.locator(R).isVisible(), 'Esc v rozepsaném poli obrazovku nezavře');
    await f.press('Enter');
    ok(await p.locator('[data-share-code-error]').waitFor({ timeout: 5000 }).then(() => true, () => false), 'neplatný kód: hláška u pole');
    await f.fill('');
    await enableVault(p);
    for (const id of ['bolt', 'funnel']) {
      await p.evaluate(() => sessionStorage.removeItem('mn-cad-started'));
      await p.reload({ waitUntil: 'load' }); await p.locator(R).waitFor({ timeout: 120000 });
      await p.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      await p.locator(`[data-start-example="${id}"]`).click();
      await p.waitForFunction(() => window.mncad.getDocument().features?.length > 1 && !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {});
      await p.waitForFunction(() => document.body.innerText.includes("OCCT"), null, { timeout: 120000 });
      await p.waitForTimeout(7000); // stavba + náhled 1,5 s po ní
    }
    await p.evaluate(() => sessionStorage.removeItem('mn-cad-started'));
    await p.reload({ waitUntil: 'load' }); await p.locator(R).waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    const list = p.locator(`${R} aside li button[title="Odebrat ze seznamu"]`);
    const n = await list.count();
    // náhled musí ukazovat model, ne prázdné okno: počet různých odstínů v obrázku
    const thumbs = await p.locator(`${R} aside img[src^="data:image"]`).evaluateAll((imgs) => imgs.map((i) => {
      const c = document.createElement('canvas'); c.width = 80; c.height = 60;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0, 80, 60);
      const d = g.getImageData(0, 0, 80, 60).data, set = new Set();
      for (let k = 0; k < d.length; k += 4) set.add(((d[k] >> 4) << 8) | ((d[k + 1] >> 4) << 4) | (d[k + 2] >> 4));
      return set.size;
    }));
    ok(n >= 2 && thumbs.length >= 2 && thumbs.every((x) => x >= 6), `nedávné soubory: ${n} položek, náhledy ukazují model (odstínů ${thumbs.join(', ')})`);
    const L = await layout(p), bad = await contrast(p);
    ok(!L.over.length && !L.small.length && !bad.length, `nedávné ${colorScheme}: rozvržení a kontrast (${[...L.over, ...L.small, ...bad].slice(0, 3).join(' | ')})`);
    await p.screenshot({ path: `${S}nedavne-${colorScheme}.png` });
    await list.first().click(); await p.waitForTimeout(600);
    ok((await list.count()) === n - 1, 'položku jde ze seznamu odebrat');
    await p.locator(`${R} aside li button`).first().click();
    ok(await p.locator(R).waitFor({ state: 'detached', timeout: 20000 }).then(() => true, () => false), 'klik na nedávný soubor ho otevře');
    await b.close();
  }
  // ── překlad ──
  for (const [path, word] of [['/en/cad', 'New part'], ['/de/cad', 'Neues Teil']]) for (const w of [1366, 390]) {
    if (ONLY && !ONLY.test('preklad')) continue;
    const b = await launch();
    const p = await open(b, { viewport: { width: w, height: 844 } }, path);
    await p.waitForTimeout(500);
    const t = await p.locator(R).innerText();
    const L = await layout(p);
    ok(t.includes(word) && !/[ěřůĚŘŮ]/.test(t.replace(/Mnástrojárna/g, '')), `${path} ${w}: přeloženo (${(/.*[ěřůĚŘŮ].*/.exec(t) || [''])[0]})`);
    ok(!L.over.length && !L.cut.length, `${path} ${w}: nic nepřetéká (${[...L.over, ...L.cut].slice(0, 3).join(' | ')})`);
    await p.screenshot({ path: `${S}${path.slice(1, 3)}-${w}.png` });
    await b.close();
  }
})().catch((e) => { ok(false, 'výjimka ' + e.message.split('\n')[0]); process.exit(1); });
