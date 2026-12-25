// Noční oprava 24. 12. (stopa gui) – Q26-15: pomocná rovina / osa / bod vložené z GUI, PC (1440×900) i telefon (390×844).
//  První hlášení z prohlížeče: Rovina / Osa / Bod se po vložení hned nepostavily (✗ feature.failed) a GUI to nahlásilo jako
//  chybu MNCADu. Zkouška prochází KAŽDÝ způsob zadání z formuláře skutečným klikáním (pás karet → formulář → výběr v modelu):
//   PRAZDNY   prázdný díl: Rovina, Osa, Bod se postaví hned (bod = počátek); způsob s odkazem bez tělesa = výzva, ne chyba
//   ROVINA    13 způsobů (ručně, základní, od plochy, 3 body, bod + přímka, bod + normála, pod úhlem, střední, tečná k válci,
//             kolmá na křivku, dvě hrany, od pomocné roviny, vlastní)
//   OSA       7 způsobů (globální, hrana, válcová plocha, 2 body, normála pomocné roviny, průsečnice rovin, pomocná osa)
//   BOD       počátek, vrchol, střed hrany, střed plochy, souřadnice, střed mezi dvěma body
//   PREDVYBER vybraná plocha → Rovina na ploše; vybraná hrana → Osa hranou; vybraný vrchol → Bod ve vrcholu
//   OK        rozepsaný prvek bez výběru: stav „Doplňte výběr“, OK ho neuloží, Storno ho odstraní
//  U každého způsobu: po přepnutí (před výběrem) je stav „missing“ – ne chyba – a NIC se nehlásí; po výběru stav „ok“,
//  po OK je prvek v historii ✓. Na telefonu se formulář při čekání na klik sbalí (model je vidět a jde na něj klepnout).
//  Za celou zkoušku nesmí odejít žádné hlášení feature.failed. Syntetická geometrie (kvádr s válcovým nálitkem), neutrální
//  názvy; požadavky mimo testovaný server se zahodí (*.supabase.co zvlášť počítané), hlášení jdou na místní náhradu.
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w26-gui-datum.e2e.cjs <složka>   (ONLY=tel-rovina … jen část)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-gui-datum').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-gui-datum: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const PC = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const net = { reports: [], supabase: 0 };
async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => { net.supabase++; return r.abort(); });
  await ctx.route('**/__mncad_report', (r) => { try { net.reports.push(JSON.parse(r.request().postData() || '{}').p_report || {}); } catch { net.reports.push({}); } return r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }); });
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  for (let i = 0; i < 10; i++) {
    const cont = p.getByRole('button', { name: /Pokračovat v práci|Continue working|Weiter arbeiten/ }).first();
    if (!(await cont.isVisible().catch(() => false))) break;
    await cont.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(1200);
  }
  return p;
}
const idle = async (p) => { await p.waitForTimeout(250); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(450); };
const run = async (p, t) => { const r = String(await p.evaluate((t) => window.mncad.run(t), t)); await idle(p); return r; };
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());
const failedReports = () => net.reports.filter((r) => r.code === 'feature.failed').length;
const step = async (name, p, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
  // úklid: rozepsaný formulář / čekání na klik nesmí přetéct do dalšího kroku
  for (let i = 0; i < 3 && (await p.locator('[data-form-status]').first().isVisible().catch(() => false)); i++) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(400); }
};

