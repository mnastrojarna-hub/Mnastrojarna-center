// Vlna 24, kolo 11, stopa k11 – výchozí list Chytrých kót je ✓ bez dokótování (GUI, myší), neutrální díly:
//  1. RES9-ZAPUSTENY – kvádr osazení zapuštěný do desky (dno 5 mm v desce): karta Výkres → „Výkres“ myší vytvoří výchozí
//     list; panel „Kontrola kót – co chybí“ (klik myší) je ✓ n/n; na listu je výška nad deskou 10 (viditelná část), žádné
//     „rozměr 15 … není v žádném pohledu vidět – kótujte ručně“ a R8 nežádá rozměr nástroje 15.
//  2. RES9-PRESAH – výstupek vysunutý ze skici přesahující desku: výchozí list ✓, délka desky 100 je určující kóta (ne „(100)“)
//     a list nemá uzavřený řetězec (R18b – blok „Řetězce a závorky kót“ má 0 nálezů).
// Spuštění: E2E_BASE=http://localhost:3797 node e2e/cad-w24r11-k.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3797').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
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
  /** karta pásu „Výkres“ a tlačítko „Výkres“ – skutečné kliknutí myší na střed prvku */
  const clickAt = async (box) => { await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(120); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
  const openDefaultSheetByMouse = async () => {
    const tab = await p.evaluate(() => {
      const row = document.querySelector('[data-ribbon]').previousElementSibling;
      const t = [...row.querySelectorAll(':scope > button')].find((x) => x.innerText.trim() === 'Výkres');
      if (!t) return null;
      const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height };
    });
    if (!tab) throw new Error('karta Výkres v pásu nenalezena');
    await clickAt(tab); await p.waitForTimeout(400);
    const btn = p.locator('[data-ribbon] [data-tip-id="drw"] button').first();
    await btn.waitFor({ timeout: 20000 });
    await clickAt(await btn.boundingBox());
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 120000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(2500);
  };
  const openCheck = async () => {
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await clickAt(await btn.boundingBox());
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
  };
  const dc = () => p.locator('[data-dim-check]').first();
  const verdict = async (name) => {
    const inc = await dc().getAttribute('data-dim-incomplete');
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const miss = await p.locator('[data-dim-miss]').allInnerTexts();
    ok(inc === '0' && /^(\d+)\/\1$/.test(sz || '') && /^(\d+)\/\1$/.test(ps || ''), `${name}: výchozí list ✓ – velikosti ${sz}, polohy ${ps}${miss.length ? ' · chybí: ' + miss.join(' | ') : ''}`);
    return { sz, ps };
  };
  const sheetAnns = async () => { const d = await getDoc(); const s = (d.drawings || [])[0] || {}; return s.annotations || []; };
  /** délkové kóty listu: hodnota (mm modelu) a pomocná v závorce */
  const linDims = (anns) => anns.filter((a) => a.type === 'dim' && (a.kind === 'horizontal' || a.kind === 'vertical')).map((a) => ({ v: Math.round(Math.abs(a.kind === 'horizontal' ? a.b[0] - a.a[0] : a.b[1] - a.a[1]) * 1000) / 1000, aux: a.prefix === '(', auto: String(a.auto || '') }));

  // ═════════════ 1. kvádr zapuštěný do desky: výška nad deskou (viditelná část) ═════════════
  await step('zapusteny', async () => {
    const log = String(await run('nový díl "Deska zapuštěná K11"\nkvádr 100 60 10\nkvádr 40 30 15 v 30 15 5'));
    ok(!/^✗/m.test(log), 'model desky se zapuštěným kvádrem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('zapuštěný kvádr');
    const dims = linDims(await sheetAnns());
    ok(dims.some((d) => d.v === 10 && !d.aux && /^box:/.test(d.auto)), `výška nad deskou 10 je určující kóta kvádru (${dims.map((d) => (d.aux ? `(${d.v})` : d.v)).join(' · ')})`);
    ok(!dims.some((d) => d.v === 15), 'na listu není rozměr nástroje 15');
    const ws = await p.locator('[data-drawing-workspace]').innerText();
    ok(!/není v žádném pohledu vidět/.test(ws), 'žádné „není v žádném pohledu vidět – kótujte ručně“');
    ok(!/\b15 \(Kvádr/.test(ws), 'Kontrola kót nežádá rozměr nástroje 15');
    const rules = await p.locator('[data-dim-rules]').first().getAttribute('data-dim-rules');
    ok(rules === '0', `řetězce a závorky kót v pořádku (R18a/R18b) – nálezů ${rules}`);
    await p.screenshot({ path: S + 'zapusteny.png' });
    await closeDrawing();
  });

  // ═════════════ 2. výstupek přesahující desku: délka desky určující, bez uzavřeného řetězce ═════════════
  await step('presah', async () => {
    const log = String(await run('nový díl "Deska s přesahem K11"\nkvádr 100 60 10\nskica XY odsazení 10: obdélník 40 30 v 100 30\nvysunout 12'));
    ok(!/^✗/m.test(log), 'model desky s přesahujícím výstupkem bez chyby');
    await openDefaultSheetByMouse();
    await openCheck();
    await verdict('výstupek přesahující desku');
    const dims = linDims(await sheetAnns());
    ok(dims.some((d) => d.v === 100 && !d.aux), `délka desky 100 je určující kóta (${dims.map((d) => (d.aux ? `(${d.v})` : d.v)).join(' · ')})`);
    ok(!dims.some((d) => d.v === 100 && d.aux), 'délka desky není jen pomocná „(100)“');
    const ws = await p.locator('[data-drawing-workspace]').innerText();
    // blok „Řetězce a závorky kót“ panelu Kontrola kót (R18a/R18b): 0 nálezů – jeho text „v pořádku (… žádný uzavřený řetězec)“
    // obsahuje slova „uzavřený řetězec“, proto se ověřuje počet nálezů a text varování R18b
    const rules = await p.locator('[data-dim-rules]').first().getAttribute('data-dim-rules');
    ok(rules === '0' && !/uzavřený řetězec kót bez pomocné/.test(ws), `list bez uzavřeného řetězce kót (R18b) – nálezů ${rules}`);
    await p.screenshot({ path: S + 'presah.png' });
    await closeDrawing();
  });

  ok(errs.length === 0, 'bez chyb stránky' + (errs.length ? ' – ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch((e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
