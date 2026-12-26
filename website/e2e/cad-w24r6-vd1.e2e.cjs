// Vlna 24, kolo 6, stopa vd1 (dokótovat: umístění, překryvy a duplicity) – GUI regrese na neutrálních dílech:
//  VER4-vr-OPP1-23 / R4O1-13  kolo s nábojem: panel „Kontrola kót – co chybí“ › „Doplnit vše“ → nic nechybí, dₐ jednou (Ø52,
//                             žádná délková 52 přes obrys), list bez překryvů (osy přes texty kót se počítají).
//  REG4-2-3                   čep Ø60 + ruční 60 napříč kruhovým obrysem → blok „Řetězce a závorky kót“ ukáže ⚠ duplicitu
//                             (drawing.dim-duplicate) s tlačítkem „Udělat pomocnou“ → po klepnutí nález zmizí.
//  VER4-v-TXT-11              popis díry „Ø16 skrz“ + ruční R8 téže kružnice (window.mncad) → ⚠ duplicita, výstup PRACOVNÍ.
//  REG4-2-5                   deska + dokótovat při automatickém měřítku → žádný text přes rám.
//  REG4-2-9                   tabulka děr → písmena děr mimo kružnice.
//  RPL-QA-FULL-14-TAB-RAM     pastorek soukolí na A4 → tabulka ozubení bez centrovací značky přes text.
//  REG4-3-5                   svařenec deska + žebro → značka svaru na výkresu sestavy bez překryvů.
// Spuštění: E2E_BASE=http://localhost:3783 node e2e/cad-w24r6-vd1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3783').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String(e && e.message || e).slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const closeDrawing = async () => {
    await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
  };
  const openDrawing = async (script) => {
    const log = await run(script);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForTimeout(2500);
    return String(log);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const fillAll = async () => {
    await p.locator('[data-dim-add-all]').click();
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(1500);
  };
  const lastDrawing = async () => { const d = await getDoc(); return (d.drawings || [])[d.drawings.length - 1] || {}; };
  const sheetState = async () => String(await run('výkres stav'));
  /** souhrn „Překryvy na listu: N“ a řádky ⚠ překryv (souhrn 0 je úspěch) */
  const overlapsOf = (st) => {
    const sum = /Překryvy na listu: (\d+)/.exec(st);
    const lines = st.split('\n').filter((l) => /překryv/i.test(l) && !/bez překryv/i.test(l) && !/Překryvy na listu: 0\b/.test(l));
    return { n: sum ? Number(sum[1]) : -1, lines };
  };
  /** délka délkové kóty (mm modelu) – vodorovná / svislá */
  const linLen = (a) => (a.kind === 'horizontal' ? Math.abs(a.b[0] - a.a[0]) : a.kind === 'vertical' ? Math.abs(a.b[1] - a.a[1]) : NaN);

  // ═════════════ VER4-vr-OPP1-23 / R4O1-13: kolo s nábojem – „Doplnit vše“, dₐ jednou, bez překryvů ═════════════
  await step('kolo-naboj', async () => {
    await openDrawing('nový díl "Kolo G1"\nkolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15\nvýkres A3\nkótovat nic\nvýkres');
    await openCheck();
    await fillAll();
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `OPP1-23: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
    const anns = (await lastDrawing()).annotations || [];
    const dims = anns.filter((a) => a.type === 'dim');
    const d52 = dims.filter((a) => !a.prefix && Math.abs(linLen(a) - 52) < 0.05);
    ok(d52.length === 0, `OPP1-23: dₐ není kótováno délkovou 52 vedle Ø52 (${d52.length} × 52)`);
    ok(dims.some((a) => a.prefix === 'Ø' && Math.abs(linLen(a) - 52) < 0.05), 'OPP1-23: Ø52 (dₐ) na listu jednou');
    ok((await p.locator('[data-dim-rule="drawing.dim-duplicate"]').count()) === 0, 'OPP1-23: blok pravidel bez duplicit');
    const st = await sheetState();
    const ov = overlapsOf(st);
    ok(/Duplicity: žádné/.test(st), 'OPP1-23: výkres stav – Duplicity: žádné');
    ok(ov.n === 0 && ov.lines.length === 0, `R4O1-13: list kola bez překryvů (osy × texty se počítají) – ${ov.n}${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 300) : ''}`);
    await p.screenshot({ path: S + 'kolo-naboj.png' });
    await closeDrawing();
  });

  // ═════════════ REG4-2-3: ruční 60 napříč čepem Ø60 – ⚠ duplicita v GUI, oprava jedním klepnutím ═════════════
  await step('duplicita-gui', async () => {
    await openDrawing('nový díl "Čep G2"\nválec 60 40\nvýkres A3 na šířku pohledy přední,horní\nvýkres dokótovat\nvýkres kóta vodorovně pohled horní -30 0 30 0\nvýkres');
    await openCheck();
    const rule = p.locator('[data-dim-rule="drawing.dim-duplicate"]').first();
    ok(await rule.isVisible({ timeout: 20000 }).catch(() => false), 'REG4-2-3: blok „Řetězce a závorky kót“ ukazuje ⚠ duplicitní kótu');
    const txt = (await rule.innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/duplicitní kóta \(ISO 129-1/.test(txt) && /Ø60/.test(txt) && /60/.test(txt), `REG4-2-3: text nálezu „${txt.slice(0, 200)}“`);
    const fix = rule.locator('[data-dim-rule-fix]');
    ok((await fix.count()) === 1, 'REG4-2-3: nález má tlačítko opravy (Udělat pomocnou)');
    if (await fix.count()) {
      await fix.click();
      await p.waitForTimeout(2000);
      ok((await p.locator('[data-dim-rule="drawing.dim-duplicate"]').count()) === 0, 'REG4-2-3: po „Udělat pomocnou“ duplicita zmizí (nadbytečná kóta v závorce)');
      const anns = (await lastDrawing()).annotations || [];
      ok(anns.some((a) => a.type === 'dim' && a.view === 'top' && a.prefix === '(' && a.suffix === ')'), 'REG4-2-3: ruční 60 je teď pomocná (60)');
    }
    await p.screenshot({ path: S + 'duplicita-gui.png' });
    await closeDrawing();
  });

  // ═════════════ VER4-v-TXT-11: popis díry + ruční R téže kružnice (window.mncad) ═════════════
  await step('popis-r', async () => {
    const log = String(await run('nový díl "Deska G3"\nkvádr 60 40 10\ndíra 16 skrz v 20 20\nvýkres A3 na šířku pohledy horní,přední\nvýkres dokótovat\nvýkres kóta poloměr pohled horní střed 20 20 r 8\nvýkres stav'));
    ok(/Duplicity \(1\)/.test(log) || /duplicitní kóta \(ISO 129-1/.test(log), 'TXT-11: popis „Ø16 skrz“ a ruční R8 = duplicita');
    ok(!/Duplicity: žádné/.test(log), 'TXT-11: výkres stav neříká „Duplicity: žádné“');
    const ex = String(await run('výkres ověřit výstup'));
    ok(/PRACOVNÍ/.test(ex) && !/HOTOVO/.test(ex.replace(/PRACOVNÍ[^\n]*/g, '')), `TXT-11: výstup PRACOVNÍ (${(/(HOTOVO|PRACOVNÍ)[^\n]{0,80}/.exec(ex) || [''])[0]})`);
  });

  // ═════════════ REG4-2-5: automatické měřítko + dokótovat → nic přes rám ═════════════
  await step('ram', async () => {
    const log = String(await run('nový díl "Deska G4"\nkvádr 140 70 15\ndíra 9 skrz v 20 20\ndíra 9 skrz v 120 50\nvýkres A3 na šířku pohledy přední,horní\nvýkres dokótovat\nvýkres stav'));
    const ov = overlapsOf(log);
    ok(ov.n === 0 && !/text × rám/.test(log), `REG4-2-5: deska po dokótování bez textu přes rám (${ov.n})${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 200) : ''}`);
  });

  // ═════════════ REG4-2-9: tabulka děr – písmena mimo kružnice ═════════════
  await step('tabulka-der', async () => {
    const log = String(await run('nový díl "Deska G5"\nkvádr 90 60 10\ndíra 8 skrz v 15 15 10 v 75 15 10 v 45 45 10\nvýkres A3 na šířku pohledy horní,přední měřítko 1:1 tabulka děr ano\nkótovat chytře díry tabulka\nvýkres stav'));
    const ov = overlapsOf(log);
    ok(ov.n === 0 && !/text × geometrie/.test(log), `REG4-2-9: písmena tabulky děr bez překryvu (${ov.n})${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 200) : ''}`);
  });

  // ═════════════ RPL-QA-FULL-14-TAB-RAM: tabulka ozubení pastorku na A4 ═════════════
  await step('tabulka-ozubeni', async () => {
    await run('soukolí čelní m 2 z1 12 z2 36 a 48,6 b 10');
    const log = String(await run('záložka "Pastorek m2 z12"\nvýkres A4 na šířku\nvýkres doplnit kóty\nvýkres stav'));
    const ov = overlapsOf(log);
    ok(/Tabulka ozubení:/.test(log) && ov.n === 0, `RPL-QA-FULL-14: tabulka ozubení na A4 bez centrovací značky přes text (${ov.n})${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 200) : ''}`);
  });

  // ═════════════ REG4-3-5: značka svaru na výkresu sestavy ═════════════
  await step('svar-sestava', async () => {
    const log = String(await run('nový díl "Deska G6"\nkvádr 100 60 10\nnový díl "Žebro G6"\nkvádr 10 60 40\nnová sestava "Svařenec G6"\nvložit "Deska G6" ukotvit\nvložit "Žebro G6" v 45 0 10\nsestava svar "Žebro G6" "Deska G6" koutový a5 metoda 135\nvýkres nový\nvýkres stav'));
    const ov = overlapsOf(log);
    ok(ov.n === 0, `REG4-3-5: výkres sestavy se značkou svaru bez překryvů (${ov.n})${ov.lines.length ? ' – ' + ov.lines.join(' | ').slice(0, 200) : ''}`);
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2000);
    const svg = await p.locator('[data-sheet] > div svg').first().innerHTML().catch(() => '');
    ok(/>a5</.test(svg), 'REG4-3-5: značka svaru „a5“ je na listu v GUI');
    await p.screenshot({ path: S + 'svar-sestava.png' });
    await closeDrawing();
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