// ---------- geometrie zkušebního dílu: kvádr 60×40×20 s válcovým nálitkem Ø16×15 uprostřed horní plochy ----------
const PART = {
  app: 'mnastrojarna-cad', version: 2, name: 'Zkouska', material: 'ocel',
  features: [
    { id: 'kv', name: 'Kvádr 1', type: 'box', size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'na', name: 'Válec 1', type: 'cylinder', radius: 8, height: 15, position: [30, 20, 20], axis: 'Z', mode: 'add' },
  ],
};
const near = (a, b, t = 0.6) => Math.abs(a - b) <= t;
/** popis entit, které zkouška vybírá (podle bodu na entitě ve světě) */
const WANT = {
  face: {
    top: (q) => near(q[2], 20) && Math.hypot(q[0] - 30, q[1] - 20) > 8.5, // horní plocha kvádru (mezikruží kolem nálitku)
    right: (q) => near(q[0], 60), // boční plocha X = 60
    front: (q) => near(q[1], 0), // boční plocha Y = 0
    capTop: (q) => near(q[2], 35), // čelo nálitku
    cyl: (q) => q[2] > 21 && q[2] < 34 && near(Math.hypot(q[0] - 30, q[1] - 20), 8, 0.4), // válcová plocha nálitku
  },
  edge: {
    topFront: (q) => near(q[1], 0) && near(q[2], 20) && q[0] > 5 && q[0] < 55, // hrana Y = 0, Z = 20 (podél X)
    topRight: (q) => near(q[0], 60) && near(q[2], 20) && q[1] > 5 && q[1] < 35, // hrana X = 60, Z = 20 (podél Y)
    vert: (q) => near(q[0], 60) && near(q[1], 0) && q[2] > 3 && q[2] < 17, // svislá hrana v rohu X = 60, Y = 0
  },
  vertex: {
    a: (q) => near(q[0], 60) && near(q[1], 0) && near(q[2], 20),
    b: (q) => near(q[0], 60) && near(q[1], 40) && near(q[2], 20),
    c: (q) => near(q[0], 0) && near(q[1], 0) && near(q[2], 20),
    d: (q) => near(q[0], 60) && near(q[1], 0) && near(q[2], 0),
  },
};
/** kde kliknout na entitu `kind`/`name` – hledá index podle bodu na entitě; ověřeno týmž výběrem jako klik (screenOf) */
async function locate(p, kind, name) {
  const hits = await p.evaluate((kind) => {
    const out = [];
    for (let i = 0; i < 40; i++) { const h = window.mncadTest.screenOf(null, kind, i); if (h) out.push({ i, x: h.x, y: h.y, p: h.p }); }
    return out;
  }, kind);
  return hits.find((h) => WANT[kind][name](h.p)) || null;
}
const tapAt = (p, tel, x, y) => (tel ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));

// ---------- formulář ----------
const formStatus = async (p) => {
  const el = p.locator('[data-form-status]').first();
  return { state: await el.getAttribute('data-form-status').catch(() => null), text: ((await el.textContent().catch(() => '')) || '').trim() };
};
const ribbon = async (p, name) => {
  const btn = p.getByRole('button', { name: new RegExp(`^${name}$`) }).first();
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  await btn.click();
  await idle(p);
};
const kindSelect = (p, marker) => p.locator('aside select').filter({ has: p.locator(`option[value="${marker}"]`) }).first();
const refButton = (p, label) => p.locator(`xpath=//aside//span[normalize-space(text())=${JSON.stringify(label)}]/following-sibling::div[1]//button[1]`).first();
const refMore = (p, label) => p.locator(`xpath=//aside//span[normalize-space(text())=${JSON.stringify(label)}]/following-sibling::div[1]//button[last()]`).first();
/** klik na pole odkazu a pak na entitu v modelu; na telefonu se formulář při čekání sbalí */
async function pickInto(p, tel, tag, label, kind, name) {
  const b = refButton(p, label);
  await b.scrollIntoViewIfNeeded().catch(() => {});
  await b.click();
  await p.waitForTimeout(500);
  if (tel) {
    const peek = p.locator('[data-pick-peek]');
    const box = await p.locator('aside[data-bottom-sheet]').first().boundingBox().catch(() => null);
    ok((await peek.isVisible().catch(() => false)) && !!box && box.height < 844 * 0.3, `${tag} telefon: při čekání na klik se formulář sbalí (výška listu ${box ? Math.round(box.height) : '?'} px), model je vidět – „${label}“`);
  }
  const h = await locate(p, kind, name);
  if (!h) { ok(false, `${tag} entita ${kind}/${name} není na obrazovce k vybrání (pole „${label}“)`); await p.keyboard.press('Escape'); return false; }
  await tapAt(p, tel, h.x, h.y);
  await idle(p);
  return true;
}
/** volba z nabídky „⋯“ pole odkazu (další způsoby zadání bodu) */
async function menuInto(p, label, entry) {
  const b = refMore(p, label);
  await b.scrollIntoViewIfNeeded().catch(() => {});
  await b.click();
  await p.waitForTimeout(400);
  await p.locator('div.fixed button').filter({ hasText: entry }).first().click();
  await p.waitForTimeout(500);
}
async function pickNow(p, tel, tag, kind, name) {
  const h = await locate(p, kind, name);
  if (!h) { ok(false, `${tag} entita ${kind}/${name} není na obrazovce k vybrání`); await p.keyboard.press('Escape'); return false; }
  await tapAt(p, tel, h.x, h.y);
  await idle(p);
  return true;
}
const clickOk = async (p) => { await p.locator('aside button', { hasText: /^\s*OK\s*$/ }).last().click(); await idle(p); await p.waitForTimeout(400); await idle(p); };
const lastFeature = async (p, type) => { const d = await getDoc(p); return [...d.features].reverse().find((f) => f.type === type) || null; };
const featureLine = async (p, id) => String(await p.evaluate(() => window.mncad.status())).split('\n').find((l) => l.includes(`id ${id}]`)) || '';

