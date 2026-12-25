// Vlna 24, kolo 3, stopa r (R15 / K14 – přepočet výkresu po změně modelu) – GUI a cesta window.mncad:
//  R15a       změna rozměru modelu → nad listem výrazný pruh „Model se změnil – Přepočítat výkres“ (data-drawing-outdated),
//             list zešedlý (data-sheet-grey) a označený „Zastaralý výkres“, odznak ⟳ na záložce listu; i na telefonu.
//  R15-agent  `výkres stav` ukáže „⚠ Přepočet: model se změnil …“; window.mncad.exportDrawing listu agenta = odmítnut.
//  R15b       „Přepočítat výkres“ → kóta má novou hodnotu (Ø12) a starou toleranci H7 (id, odsazení zůstanou);
//             smazaný prvek → kóta se nesmaže, je červeně (data-dim-lost) v seznamu osiřelých (data-drawing-orphans)
//             s „Připojit jinam“ (výběr nové geometrie) a „Smazat“.
//  R15e       po přepočtu se otevře panel Kontrola kót; nový prvek bez kóty v něm hned chybí.
//  Nastavení  „Přepočítávat výkres automaticky“ → po změně modelu se list přepočítá sám (žádný pruh).
// Spuštění: E2E_BASE=http://localhost:3747 node e2e/cad-w24r3-r.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const line = (t, re) => (String(t).split('\n').find((l) => re.test(l)) || '').slice(0, 240);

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
  const sheet0 = (d) => (d.drawings || [])[0] || {};
  const dimA4 = (d) => (sheet0(d).annotations || [])[3] || {};
  const tolOf = (a) => JSON.stringify([a.suffix || null, a.tolerance || null]);
  const banner = () => p.locator('[data-drawing-outdated]').first();
  const openDrawing = async () => {
    await run('výkres');
    await p.waitForTimeout(2500); await idle();
  };

  // ── neutrální deska s dírou Ø8, ručně dokótovaná, H7 na průměru (a4) ──
  const script = [
    'nový díl "Deska P15"', 'kvádr 100 60 20', 'díra 8 skrz v 15 15 20', 'výkres nepředepsané ISO 2768-mK',
    'výkres A3 na šířku pohledy přední,horní', 'kótovat nic',
    'výkres kóta vodorovně pohled horní 0 0 100 0', 'výkres kóta svisle pohled horní 0 0 0 60', 'výkres kóta svisle pohled přední 0 0 0 20',
    'výkres kóta průměr pohled horní střed 15 15 r 4 odsazení 12', 'výkres kóta vodorovně pohled horní 0 15 15 15',
    'výkres kóta svisle pohled horní 15 0 15 15', 'výkres tolerance a4 H7', 'výkres stav',
  ].join('\n');
  let log = String(await run(script));
  await idle();
  ok(!/Přepočet: model se změnil/.test(log), 'výchozí list odpovídá modelu (bez „Přepočet“)');
  let d = await getDoc();
  const a4 = dimA4(d);
  const basis0 = sheet0(d).basis || {};
  ok(a4.r === 4 && /H7/.test(tolOf(a4)) && /^r·/.test(basis0.rev || ''), `výchozí: a4 = Ø8 s H7, list nese razítko přepočtu (${basis0.rev}) ${tolOf(a4)}`);
  await openDrawing();
  ok((await p.locator('[data-drawing-outdated]').count()) === 0, 'aktuální list: žádný pruh „Model se změnil“');

  // ── R15a: změna rozměru modelu → výrazný pruh, zešedlý a označený list; text a export agenta ──
  log = String(await run('záložka "Deska P15"\nupravit "Díra 1" diameter=12\nvýkres stav'));
  await idle();
  ok(/⚠ Přepočet: model se změnil – list „List 1“ je spočítaný z modelu r·\w+, model je teď r·\w+: kóty mají novou hodnotu \(a4 Ø8 ?H7 → Ø12 ?H7\)/.test(log), 'R15-agent: výkres stav – ' + line(log, /Přepočet/));
  let ex = await exportPdf();
  ok(!ex.ok && /export odmítnut/.test(ex.msg || '') && /model se změnil/.test(ex.msg || ''), `R15-agent: window.mncad.exportDrawing zastaralého listu agenta odmítnut (${(ex.msg || ex.name || '').slice(0, 140)})`);
  await openDrawing();
  await banner().waitFor({ timeout: 30000 }).catch(() => {});
  ok(await banner().isVisible().catch(() => false), 'R15a: pruh „Model se změnil“ je vidět');
  ok(/Model se změnil/.test(await banner().innerText().catch(() => '')), 'R15a: text pruhu „⟳ Model se změnil“');
  const bb = await banner().boundingBox().catch(() => null);
  const sheetBox = await p.locator('[data-sheet-grey]').first().boundingBox().catch(() => null);
  ok(!!bb && bb.width > 600, `R15a: pruh přes celou šířku plochy listu (${bb && Math.round(bb.width)} px)`);
  ok((await p.locator('[data-sheet-grey]').count()) === 1 && !!sheetBox, 'R15a: list zešedlý (data-sheet-grey)');
  ok(await p.locator('[data-drawing-outdated-mark]').first().isVisible().catch(() => false), 'R15a: list označený „Zastaralý výkres“');
  ok((await p.locator('[data-sheet-outdated]').count()) >= 1, 'R15a: odznak ⟳ na záložce listu');
  const rc = p.locator('[data-drawing-recompute="sheet"]').first();
  const rb = await rc.boundingBox().catch(() => null);
  ok(!!rb && rb.height >= 44, `R15a: výrazné tlačítko „Přepočítat výkres“ (výška ${rb && Math.round(rb.height)} px)`);
  await p.screenshot({ path: S + 'r-outdated.png' });

  // ── R15b + R15e: Přepočítat → nová hodnota, tolerance H7 zůstala, panel Kontrola kót ──
  await rc.click();
  await p.waitForTimeout(2500); await idle();
  ok((await p.locator('[data-drawing-outdated]').count()) === 0 && (await p.locator('[data-drawing-outdated-strip]').count()) === 0 && (await p.locator('[data-sheet-grey]').count()) === 0, 'R15b: po přepočtu pruh i zešednutí zmizely');
  await p.waitForTimeout(1500);
  d = await getDoc();
  const n4 = dimA4(d);
  ok(n4.r === 6 && n4.id === a4.id && n4.offset === a4.offset && tolOf(n4) === tolOf(a4), `R15b: a4 má novou hodnotu Ø12 a starou toleranci H7, id a odsazení zůstaly (r=${n4.r}, ${tolOf(n4)})`);
  ok((sheet0(d).basis || {}).rev && sheet0(d).basis.rev !== basis0.rev, `R15b: razítko přepočtu = nynější revize (${basis0.rev} → ${(sheet0(d).basis || {}).rev})`);
  const dc = () => p.locator('[data-dim-check]').first();
  await dc().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await dc().isVisible().catch(() => false), 'R15e: po přepočtu je otevřený panel Kontrola kót');
  ok((await dc().getAttribute('data-dim-incomplete').catch(() => '')) === '0', `R15e: kóty úplné (velikosti ${await dc().getAttribute('data-dim-size').catch(() => '?')}, polohy ${await dc().getAttribute('data-dim-pos').catch(() => '?')})`);
  const svgTxt = await p.evaluate(() => [...document.querySelectorAll('svg text')].map((t) => t.textContent).join(' ')).catch(() => '');
  ok(!/\bØ8\b/.test(svgTxt) && (/Ø12/.test(svgTxt) || !/Ø/.test(svgTxt)), `R15b: na listu už není Ø8 (text listu: ${/Ø12/.test(svgTxt) ? 'Ø12' : 'bez textových prvků Ø'})`);
  await p.screenshot({ path: S + 'r-recomputed.png' });
  log = String(await run('záložka "Deska P15"\nvýkres stav'));
  ok(!/Přepočet: model se změnil/.test(log), 'R15-agent: po přepočtu výkres stav bez „Přepočet: model se změnil“');

  // ── R15b: smazaný prvek → kóta zčervená a je v seznamu osiřelých; nový prvek bez kóty chybí (R15e) ──
  log = String(await run('záložka "Deska P15"\nsmazat "Díra 1"\ndíra 10 skrz v 85 45 20'));
  await idle();
  await openDrawing();
  await banner().waitFor({ timeout: 30000 }).catch(() => {});
  ok(await banner().isVisible().catch(() => false), 'R15a: po smazání prvku znovu pruh „Model se změnil“');
  // telefon: plocha listu je úzká – pruh přes celou šířku okna nad panelem a listem, tlačítko přes celou šířku
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(1200);
  const strip = p.locator('[data-drawing-outdated-strip]').first();
  const pb = await strip.boundingBox().catch(() => null);
  const prb = await p.locator('[data-drawing-recompute="strip"]').first().boundingBox().catch(() => null);
  ok(!!pb && pb.x <= 1 && pb.width >= 380 && pb.y < 300 && !!prb && prb.height >= 44 && prb.width >= 300 && (await p.locator('[data-drawing-recompute="strip"]').first().isVisible().catch(() => false)), `R15a telefon: pruh přes celou šířku displeje 390 px nahoře, tlačítko přes celou šířku (pruh x=${pb && Math.round(pb.x)} y=${pb && Math.round(pb.y)} š=${pb && Math.round(pb.width)}, tlačítko ${prb && Math.round(prb.width)}×${prb && Math.round(prb.height)})`);
  ok(!(await banner().isVisible().catch(() => false)), 'R15a telefon: pruh v úzké ploše listu skrytý (jen jeden pruh)');
  await p.screenshot({ path: S + 'r-phone.png' });
  await p.setViewportSize({ width: 1500, height: 950 });
  await p.waitForTimeout(1200);
  ok(await banner().isVisible().catch(() => false) && !(await strip.isVisible().catch(() => false)), 'R15a počítač: pruh přes list, pruh pro telefon skrytý');
  await p.locator('[data-drawing-recompute="sheet"]').first().click();
  await p.waitForTimeout(2500); await idle();
  const orph = p.locator('[data-drawing-orphans]').first();
  await orph.waitFor({ timeout: 20000 }).catch(() => {});
  const orphanA4 = orph.locator('[data-orphan="a4"]');
  // vlna 25 (fix 1): přesný počet. Smazaná „Díra 1“ nesla tři kóty: a4 Ø (plocha díry) a a5 / a6 – polohy 15 od kraje ke STŘEDU
  // díry (bod 15 15). Po smazání střed díry v modelu není, takže osiřelé jsou právě a4, a5, a6 (nová díra v 85 45 je jinde).
  const orphanIds = await orph.locator('[data-orphan]').evaluateAll((els) => els.map((e) => e.getAttribute('data-orphan')).sort().join(','));
  ok((await orph.getAttribute('data-drawing-orphans')) === '3' && orphanIds === 'a4,a5,a6' && await orphanA4.isVisible(), `R15b: osiřelé kóty přesně a4 (Ø), a5, a6 (polohy středu smazané díry) – ${orphanIds}`);
  ok((await p.locator('[data-orphan="a4"]').count()) === 1 && /Ø12/.test(await p.locator('[data-orphan="a4"]').first().innerText().catch(() => '')), `R15b: v seznamu je a4 Ø12 H7 – poslední hodnota před smazáním díry (${(await p.locator('[data-orphan="a4"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120)})`);
  ok((await p.locator('[data-dim-lost]').count()) >= 1, 'R15b: osiřelá kóta je na listu červeně (data-dim-lost)');
  d = await getDoc();
  ok(dimA4(d).id === a4.id && /H7/.test(tolOf(dimA4(d))), 'R15b: osiřelá kóta se nesmazala tiše (id a H7 zůstaly)');
  await dc().waitFor({ timeout: 20000 }).catch(() => {});
  ok((await dc().getAttribute('data-dim-incomplete').catch(() => '')) === '1' && (await p.locator('[data-dim-check] [data-dim-status="missing"]').count()) >= 1, `R15e: nový prvek bez kóty je hned v panelu jako chybějící (polohy ${await dc().getAttribute('data-dim-pos').catch(() => '?')}, velikosti ${await dc().getAttribute('data-dim-size').catch(() => '?')})`);
  await p.screenshot({ path: S + 'r-orphans.png' });
  await orphanA4.locator('[data-orphan-attach]').click();
  await p.waitForTimeout(500);
  ok(/vybírám/.test(await orphanA4.locator('[data-orphan-attach]').innerText().catch(() => '')), 'R15b: „Připojit jinam“ zapne výběr nové geometrie');
  await p.keyboard.press('Escape').catch(() => {});
  await p.waitForTimeout(400);
  const otherIds = (sheet0(d).annotations || []).filter((ann) => ann.id !== a4.id).map((ann) => ann.id);
  await orphanA4.locator('[data-orphan-delete]').click();
  await p.waitForFunction((id) => !window.mncad.getDocument().drawings[0].annotations.some((ann) => ann.id === id), a4.id, { timeout: 30000 });
  await idle();
  d = await getDoc();
  ok(JSON.stringify((sheet0(d).annotations || []).map((ann) => ann.id)) === JSON.stringify(otherIds), 'R15b: „Smazat“ odstraní a4 a zachová ostatní kóty');

  // ── Nastavení → Výkres: přepočítávat automaticky ──
  await p.keyboard.press('Control+,'); await p.waitForTimeout(700);
  const setNav = p.locator('nav').filter({ hasText: 'Klávesové zkratky' }).first();
  await setNav.getByRole('button', { name: 'Výkres' }).first().click().catch(() => {});
  await p.waitForTimeout(300);
  const autoToggle = p.locator('label').filter({ hasText: 'Přepočítávat výkres automaticky po změně modelu' }).first();
  await autoToggle.click().catch(() => {});
  ok(await autoToggle.locator('input[type=checkbox]').isChecked().catch(() => false), 'Nastavení → Výkres: volba „Přepočítávat výkres automaticky po změně modelu“ zapnuta');
  await p.getByRole('button', { name: 'OK', exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(600);
  const before = (sheet0(await getDoc()).basis || {}).rev;
  const a1 = JSON.stringify((sheet0(await getDoc()).annotations || [])[0] || {});
  await run('záložka "Deska P15"\nupravit "Kvádr 1" size=110;60;20');
  await idle();
  await run('výkres');
  const autoMsg = await p.waitForFunction(() => document.body.innerText.includes('automaticky (Nastavení → Výkres)'), null, { timeout: 40000 }).then(() => true).catch(() => false);
  await p.waitForTimeout(2500); await idle();
  d = await getDoc();
  const after = (sheet0(d).basis || {}).rev;
  ok((await p.locator('[data-drawing-outdated]').count()) === 0 && after && after !== before, `Nastavení „přepočítávat automaticky“: list přepočítán sám, bez pruhu (${before} → ${after})`);
  ok(autoMsg, 'Nastavení: hláška „Výkres přepočítán … automaticky (Nastavení → Výkres)“');
  ok(JSON.stringify((sheet0(d).annotations || [])[0] || {}) !== a1, `automatický přepočet: kóta a1 má novou geometrii (110) – ${JSON.stringify((sheet0(d).annotations || [])[0] || {}).slice(0, 160)}`);
  await p.screenshot({ path: S + 'r-auto.png' });

  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
