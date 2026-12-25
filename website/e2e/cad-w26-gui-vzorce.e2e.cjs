// Noční oprava 24. 12. (stopa gui) – M26-04: vzorce v číselných polích, PC (1440×900) i telefon (390×844).
//  Požadavek majitele: každé číselné pole přijme vzorec a po Enter ho vyhodnotí (15-5 → 10, 2*12,5 → 25, (40-2)/2 → 19);
//  chybný vzorec ukáže srozumitelnou hlášku a zadání NEsmaže. Zkouška (skutečným psaním do polí):
//   POMOCNE   panely pomocných prvků – Rovina „Velikost zobrazení“, „Odsazení“ základní roviny, Osa „Délka zobrazení“
//   PRVEK     parametr prvku (rozměr kvádru ve formuláři)
//   KOTA      kóta skici (pole „Hodnota kóty“ po poklepání na kótu)
//   DIALOG    dialog s číslem („Poloha na hraně (%)“ u pomocného bodu)
//   pole, která vzorec dřív neuměla:
//   REZ       číslo plochy v panelu Řez modelem (2+1 → plocha 3)
//   FUNKCNI   funkční rozměry Chytrých kót ve výkrese (seznam, položky vzorcem) + dotaz na uložení (jmenovitý rozměr)
//   HLASENI   číselná pole formuláře hlášení (/cad/report) – jen vyplnění, formulář se NEodesílá
//  U každé skupiny i chybný vzorec („15-“): hláška u pole, zadání zůstane, hodnota se nezmění.
//  Syntetická geometrie, neutrální názvy; požadavky mimo testovaný server se zahodí (*.supabase.co počítané zvlášť).
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w26-gui-vzorce.e2e.cjs <složka>   (ONLY=tel-rez … jen část)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-gui-vzorce').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-gui-vzorce: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const PC = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const net = { reports: 0, supabase: 0 };
async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => { net.supabase++; return r.abort(); });
  await ctx.route('**/__mncad_report', (r) => { net.reports++; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }); });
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
const step = async (name, p, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
  for (let i = 0; i < 3 && (await p.locator('[data-form-status]').first().isVisible().catch(() => false)); i++) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(400); }
};
/** hláška společného číselného pole (NumField): plovoucí [data-num-error] */
const numErr = (p) => p.evaluate(() => { const e = [...document.querySelectorAll('[data-num-error]')].find((x) => x.getBoundingClientRect().width > 0); return e ? e.textContent : ''; });
async function typeIn(p, loc, text, how = 'Enter') {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await loc.click({ clickCount: 3 });
  await loc.fill(text);
  await loc.press(how === 'Enter' ? 'Enter' : 'Tab');
  await p.waitForTimeout(600);
}
/** pole formuláře prvku podle popisku (label → input) */
const fieldByLabel = (p, label) => p.locator(`xpath=//aside//label[.//span[normalize-space(text())=${JSON.stringify(label)}]]//input`).first();
const ribbon = async (p, name) => { const b = p.getByRole('button', { name: new RegExp(`^${name}$`) }).first(); await b.scrollIntoViewIfNeeded().catch(() => {}); await b.click(); await idle(p); };
const clickOk = async (p) => { await p.locator('aside button', { hasText: /^\s*OK\s*$/ }).last().click(); await idle(p); await p.waitForTimeout(300); await idle(p); };
/** úzký displej: správce historie otevřený kvůli řádku prvku zase zavřít (jinak zakrývá model) */
const closeTree = async (p, id) => {
  const btn = p.getByRole('button', { name: 'Správce historie', exact: true }).first();
  if ((await btn.isVisible().catch(() => false)) && (await p.locator(`[data-feature-row="${id}"]`).first().isVisible().catch(() => false))) { await btn.click().catch(() => {}); await p.waitForTimeout(400); }
};
const last = async (p, type) => { const d = await getDoc(p); return [...d.features].reverse().find((f) => f.type === type) || null; };

