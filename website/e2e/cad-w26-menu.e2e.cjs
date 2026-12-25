// Vlna 26, stopa menu – AU26-06 / AU26-07: zakázka, předání, zdroje kót, kontroly, předloha, seznamy děr a díry na kružnici
// SKUTEČNÝM KLIKÁNÍM, PC (1440×900) i telefon (390×844). Stejný výsledek jako textový příkaz se ověřuje z dokumentu
// (window.mncad.getDocument) a z panelu. Syntetická geometrie; nic nejde mimo testovaný server.
//   ZAKAZKA  Data › Zakázka → druh, název, Začít zakázku → zadání → doplněk → stav → deník do souboru
//   KRUZNICE Tvorba › Díry na kružnici (chybějící průměr = výzva, pak 6 děr Ø9 na Ø60)
//   KONTROLY Nástroje › Kontroly (těleso přesně), Nástroje › Díry a válce (výpis děr)
//   KOTY     Výkres › Zdroje kót → výpis → klik na kótu → Doplní zákazník
//   PREDANI  předat (zpráva), blokovat (důvod), odblokovat; přísný režim zastaví běh a dokument zůstane
//   PREDLOHA Výkres › Podle předlohy → soubor DXF → Překreslit (krok 1/3: soupis kót)
//   SOUBOR   nabídka Soubor › Předání výsledku…;  JAZYK  en / de popisky panelu
// Spuštění: E2E_BASE=http://localhost:3141 node e2e/cad-w26-menu.e2e.cjs <složka>   (ONLY=tel … jen část)
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-menu').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4084').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const tally = { ok: 0, fail: 0 };
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) tally.ok++; else { tally.fail++; process.exitCode = 1; } };
process.on('exit', (code) => console.log(`SOUHRN cad-w26-menu: ${tally.ok} ok, ${tally.fail} FAIL, kód ${code}`));
const PC = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const net = { supabase: 0 };
async function ctxOf(b, opts, lang) {
  const ctx = await b.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript(([u]) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, [`${BASE}/__mncad_report`]);
  ctx.lang = lang === 'cs' ? '' : lang;
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => { net.supabase++; return r.abort(); });
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  return ctx;
}
async function openCad(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + (ctx.lang ? '/' + ctx.lang : '') + '/cad', { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1500);
  for (let i = 0; i < 10; i++) {
    const cont = p.getByRole('button', { name: /Pokračovat v práci|Continue working|Weiter arbeiten/ }).first();
    if (!(await cont.isVisible().catch(() => false))) break;
    await cont.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(1200);
  }
  return p;
}
const idle = async (p) => { await p.waitForTimeout(250); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(350); };
const run = async (p, t) => { const r = String(await p.evaluate((t) => window.mncad.run(t), t)); await idle(p); return r; };
const getDoc = (p) => p.evaluate(() => window.mncad.getDocument());
const feats = async (p) => (await getDoc(p)).features || [];

const step = async (name, p, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); await p.screenshot({ path: S + name + '.png' }); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n').slice(0, 3).join(' | ')}`); await p.screenshot({ path: S + name + '-chyba.png' }).catch(() => {}); }
};
/** karta pásu + tlačítko pásu podle popisku (jazyk cs, u jazykové zkoušky přeložený popisek) */
const TAB = { create: 'Tvorba', tools: 'Nástroje', drawing: 'Výkres', data: /^(Data|Daten)$/ };
const BTN = { 'job.job': /^(Zakázka|Job|Auftrag)$/, 'job.lists': 'Díry a válce', 'job.dims': 'Zdroje kót', 'job.template': 'Podle předlohy', holeCircle: 'Díry na kružnici' };
const tabBtn = (p, tab) => p.getByRole('button', { name: TAB[tab], exact: true }).first();
const ribBtn = (p, id) => p.locator('[data-ribbon]').getByRole('button', { name: BTN[id], exact: true }).first();
async function ribbon(p, tab, id) {
  await tabBtn(p, tab).click();
  await p.waitForTimeout(350);
  const btn = ribBtn(p, id);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await p.waitForTimeout(350);
}
const panel = (p) => p.locator('[data-job-panel]');
const act = (p, id) => p.locator(`[data-job-act="${id}"] button`).first();
async function click(p, id) {
  const b = act(p, id);
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await p.waitForFunction(() => !document.querySelector('[data-job-panel][data-busy]'), null, { timeout: 180000 });
  await idle(p);
}
const result = (p) => p.locator('[data-job-result]').first();
const text = async (p) => (await result(p).innerText().catch(() => '')) || '';
const inView = async (p, loc) => { const b = await loc.boundingBox(); const v = p.viewportSize(); return !!b && b.x >= -1 && b.y >= -1 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1; };