/**
 * Jeden způsob zadání: tlačítko pásu → přepnout způsob → (před výběrem: výzva, žádná chyba, žádné hlášení) → vyplnit →
 * stav ok → OK → prvek v historii ✓ se správným druhem.
 */
async function variant(p, tel, tag, o) {
  await step(`${tag}-${o.id}`, p, async () => {
    const reportsBefore = failedReports();
    await ribbon(p, o.button);
    if (o.kind) {
      await kindSelect(p, o.marker).selectOption(o.kind);
      await idle(p);
    }
    if (o.needsPick) {
      const s = await formStatus(p);
      ok(s.state === 'missing' && /Doplňte výběr/.test(s.text) && /pole „|v seznamu zvolte/.test(s.text), `${tag} ${o.name}: před výběrem výzva, co doplnit (stav ${s.state}) – „${s.text.slice(0, 110)}“`);
      await p.waitForTimeout(700);
      ok(failedReports() === reportsBefore, `${tag} ${o.name}: rozepsaný prvek bez výběru se nehlásí jako chyba (hlášení feature.failed ${failedReports() - reportsBefore})`);
    }
    if (o.fill) await o.fill();
    await idle(p);
    const s2 = await formStatus(p);
    ok(s2.state === 'ok', `${tag} ${o.name}: po zadání se prvek postaví (stav formuláře ${s2.state}${s2.state === 'ok' ? '' : ` – „${s2.text.slice(0, 140)}“`})`);
    await clickOk(p);
    const f = await lastFeature(p, o.type);
    const line = f ? await featureLine(p, f.id) : '';
    const kindNow = !f ? '?' : o.type === 'datum' ? (f.planeDef ? f.planeDef.kind : 'none') : o.type === 'datumAxis' ? f.def.kind : f.ref.kind + (f.ref.op ? ':' + f.ref.op : '');
    ok(!!f && / ✓ /.test(line) && (!o.expect || o.expect === kindNow), `${tag} ${o.name}: po OK je prvek v historii ✓ (způsob ${kindNow}) – ${line.trim().slice(0, 90)}`);
    ok(!(await p.locator('[data-form-status]').first().isVisible().catch(() => false)), `${tag} ${o.name}: formulář se po OK zavřel`);
  });
}