async function helperPanels(p, tag) {
  await step(`${tag}-pomocne`, p, async () => {
    await run(p, 'nový díl "Vzorce"\nkvádr 60 40 20');
    await ribbon(p, 'Rovina');
    const size = fieldByLabel(p, 'Velikost zobrazení');
    await typeIn(p, size, '15-5'); await idle(p);
    ok((await size.inputValue()) === '10' && (await last(p, 'datum')).size === 10, `${tag} Rovina → Velikost zobrazení: „15-5“ + Enter → ${await size.inputValue()} (model ${(await last(p, 'datum')).size})`);
    await typeIn(p, size, '2*12,5', 'Tab'); await idle(p);
    ok((await size.inputValue()) === '25' && (await last(p, 'datum')).size === 25, `${tag} Rovina → Velikost zobrazení: „2*12,5“ + opuštění pole → ${await size.inputValue()}`);
    await typeIn(p, size, '15-'); await idle(p);
    const e = await numErr(p);
    ok((await size.inputValue()) === '15-' && /Vzorec „15-“ nelze vyhodnotit/.test(e) && (await last(p, 'datum')).size === 25, `${tag} Rovina → chybný vzorec „15-“: zadání zůstane, hláška „${e.slice(0, 70)}“, model beze změny`);
    await typeIn(p, size, '(40-2)/2'); await idle(p);
    ok((await size.inputValue()) === '19' && !(await numErr(p)), `${tag} Rovina → po opravě „(40-2)/2“ → ${await size.inputValue()}, hláška zmizí`);
    // způsob „základní rovina + odsazení“ – pole Odsazení uvnitř definice roviny
    await p.locator('aside select').filter({ has: p.locator('option[value="threePoints"]') }).first().selectOption('base');
    await idle(p);
    const off = fieldByLabel(p, 'Odsazení');
    await typeIn(p, off, '(40-2)/2'); await idle(p);
    const f = await last(p, 'datum');
    ok((await off.inputValue()) === '19' && f.planeDef.offset === 19, `${tag} Rovina (základní) → Odsazení: „(40-2)/2“ → ${await off.inputValue()} (model ${f.planeDef.offset})`);
    await typeIn(p, off, '2**3'); await idle(p);
    const e2 = await numErr(p);
    ok((await off.inputValue()) === '2**3' && e2.length > 10 && (await last(p, 'datum')).planeDef.offset === 19, `${tag} Rovina → Odsazení chybný vzorec: zadání zůstane, hláška „${e2.slice(0, 60)}“`);
    await typeIn(p, off, '19');
    await clickOk(p);
    await ribbon(p, 'Osa');
    const len = fieldByLabel(p, 'Délka zobrazení');
    await typeIn(p, len, '2*12,5'); await idle(p);
    ok((await len.inputValue()) === '25' && (await last(p, 'datumAxis')).length === 25, `${tag} Osa → Délka zobrazení: „2*12,5“ → ${await len.inputValue()}`);
    await typeIn(p, len, 'abc+1'); await idle(p);
    const e3 = await numErr(p);
    ok((await len.inputValue()) === 'abc+1' && /abc/.test(e3) && (await last(p, 'datumAxis')).length === 25, `${tag} Osa → neznámá proměnná: zadání zůstane, hláška „${e3.slice(0, 70)}“`);
    await typeIn(p, len, '25');
    await clickOk(p);
  });
}

async function featureParam(p, tag) {
  await step(`${tag}-prvek`, p, async () => {
    await run(p, 'nový díl "Parametr"\nkvádr 100 60 10');
    const box = (await getDoc(p)).features.find((f) => f.type === 'box');
    const row = p.locator(`[data-feature-row="${box.id}"]`).first();
    if (!(await row.isVisible().catch(() => false))) { await p.getByRole('button', { name: 'Správce historie', exact: true }).first().click().catch(() => {}); await p.waitForTimeout(600); }
    await row.click(); await p.waitForTimeout(900);
    if (!(await p.locator('[data-form-status]').first().isVisible().catch(() => false))) {
      await row.click({ button: 'right' }); await p.waitForTimeout(300);
      await p.getByRole('button', { name: /^Upravit/ }).first().click().catch(() => {});
      await p.waitForTimeout(900);
    }
    const f = p.locator('aside input').filter({ hasNot: p.locator('[type=checkbox]') });
    const idx = await f.evaluateAll((els) => els.findIndex((x) => x.value === '100'));
    ok(idx >= 0, `${tag} formulář kvádru otevřen (pole s hodnotou 100)`);
    const len = f.nth(idx);
    await typeIn(p, len, '15-5'); await idle(p);
    ok(JSON.stringify((await getDoc(p)).features.find((x) => x.id === box.id).size).includes('10,60'), `${tag} parametr prvku: „15-5“ + Enter → ${await len.inputValue()} (rozměry ${JSON.stringify((await getDoc(p)).features.find((x) => x.id === box.id).size)})`);
    await typeIn(p, len, '15-'); await idle(p);
    const e = await numErr(p);
    ok((await len.inputValue()) === '15-' && /nelze vyhodnotit/.test(e), `${tag} parametr prvku: chybný vzorec zůstane v poli s hláškou „${e.slice(0, 60)}“`);
    await typeIn(p, len, '2*12,5'); await idle(p);
    ok((await getDoc(p)).features.find((x) => x.id === box.id).size[0] === 25, `${tag} parametr prvku: „2*12,5“ → 25`);
    await clickOk(p);
    await closeTree(p, box.id);
  });
}

