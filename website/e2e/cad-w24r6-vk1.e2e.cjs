// Vlna 24, kolo 6, stopa vk1 (obejití textem kóty a tolerancí) – cesta window.mncad (agent) i GUI (člověk):
//  R4O1-1   jediná délka jako pomocná „(120)“: window.mncad.run → ✗ „na listu jen pomocná kóta (120) (a7)“, exportDrawing odmítnut;
//           GUI panel „Kontrola kót – co chybí“ ukáže položku s vysvětlením a „Doplnit“ ji doplní řádnou kótou.
//  R4O1-2/3 tolerance horním / dolním indexem a písmeno „l“ / „O“ místo číslice v doplňku kóty → ✗ (R9b / R13), export odmítnut.
//  R4O1-4   poznámka se znakem, který písmo PDF nemá („０“): agent ✗ (U+FF10), člověk u exportu PDF z GUI hláška „✗ soubor
//           neodpovídá listu … znaky, které vložené písmo nemá“.
//  R4O1-8/9 ⌖ na jiné díře nezakryje vzor 4× Ø8 H7 (stav pracovní), ⌖ na kótě vzoru ano (hotovo); závitový vzor jen ℹ (hotovo).
//  OPP1-6   ±0,5 na čepu Ø30 s drážkou pro pero → ⚠ hrubá tolerance (R10) a ✗ R9c, export odmítnut; k6 projde.
// Spuštění: E2E_BASE=http://localhost:3781 node e2e/cad-w24r6-vk1.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

const plate = (name) => [`nový díl "${name}"`, 'kvádr 120 80 20', 'díra 6,8 závit M8 hloubka 14 hloubka-závitu 10 v 15 15', 'pole 2 rozteč 90 směr X 2 rozteč 50 směr Y', 'díra 10 skrz v 60 40', 'výkres A3 na šířku pohledy přední,horní', 'výkres dokótovat'];
const pin = (name) => [`nový díl "${name}"`, 'kvádr 120 80 20', 'díra 8 skrz v 15 15', 'pole 2 rozteč 90 směr X 2 rozteč 50 směr Y', 'díra 10 skrz v 60 40', 'výkres A3 na šířku pohledy přední,horní', 'výkres dokótovat', 'výkres tolerance Ø8 H7'];
const shaft = (name) => [`nový díl "${name}"`, 'skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít', 'rotovat osa X', 'skica XY odsazení 15: drážka 30 8 v 58 0', 'vysunout 4 odebrat obráceně', 'zaoblit 1 hrany kruhové poloměr 12,5', 'srazit 1,5 hrany -X kruhové', 'závit M20×1,5 délka 25 v 0 0 0 osa X', 'výkres A3 na šířku pohledy přední,horní,levý', 'výkres dokótovat'];
const line = (log, re) => (log.split('\n').find((l) => re.test(l)) || '').trim().slice(0, 220);

