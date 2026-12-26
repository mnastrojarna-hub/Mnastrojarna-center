// Vlna 24, kolo 3, stopa f (R8 / K1 / R13 – kontrola úplnosti kót z výsledného tělesa) – GUI a cesta window.mncad:
//  R8 / K1-1  list agenta: R5 na díře nesplní „4× R5“ zaoblení → ✗ drawing.dims-incomplete s plochami F… a pohledem;
//             window.mncad.exportDrawing("pdf") (cesta agenta v prohlížeči) export odmítne.
//  K1-kódy    člověk: panel „Kontrola kót – co chybí“ ukáže položky z tělesa (data-dim-item="brep:round:5", chybí),
//             „Přidat kótu“ doplní 4× R5; list je pak člověka (by = user) a export nástroj nezakáže (⚠ jen varování),
//             „Přidat kótu“ u polohy díry → nic nechybí; patička panelu: kontrola z výsledného tělesa.
// Spuštění: E2E_BASE=http://localhost:3741 node e2e/cad-w24r3-f.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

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
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 60000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const exportPdf = () => p.evaluate(async () => { try { const r = await window.mncad.exportDrawing('pdf'); return { ok: true, name: r.name, warnings: r.warnings || [] }; } catch (e) { return { ok: false, msg: String(e && e.message || e) }; } });

  // ── list agenta: R5 na díře ≠ 4× R5 zaoblení, chybí i poloha díry Y ──
  const script = [
    'nový díl "Blok F"', 'kvádr 80 50 20', 'zaoblit 5 hrany svislé', 'díra 10 skrz v 40 25 20',
    'výkres A3 na šířku pohledy přední,horní', 'výkres nepředepsané ISO 2768-mK', 'výkres smazat vše',
    'výkres kóta vodorovně pohled horní 0 0 80 0', 'výkres kóta svisle pohled horní 0 0 0 50', 'výkres kóta svisle pohled přední 0 0 0 20',
    'výkres kóta průměr pohled horní střed 40 25 r 5', 'výkres kóta vodorovně pohled horní 0 25 40 25',
    'výkres kóta poloměr pohled horní střed 40 25 r 5', 'výkres kontrola kót',
  ].join('\n');
  let log = String(await run(script));
  await idle();
  ok(/✗ .*kóty neúplné – chybí 2 .*4× R5 \(Zaoblení 1 · F\d+/.test(log), 'R8/K1-1: list agenta ✗ – chybí 4× R5 s plochami (R5 díry nesplní zaoblení)');
  ok(/\[pohled horní\]/.test(log), 'R8: chybějící položka s pohledem');
  let d = await getDoc();
  ok(d.drawings && d.drawings[0].by === 'agent', `list nese původ agent (${d.drawings && d.drawings[0].by})`);
  let ex = await exportPdf();
  ok(!ex.ok && /export odmítnut – výkres agenta musí být dokótovaný celý/.test(ex.msg || ''), `K1-kódy: window.mncad.exportDrawing listu agenta odmítnut (${(ex.msg || ex.name || '').slice(0, 120)})`);

  // ── člověk v GUI: panel Kontrola kót, Přidat kótu u zaoblení ──
  await run('výkres');
  await p.waitForTimeout(2500); await idle();
  await p.getByRole('button', { name: /Kontrola kót/ }).first().click().catch(() => {});
  const dc = () => p.locator('[data-dim-check]').first();
  await dc().waitFor({ timeout: 30000 }).catch(() => {});
  const round = p.locator('[data-dim-item^="brep:round:5"]').first();
  ok((await round.getAttribute('data-dim-status').catch(() => '')) === 'missing', 'panel: položka z tělesa brep:round:5 (4× R5) chybí');
  ok(/4× R5/.test(await round.innerText().catch(() => '')), 'panel: text položky „4× R5“');
  ok((await dc().getAttribute('data-dim-incomplete').catch(() => '')) === '1', 'panel: kóty neúplné');
  await p.screenshot({ path: S + 'f-panel-missing.png' });
  await p.locator('[data-dim-add^="brep:round:5"]').first().click().catch(() => {});
  await p.waitForTimeout(2500); await idle();
  ok((await p.locator('[data-dim-item^="brep:round:5"]').first().getAttribute('data-dim-status').catch(() => '')) === 'ok', 'panel: Přidat kótu → 4× R5 splněno');
  ok((await dc().getAttribute('data-dim-incomplete').catch(() => '')) === '1', 'panel: dál chybí poloha díry Y (člověk dostane ⚠ a panel)');
  await p.waitForTimeout(1500);
  d = await getDoc();
  ok(d.drawings && d.drawings[0].by === 'user', `po úpravě v GUI je list člověka (${d.drawings && d.drawings[0].by})`);
  ex = await exportPdf();
  ok(ex.ok && ex.warnings.some((w) => /kóty neúplné/.test(w)), `člověk: export listu se nezakáže, jen ⚠ (${ex.ok ? ex.warnings.join(' | ').slice(0, 140) : ex.msg})`);
  ok((await p.locator('[data-dim-basis]').first().getAttribute('data-dim-basis').catch(() => '')) === 'brep', 'panel: kontrola vychází z výsledného tělesa');
  await p.locator('[data-dim-add^="holepos:"]').first().click().catch(() => {});
  await p.waitForTimeout(2500); await idle();
  ok((await dc().getAttribute('data-dim-incomplete').catch(() => '')) === '0', `panel: Přidat kótu u polohy díry → nic nechybí (velikosti ${await dc().getAttribute('data-dim-size').catch(() => '?')}, polohy ${await dc().getAttribute('data-dim-pos').catch(() => '?')})`);
  await p.screenshot({ path: S + 'f-panel-ok.png' });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
