// Vlna 24, kolo 2, stopa m2 (pohyb, motory, pružiny) – GUI regrese (neutrální geometrie a názvy):
//  QA3-B105 fáze s podmínkou bez vybrané vazby se neuloží (data-phase-ref-missing, Uložit zakázáno);
//  QA3-U130 vazba v podmínce i v seznamu zapnout/potlačit nese názvy komponent, hodnota podmínky má jednotku;
//  QA3-B104 zapnout × potlačit téže vazby se v panelu vylučují;
//  QA3-U141 tlačítko PNG říká počet snímků; QA3-U142 Anotace ve videu podřízená přepínači v liště;
//  QA3-B110 Délka videa: psaní „0“ nevrátí předchozí hodnotu, „0,7“ → 0,7 s;
//  QA3-B113 export po snímcích nastaví úsečku vůle podle exportovaného kroku (popisek se mění, ne jen minimum);
//  QA3-U144 kolize mezi kroky → skok na mezipolohu (data-clearance-mid);
//  QA3-U145 úprava procesní operace na místě (id i pořadí zůstanou), dvojklik na řádek otevře úpravu;
//  QA3-U138 neplatné číslo v tabulce pružiny zůstane označené a Vytvořit je zakázané;
//  QA3-U146 panel pružiny: „Tuhost c (0 = automaticky)“ a automatická Ln / tuhost předem.
// Spuštění: E2E_BASE=http://localhost:3716 node e2e/cad-w24r2-m2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const CORPUS = path.resolve(__dirname, '../src/cad/engine/__corpus__');
const corpus = (n) => fs.readFileSync(path.join(CORPUS, n + '.txt'), 'utf8');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText(/Pokračovat v práci/);
  if (await c0.isVisible({ timeout: 6000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const mp = p.locator('[data-motion-panel]');
  const openMotion = async () => {
    if (await mp.count()) return;
    await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
    await p.locator('button', { hasText: /^Pohybová studie$/ }).first().click().catch(() => {});
    await mp.waitFor({ timeout: 30000 }).catch(() => {});
  };
  const motionDone = () => p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).then(() => true, () => false);

  // ══ 1. fáze (B105, U130, B104) a lišta přehrávání (U141, U142, B110, B113) ══
  let log = await run(['nový díl "Deska A"', 'kvádr 60 40 10', 'nový díl "Blok B"', 'kvádr 10 10 10'].join('\n'));
  log += await run(['nová sestava "Studie M2"', 'vložit "Deska A" ukotvit', 'vložit "Blok B" v 20 10 30', 'sestava vazba vzdálenost "Blok B" spodní "Deska A" horní hodnota 20 název "ZDVIH"', 'pohyb motor lineární vazba "ZDVIH" 20..2 kroky 10', 'pohyb vůle "Blok B" "Deska A" min 5'].join('\n'));
  ok(!/^✗/m.test(log), 'model: Deska A, Blok B, ZDVIH 20 → 2 mm, 10 kroků, vůle min 5');
  await idle();
  await openMotion();
  ok(await motionDone(), 'studie spočítána');
  await mp.locator('[data-phase-new]').click();
  await mp.locator('[data-phase-name]').fill('Dojezd');
  await mp.locator('[data-phase-start]').selectOption('mate');
  await p.waitForTimeout(200);
  ok((await mp.locator('[data-phase-ref-missing]').count()) === 1 && (await mp.locator('[data-phase-save]').isDisabled()), 'B105: podmínka bez vybrané vazby – hláška a Uložit zakázáno');
  const opts = await mp.locator('[data-phase-ref] option').allTextContents();
  ok(opts.some((o) => /ZDVIH · Blok B → Deska A/.test(o)), `U130: vazba v podmínce s názvy komponent – ${JSON.stringify(opts)}`);
  const ref = mp.locator('[data-phase-ref]');
  await ref.selectOption({ index: 1 });
  await p.waitForTimeout(200);
  const formTxt = await mp.locator('[data-phase-form]').innerText();
  ok((await mp.locator('[data-phase-ref-missing]').count()) === 0 && !(await mp.locator('[data-phase-save]').isDisabled()) && /mm/.test(formTxt), 'B105/U130: po výběru vazby lze uložit, hodnota s jednotkou mm');
  const mateId = (await getDoc()).mates[0].id;
  const det = mp.locator('[data-phase-form] details');
  if (!(await det.evaluate((e) => e.open))) await det.locator('summary').click();
  await mp.locator(`[data-phase-enable="${mateId}"]`).check();
  await mp.locator(`[data-phase-suppress="${mateId}"]`).check();
  await p.waitForTimeout(150);
  ok(!(await mp.locator(`[data-phase-enable="${mateId}"]`).isChecked()) && (await mp.locator(`[data-phase-suppress="${mateId}"]`).isChecked()), 'B104: potlačit zruší zapnout téže vazby (vylučují se)');
  await mp.locator(`[data-phase-suppress="${mateId}"]`).uncheck();
  await p.screenshot({ path: S + '1-faze.png' });
  await mp.locator('[data-phase-cancel]').click().catch(() => {});

  // lišta přehrávání
  const player = p.locator('[data-motion-player]');
  await player.waitFor({ timeout: 30000 });
  const png = p.locator('[data-player-export="png"]');
  const steps = (await p.evaluate(() => window.mncad.motion())).steps.length;
  ok((await png.getAttribute('data-png-frames')) === String(steps) && (await png.innerText()).includes(`PNG (${steps})`) && /všechny vypočtené polohy – \d+ snímků/.test((await png.getAttribute('title')) || ''), `U141: tlačítko „PNG (${steps})“ s popisem snímků`);
  await p.locator('[data-player-video-settings]').click();
  await p.locator('[data-video-settings]').waitFor({ timeout: 5000 });
  await p.locator('[data-player-annot]').uncheck();
  await p.waitForTimeout(200);
  ok((await p.locator('[data-video-annot]').isDisabled()) && (await p.locator('[data-video-annot-off]').count()) === 1, 'U142: Anotace v liště vypnuté → Anotace ve videu zakázané s vysvětlením');
  await p.locator('[data-player-annot]').check();
  await p.waitForTimeout(200);
  ok(!(await p.locator('[data-video-annot]').isDisabled()), 'U142: po zapnutí v liště jde Anotace ve videu zvolit');
  await p.locator('[data-video-speed]').selectOption('len');
  const sec = p.locator('input[data-video-seconds]');
  await sec.waitFor({ timeout: 5000 });
  await sec.click(); await sec.press('Control+a'); await sec.press('Backspace');
  await sec.pressSequentially('0');
  await p.waitForTimeout(150);
  ok((await sec.inputValue()) === '0', `B110: po „0“ pole drží 0 (nevrací předchozí hodnotu) – „${await sec.inputValue()}“`);
  await sec.pressSequentially(',7');
  await sec.press('Tab');
  await p.waitForTimeout(300);
  const vs = (await getDoc()).motion?.video?.seconds;
  ok(vs === 0.7 && /^0[,.]7$/.test(await sec.inputValue()), `B110: „0,7“ → délka videa 0,7 s (${vs})`);
  await p.locator('[data-video-speed]').selectOption('1');
  await p.locator('[data-player-video-settings]').click();

  // B113: export PNG po snímcích – úsečka vůle se nastavuje podle exportovaného kroku
  const labels = new Set();
  const dl = p.waitForEvent('download', { timeout: 240000 }).catch(() => null);
  await png.click();
  const t0 = Date.now();
  let done = false;
  dl.then(() => { done = true; });
  while (!done && Date.now() - t0 < 240000) {
    const t = await p.locator('[data-gap-label]').first().textContent({ timeout: 200 }).catch(() => null);
    if (t) labels.add(t.trim());
    await p.waitForTimeout(40);
  }
  ok(labels.size >= 2, `B113: popisek vůle se při exportu mění podle kroku (${labels.size} různých: ${[...labels].slice(0, 4).join(' | ')})`);

  // ══ 2. U144: kolize mezi kroky → mezipoloha ══
  const knife = corpus('74b-clearance-knife-pin').split('\n').filter((l) => !/^(#|pohyb)/.test(l)).join('\n');
  ok(!/^✗/m.test(await run(knife + '\npohyb motor lineární vazba "POSUV" 12..192 kroky 36 kolize')), 'U144: sestava nůž × kolík, 36 kroků');
  await idle();
  await openMotion();
  ok(await motionDone(), 'U144: studie spočítána');
  const bt = p.locator('[data-clearance-between="17-18"]');
  ok((await bt.count()) === 1, 'U144: kolize mezi kroky 17 a 18 v panelu');
  await bt.click();
  await p.waitForTimeout(800);
  const midEl = p.locator('[data-clearance-mid]');
  const midT = Number(String((await midEl.getAttribute('data-clearance-mid').catch(() => null)) ?? 'NaN'));
  const api = await p.evaluate(() => window.mncad.motion());
  const t17 = api.steps[17].t, t18 = api.steps[18].t;
  ok((await midEl.count()) === 1 && midT > t17 && midT < t18, `U144: skok na mezipolohu t = ${midT} s mezi kroky 17 (${t17}) a 18 (${t18})`);
  await p.screenshot({ path: S + '2-mezipoloha.png' });

  // ══ 3. U145: úprava procesní operace na místě ══
  const setup = corpus('74d-process-cut').split('\n').filter((l) => !/^(#|pohyb (krok|proces|stav)|stav)/.test(l)).join('\n');
  ok(!/^✗/m.test(await run(setup + '\npohyb proces střih "Razník" "Plech"')), 'U145: lis s razníkem a plechem, operace střih');
  await idle();
  await openMotion();
  ok(await motionDone(), 'U145: studie s procesem spočítána');
  await p.locator('[data-process-new-kind="imprint"]').click();
  await p.locator('[data-process-tool]').selectOption({ label: 'Razník' });
  await p.locator('[data-process-target]').selectOption({ label: 'Plech' });
  await p.locator('[data-process-depth] input').first().fill('0,3');
  await p.locator('[data-process-depth] input').first().press('Enter').catch(() => {});
  await p.locator('[data-process-add]').click();
  await p.waitForTimeout(600);
  const before = await p.evaluate(() => (window.mncad.getDocument().motion?.process || []).map((o) => ({ id: o.id, kind: o.kind, depth: o.depth })));
  ok(before.length === 2 && before[1].kind === 'imprint', `U145: dvě operace (${JSON.stringify(before)})`);
  await p.locator('[data-process-edit="2"]').click();
  await p.waitForTimeout(200);
  ok((await p.locator('[data-process-save="edit"]').count()) === 1, 'U145: Upravit operaci otevře formulář úpravy');
  await p.locator('[data-process-depth] input').first().fill('0,5');
  await p.locator('[data-process-depth] input').first().press('Enter').catch(() => {});
  await p.locator('[data-process-save="edit"]').click();
  await p.waitForTimeout(600);
  const after = await p.evaluate(() => (window.mncad.getDocument().motion?.process || []).map((o) => ({ id: o.id, kind: o.kind, depth: o.depth })));
  ok(after.length === 2 && after[0].id === before[0].id && after[1].id === before[1].id && after[1].kind === 'imprint' && Math.abs(after[1].depth - 0.5) < 1e-9, `U145: uloženo na místě – id a pořadí zůstaly, hloubka 0,5 (${JSON.stringify(after)})`);
  await p.locator('[data-process-op="1"]').dblclick();
  await p.waitForTimeout(200);
  ok((await p.locator('[data-process-save="edit"]').count()) === 1, 'U145: dvojklik na řádek otevře úpravu');
  await p.locator('[data-process-edit-cancel]').click();
  await p.waitForTimeout(200);
  ok((await p.locator('[data-process-save="new"]').count()) === 1 && (await p.evaluate(() => window.mncad.getDocument().motion.process.length)) === 2, 'U145: Zrušit úpravu – formulář zpět na novou operaci, nic nepřibylo');

  // ══ 4. U138 a U146: pružina mezi díly ══
  log = await run(['nový díl "Spodní deska"', 'kvádr 200 120 30', 'nový díl "Horní deska"', 'kvádr 200 120 30', 'nový díl "Střední deska"', 'kvádr 200 120 15'].join('\n'));
  log += await run(['nová sestava "Pružiny M2"', 'vložit "Spodní deska" ukotvit', 'vložit "Střední deska" v 0 0 45', 'vložit "Horní deska" v 0 0 85', 'sestava vazba vzdálenost "Horní deska" spodní "Spodní deska" horní hodnota 55 název "LIS"'].join('\n'));
  ok(!/^✗/m.test(log), 'pružiny: tři desky v sestavě');
  await idle();
  await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
  await p.locator('button', { hasText: 'Pružina mezi díly' }).first().click();
  const pickA = p.locator('[data-spring-pick="a"]');
  await pickA.waitFor({ timeout: 20000 });
  await pickA.locator('[data-spring-comp]').selectOption({ label: 'Horní deska' });
  const fa = pickA.locator('[data-spring-face]').filter({ hasText: /rovinná [−-]Z/ }).first();
  await fa.waitFor({ timeout: 60000 });
  await fa.click();
  const pickB = p.locator('[data-spring-pick="b"]');
  await pickB.waitFor({ timeout: 20000 });
  await pickB.locator('[data-spring-comp]').selectOption({ label: 'Střední deska' });
  const fb = pickB.locator('[data-spring-face]').filter({ hasText: 'rovinná +Z' }).first();
  await fb.waitFor({ timeout: 60000 });
  await fb.click();
  const dlg = p.locator('[data-spring-between]');
  await dlg.waitFor({ timeout: 20000 });
  const d = dlg.locator('[data-spring-row="d"]');
  const d0 = await d.inputValue();
  await d.click(); await d.press('Control+a'); await d.pressSequentially('0');
  await d.press('Tab');
  await p.waitForTimeout(250);
  ok((await d.inputValue()) === '0' && (await d.getAttribute('aria-invalid')) === 'true' && (await dlg.locator('[data-spring-invalid]').count()) === 1 && (await dlg.locator('[data-spring-create]').isDisabled()), `U138: d = 0 zůstane v poli označené, hláška, Vytvořit zakázáno (bylo ${d0})`);
  await p.screenshot({ path: S + '4-pruzina-neplatne.png' });
  await d.click(); await d.press('Control+a'); await d.pressSequentially(d0);
  await d.press('Tab');
  await p.waitForTimeout(250);
  ok((await dlg.locator('[data-spring-invalid]').count()) === 0 && !(await dlg.locator('[data-spring-create]').isDisabled()), 'U138: platná hodnota → hláška zmizí, Vytvořit povoleno');
  await dlg.locator('[data-spring-create]').click();
  await p.waitForTimeout(1500);
  const spr = (await getDoc()).components.find((c) => c.spring);
  ok(!!spr, 'pružina vložena');
  if (spr) {
    await p.locator('aside').first().getByText(spr.name, { exact: true }).first().click();
    await p.waitForTimeout(800);
    const box = p.locator('details[data-asm-spring]');
    const txt = await box.innerText().catch(() => '');
    const autoTxt = async () => (await p.locator('[data-asm-spring-auto]').innerText().catch(() => '')).trim();
    ok(/Tuhost c \(0 = automaticky\)/i.test(txt) && /Ln ručně .* · tuhost ručně/.test(await autoTxt()), `U146: popisek „0 = automaticky“, ruční Ln / tuhost řečeny – ${await autoTxt()}`);
    for (const re of [/Tuhost c/i, /Délka na doraz Ln/i]) {
      const inp = box.locator('label', { hasText: re }).locator('input').first();
      await inp.fill('0'); await inp.press('Enter');
      await p.waitForTimeout(250);
    }
    const auto = await autoTxt();
    ok(/Ln z modelu/.test(auto) && /tuhost z geometrie drátu [\d,]+ N\/mm \(EN 13906-1\)/.test(auto), `U146: po 0 = automaticky panel předem řekne Ln z modelu a tuhost z drátu – ${auto}`);
    await p.screenshot({ path: S + '4-pruzina-panel.png' });
  }
  ok(errs.length === 0, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