(async () => {
  const b = await chromium.launch({ args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.showSaveFilePicker = undefined; });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = async (t) => { const r = String(await p.evaluate((t) => window.mncad.run(t), Array.isArray(t) ? t.join('\n') : t)); await idle(); return r; };
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 120000 }).catch(() => {});
  const exp = (f) => p.evaluate(async (f) => { try { const r = await window.mncad.exportDrawing(f); return { ok: true, check: r.check, state: r.state }; } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; } }, f);

  // ── R4O1-1: pomocná kóta (120) velikost neurčuje – agent ──
  let log = await run([...plate('Deska E1'), 'výkres upravit a7 pomocná=ano', 'výkres kontrola úplnosti']);
  ok(/^\s*✗[^\n]*kóty neúplné[^\n]*na listu jen pomocná kóta \(120\) \(a7\)[^\n]*ISO 129-1/m.test(log), `R4O1-1 agent: ✗ dims-incomplete s vysvětlením (${line(log, /pomocná kóta \(120\)/)})`);
  let e = await exp('pdf');
  ok(!e.ok, `R4O1-1: window.mncad.exportDrawing("pdf") odmítnut (${(e.msg || '').slice(0, 140)})`);

  // ── R4O1-1: GUI panel Kontrola kót ──
  await run('výkres');
  await p.waitForTimeout(2500);
  await p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first().click().catch(() => {});
  const chk = p.locator('[data-dim-check]').first();
  await chk.waitFor({ timeout: 30000 }).catch(() => {});
  ok((await chk.getAttribute('data-dim-size').catch(() => '')) === '5/6' && (await chk.getAttribute('data-dim-incomplete').catch(() => '')) === '1', `GUI: Kontrola kót – velikosti ${await chk.getAttribute('data-dim-size').catch(() => '?')}, neúplné`);
  const miss = p.locator('[data-dim-miss]').filter({ hasText: 'na listu jen pomocná kóta (120)' }).first();
  const missTxt = await miss.innerText().catch(() => '');
  ok(/120 \(délka X\)[^\n]*na listu jen pomocná kóta \(120\) \(a7\)[^\n]*odeberte závorku/.test(missTxt), `GUI: položka „Co chybí“ s vysvětlením pomocné kóty (${missTxt.replace(/\s+/g, ' ').slice(0, 200)})`);
  await p.screenshot({ path: S + 'vk1-aux-missing.png' });
  await miss.locator('[data-dim-fill]').click().catch(() => {});
  await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 20000 }).catch(() => {});
  ok((await chk.getAttribute('data-dim-size').catch(() => '')) === '6/6' && (await chk.getAttribute('data-dim-incomplete').catch(() => '')) === '0', `GUI: „Doplnit“ doplní řádnou kótu 120 – velikosti ${await chk.getAttribute('data-dim-size').catch(() => '?')}`);
  await p.screenshot({ path: S + 'vk1-aux-filled.png' });
  await p.waitForTimeout(1500);
  log = await run('výkres kontrola úplnosti');
  ok(/Úplnost kót: velikosti 6\/6 · polohy 4\/4/.test(log) && !/^\s*✗/m.test(log), `po doplnění v GUI: \`výkres kontrola úplnosti\` úplné (${line(log, /Úplnost kót/)})`);

  // ── R4O1-4: znak bez glyfu – člověk z GUI (hláška u exportu) ──
  log = await run([...plate('Deska E2'), 'výkres značka poznámka "Lapovat ０" pohled přední v 60 20']);
  e = await exp('pdf');
  ok(!e.ok && /vložené písmo nemá[^\n]*U\+FF10/.test(e.msg || ''), `R4O1-4 agent: exportDrawing odmítnut – znak bez glyfu (${(e.msg || '').slice(0, 200)})`);
  await run('výkres');
  await p.waitForTimeout(2500);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), p.getByRole('button', { name: 'PDF', exact: true }).first().click()]);
  ok(!!dl, `GUI: PDF stažen člověkem (${dl ? dl.suggestedFilename() : 'nic'})`);
  await p.waitForFunction(() => /soubor neodpovídá listu/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  const body = await p.locator('body').innerText();
  ok(/✗ soubor neodpovídá listu: PDF: znaky, které vložené písmo nemá[^\n]*„Lapovat ０“/.test(body), `GUI: hláška exportu – ✗ znaky bez glyfu (${(/soubor neodpovídá listu[^\n]*/.exec(body) || [''])[0].slice(0, 200)})`);
  await p.screenshot({ path: S + 'vk1-glyph-gui.png' });

  // ── R4O1-2 / R4O1-3: text kóty čtený jako dílna ──
  log = await run([...plate('Deska E3'), 'výkres upravit a8 přípona=" ⁺⁰˒²/₋₀˒₁"', 'výkres kontrola úplnosti']);
  ok(/^\s*✗[^\n]*tolerance jen jako text kóty \(R9b/m.test(log), `R4O1-2: tolerance indexy v příponě = ✗ R9b (${line(log, /R9b/)})`);
  ok(!(await exp('pdf')).ok, 'R4O1-2: exportDrawing odmítnut');
  log = await run([...plate('Deska E4'), 'výkres upravit a7 text="l<>"', 'výkres upravit a8 přípona="O"', 'výkres kontrola úplnosti']);
  ok(/ručně přepsaný text kóty se nepočítá \(R13\): [^\n]*„l120“/.test(log) && /ručně přepsaný text kóty se nepočítá \(R13\): [^\n]*„80O“/.test(log), `R4O1-3: „l120“ a „80O“ = ručně přepsaná hodnota (R13) (${line(log, /\(R13\)/).slice(0, 120)})`);
  ok(!(await exp('pdf')).ok, 'R4O1-3: exportDrawing odmítnut');

  // ── R4O1-8 / R4O1-9: ⌖ po skupinách, úroveň R9c ──
  await run([...pin('Deska E5'), 'výkres značka tolerance poloha 0,1 na Ø10']);
  e = await exp('pdf');
  ok(e.ok && e.state && e.state.state === 'pracovní' && e.state.open.some((x) => /R9c\): 4× Ø8/.test(x)), `R4O1-8: ⌖ na Ø10 nekryje 4× Ø8 H7 – stav ${e.state && e.state.state} (${e.state && e.state.open.join(' | ').slice(0, 160)})`);
  await run([...pin('Deska E6'), 'výkres značka tolerance poloha 0,1 na a5']);
  e = await exp('pdf');
  ok(e.ok && e.state && e.state.state === 'hotovo', `R4O1-8: ⌖ na kótě vzoru a5 – stav ${e.state && e.state.state}`);
  log = await run([...plate('Deska E7'), 'výkres stav']);
  ok(/ℹ[^\n]*\(R9c\): 4× M8[^\n]*u šroubů v průchozích dírách obecná tolerance obvykle stačí/.test(log), `R4O1-9: závitový vzor = ℹ s odůvodněním (${line(log, /R9c\): 4× M8/).slice(0, 120)})`);
  e = await exp('pdf');
  ok(e.ok && e.state.state === 'hotovo', `R4O1-9: závitový vzor – stav ${e.state && e.state.state}`);

  // ── VER4-vr-OPP1-6: hrubá tolerance na lícovaném Ø ──
  log = await run([...shaft('Hřídel E8'), 'výkres tolerance Ø30 ±0,5', 'výkres kóta svisle pohled horní 58 -4 58 4 odsazení 12', 'výkres tolerance 8 P9', 'výkres stav']);
  ok(/⚠[^\n]*Ø30 ±0,5: hrubá tolerance na lícovaném průměru \(R10\)/.test(log), `OPP1-6: ⚠ R10 hrubá tolerance (${line(log, /hrubá tolerance na lícovaném/).slice(0, 160)})`);
  ok(/^\s*✗[^\n]*čep Ø30 s drážkou pro pero[^\n]*±0,5[^\n]*hrubá/m.test(log), 'OPP1-6: ✗ R9c – čep s ±0,5 není lícovaný');
  ok(!(await exp('pdf')).ok, 'OPP1-6: exportDrawing odmítnut');

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