async function emptyFlow(p, tel, tag) {
  await run(p, 'nový díl "Prazdny"');
  for (const [button, type, what] of [['Rovina', 'datum', 'rovina'], ['Osa', 'datumAxis', 'osa'], ['Bod', 'datumPoint', 'bod']]) {
    await step(`${tag}-prazdny-${type}`, p, async () => {
      const before = failedReports();
      await ribbon(p, button);
      const s = await formStatus(p);
      const f = await lastFeature(p, type);
      const line = f ? await featureLine(p, f.id) : '';
      ok(s.state === 'ok' && / ✓ /.test(line), `${tag} prázdný díl: ${what} se po vložení hned postaví (stav ${s.state}) – ${line.trim().slice(0, 80)}`);
      await p.waitForTimeout(900);
      ok(failedReports() === before, `${tag} prázdný díl: vložení (${what}) nevyvolá hlášení feature.failed`);
      await clickOk(p);
      ok(/ ✓ /.test(await featureLine(p, f.id)), `${tag} prázdný díl: ${what} po OK zůstane v historii ✓`);
    });
  }
  await step(`${tag}-prazdny-bez-telesa`, p, async () => {
    const before = failedReports();
    await ribbon(p, 'Rovina');
    await kindSelect(p, 'threePoints').selectOption('face');
    await idle(p);
    const s = await formStatus(p);
    ok(s.state === 'missing' && /potřebuje těleso/.test(s.text) && /zvolte jiný způsob/.test(s.text), `${tag} prázdný díl: rovina od plochy bez tělesa – hláška říká, co udělat („${s.text.slice(0, 120)}“)`);
    // OK prvek bez výběru neuloží
    await p.locator('aside button', { hasText: /^\s*OK\s*$/ }).last().click({ force: true }); // tlačítko je aria-disabled
    await p.waitForTimeout(700);
    ok(await p.locator('[data-form-status]').first().isVisible(), `${tag} OK bez výběru formulář nezavře (nefunkční prvek se neuloží)`);
    await p.waitForTimeout(600);
    ok(failedReports() === before, `${tag} prázdný díl: rozepsaná rovina bez výběru se nehlásí`);
    const n = (await getDoc(p)).features.length;
    await p.locator('aside button', { hasText: /^\s*Storno\s*$/ }).last().click();
    await idle(p);
    ok((await getDoc(p)).features.length === n - 1, `${tag} Storno rozepsaný prvek odstraní (${n} → ${(await getDoc(p)).features.length} prvků)`);
  });
}