/** nejmenší DXF: obrys 40×20 a dvě délkové kóty s textem */
const DXF = (() => {
  const g = [];
  const w = (...a) => a.forEach((x) => g.push(String(x)));
  w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  for (const [a, b, c, d] of [[0, 0, 40, 0], [40, 0, 40, 20], [40, 20, 0, 20], [0, 20, 0, 0]]) w(0, 'LINE', 8, '0', 10, a, 20, b, 11, c, 21, d);
  w(0, 'DIMENSION', 8, '0', 10, 0, 20, -10, 11, 20, 21, -9, 70, 0, 1, '40', 13, 0, 23, 0, 14, 40, 24, 0, 50, 0);
  w(0, 'DIMENSION', 8, '0', 10, 50, 20, 0, 11, 51, 21, 10, 70, 0, 1, '20', 13, 40, 23, 0, 14, 40, 24, 20, 50, 90);
  w(0, 'ENDSEC', 0, 'EOF');
  return Buffer.from(g.join('\n') + '\n');
})();

async function flow(b, t, opts) {
  const ctx = await ctxOf(b, opts, 'cs');
  const p = await openCad(ctx);
  await run(p, 'nový díl "Zkouska M"\nválec 90 10\nmateriál S235');

  await step(`${t}-zakazka`, p, async () => {
    await ribbon(p, 'data', 'job.job');
    ok(await panel(p).isVisible(), `${t}: Data › Zakázka otevře panel`);
    ok(await inView(p, panel(p)), `${t}: panel je celý na obrazovce`);
    await p.locator('[data-job-kind]').selectOption('model');
    await p.locator('[data-job-title]').fill('Zkouska M');
    await click(p, 'start');
    let d = await getDoc(p);
    ok(d.job && !d.job.ended && d.job.title === 'Zkouska M', `${t}: Začít zakázku založí zakázku v dokumentu`);
    ok((await p.locator('[data-job-state="active"]').count()) === 1, `${t}: panel ukazuje běžící zakázku`);
    await p.locator('[data-job-brief]').fill('Příruba Ø90, tloušťka 10.\n6 děr Ø9 na roztečné kružnici Ø60.');
    await click(p, 'brief');
    ok((await p.locator('[data-job-briefs="1"]').count()) === 1, `${t}: zadání zapsané a vidět v panelu`);
    await p.locator('[data-job-amend]').fill('Materiál S235.');
    await click(p, 'amend');
    ok((await p.locator('[data-job-briefs="2"]').count()) === 1, `${t}: doplněk zadání přibyl, původní zůstalo`);
    await click(p, 'status');
    ok(/Zkouska M/.test(await text(p)), `${t}: Stav zakázky vypíše zakázku`);
    d = await getDoc(p);
    ok(d.job.journal.length >= 2, `${t}: deník vede kroky (${d.job.journal.length})`);
    await p.locator('[data-job-journal] summary').first().click();
    await click(p, 'journal');
    ok(/Uložené soubory|deník/i.test(await text(p)) && (await result(p).getAttribute('data-job-result')) === 'ok', `${t}: Uložit deník do souboru`);
  });

  await step(`${t}-kruznice`, p, async () => {
    await p.locator('[data-job-close]').click();
    await ribbon(p, 'create', 'holeCircle');
    const dlg = p.locator('[data-bolt-dialog]');
    ok(await dlg.isVisible(), `${t}: Tvorba › Díry na kružnici otevře dialog`);
    ok(/průměr roztečné kružnice/i.test(await p.locator('[data-bolt-missing]').innerText()) && (await p.locator('[data-bolt-ok] button').isDisabled()), `${t}: bez průměru kružnice výzva, tlačítko nejde stisknout`);
    await p.locator('[data-bolt="pitch"]').fill('60');
    await p.locator('[data-bolt="start"]').fill('11,25');
    await p.locator('[data-bolt-ok] button').click();
    await dlg.waitFor({ state: 'hidden', timeout: 90000 });
    await idle(p);
    const f = (await feats(p)).filter((x) => x.type === 'hole');
    const pts = f.length === 1 ? [f[0].position, ...(f[0].positions || f[0].more || [])] : [];
    ok(f.length === 1, `${t}: vznikl jeden prvek Díra (${f.length})`);
    ok(JSON.stringify(f[0] || {}).split('[').length > 6 || pts.length === 6, `${t}: prvek má 6 poloh`);
    const v = await run(p, 'měřit díry');
    ok(/9/.test(v) && /6/.test(v), `${t}: změřeno 6 děr Ø9`);
  });

  await step(`${t}-kontroly`, p, async () => {
    await ribbon(p, 'tools', 'job.lists');
    await click(p, 'measure-holes');
    ok(/9/.test(await text(p)) && (await result(p).getAttribute('data-job-result')) === 'ok', `${t}: Díry a válce › Díry vypíše díry`);
    await click(p, 'measure-cylinders');
    ok(/90/.test(await text(p)), `${t}: Válce vypíše Ø90`);
    await p.locator('[data-job-tab="checks"]').click();
    await click(p, 'exact');
    ok((await result(p).getAttribute('data-job-result')) === 'ok' && (await text(p)).length > 10, `${t}: Zkontrolovat těleso přesně`);
    await p.locator('[data-check-step]').check();
    await click(p, 'exact');
    ok(/STEP/.test(await text(p)), `${t}: přesná kontrola i se souborem STEP`);
    await click(p, 'linkcheck');
    ok((await text(p)).length > 10 && !/odkaz ověřit/.test(await text(p)), `${t}: Ověřit odkaz bez odkazu dá srozumitelnou hlášku bez textového příkazu`);
  });

  await step(`${t}-koty`, p, async () => {
    await p.locator('[data-job-close]').click();
    await tabBtn(p, 'drawing').click();
    await p.waitForTimeout(300);
    ok(await ribBtn(p, 'job.dims').isDisabled(), `${t}: bez výkresu je tlačítko Zdroje kót neaktivní`);
    await run(p, 'výkres A4 měřítko 1:1 pohledy přední,horní\nvýkres dokótovat\nvýkres zavřít');
    await ribbon(p, 'drawing', 'job.dims');
    await click(p, 'dims');
    const n = Number(await p.locator('[data-dim-rows]').getAttribute('data-dim-rows'));
    ok(n >= 3, `${t}: Zdroje kót vypíše kóty (${n})`);
    const row = p.locator('[data-dim-row]').first();
    const id = await row.getAttribute('data-dim-row');
    await row.locator('button').first().click();
    await p.locator('[data-dim-action]').selectOption('customer');
    await click(p, 'dimset');
    ok((await p.locator(`[data-dim-row="${id}"][data-dim-open]`).count()) >= 1, `${t}: ${id} Doplní zákazník – řádek je otevřený bod`);
    await p.locator('[data-job-tab="checks"]').click();
    await click(p, 'outcheck');
    ok((await text(p)).length > 10 && /PDF|pdf/.test(await text(p)), `${t}: Ověřit výstup výkresu přečte PDF zpět`);
  });

  await step(`${t}-predani`, p, async () => {
    await p.locator('[data-job-tab="handover"]').click();
    await click(p, 'deliver');
    ok(await p.locator('[data-handover-message]').isVisible(), `${t}: Předat ukáže předávací zprávu`);
    ok(/K POTVRZENÍ|PRACOVNÍ|otevřen/i.test(await p.locator('[data-handover-message]').innerText()), `${t}: zpráva přiznává otevřený bod (kóta od zákazníka)`);
    ok((await p.locator('[data-handover-state]').count()) === 1, `${t}: stav posledního předání je v panelu`);
    ok(await act(p, 'block').isDisabled(), `${t}: blokovat bez důvodu nejde`);
    await p.locator('[data-job-reason]').fill('chybí tolerance Ø9 od zákazníka');
    await click(p, 'block');
    let d = await getDoc(p);
    ok(!!(d.job.blocked && /tolerance Ø9/.test(d.job.blocked.reason)), `${t}: Označit jako blokované zapíše důvod`);
    await click(p, 'unblock');
    d = await getDoc(p);
    ok(!d.job.blocked, `${t}: Zrušit blokaci`);
  });

  await step(`${t}-prisne`, p, async () => {
    await p.locator('[data-job-tab="dims"]').click();
    await p.locator('[data-job-strict] input, [data-job-strict] button, [data-job-strict] [role="switch"]').first().click();
    await click(p, 'dims');
    ok((await p.locator('[data-job-except]').count()) === 1, `${t}: přísný režim zapnutý (výjimky viditelné)`);
    ok((await text(p)).length > 5, `${t}: příkaz v přísném režimu proběhne`);
    await p.locator('[data-job-strict] input, [data-job-strict] button, [data-job-strict] [role="switch"]').first().click();
  });

  await step(`${t}-konec-soubor`, p, async () => {
    await p.locator('[data-job-tab="job"]').click();
    await click(p, 'end');
    ok(!!(await getDoc(p)).job.ended, `${t}: Ukončit zakázku`);
    await p.locator('[data-job-close]').click();
    ok((await panel(p).count()) === 0, `${t}: panel jde zavřít`);
    await p.getByRole('button', { name: /^Soubor/ }).first().click();
    await p.getByText('Předání výsledku…').first().click();
    ok((await p.locator('[data-job-panel="handover"]').count()) === 1, `${t}: Soubor › Předání výsledku… otevře panel`);
    await p.locator('[data-job-close]').click();
  });

  await step(`${t}-predloha`, p, async () => {
    await run(p, 'nový díl "Prekresleni"');
    await ribbon(p, 'drawing', 'job.template');
    ok(await act(p, 'redraw').isDisabled(), `${t}: Překreslit bez výkresu nejde`);
    await p.locator('[data-job-file="template"]').setInputFiles({ name: 'predloha-zkouska.dxf', mimeType: 'application/dxf', buffer: DXF });
    await p.waitForTimeout(500);
    await click(p, 'redraw');
    const d = await getDoc(p);
    ok(!!d.reference, `${t}: Překreslit načte předlohu do dokumentu`);
    ok(/40/.test(await text(p)) || /1\/3/.test(await text(p)), `${t}: vypíše soupis kót a další krok`);
    ok(!/MNCAD\/1/.test(await text(p)), `${t}: panel neukazuje strojový protokol`);
  });
  ok(p.errs.length === 0, `${t}: žádná chyba stránky ${p.errs[0] || ''}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  if (!ONLY || ONLY.test('pc') || /^pc/.test(process.env.ONLY)) await flow(b, 'pc', PC);
  if (!ONLY || ONLY.test('tel') || /^tel/.test(process.env.ONLY)) await flow(b, 'tel', PHONE);
  if (!ONLY || ONLY.test('jazyk'))
    for (const [l, want, bad] of [['en', /Job and handover/, /Zakázka|Předání|Zdroje/], ['de', /Auftrag und Übergabe/, /Zakázka|Předání|Zdroje/]]) {
      const ctx = await ctxOf(b, PC, l);
      const p = await openCad(ctx);
      await step(`jazyk-${l}`, p, async () => {
        await run(p, 'nový díl "Lang"\nkvádr 20 20 10');
        await ribbon(p, 'data', 'job.job');
        for (const tab of ['job', 'template', 'dims', 'checks', 'lists', 'handover']) {
          await p.locator(`[data-job-tab="${tab}"]`).click();
          await p.waitForTimeout(150);
          const s = await panel(p).innerText();
          ok(want.test(s) && !bad.test(s), `${l}: záložka ${tab} přeložená`);
        }
        await p.locator('[data-job-tab="lists"]').click();
        await click(p, 'measure-body');
        ok((await result(p).getAttribute('data-job-result')) === 'ok', `${l}: měření funguje`);
      });
      await ctx.close();
    }
  ok(net.supabase === 0, 'žádný požadavek na Supabase');
  await b.close();
})().catch((e) => { ok(false, 'pád zkoušky: ' + String(e).slice(0, 300)); process.exit(1); });
