// Vlna 24, kolo 2, stopa p – GUI regrese (forma, svařence, plech, pružina):
//  QA3-U35 / U36 / U42  záporná / nulová / příliš velká hodnota v poli prvku = chyba u pole, hodnota se tiše nepřepíše
//  QA3-U40 / U41        typy značky svaru v mřížce (bez vodorovného posunu panelu); Enter na zaměřeném typu volbu aktivuje, OK ne
//  QA3-U46 / U47 / U48 / U50  formařský panel: smrštění −100 odmítnuto, nulový směr blokuje akce, chlazení „V dílu“ s náhledem
//                       a vyvrtáním, vyhazovače s Ø / roztečí / délkou
//  QA3-B120 / U156      průvodce rámem: nekladná dutina zablokuje Vytvořit; nad rámem nabídne přestavbu s jeho parametry
//  QA3-B121             pružina v dílu: Operace „Nové těleso“ založí těleso (pole body)
// Spuštění: E2E_BASE=http://localhost:3720 node e2e/cad-w24r2-p.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 180000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const c = p.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const doc = () => p.evaluate(() => window.mncad.getDocument());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }); await p.waitForTimeout(300); };
  const tab = (name) => p.getByRole('button', { name, exact: true }).first().click().then(() => p.waitForTimeout(400));
  const field = (label) => p.getByLabel(label, { exact: true }).first();
  const typeTab = async (label, v) => { const f = field(label); await f.click(); await f.fill(v); await f.press('Tab'); await p.waitForTimeout(500); };
  const body = () => p.locator('body').innerText();

  // ── U35: Rohová úleva – velikost −2 ──
  await run('nový díl DeskaU35\nkvádr 120 80 3'); await idle();
  await tab('Plech');
  await p.getByRole('button', { name: /Rohová úleva/ }).first().click(); await p.waitForTimeout(900);
  await typeTab('Velikost (Ø / strana)', '-2');
  ok(/Hodnota -2 je mimo rozsah – musí být alespoň 0,1|Hodnota -2 je mimo rozsah – musí být alespoň 0.1/.test(await body()), 'U35: velikost úlevy −2 → chyba u pole s minimem');
  ok((await field('Velikost (Ø / strana)').inputValue()) === '-2', 'U35: pole ukazuje zadanou hodnotu, ne tiše 0,1');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // ── U36: Ohyb podle čáry – úhel 0 a 200 ──
  await p.getByRole('button', { name: /Ohyb podle čáry/ }).first().click().catch(() => {}); await p.waitForTimeout(900);
  if (await field('Úhel ohybu').isVisible().catch(() => false)) {
    await typeTab('Úhel ohybu', '0');
    ok(/Hodnota 0 je mimo rozsah – musí být alespoň 1/.test(await body()), 'U36: úhel ohybu 0 → chyba s minimem 1');
    ok((await field('Úhel ohybu').inputValue()) === '0', 'U36: pole nepřepsáno na 1');
    await typeTab('Úhel ohybu', '200');
    ok(/Hodnota 200 je mimo rozsah – smí být nejvýše 179/.test(await body()), 'U36: úhel 200 → chyba s maximem (dřív tiché omezení)');
    await p.screenshot({ path: S + 'u36-ohyb.png' });
  } else ok(false, 'U36: formulář Ohyb podle čáry se neotevřel');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // ── U42 / U40 / U41: Značka svaru ──
  await tab('Svařence');
  await p.getByRole('button', { name: /Značka svaru/ }).first().click(); await p.waitForTimeout(900);
  await typeTab('Velikost a / s', '-3');
  ok(/Hodnota -3 je mimo rozsah – musí být alespoň 0/.test(await body()), 'U42: velikost značky −3 → chyba u pole, ne tichá 0');
  const grid = p.locator('[data-seg-grid]').first();
  ok(await grid.isVisible(), 'U40: typy svaru v zalomené mřížce');
  const aside = p.locator('aside').filter({ has: grid }).first();
  const over = await aside.evaluate((e) => [...e.querySelectorAll('*')].some((x) => x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).overflowX !== 'visible'));
  const gw = await grid.evaluate((e) => [e.scrollWidth, e.clientWidth]);
  ok(gw[0] <= gw[1] + 1 && !over, `U40: mřížka se vejde do panelu bez vodorovného posunu (${gw})`);
  await p.screenshot({ path: S + 'u40-typy.png' });
  const kBtn = grid.getByRole('button', { name: 'K svar', exact: true }).first();
  await kBtn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  ok(await grid.isVisible(), 'U41: Enter na zaměřeném typu nezavřel dialog');
  ok((await kBtn.getAttribute('aria-pressed')) === 'true', 'U41: Enter typ K aktivoval');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // ── formařský panel (díl 100 × 50 × 10) ──
  await run('nový díl DilU48\nkvádr 100 50 10'); await idle();
  await tab('Nástroje').catch(() => {});
  await p.getByRole('button', { name: /Formařské nástroje/ }).first().click(); await p.waitForTimeout(800);
  // U47: nulový směr
  const pull = p.locator('[data-mold-pull]');
  const zIn = pull.getByLabel('Z', { exact: true }).first();
  if (await zIn.isVisible().catch(() => false)) {
    await zIn.fill('0'); await zIn.press('Tab'); await p.waitForTimeout(600);
    ok(await p.locator('[data-mold-dir-invalid]').first().isVisible(), 'U47: nulový směr → hláška u akcí');
    ok(await p.getByRole('button', { name: 'Navrhnout dělicí rovinu' }).isDisabled(), 'U47: Navrhnout dělicí rovinu zablokováno');
    await zIn.fill('1'); await zIn.press('Tab'); await p.waitForTimeout(600);
    ok(!(await p.getByRole('button', { name: 'Navrhnout dělicí rovinu' }).isDisabled()), 'U47: po opravě směru akce povolena');
  } else ok(false, 'U47: pole směru Z nenalezeno');
  // U46: smrštění −100
  await p.getByRole('button', { name: 'Smrštění', exact: true }).last().click(); await p.waitForTimeout(400);
  await p.locator('select').filter({ hasText: 'Vlastní hodnota…' }).first().selectOption('custom'); await p.waitForTimeout(300);
  const before = await p.getByRole('button', { name: /Použít smrštění/ }).innerText();
  await typeTab('Smrštění', '-100');
  ok(/Hodnota -100 je mimo rozsah – musí být alespoň 0/.test(await body()), 'U46: smrštění −100 → chyba u pole');
  ok((await p.getByRole('button', { name: /Použít smrštění/ }).innerText()) === before, `U46: tlačítko beze změny (${before})`);
  // U50: vyhazovače
  await p.getByRole('button', { name: 'Vyhazovače', exact: true }).last().click(); await p.waitForTimeout(400);
  ok(await p.locator('[data-mold-eject-opts]').isVisible(), 'U50: pole Ø / rozteč / délka v panelu');
  await typeTab('Ø vyhazovače', '4');
  ok(/× Ø4 mm/.test(await body()), 'U50: Ø 4 se projeví v návrhu');
  await p.screenshot({ path: S + 'u50-vyhazovace.png' });
  // U48: chlazení v dílu – deska s dutinou
  await p.getByRole('button', { name: 'Chlazení', exact: true }).last().click(); await p.waitForTimeout(400);
  await p.locator('[data-mold-cool-from]').getByRole('button', { name: 'V dílu – deska s dutinou' }).click(); await p.waitForTimeout(300);
  await typeTab('Hloubka pod horní plochou', '5');
  ok((await p.locator('[data-mold-cool-fit]').getAttribute('data-mold-cool-fit')) === 'inside', 'U48: náhled – kanály celé v dílu');
  const n0 = (await doc()).features.length;
  await p.getByRole('button', { name: 'Vrtat do dílu (negativ)' }).click(); await idle();
  const fs1 = (await doc()).features;
  ok(fs1.length > n0 && fs1.slice(n0).every((f) => f.type !== 'cylinder' || f.mode === 'cut'), `U48: kanály přidány do dílu (${fs1.length - n0} prvků)`);
  const st = await p.evaluate(() => window.mncad.status());
  const vm = st.match(/objem ([\d\s  ,]+) cm³/);
  ok(vm && parseFloat(vm[1].replace(/[^\d,]/g, '').replace(',', '.')) < 50, 'U48: objem dílu se zmenšil (kanály opravdu vyvrtány): ' + (vm ? vm[1] : st.slice(0, 200)));
  await p.screenshot({ path: S + 'u48-chlazeni.png' });
  await p.getByRole('button', { name: /Formařské nástroje/ }).first().click().catch(() => {}); await p.waitForTimeout(300);

  // ── B121: pružina v dílu – Nové těleso ──
  await run('nový díl Pruzina\nkvádr 30 30 30 v -5 5 -30\npružina tlačná d 2 De 20 n 8 L0 50 přidat'); await idle();
  let d = await doc();
  const spr = d.features.find((f) => f.type === 'ext' && String(f.ext).startsWith('spring.'));
  ok(!!spr, 'B121: pružina vložena do dílu');
  if (spr) {
    await p.locator(`[data-feature-row="${spr.id}"]`).first().click(); await p.waitForTimeout(900);
    const seg = p.locator('[data-spring-form]').first();
    await seg.getByRole('button', { name: 'Nové těleso', exact: true }).click(); await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'OK', exact: true }).first().click().catch(async () => p.keyboard.press('Enter')); await idle();
    d = await doc();
    const s2 = d.features.find((f) => f.id === spr.id);
    ok(s2 && s2.data.mode === 'new' && /^Těleso \d/.test(s2.body || ''), `B121: Nové těleso uloží mode new + body (${s2 && s2.body})`);
    ok(/tělesa?: 2|2 tělesa|Těleso 2/.test(await p.evaluate(() => window.mncad.status())), 'B121: díl má dvě tělesa');
  }

  // ── B120 / U156: průvodce rámem formy ──
  await tab('Data');
  const openMold = async () => { await tab('Data'); await p.getByRole('button', { name: /^Sestava/ }).last().click().catch(() => {}); await p.waitForTimeout(300); await p.getByText('Rám vstřikovací formy…', { exact: true }).first().click(); await p.waitForTimeout(600); };
  await openMold();
  ok(/Velikost rámu/i.test(await body()), 'B120: průvodce otevřen');
  await typeTab('Kapsa X', '0');
  ok(await p.locator('[data-mold-issues]').isVisible(), 'B120: nekladná kapsa → seznam chyb');
  ok(await p.getByRole('button', { name: 'Vytvořit rám formy' }).isDisabled(), 'B120: Vytvořit zablokováno');
  await typeTab('Kapsa X', '140');
  ok(!(await p.getByRole('button', { name: 'Vytvořit rám formy' }).isDisabled()), 'B120: platná kapsa → Vytvořit povoleno');
  await typeTab('Šířka X', '246');
  await p.getByRole('button', { name: 'Vytvořit rám formy' }).click(); await idle(); await p.waitForTimeout(3000);
  d = await doc();
  ok(d.kind === 'assembly' && d.components.length === 26 && d.generator?.params?.width === 246, 'U156: rám uloží parametry generátoru');
  await openMold();
  ok((await field('Šířka X').inputValue()) === '246', 'U156: průvodce nad rámem předvyplněn jeho šířkou');
  ok(await p.locator('[data-mold-rebuild]').isVisible(), 'U156: nabídka Přestavět tento rám');
  await typeTab('Deska A (pevná)', '60');
  await p.locator('[data-mold-rebuild]').click(); await idle(); await p.waitForTimeout(2500);
  d = await doc();
  ok(d.kind === 'assembly' && d.generator?.params?.aPlate === 60 && d.components.length === 26, 'U156: rám přestavěn ve stejné záložce');
  await p.screenshot({ path: S + 'u156-ram.png' });

  ok(errs.length === 0, 'bez chyb stránky ' + errs.join(' | '));
  await b.close();
})().catch(async (e) => { console.log('FAIL: výjimka ' + e.message); process.exitCode = 1; process.exit(1); });
