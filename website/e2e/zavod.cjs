// Vlna 26, stopa vykres – strojařský list klikáním (PC 1500×950 i telefon 390×844), syntetické díly.
//  01 pouzdro Ø28 H7: Výkres → Nový výkres → „Výkres auto“ = TÝŽ list jako příkaz `výkres auto` (volby i poznámky), skóre ≥ 95
//  02 drsnost: „Potvrdit návrhy“ odebere „?“ z „Ra 1,6?“, obecná drsnost výběrem → razítko „Ra 6,3“
//  03 měřítko 1:5 výběrem → hodnocení hlásí ztráty → „Opravit“ vrátí list ≥ 95; 3D náhled tlačítkem
//  04 hřídel se zápichem 1,1 mm: „Výkres auto“ → DETAIL A, měřítko detailu výběrem → popis detailu se změní
//  05 otočení „Bokem“, řez místo pohledu zaškrtnutím
//  08 deska se třemi druhy děr: „Opravit“ u nálezu „řez neukazuje díry“ → lomený řez A–A
//  09 sestava s čepem: panel komponenty „Řez výkresu podél osy“ výběrem → uložená volba, čep v řezu se šrafuje jen s „řezat“
//  10 list sestavy (N22-08): „Připojit výkresy dílů“ převezme list čepu ze záložky, „Náhled jen pro kontrolu“ stáhne označené PDF a vypíše díl bez výkresu
//  11 sestava: „Stejné díly“ (N22-09) najde totéž těleso ve dvou polohách a po potvrzení nechá jeden řádek kusovníku
//  12 2D list: „Zdrojový model“ (N20-10) – po změně dílu štítek „List je starší než model“, potvrzení ho zruší; panel Tisk (N19-20) hlásí prostor modelu a tlačítko přepne na rozvržení
//  Telefon: 01–03, 06–12 dotykem přes spodní list „Panel listu“
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w26-vykres.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w26-vykres').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3261').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) { fails++; process.exitCode = 1; } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const BUSH = ['nový díl "Pouzdro"', 'válec 40 50', 'válec 50 8', 'díra 28 skrz v 0 0', 'funkční "Díra 1" H7', 'materiál 1.2842'].join('\n');
const SHAFT = ['nový díl "Hřídel"', 'skica XZ: čára 0 0 0 10 30 10 30 8.5 31.1 8.5 31.1 12 90 12 90 0 0 0', 'rotovat 360 osa X', 'materiál 1.0503'].join('\n');

const DIE = ['nový díl "Střižnice"', 'kvádr 80 60 25', 'díra 10.1 skrz v 40 30', 'díra 8 skrz v 12 12 v 68 48', 'díra závit M8 skrz v 68 12 v 12 48', 'materiál 1.2379'].join('\n');
const ASM = ['nový díl "Deska S"', 'kvádr 80 60 15', 'díra 16 skrz v 40 30', 'materiál 1.0570', 'nový díl "Čep S"', 'válec 16 60', 'materiál 1.0503', 'nová sestava "Uložení"', 'vložit "Deska S" ukotvit', 'vložit "Čep S" v 40 30 0'].join('\n');

const SAME = ['nový díl "Kostka A"', 'kvádr 40 20 10', 'díra 6 skrz v 10 10', 'nový díl "Kostka B"', 'kvádr 20 40 10', 'díra 6 skrz v 10 10', 'nová sestava "Dvojice"', 'vložit "Kostka A" ukotvit', 'vložit "Kostka B" v 80 0 0'].join('\n');
const FLAT = ['nový díl "Příložka"', 'kvádr 60 40 10 v 0 0 0', '2d nový "Příložka – list"', '2d obdélník 0,0 60,40', '2d rozvržení nové Hlavni A3'].join('\n');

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
const run = async (p, t) => { const l = String(await p.evaluate((x) => window.mncad.run(x), t)); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1000); return l; };
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1800);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
const sheetOf = (p) => p.evaluate(() => { const d = window.mncad.getDocument(); const s = d.drawings[d.drawings.length - 1]; const strip = (a) => { const { id, by, no, ...r } = a; return r; }; /* id, kdo kótu vložil (člověk / agent) a pořadí se liší vždy */ const { smartGen, ...o } = s.options; /* otisk kót z náhodných id prvků – v každé aplikaci jiný */ return JSON.stringify({ o, a: s.annotations.map(strip) }, (k, v) => (k === 'id' || k === 'issued' ? undefined : v)); });