async function sketchDim(p, tel, tag) {
  await step(`${tag}-kota`, p, async () => {
    await run(p, 'nový díl "Skicovy"\nskica XY\nobdélník 40 20\nkóta délka e1.s0 40');
    const sk = (await getDoc(p)).features.find((f) => f.type === 'sketch');
    const row = p.locator(`[data-feature-row="${sk.id}"]`).first();
    if (!(await row.isVisible().catch(() => false))) { await p.getByRole('button', { name: 'Správce historie', exact: true }).first().click().catch(() => {}); await p.waitForTimeout(600); }
    await row.dblclick(); await p.waitForTimeout(1800);
    await closeTree(p, sk.id);
    await p.waitForTimeout(600);
    const dimValue = async () => (await getDoc(p)).features.find((f) => f.id === sk.id).dims[0].value;
    const ask = p.locator('input.w-24.font-mono').first();
    const openAsk = async () => {
      const tx = p.locator('svg text', { hasText: /^\d+(,\d+)?$/ }).first();
      const bb = await tx.boundingBox();
      const [x, y] = [bb.x + bb.width / 2, bb.y + bb.height / 2];
      if (tel) {
        // dotyk: dlouhý stisk kóty → nabídka → Upravit hodnotu…
        await p.touchscreen.tap(x, y); await p.waitForTimeout(150); await p.touchscreen.tap(x, y); await p.waitForTimeout(600);
        if (!(await ask.isVisible().catch(() => false))) { await p.mouse.dblclick(x, y); await p.waitForTimeout(600); }
      } else await p.mouse.dblclick(x, y);
      await ask.waitFor({ timeout: 8000 });
    };
    await openAsk();
    await ask.fill('2*12,5'); await ask.press('Enter'); await idle(p);
    ok((await dimValue()) === 25, `${tag} kóta skici: „2*12,5“ + Enter → ${await dimValue()}`);
    await openAsk();
    await ask.fill('15-'); await ask.press('Enter'); await p.waitForTimeout(600);
    const boxText = await ask.evaluate((el) => el.parentElement.textContent || '');
    const titleErr = await p.evaluate(() => [...document.querySelectorAll('div.absolute.z-20 *')].map((x) => x.textContent).join(' '));
    ok((await ask.isVisible()) && (await ask.inputValue()) === '15-' && /nelze vyhodnotit/.test(boxText + titleErr) && (await dimValue()) === 25, `${tag} kóta skici: chybný vzorec „15-“ – pole zůstane otevřené se zadáním a hláškou, kóta beze změny (${await dimValue()})`);
    await ask.fill('(40-2)/2'); await ask.press('Enter'); await idle(p);
    ok((await dimValue()) === 19, `${tag} kóta skici: po opravě „(40-2)/2“ → ${await dimValue()}`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  });
}

async function dialogNumber(p, tel, tag) {
  await step(`${tag}-dialog`, p, async () => {
    await run(p, 'nový díl "Dialog"\nkvádr 60 40 20');
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('f'); await p.waitForTimeout(800);
    await ribbon(p, 'Bod');
    const more = p.locator('xpath=//aside//span[normalize-space(text())="Bod"]/following-sibling::div[1]//button[last()]').first();
    await more.click(); await p.waitForTimeout(400);
    await p.locator('div.fixed button').filter({ hasText: /^Bod na hraně v % délky/ }).first().click();
    await p.waitForTimeout(600);
    const hit = await p.evaluate(() => { for (let i = 0; i < 20; i++) { const h = window.mncadTest.screenOf(null, 'edge', i); if (h) return { i, x: h.x, y: h.y }; } return null; });
    if (!hit) return ok(false, `${tag} dialog: žádná hrana k vybrání`);
    if (tel) await p.touchscreen.tap(hit.x, hit.y); else await p.mouse.click(hit.x, hit.y);
    await p.waitForTimeout(900);
    const inp = p.locator('[data-ask="number"] [data-ask-input]').first();
    await inp.waitFor({ timeout: 8000 });
    await inp.fill('15-'); await inp.press('Enter'); await p.waitForTimeout(600);
    const t = (await p.locator('[data-ask-error]').first().textContent().catch(() => '')) || '';
    ok((await inp.isVisible()) && (await inp.inputValue()) === '15-' && t.length > 15, `${tag} dialog „Poloha na hraně (%)“: chybný vzorec – dialog zůstane, zadání zůstane, hláška „${t.slice(0, 80)}“`);
    await inp.fill('100/4'); await inp.press('Enter'); await idle(p);
    const f = await last(p, 'datumPoint');
    ok(!!f && f.ref.kind === 'edge' && f.ref.at && Math.abs(f.ref.at.t - 0.25) < 1e-9, `${tag} dialog: „100/4“ + Enter → bod ve 25 % hrany (${JSON.stringify(f && f.ref.at)})`);
    await clickOk(p);
  });
}

async function sectionFace(p, tag) {
  await step(`${tag}-rez`, p, async () => {
    await run(p, 'nový díl "Rez"\nkvádr 60 40 20');
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('x'); await p.waitForTimeout(700);
    const panel = p.locator('[data-section-controls]');
    await panel.waitFor({ timeout: 8000 });
    await p.locator('[data-section-tab="face"]').click(); await p.waitForTimeout(400);
    const inp = panel.locator('[data-section-face-input]');
    await inp.fill('2+'); await inp.press('Enter'); await p.waitForTimeout(500);
    const t = (await panel.textContent()) || '';
    ok((await inp.inputValue()) === '2+' && /nelze vyhodnotit/.test(t), `${tag} řez → číslo plochy: chybný vzorec „2+“ zůstane v poli, hláška pod polem`);
    await inp.fill('99'); await inp.press('Enter'); await p.waitForTimeout(500);
    ok((await inp.inputValue()) === '99' && /Zadejte číslo plochy 1–6/.test((await panel.textContent()) || ''), `${tag} řez → číslo plochy mimo rozsah: hláška s rozsahem 1–6, zadání zůstane`);
    await inp.fill('2+1'); await inp.press('Enter'); await p.waitForTimeout(700);
    const t2 = (await panel.textContent()) || '';
    ok((await inp.inputValue()) === '3' && /Rovina leží na ploše 3/.test(t2), `${tag} řez → číslo plochy: „2+1“ + Enter → plocha ${await inp.inputValue()} („${(/Rovina leží na ploše \d+/.exec(t2) || [''])[0]}“)`);
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.keyboard.press('x'); await p.waitForTimeout(500);
    ok(!(await panel.isVisible().catch(() => false)), `${tag} řez → panel zavřen`);
  });
}

async function drawingFields(p, tag) {
  await step(`${tag}-funkcni`, p, async () => {
    await run(p, 'nový díl "Vykresovy"\nkvádr 80 50 20\nvýkres A3 na šířku pohledy přední,horní');
    await p.locator('[data-drawing-workspace]').first().waitFor({ timeout: 30000 });
    await p.waitForTimeout(1500);
    const fun = p.locator('[data-functional]').first();
    if (!(await fun.isVisible().catch(() => false))) {
      // telefon: panel výkresu je za tlačítkem
      // (událostí – ve vývojovém režimu ho v rohu překrývá odznak vývojového serveru)
      await p.locator('[data-drawing-panel-open]').first().dispatchEvent('click');
      await p.waitForTimeout(700);
    }
    await fun.scrollIntoViewIfNeeded();
    await typeIn(p, fun, '15-5; 2*12,5; (40-2)/2'); await idle(p);
    ok((await fun.inputValue()) === '10; 25; 19', `${tag} výkres → Funkční rozměry: „15-5; 2*12,5; (40-2)/2“ + Enter → „${await fun.inputValue()}“`);
    await typeIn(p, fun, '80; 15-'); await p.waitForTimeout(400);
    const e = ((await p.locator('[data-functional-error]').first().textContent().catch(() => '')) || '');
    ok((await fun.inputValue()) === '80; 15-' && /Položka „15-“/.test(e), `${tag} výkres → Funkční rozměry: chybná položka – zadání zůstane, hláška „${e.slice(0, 70)}“ (dřív se položka mlčky vypustila)`);
    await typeIn(p, fun, '80; 100/2'); await idle(p);
    ok((await fun.inputValue()) === '80; 50' && !(await p.locator('[data-functional-error]').count()), `${tag} výkres → Funkční rozměry: po opravě „80; 100/2“ → „${await fun.inputValue()}“, hláška zmizí`);
    const fit = p.locator('[data-fit-size]').first();
    if (await fit.count()) {
      await fit.scrollIntoViewIfNeeded();
      await typeIn(p, fit, '2*12,5');
      const info = ((await p.locator('[data-fits-section]').first().textContent()) || '');
      ok((await fit.inputValue()) === '25' && /Ø25/.test(info), `${tag} výkres → dotaz na uložení: jmenovitý rozměr „2*12,5“ → ${await fit.inputValue()} (výsledek pro Ø25)`);
      await typeIn(p, fit, '15-');
      const info2 = ((await p.locator('[data-fits-section]').first().textContent()) || '');
      ok((await fit.inputValue()) === '15-' && /nelze vyhodnotit/.test(info2), `${tag} výkres → dotaz na uložení: chybný vzorec zůstane, místo výsledku hláška`);
    } else ok(false, `${tag} výkres → pole dotazu na uložení nenalezeno`);
  });
}

async function issueForm(ctx, tag) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  let posts = 0;
  p.on('request', (r) => { if (r.method() === 'POST') posts++; });
  try {
    await p.goto(BASE + '/cad/report', { waitUntil: 'networkidle', timeout: 300000 });
    const stepF = p.locator('[data-issue-number="step"]');
    const dur = p.locator('[data-issue-number="duration_ms"]');
    await stepF.waitFor({ timeout: 60000 });
    await p.waitForFunction(() => { const f = document.querySelector('fieldset'); return f && !f.disabled; }, null, { timeout: 30000 }).catch(() => {});
    await stepF.fill('15-5'); await stepF.press('Enter'); await p.waitForTimeout(400);
    ok((await stepF.inputValue()) === '10', `${tag} hlášení → číslo kroku: „15-5“ + Enter → ${await stepF.inputValue()} (Enter formulář neodešle)`);
    await dur.fill('2*60*1000'); await dur.press('Tab'); await p.waitForTimeout(400);
    ok((await dur.inputValue()) === '120000', `${tag} hlášení → doba v ms: „2*60*1000“ + opuštění pole → ${await dur.inputValue()}`);
    await stepF.fill('15-'); await stepF.press('Enter'); await p.waitForTimeout(400);
    const e = ((await p.locator('[data-issue-number-error="step"]').textContent().catch(() => '')) || '');
    ok((await stepF.inputValue()) === '15-' && /nelze vyhodnotit/.test(e), `${tag} hlášení → chybný vzorec: zadání zůstane, hláška u pole „${e.slice(0, 60)}“`);
    await stepF.fill('7/2'); await stepF.press('Tab'); await p.waitForTimeout(400);
    const e2 = ((await p.locator('[data-issue-number-error="step"]').textContent().catch(() => '')) || '');
    ok((await stepF.inputValue()) === '7/2' && /celé číslo/.test(e2), `${tag} hlášení → necelé číslo: hláška „${e2.slice(0, 50)}“, zadání zůstane`);
    await stepF.fill('6/2'); await stepF.press('Tab'); await p.waitForTimeout(400);
    ok((await stepF.inputValue()) === '3' && !(await p.locator('[data-issue-number-error="step"]').count()), `${tag} hlášení → po opravě „6/2“ → 3, hláška zmizí`);
    ok(posts === 0, `${tag} hlášení → formulář se při zkoušce neodeslal (POST ${posts})`);
  } catch (e) {
    ok(false, `${tag}-hlaseni: výjimka ${String((e && e.message) || e).split('\n')[0]}`);
    await p.screenshot({ path: S + tag + '-hlaseni-chyba.png' }).catch(() => {});
  }
  await p.close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [tag, opts] of [['pc', PC], ['tel', PHONE]]) {
    if (ONLY && !new RegExp(`^${tag}`).test(ONLY.source.replace(/^\^/, '')) && !ONLY.test(tag)) continue;
    const tel = tag === 'tel';
    const ctx = await ctxOf(b, opts);
    if (!ONLY || ONLY.test(`${tag}-hlaseni`)) await issueForm(ctx, tag);
    const p = await openCad(ctx);
    await helperPanels(p, tag);
    await featureParam(p, tag);
    await dialogNumber(p, tel, tag);
    await sectionFace(p, tag);
    await sketchDim(p, tel, tag);
    await drawingFields(p, tag);
    ok(p.errs.length === 0, `${tag} bez chyb stránky${p.errs.length ? ': ' + p.errs[0] : ''}`);
    await p.screenshot({ path: `${S}${tag}-konec.png` }).catch(() => {});
    await ctx.close();
  }
  ok(net.supabase === 0, `žádný požadavek na *.supabase.co (zachyceno ${net.supabase})`);
  await b.close();
})();
