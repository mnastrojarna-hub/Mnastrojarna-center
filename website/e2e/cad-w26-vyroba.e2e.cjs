// Vlna 26, stopa vyroba – kontrola vyrobitelnosti a technické podmínky klikáním (PC 1500×950 i telefon 390×844), syntetický díl.
//  01 Nástroje › Vyrobitelnost: nálezy s důvodem a návrhem, verdikt nikdy „vyrobitelné“, klik na nález vybere plochy v modelu
//  02 změna technologie a meze přepočte nálezy hned; po změně dílu panel řekne, že je kontrola stará
//  03 Nástroje › Technické podmínky: podmínka vybrané plochy z formuláře, úprava, chyba od pravidel srozumitelně v panelu
//  04 Výkres: tabulka podmínek a odkaz TP 1 na listu, nová podmínka v panelu výkresu, kontrolní tabulka na samostatný list
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w26-vyroba.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-vyroba').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
// hluboká malá díra (poměr 20) a díra 1 mm od hrany
const PART = ['nový díl "Kostka V"', 'kvádr 80 50 40', 'díra 2 skrz v 20 25', 'díra 10 skrz v 74 25', 'materiál 1.0570'].join('\n');

async function openCad(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...opts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  if (await cont.isVisible({ timeout: 5000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mncad.run(x), t)); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1200); return l; };
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
const tab = async (p, name) => { await p.evaluate((n) => { const row = document.querySelector('[data-ribbon]').previousElementSibling; [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === n).click(); }, name); await p.waitForTimeout(400); };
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
const state = (p, s) => p.waitForSelector(`[data-dfm-panel][data-dfm-state="${s}"]`, { timeout: 60000 });
const kinds = (p) => p.evaluate(() => [...document.querySelectorAll('[data-dfm-finding]')].map((x) => x.getAttribute('data-dfm-finding')));
const conds = (p) => p.evaluate(() => (window.mncad.getDocument().functional ?? []).filter((m) => m.kind === 'condition').map((m) => ({ t: m.text, f: m.face?.index, o: m.operation, c: m.check })));
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1; }, sel);