async function partFlow(p, tel, tag) {
  await run(p, 'nový díl "Zkouska"');
  await p.evaluate((d) => window.mncad.setDocument(d), PART);
  await idle(p);
  // celý díl do okna (klávesa F = Přizpůsobit) – na úzkém displeji by rohy kvádru jinak ležely mimo obrazovku
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.keyboard.press('f');
  await p.waitForTimeout(900);
  const st = String(await p.evaluate(() => window.mncad.status()));
  ok(/prvků 2 \(2 ✓/.test(st), `${tag} zkušební díl (kvádr + válcový nálitek) postaven`);
  const R = (id, name, kind, fill, expect) => ({ id: `rovina-${id}`, button: 'Rovina', type: 'datum', marker: 'threePoints', name: `rovina „${name}“`, kind, needsPick: !!fill && kind !== 'pointNormal0', fill, expect: expect || kind });
  const pick = (label, kind, name) => pickInto(p, tel, tag, label, kind, name);

  // ---------- pomocná rovina: každý způsob ----------
  await variant(p, tel, tag, { id: 'rovina-rucne', button: 'Rovina', type: 'datum', name: 'rovina „ručně“ (výchozí)', expect: 'none' });
  await variant(p, tel, tag, { ...R('zakladni', 'základní rovina + odsazení', 'base'), needsPick: false });
  await variant(p, tel, tag, R('plocha', 'rovnoběžně s plochou', 'face', () => pick('Plocha / pomocná rovina', 'face', 'top')));
  await variant(p, tel, tag, R('3body', 'třemi body', 'threePoints', async () => { await pick('1. bod', 'vertex', 'a'); await pick('2. bod (směr X)', 'vertex', 'b'); await pick('3. bod', 'vertex', 'c'); }));
  await variant(p, tel, tag, R('bod-primka', 'bod + přímka', 'pointLine', async () => { await pick('Bod', 'vertex', 'b'); await pick('Přímka (hrana)', 'edge', 'topFront'); }));
  await variant(p, tel, tag, R('bod-normala', 'bod + normála', 'pointNormal', () => pick('Bod', 'vertex', 'a')));
  await variant(p, tel, tag, R('uhel', 'pod úhlem k ploše', 'angle', async () => { await pick('Plocha (výchozí)', 'face', 'top'); await pick('Hrana (osa otáčení)', 'edge', 'topFront'); }));
  await variant(p, tel, tag, R('stredni', 'střední rovina', 'mid', async () => { await pick('1. plocha', 'face', 'top'); await pick('2. plocha', 'face', 'capTop'); }));
  await variant(p, tel, tag, R('tecna', 'tečná k válci', 'tangentCyl', async () => { await pick('Válcová plocha', 'face', 'cyl'); await pick('Rovnoběžně s plochou', 'face', 'right'); }));
  await variant(p, tel, tag, R('kolma', 'kolmá na křivku', 'normalToCurve', async () => { await pick('Křivka (hrana)', 'edge', 'topFront'); await pick('Bod na křivce', 'vertex', 'a'); }));
  await variant(p, tel, tag, R('2hrany', 'dvěma hranami', 'twoEdges', async () => { await pick('1. hrana', 'edge', 'topFront'); await pick('2. hrana', 'edge', 'topRight'); }));
  await variant(p, tel, tag, R('od-roviny', 'odsazená od pomocné roviny', 'datum', async () => {
    const sel = p.locator('aside select').filter({ has: p.locator('option', { hasText: /vyberte pomocnou rovinu/ }) }).first();
    await sel.selectOption({ index: 1 });
  }));
  await variant(p, tel, tag, { ...R('vlastni', 'vlastní (počátek, normála, osa X)', 'custom'), needsPick: false });

  // ---------- pomocná osa: každý způsob ----------
  const A = (id, name, kind, fill) => ({ id: `osa-${id}`, button: 'Osa', type: 'datumAxis', marker: 'twoPlanes', name: `osa „${name}“`, kind, needsPick: !!fill, fill, expect: kind });
  await variant(p, tel, tag, { id: 'osa-globalni', button: 'Osa', type: 'datumAxis', name: 'osa „globální Z“ (výchozí)', expect: 'global' });
  await variant(p, tel, tag, A('hrana', 'přímá hrana', 'edge', () => pick('Přímá hrana', 'edge', 'vert')));
  await variant(p, tel, tag, A('valec', 'osa válcové plochy', 'cylFace', () => pick('Válcová / kuželová plocha', 'face', 'cyl')));
  await variant(p, tel, tag, A('2body', 'dvěma body', 'twoPoints', async () => { await pick('První bod', 'vertex', 'a'); await pick('Druhý bod', 'vertex', 'b'); }));
  await variant(p, tel, tag, A('normala-roviny', 'normála pomocné roviny', 'datum', async () => {
    await p.locator('aside select').filter({ has: p.locator('option', { hasText: /pomocná rovina —/ }) }).first().selectOption({ index: 1 });
  }));
  await variant(p, tel, tag, A('prusecnice', 'průsečnice dvou rovin', 'twoPlanes', async () => { await pick('1. rovina (plocha / pomocná rovina)', 'face', 'top'); await pick('2. rovina (plocha / pomocná rovina)', 'face', 'right'); }));
  await variant(p, tel, tag, A('pomocna-osa', 'jiná pomocná osa', 'datumAxis', async () => {
    await p.locator('aside select').filter({ has: p.locator('option', { hasText: /pomocná osa —/ }) }).first().selectOption({ index: 1 });
  }));

  // ---------- pomocný bod: způsoby zadání ----------
  const B = (id, name, fill, expect) => ({ id: `bod-${id}`, button: 'Bod', type: 'datumPoint', name: `bod „${name}“`, needsPick: false, fill, expect });
  await variant(p, tel, tag, B('pocatek', 'počátek souřadnic (výchozí)', null, 'csys'));
  await variant(p, tel, tag, B('vrchol', 'vrchol', () => pick('Bod', 'vertex', 'a'), 'vertex'));
  await variant(p, tel, tag, B('stred-hrany', 'střed hrany', async () => { await menuInto(p, 'Bod', /^Střed hrany/); await pickNow(p, tel, tag, 'edge', 'topFront'); }, 'edge'));
  await variant(p, tel, tag, B('stred-plochy', 'střed plochy', async () => { await menuInto(p, 'Bod', /^Střed plochy/); await pickNow(p, tel, tag, 'face', 'top'); }, 'face'));
  await variant(p, tel, tag, B('souradnice', 'souřadnice', async () => {
    await p.locator('xpath=//aside//span[normalize-space(text())="Bod"]/following-sibling::div[1]//button[@title="Zadat souřadnice"]').first().click();
    const inp = p.locator('aside input[placeholder^="X; Y; Z"]').first();
    await inp.fill('10; 20; 5');
    await inp.press('Enter');
  }, 'xyz'));
  await variant(p, tel, tag, B('stred-2-bodu', 'střed mezi dvěma body', async () => { await menuInto(p, 'Bod', /^Střed mezi dvěma body/); await pickNow(p, tel, tag, 'vertex', 'a'); await pickNow(p, tel, tag, 'vertex', 'b'); }, 'derived:mid'));

  // ---------- předvýběr v modelu určí prvek ----------
  const pre = async (id, button, type, kind, name, expect) => {
    await step(`${tag}-predvyber-${id}`, p, async () => {
      const h = await locate(p, kind, name);
      if (!h) return ok(false, `${tag} předvýběr: entita ${kind}/${name} není vidět`);
      const key = `${{ face: 'F', edge: 'E', vertex: 'V' }[kind]}${h.i + 1}`;
      await p.evaluate((k) => window.mncad.select([k]), key);
      await p.waitForTimeout(300);
      await ribbon(p, button);
      await p.waitForTimeout(900);
      await idle(p);
      const f = await lastFeature(p, type);
      const got = !f ? '?' : type === 'datum' ? (f.planeDef ? `${f.planeDef.kind}:${f.planeDef.ref ? f.planeDef.ref.index : ''}` : 'none') : type === 'datumAxis' ? `${f.def.kind}:${f.def.ref ? f.def.ref.index : ''}` : `${f.ref.kind}:${f.ref.index}`;
      const s = await formStatus(p);
      ok(got === `${expect}:${h.i}` && s.state === 'ok', `${tag} předvýběr ${key} → ${button}: prvek vznikne z výběru (${got}, stav ${s.state})`);
      await clickOk(p);
      ok(/ ✓ /.test(await featureLine(p, f.id)), `${tag} předvýběr ${key} → ${button}: po OK ✓`);
      await p.evaluate(() => window.mncad.clearSelection());
    });
  };
  await pre('plocha', 'Rovina', 'datum', 'face', 'top', 'face');
  await pre('hrana', 'Osa', 'datumAxis', 'edge', 'vert', 'edge');
  await pre('valec', 'Osa', 'datumAxis', 'face', 'cyl', 'cylFace');
  await pre('vrchol', 'Bod', 'datumPoint', 'vertex', 'a', 'vertex');

  await step(`${tag}-souhrn`, p, async () => {
    const st2 = String(await p.evaluate(() => window.mncad.status()));
    const m = /prvků (\d+) \((\d+) ✓, (\d+) ✗\)/.exec(st2);
    ok(!!m && m[3] === '0' && Number(m[1]) >= 30, `${tag} díl po všech způsobech: ${m ? `${m[1]} prvků, ${m[2]} ✓, ${m[3]} ✗` : st2.split('\n')[0]}`);
  });
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [tag, opts] of [['pc', PC], ['tel', PHONE]]) {
    if (ONLY && !ONLY.test(tag) && !new RegExp(`^${tag}`).test(ONLY.source)) continue;
    const tel = tag === 'tel';
    const ctx = await ctxOf(b, opts);
    const p = await openCad(ctx);
    await emptyFlow(p, tel, tag);
    await partFlow(p, tel, tag);
    await p.waitForTimeout(6000); // hlášení se odesílají se zpožděním – počkat, ať se žádné neztratí z počtu
    ok(p.errs.length === 0, `${tag} bez chyb stránky${p.errs.length ? ': ' + p.errs[0] : ''}`);
    await p.screenshot({ path: `${S}${tag}-konec.png` }).catch(() => {});
    await ctx.close();
  }
  ok(failedReports() === 0, `za celou zkoušku neodešlo žádné hlášení feature.failed (odesláno ${failedReports()}; všech hlášení ${net.reports.length})`);
  ok(net.supabase === 0, `žádný požadavek na *.supabase.co (zachyceno ${net.supabase})`);
  await b.close();
})();