async function newDrawing(p, tap) {
  await p.evaluate(() => { const row = document.querySelector('[data-ribbon]').previousElementSibling; [...row.querySelectorAll('button')].find((x) => /^Výkres$/.test(x.innerText.trim())).click(); });
  await p.waitForTimeout(400);
  const btn = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
  if (tap) await btn.tap(); else await btn.click();
  await settle(p);
}
/** příkaz pásu – na tlačítku, nebo ve variantách skupiny (PC i telefon) */
async function ribbonAny(p, id, tap) {
  const sel = `[data-ribbon] [data-tip-id="${id}"] button`;
  if (!(await p.locator(sel).count())) {
    const key = await p.evaluate((x) => [...document.querySelectorAll('[data-ribbon] [data-variants]')].find((f) => (f.getAttribute('data-variant-ids') ?? '').split(' ').some((y) => y === x || y.endsWith('/' + x)))?.getAttribute('data-variants'), id);
    const o = p.locator(`[data-variants-open="${key}"]`).first();
    await o.scrollIntoViewIfNeeded();
    if (tap) await o.tap(); else await o.click();
    const v = p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first();
    await v.scrollIntoViewIfNeeded();
    if (tap) await v.tap(); else await v.click();
    return;
  }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
/** klepnutí na prvek panelu listu (na telefonu se nejdřív otevře spodní list) */
async function press(p, sel, tap) {
  if (tap && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  if (tap) await l.tap(); else await l.click();
}
const done = (p) => p.waitForFunction(() => { const b = document.querySelector('[data-drawing-auto]'); return b && !b.disabled; }, null, { timeout: 180000 }).then(() => settle(p));
const score = (p) => p.locator('[data-w26-score]').getAttribute('data-w26-score').then(Number);


(async () => { const N=+process.argv[3]||12;
 for (let r=0;r<N;r++) { const name='PC',opts={},tap=false; let page=null;
  const b = await chromium.launch({ args: GL, env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  try {
      const p = (page = await openCad(b, opts));
      ok(!/^✗/m.test(await run(p, BUSH)), `${name}: díl vznikl`);
      await p.evaluate(()=>{ window.__l=[]; const t0=performance.now(); let last=''; setInterval(()=>{ const d=window.mncad.getDocument(); const s=(d.drawings??[]).at(-1); const v=JSON.stringify({doc:d.name,btn:!!document.querySelector('[data-w26-confirm]'),auto:!!document.querySelector('[data-w26-auto]'),ws:!!document.querySelector('[data-drawing-workspace]'),n:(d.drawings??[]).length,ann:s&&s.annotations.map(a=>(a.auto??a.type)+(a.ra?':'+a.ra:'')).join('|'),sec:s&&s.options.sectionIn,gen:s&&String(s.options.smartGen).slice(0,40),busy:document.querySelector('[data-drawing-auto]')?.disabled}); if(v!==last){last=v; window.__l.push(Math.round(performance.now()-t0)+' '+v);} },10); });
      await newDrawing(p, tap);
      await press(p, '[data-drawing-auto]', tap);
      await done(p);
      const sc = await score(p);
      ok(sc >= 95, `${name} 01: Výkres auto z menu – skóre ${sc}`);
      await p.screenshot({ path: S + name + '-01.png' });
      const t1 = await texts(p);
      const gui = await sheetOf(p);
      // jediný pohled kreslený rovnou v řezu osou (sectionIn) popis A–A ani čáru řezu nemá – není v čem ji nakreslit
      ok(JSON.parse(gui).o.sectionIn === 'front' && t1.some((x) => /^Ra 1,6\?$/.test(x)) && t1.some((x) => /H7/.test(x)), `${name} 01: hlavní pohled v řezu, H7 a navržená drsnost na listu`);
      ok(t1.filter((x) => x === '?').length >= 2, `${name} 01: nevyplněné číslo výkresu a kreslil jsou v razítku „?“`);
      // táž sada příkazem v čisté aplikaci
      const q = await openCad(b, {});
      await run(q, BUSH + '\nvýkres auto');
      await settle(q);
      const cmd = await sheetOf(q);
      ok(gui === cmd, `${name} 01: list z menu = list z příkazu výkres auto`);
      if (gui !== cmd) { fs.writeFileSync(S + name + '-gui.json', gui); fs.writeFileSync(S + name + '-cmd.json', cmd); }
      await q.context().close();


      await p.waitForTimeout(1500);
      const okk = await p.locator('[data-w26-confirm]').count();
      console.log(r + (okk ? ' OK' : ' ZTRATA'));
      if (!okk) { console.log((await p.evaluate(()=>window.__l)).join('\n')); console.log(p.errs.join('|')); await p.screenshot({path:S+'ztrata-'+r+'.png'}); fs.writeFileSync(S+'ztrata-'+r+'.txt', await p.evaluate(()=>document.body.innerText)); }
  } catch (e) { console.log(r+' err '+String(e).slice(0,300)); }
  await b.close();
 }
})();
