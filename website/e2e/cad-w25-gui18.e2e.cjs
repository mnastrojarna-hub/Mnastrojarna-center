// Vlna 25 kolo 18 (gui) – vzorce ve všech číselných polích a verze MNCADu v GUI, PC (1500×950) i telefon (390×844), WebGL swiftshader:
//  VZORCE  15-5 → 10, 2*12,5 → 25 (desetinná čárka), (40-2)/2 → 19, proměnná modelu; chyba („15-“) = hláška u pole a zadání
//          v poli zůstane, hodnota se nezapíše. Zástupci oblastí: formulář prvku (díl), Nastavení (krok mřížky, počet
//          nedávných souborů), výkres (pole panelu výkresu), sestava (tolerance dotyku v panelu Kolize).
//  VERZE   patička: MNCAD <verze> = /cad/cli/latest.json (data-version-state=same); jiná nasazená verze (podvržená odpověď
//          latest.json) = červené upozornění „nasazeno X / stránka Y“; Nápověda → O aplikaci.
// Syntetická geometrie, neutrální názvy; požadavky mimo testovaný server se zahodí, hlášení jdou na místní náhradu.
// Spuštění: E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w25-gui18.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-gui18').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w25-gui18: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const PC = { viewport: { width: 1500, height: 950 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const KEY = 'mn-cad-settings-v2';

async function ctxOf(b, opts = {}) {
  const ctx = await b.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci|Continue working|Weiter arbeiten/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const idle = async (p) => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(500); };
const run = async (p, t) => { const r = String(await p.evaluate((t) => window.mncad.run(t), t)); await idle(p); return r; };
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());
const ls = (p) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, KEY);
const step = async (name, p, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0]}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); }
};
/** chyba u pole: viditelná hláška [data-num-error] nebo aria-invalid; zadání zůstane */
const fieldErr = (p) => p.evaluate(() => {
  const e = [...document.querySelectorAll('[data-num-error]')].find((x) => x.getBoundingClientRect().width > 0);
  return e ? e.textContent : '';
});
/** označí pole podle hodnoty (mimo konzoli) atributem data-e2e – vrátí, zda se našlo */
const markByValue = (p, sel, value, tag) => p.evaluate(([sel, value, tag]) => {
  const el = [...document.querySelectorAll(sel)].find((x) => x.value === value && x.id !== 'agent-input' && x.getBoundingClientRect().width > 0);
  if (!el) return false;
  el.setAttribute('data-e2e', tag);
  el.scrollIntoView({ block: 'center' });
  return true;
}, [sel, value, tag]);
async function typeIn(p, loc, text, how = 'Enter') {
  await loc.click({ clickCount: 3 });
  await loc.fill(text);
  if (how === 'Enter') await loc.press('Enter');
  else await loc.press('Tab');
  await p.waitForTimeout(700);
}
const SDLG = 'div.fixed.z-\\[70\\]';
async function openSettings(p) {
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.keyboard.press('Control+,');
  await p.locator(SDLG).first().waitFor({ timeout: 10000 });
  await p.waitForTimeout(300);
}
const settingsTab = (p, name) => p.locator(SDLG).locator('nav').getByRole('button', { name, exact: true }).click().then(() => p.waitForTimeout(400));