(async () => {
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  for (const [name, opts] of [['PC', {}], ['telefon', PHONE]]) {
    const tap = name === 'telefon';
    try {
      const p = await openCad(b, opts);
      ok(!/^✗/m.test(await run(p, PART)), `${name}: díl vznikl`);
      // 01
      await tab(p, 'Nástroje');
      await ribbon(p, 'dfm', tap);
      await state(p, 'done');
      const k = await kinds(p);
      ok(k.length >= 2, `${name} 01: nálezy ${k.join(', ')}`);
      const body = await p.locator('[data-dfm-panel]').innerText();
      ok(/proč:/.test(body) && /návrh:/.test(body), `${name} 01: nález má důvod a návrh opravy`);
      ok(!/(^|\s)vyrobitelné/i.test(body), `${name} 01: panel netvrdí „vyrobitelné“`);
      await hit(p, '[data-dfm-finding]', tap);
      const sel = await p.evaluate(() => window.mncad.selection?.().length ?? -1);
      ok(sel > 0 && (await p.locator('[data-dfm-finding][aria-pressed="true"]').count()) === 1, `${name} 01: klik na nález vybral plochy v modelu (${sel})`);
      if (tap) ok(await fits(p, '[data-dfm-panel]'), 'telefon 01: panel se vejde na šířku');
      await p.waitForTimeout(900);
      await p.screenshot({ path: S + name + '-01-vyrobitelnost.png' });
      // 02
      await p.locator('[data-dfm-select]').selectOption('print');
      await p.waitForTimeout(400);
      const kp = await kinds(p);
      ok((await p.locator('[data-dfm-panel]').getAttribute('data-dfm-tech')) === 'print' && kp.join() !== k.join(), `${name} 02: 3D tisk – jiné nálezy (${kp.join(', ') || 'žádné'})`);
      await p.locator('[data-dfm-select]').selectOption('machining');
      await p.waitForTimeout(300);
      await hit(p, '[data-dfm-limits] summary', tap);
      const lim = p.locator('[data-dfm-limit="holeDepthRatio"] input, [data-dfm-limit] input').first();
      await lim.scrollIntoViewIfNeeded();
      const key = await lim.evaluate((x) => x.closest('[data-dfm-limit]').getAttribute('data-dfm-limit'));
      await lim.fill('15+10');
      await lim.press('Enter');
      await p.waitForTimeout(400);
      const k2 = await kinds(p);
      ok(k2.length < k.length, `${name} 02: mez ${key} = 15+10 → nálezů ${k.length} → ${k2.length}`);
      await run(p, 'kvádr 5 5 5 v 100 0 0 nové');
      await state(p, 'stale');
      ok(/Díl se od kontroly změnil/.test(await p.locator('[data-dfm-panel]').innerText()), `${name} 02: po změně dílu panel hlásí starou kontrolu`);
      await p.getByRole('button', { name: 'Zkontrolovat znovu' }).click();
      await state(p, 'done');
      await run(p, PART);
      await tab(p, 'Nástroje');
      if (await p.locator('[data-dfm-panel]').count()) await ribbon(p, 'dfm', tap);
      // 03
      await run(p, 'vybrat F3');
      await ribbon(p, 'techCond', tap);
      await p.waitForSelector('[data-tech-panel]');
      ok((await p.locator('[data-tech-field="face"]').inputValue().catch(() => '')) === '3', `${name} 03: vybraná plocha F3 je předvyplněná`);
      await p.locator('[data-tech-field="text"]').fill('Povrch bez rysek, vrubů a otlaků');
      await p.locator('[data-tech-field="operation"]').fill('broušení');
      await p.locator('[data-tech-field="check"]').fill('vizuálně, drsnoměr');
      if (tap) ok(await fits(p, '[data-tech-panel]'), 'telefon 03: formulář se vejde na šířku');
      await p.screenshot({ path: S + name + '-03-podminka.png' });
      await hit(p, '[data-tech-save]', tap);
      await p.waitForSelector('[data-tech-item="1"]');
      const c1 = await conds(p);
      ok(c1.length === 1 && c1[0].f === 2 && c1[0].o === 'broušení', `${name} 03: podmínka plochy uložená v modelu`);
      await hit(p, '[data-tech-edit="1"]', tap);
      await p.locator('[data-tech-field="check"]').fill('vizuálně');
      await hit(p, '[data-tech-save]', tap);
      await p.waitForFunction(() => window.mncad.getDocument().functional?.find((m) => m.kind === 'condition')?.check === 'vizuálně', null, { timeout: 15000 });
      ok((await conds(p)).length === 1, `${name} 03: úprava podmínku nahradila`);
      await hit(p, '[data-tech-new]', tap);
      await p.locator('[data-tech-field="at"]').selectOption('');
      await p.locator('[data-tech-field="text"]').fill('Kalit 58 HRC');
      await hit(p, '[data-tech-save]', tap);
      await p.waitForSelector('[data-tech-msg="error"]');
      ok(/razítk/.test(await p.locator('[data-tech-msg]').innerText()) && (await p.locator('[data-tech-field="text"]').inputValue()) === 'Kalit 58 HRC', `${name} 03: údaj do razítka vysvětlí a text ve formuláři nechá`);
      // 04
      await tab(p, 'Výkres');
      await hit(p, '[data-ribbon] [data-tip-id="drw"] button', tap);
      await settle(p);
      const t1 = await texts(p);
      ok(t1.includes('TP 1') && t1.includes('Technické podmínky') && t1.some((x) => /bez rysek/.test(x)), `${name} 04: tabulka a odkaz TP 1 na listu`);
      const panel = async () => { if (tap && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); } };
      await panel();
      const W = '[data-drawing-workspace] ';
      await hit(p, W + '[data-tech-new]', tap);
      await p.locator(W + '[data-tech-field="text"]').fill('Vyvážit G2,5 dle ISO 21940-11 při 12 345 ot/min');
      await p.locator(W + '[data-tech-field="check"]').fill('protokol o vyvážení');
      await hit(p, W + '[data-tech-save]', tap);
      await p.waitForSelector(W + '[data-tech-item="2"]');
      await settle(p);
      ok((await texts(p)).includes('protokol o vyvážení'), `${name} 04: podmínka z výkresu je hned v tabulce`);
      await p.locator(W + '[data-tech-panel]').scrollIntoViewIfNeeded();
      await p.screenshot({ path: S + name + '-04-panel.png' });
      await panel();
      await hit(p, W + '[data-tech-sheet]', tap);
      await p.waitForFunction(() => window.mncad.getDocument().drawings?.length === 2, null, { timeout: 60000 });
      await settle(p);
      ok((await texts(p)).some((x) => /Technické podmínky \(2\): samostatný list/.test(x)), `${name} 04: na listu zůstal odkaz na samostatný list`);
      await run(p, 'výkres list 2');
      await settle(p);
      const t2 = await texts(p);
      ok(['Výsledek', 'Podpis', 'Kontrola'].every((x) => t2.includes(x)), `${name} 04: kontrolní tabulka má sloupce Výsledek a Podpis`);
      await p.screenshot({ path: S + name + '-04-list.png' });
      ok(p.errs.length === 0, `${name}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);
      await p.context().close();
    } catch (e) { ok(false, `${name}: ${String(e).slice(0, 400)}`); for (const c of b.contexts()) for (const q of c.pages()) await q.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
  }
  await b.close();
  console.log(fails ? `\nCHYBY: ${fails}` : '\nVšechny kontroly prošly');
})();
