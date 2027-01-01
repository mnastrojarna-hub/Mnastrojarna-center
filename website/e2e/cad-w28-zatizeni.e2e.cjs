// Vlna 28 (LT28-13) – okno Zatížení křídla klikáním na PC i mobilu: bez draku, malý letoun s nosníky, závěr, obrázek, tabulky, pásnice do pevnosti a výpočet MKP.
// Spuštění: E2E_BASE=http://127.0.0.1:8945 node e2e/cad-w28-zatizeni.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-zatizeni').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${BASE}/__mcad_report`);
  await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mcad.run(x), t)); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1200); return l; };
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-pas-karty]'); [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
async function hit(p, sel, tap) {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
  await p.waitForTimeout(300);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbon(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (await p.locator(sel).count()) return hit(p, sel, tap);
  const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
  await hit(p, `[data-variants-open="${key}"]`, tap);
  await hit(p, `[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`, tap);
}
/** číselné pole panelu podle popisku */
async function setNum(p, root, label, v, nth = 0) {
  const f = p.locator(`${root} label:has-text("${label}") input`).nth(nth);
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(v));
  await f.press('Enter');
  await p.waitForTimeout(250);
}
const attr = (p, sel, a) => p.getAttribute(sel, a);
/** nic v okně nepřetéká do stran */
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s); const q = r.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 1 && r.scrollWidth <= r.clientWidth + 1; }, sel);

const P = '[data-wingload-panel]';
const PLANE = 'drak "Malý"; trup délka 7 m průměr 1,1 m příď 1,4 m záď 3,6 m stěna 2; křídlo v 2,2 m 0,3 m -0,3 m hloubka 1,5 m profil 2415 nastavení 2 stěna 1; úsek 4,5 m hloubka 1,1 m šíp 3 vzepětí 5 kroucení -2 profil 2412; nosníky 22 62 stojina 2 pásnice 50 8 konec 25 3 žebra 400 1 podélníky 130 60; vop v 6 m 0,05 m 0,2 m hloubka 0,8 m profil 0010 stěna 1; úsek 1,5 m hloubka 0,55 m šíp 10; výškovka "VK" od 20 do 94 hloubka 38; podvozek "P" v 0,9 m 0 -0,95 m kola 2 kolo 320 90 4 noha 50; podvozek "H" v 2,9 m 1,1 m -0,95 m kola 2 kolo 400 130 6 noha 60; hmota "Posádka a motor" 620 kg v 2,1 m 0 0; hmota "Palivo" 120 kg v 2,75 m 1,6 m -0,45 m souměrně';
const state = (p) => attr(p, P, 'data-wingload-state');
const press = async (p, text, tap) => hit(p, `${P} button:has-text("${text}")`, tap);
const done = (p, ms) => p.waitForFunction((s) => document.querySelector(s)?.getAttribute('data-wingload-state') !== 'busy', P, { timeout: ms });
/** prvek je opravdu vidět, nezakrývá ho jiné okno */
const seen = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); const q = e?.getBoundingClientRect(); if (!q) return false; const y = Math.max(q.top, 0) + 12; const t = document.elementFromPoint(q.left + q.width / 2, y); return !!t && (e.contains(t) || t.contains(e)); }, sel);

async function load(b, name, opts, tap) {
  const p = await openCad(b, opts);
  await tab(p, 'Nástroje').catch(() => {});
  await ribbon(p, 'wingload', tap);
  await p.waitForSelector(P);
  await p.waitForTimeout(500);
  ok(/není drak/.test(await p.locator(P).innerText()) && (await p.locator(`${P} button:has-text("Spočítat zatížení")`).isDisabled()), `${name}: bez draku okno řekne, co chybí`);
  ok(await fits(p, P), `${name}: okno se vejde na šířku`);
  const t = String(await p.evaluate((x) => window.mcad.run(x), `${PLANE}; bez kolizí`));
  ok(!/^\s*✗/m.test(t), `${name}: drak s nosníky se postavil (${(/^\s*✗[^\n]*/m.exec(t) ?? /(VYHOVUJE|ORIENTAČNĚ)[^\n]{0,90}/.exec(t) ?? [t.slice(-200)])[0]})`);
  await p.waitForFunction((s) => !/není drak/.test(document.querySelector(s)?.innerText ?? ''), P, { timeout: 60000 });
  await setNum(p, P, 'Cestovní VC', 70);
  await setNum(p, P, 'Střemhlavá VD', 90);
  await setNum(p, P, 'Žádaný počet letů', 5000);
  await p.locator(`${P} label:has-text("Materiál křídla") input`).fill('EN AW-2024-T3');
  await p.screenshot({ path: `${S}${name}-zadani.png` });
  await press(p, 'Spočítat zatížení', tap);
  await done(p, 240000);
  await p.waitForTimeout(900);
  const v = (await p.locator('[data-wingload-verdict]').innerText().catch(() => '')).replace(/\n/g, ' ');
  ok(/ORIENTAČNĚ/.test(v) && /vlnit/.test(v), `${name}: závěr přizná vlnění potahu (${v.slice(0, 200)})`);
  ok(await seen(p, '[data-wingload-verdict]'), `${name}: závěr je po výpočtu vidět`);
  await p.screenshot({ path: `${S}${name}-vysledek.png` });
  ok((await p.locator('[data-wingload-picture] svg path, [data-wingload-picture] svg polyline').count()) > 3 && (await p.locator('[data-wingload-table] tbody tr').count()) > 3 && (await p.locator('[data-wingload-span] tbody tr').count()) > 3, `${name}: obrázek, tabulka případů a průběh po rozpětí`);
  ok(await fits(p, P), `${name}: výsledek nepřetéká do stran`);
  await p.locator('[data-wingload-table]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-tabulka.png` });
  await press(p, 'Vytvořit díl pro pevnost', tap);
  await done(p, 240000);
  await p.waitForSelector('[data-wingload-spar]', { timeout: 30000 });
  await p.waitForTimeout(1500);
  const line = (await p.locator('[data-wingload-spar]').innerText()).replace(/\n/g, ' ');
  ok(/pásnice/.test(line) && /pevnost podpora -X síla \+X/.test(line), `${name}: pásnice jako díl se zadáním pevnosti (${line.slice(0, 160)})`);
  await p.locator('[data-wingload-part]').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${S}${name}-dil.png` });
  await press(p, 'Spočítat pevnost dílu', tap);
  await p.waitForSelector('[data-wingload-fea]', { timeout: 600000 });
  await p.waitForTimeout(800);
  const f = (await p.locator('[data-wingload-fea]').innerText()).replace(/\n/g, ' ');
  ok(/\d MPa/.test(f) && !/✗/.test(f), `${name}: pevnost dílu se spočítala (${f.slice(0, 200)})`);
  await p.locator('[data-wingload-fea]').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  ok(await seen(p, '[data-wingload-fea]'), `${name}: výsledek pevnosti je vidět`);
  await p.screenshot({ path: `${S}${name}-pevnost.png` });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  try {
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'pc') await load(b, 'pc', {}, false);
    if (!process.env.E2E_JEN || process.env.E2E_JEN === 'mobil') await load(b, 'mobil', PHONE, true);
  } catch (e) {
    ok(false, `zkouška spadla: ${String(e).slice(0, 600)}`);
  }
  await b.close();
  console.log(fails ? `CHYB: ${fails}` : 'VŠE OK');
})();