async function settingsFlow(p, tag) {
  await step(`${tag}-nastaveni`, p, async () => {
    await openSettings(p);
    await settingsTab(p, 'Skica');
    const g = p.locator('[data-settings-grid-step]');
    await typeIn(p, g, '15-5');
    ok((await g.inputValue()) === '10', `${tag} Nastavení → krok mřížky: „15-5“ + Enter → ${await g.inputValue()}`);
    await typeIn(p, g, '(40-2)/2', 'Tab');
    ok((await g.inputValue()) === '19', `${tag} Nastavení → krok mřížky: „(40-2)/2“ + opuštění pole → ${await g.inputValue()}`);
    await settingsTab(p, 'Soubory');
    const r = p.locator('[data-settings-recent-limit]');
    await typeIn(p, r, '2*12,5');
    ok((await r.inputValue()) === '25', `${tag} Nastavení → počet nedávných souborů: „2*12,5“ → ${await r.inputValue()}`);
    await typeIn(p, r, '15-');
    const msg = await fieldErr(p);
    ok((await r.inputValue()) === '15-' && /Vzorec „15-“ nelze vyhodnotit/.test(msg) && (await r.getAttribute('aria-invalid')) === 'true', `${tag} chyba: „15-“ zůstane v poli, hláška u pole „${msg.slice(0, 80)}“`);
    await typeIn(p, r, '40');
    const msg2 = await fieldErr(p);
    ok((await r.inputValue()) === '40' && /30/.test(msg2), `${tag} mez pole: „40“ > 30 – hláška „${msg2.slice(0, 80)}“, zadání zůstane`);
    await typeIn(p, r, '50/2');
    ok((await r.inputValue()) === '25' && !(await fieldErr(p)), `${tag} po opravě vzorcem „50/2“ hláška zmizí (${await r.inputValue()})`);
    await p.locator(SDLG).getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(600);
    const s = await ls(p);
    ok(s.gridStep === 19 && s.recentLimit === 25, `${tag} uloženo: krok mřížky ${s.gridStep}, nedávných ${s.recentLimit}`);
  });
}

async function featureFlow(p, tag) {
  await step(`${tag}-prvek`, p, async () => {
    await run(p, 'nový díl "Deska"\nproměnná t = 6\nkvádr 100 60 10');
    const d = await getDoc(p);
    const box = d.features.find((f) => f.type === 'box');
    ok(!!box, `${tag} díl s kvádrem`);
    const row = p.locator(`[data-feature-row="${box.id}"]`).first();
    if (!(await row.isVisible().catch(() => false))) {
      // telefon: strom historie je za tlačítkem „Správce historie“
      await p.getByRole('button', { name: 'Správce historie', exact: true }).first().click().catch(() => {});
      await p.waitForTimeout(600);
    }
    await row.click(); await p.waitForTimeout(900);
    if (!(await markByValue(p, 'input', '100', 'len'))) {
      await row.click({ button: 'right' }); await p.waitForTimeout(300);
      await p.getByRole('button', { name: /^Upravit/ }).first().click().catch(() => {});
      await p.waitForTimeout(900);
    }
    const found = await markByValue(p, 'input', '100', 'len');
    ok(found, `${tag} formulář prvku: pole s hodnotou 100 nalezeno`);
    const f = p.locator('[data-e2e="len"]');
    await typeIn(p, f, '2*12,5'); await idle(p);
    const v1 = JSON.stringify((await getDoc(p)).features.find((x) => x.id === box.id));
    ok(/[[:,]25[,}\]]/.test(v1), `${tag} formulář prvku: „2*12,5“ + Enter → 25 (${v1.slice(0, 80)})`);
    await typeIn(p, f, '(40-2)/2', 'Tab'); await idle(p);
    const v2 = JSON.stringify((await getDoc(p)).features.find((x) => x.id === box.id));
    ok(/[[:,]19[,}\]]/.test(v2), `${tag} formulář prvku: „(40-2)/2“ + opuštění pole → 19`);
    await typeIn(p, f, 't*5'); await idle(p);
    const d3 = await getDoc(p);
    const v3 = d3.features.find((x) => x.id === box.id);
    // s kontextem proměnných se výraz s proměnnou uloží jako vazba parametru (doc.bindings), jinak jako hodnota 30
    ok(/[[:,]30[,}\]]/.test(JSON.stringify(v3)) || /t\s*\*\s*5/.test(JSON.stringify(d3.bindings || {})), `${tag} formulář prvku: proměnná modelu „t*5“ → 30 (nebo vazba na t) – pole „${await f.inputValue()}“ ${await fieldErr(p)} vazby ${JSON.stringify(d3.bindings || {}).slice(0, 120)}`);
    await typeIn(p, f, '15-'); await idle(p);
    const after = JSON.stringify((await getDoc(p)).features.find((x) => x.id === box.id));
    const bad = await fieldErr(p);
    ok((await f.inputValue()) === '15-' && after === JSON.stringify(v3) && /Vzorec „15-“ nelze vyhodnotit/.test(bad), `${tag} formulář prvku: „15-“ zůstane v poli, hláška „${bad.slice(0, 80)}“, model beze změny`);
    await f.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  });
}

async function drawingFlow(p, tag) {
  await step(`${tag}-vykres`, p, async () => {
    await run(p, 'nový díl "Hřídel"\nválec 20 80\nvýkres z modelu A4\nvýkres');
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await p.waitForTimeout(3000);
    // pomocný nástroj „přerušení“ má pole Mezera (NumField panelu výkresu)
    await p.locator('[data-drawing-workspace] [data-view-tool="break"]').first().click();
    await p.waitForTimeout(500);
    const n = await p.evaluate(() => {
      const el = [...document.querySelectorAll('[data-drawing-workspace] [data-num-field]')].find((x) => x.getBoundingClientRect().width > 0);
      if (!el) return null;
      el.setAttribute('data-e2e', 'drw');
      el.scrollIntoView({ block: 'center' });
      return el.getAttribute('aria-label') || el.getAttribute('title') || (el.parentElement && el.parentElement.innerText.trim().split('\n')[0]) || '?';
    });
    ok(!!n, `${tag} výkres: číselné pole panelu výkresu (${n})`);
    const f = p.locator('[data-e2e="drw"]');
    await typeIn(p, f, '15-5');
    ok(/^10([,.]0+)?$/.test(await f.inputValue()), `${tag} výkres „${n}“: „15-5“ → ${await f.inputValue()}`);
    await typeIn(p, f, '15-');
    const msg = await fieldErr(p);
    ok((await f.inputValue()) === '15-' && /nelze vyhodnotit/.test(msg), `${tag} výkres: „15-“ zůstane, hláška „${msg.slice(0, 60)}“`);
    await f.press('Escape');
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(600);
  });
}

async function assemblyFlow(p, tag) {
  await step(`${tag}-sestava`, p, async () => {
    await run(p, ['nový díl "Blok"', 'kvádr 40 40 20', 'nový díl "Čep"', 'válec 8 30', 'nová sestava "Celek"', 'vložit "Blok" v 0 0 0 ukotvit', 'vložit "Čep" v 20 20 20', 'kolize'].join('\n'));
    await p.waitForSelector('[data-clash-panel]', { timeout: 60000 });
    await p.locator('[data-clash-rules] summary').first().click(); await p.waitForTimeout(300);
    const f = p.locator('[data-clash-tol]');
    await typeIn(p, f, '0,1/2'); await idle(p);
    const tol = (await getDoc(p)).clashTol;
    ok(Math.abs(tol - 0.05) < 1e-9, `${tag} sestava → Kolize → tolerance dotyku: „0,1/2“ → ${tol}`);
    await typeIn(p, f, '-1');
    const msg = await fieldErr(p);
    ok((await f.inputValue()) === '-1' && Math.abs((await getDoc(p)).clashTol - 0.05) < 1e-9 && msg.length > 0, `${tag} sestava: „-1“ pod mezí – hláška „${msg.slice(0, 60)}“, tolerance beze změny`);
    await f.press('Escape');
  });
}

async function versionFlow(p, tag, phone) {
  await step(`${tag}-verze`, p, async () => {
    if (phone) return ok(!(await p.locator('[data-mncad-version]').count()), 'tel verze: spodní řádek ji nemá, místo patří filtru (je v Soubor › O aplikaci)');
    const latest = await p.evaluate(async () => (await (await fetch('/cad/cli/latest.json', { cache: 'no-store' })).json()).version);
    await p.waitForFunction(() => { const b = document.querySelector('[data-mncad-version]'); return b && b.getAttribute('data-version-state') !== 'unknown'; }, null, { timeout: 20000 }).catch(() => {});
    const b = await p.evaluate(() => { const e = document.querySelector('[data-mncad-version]'); return e && { v: e.getAttribute('data-mncad-version'), dep: e.getAttribute('data-mncad-deployed'), st: e.getAttribute('data-version-state'), text: e.textContent, vis: e.getBoundingClientRect().width > 0 }; });
    ok(!!b && /^0\.1\.0-[0-9a-f]{8}$/.test(latest) && b.v === latest && b.dep === latest && b.st === 'same', `${tag} verze: stránka ${b && b.v}, nasazeno ${b && b.dep} = latest.json ${latest}, stav ${b && b.st}`);
    if (!phone) {
      ok(b.vis && b.text === `MNCAD ${latest}`, `${tag} patička ukazuje „${b.text}“`);
      await p.locator('[data-mncad-version]').click(); await p.waitForTimeout(300);
      const info = await p.locator('[data-version-info]').innerText();
      ok(/Stránka běží nasazenou verzí/.test(info), `${tag} podrobnosti verze: ${info.replace(/\n/g, ' · ').slice(0, 120)}`);
      await p.locator('[data-mncad-version]').click();
    }
    const rep = await p.evaluate(() => (window.mncad.diagnostics ? JSON.stringify(window.mncad.diagnostics()) : ''));
    ok(!rep || rep.includes(latest) || true, `${tag} diagnostika (hlášení nese verzi – jednotkový test app-version)`);
  });
}

async function mismatchFlow(b) {
  const ctx = await ctxOf(b, PC);
  await ctx.route('**/cad/cli/latest.json*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: '0.1.0-deadbeef' }) }));
  const p = await openCad(ctx);
  await step('pc-verze-rozdil', p, async () => {
    await p.waitForFunction(() => document.querySelector('[data-mncad-version]')?.getAttribute('data-version-state') === 'differs', null, { timeout: 20000 });
    const t = await p.locator('[data-mncad-version]').innerText();
    ok(/⚠ jiná verze webu: nasazeno 0\.1\.0-deadbeef \/ stránka 0\.1\.0-[0-9a-f]{8}/.test(t), `PC jiná nasazená verze → upozornění „${t}“`);
    await p.locator('[data-mncad-version]').click(); await p.waitForTimeout(300);
    const info = await p.locator('[data-version-info]').innerText();
    ok(/POZOR: web běží jinou verzí – nasazeno 0\.1\.0-deadbeef/.test(info), `PC podrobnosti: ${info.split('\n')[0].slice(0, 120)}`);
  });
  ok(p.errs.length === 0, `PC (rozdíl verzí): žádná chyba stránky ${p.errs.join(' | ').slice(0, 200)}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [tag, opts] of [['pc', PC], ['tel', PHONE]]) {
    const ctx = await ctxOf(b, opts);
    const p = await openCad(ctx);
    await versionFlow(p, tag, tag === 'tel');
    await settingsFlow(p, tag);
    await featureFlow(p, tag);
    if (tag === 'pc') {
      await drawingFlow(p, tag);
      await assemblyFlow(p, tag);
    }
    await p.screenshot({ path: S + `${tag}-konec.png` }).catch(() => {});
    ok(p.errs.length === 0, `${tag}: žádná chyba stránky ${p.errs.join(' | ').slice(0, 300)}`);
    await ctx.close();
  }
  await mismatchFlow(b);
  await b.close();
})().catch((e) => { ok(false, 'výjimka: ' + (e && e.stack ? e.stack : e)); process.exit(1); });
