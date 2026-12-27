// Vlna 24, kolo 4, stopa b (mapa rozhraní – textové cesty k ovladačům) – GUI e2e, neutrální geometrie a názvy:
//  DA-020–025 `ukázka …` otevře ukázkový díl v nové záložce; DA-028–031 `program dokumentace | příručka | paleta | úvodní obrazovka`;
//  2DP-011/016–020/023/030 `2d režimy …`, `2d panel …`, `2d historie` mění stavový řádek, panel a historii okna 2D výkresu;
//  2DSH-011/012/016 `odkaz kopírovat | zpráva | zneplatnit` ve 2D výkresu (schránka, žádné falešné ✓);
//  ASM-VIEW-001 `sestava rozložit 150 %` / `sestava složit` = posuvník Rozložený pohled;
//  AS-470–472 `pohyb panel ukotvit | plovoucí | sbalit | rozbalit`, `pohyb zavřít`; AS-466 / AS-469 `pohyb přehrát [smyčka]`
//  projde celou sekvenci a ve smyčce druhý cyklus; AS-458 `pohyb graf vůle | síla`; AS-498 `pohyb export zrušit` za běhu exportu;
//  AS-526 scénář 4. 12. (krok 2 → kolize mezi kroky 0 a 1 = mezipoloha t 0,5 s, anotace a HUD nesou t mezipolohy, ne krok 0);
//  AS-531 `kolize` uprostřed výpočtu zrušená window.mncad.cancel() → ✗ Výpočet zrušen, dokument beze změny.
// Spuštění: E2E_BASE=http://localhost:3809 node e2e/cad-w24r4-b.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3809').replace(/\/$/, '');
const CORPUS = path.resolve(__dirname, '../src/cad/engine/__corpus__');
const corpus = (n) => fs.readFileSync(path.join(CORPUS, n + '.txt'), 'utf8');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText(/Pokračovat v práci/);
  if (await c0.isVisible({ timeout: 6000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const clip = () => p.evaluate(() => navigator.clipboard.readText()).catch((e) => `ERR ${e.message}`);

  // ══ 1. karta Data: ukázka, program (DA-020–025, DA-028–031) ══
  let log = await run('ukázka příruba');
  await idle();
  ok(/✓ ukázka „Příruba DN50“ – nová záložka \(\d+ prvků\)/.test(log) && (await getDoc()).name === 'Příruba DN50', `DA-020: ukázka příruba = nová aktivní záložka „Příruba DN50“ – ${log.split('\n')[0]}`);
  log = await run('ukázka hřídel');
  await idle();
  const tabs = await p.evaluate(() => window.mncad.tabs().map((t) => t.name ?? t.title ?? String(t)));
  ok((await getDoc()).name === 'Hřídel s osazením' && JSON.stringify(tabs).includes('Příruba DN50'), `DA-021: ukázka hřídel (starší název) = Hřídel s osazením, záložka příruby zůstává – ${JSON.stringify(tabs).slice(0, 160)}`);
  log = await run('program paleta díra');
  const pal = p.getByPlaceholder(/Hledat příkaz/);
  ok((await pal.isVisible({ timeout: 5000 }).catch(() => false)) && (await pal.inputValue()) === 'díra' && /✓ paleta příkazů otevřena – hledá „díra“/.test(log), 'DA-030: program paleta díra – paleta otevřená s hledaným „díra“');
  await p.screenshot({ path: S + '1-paleta.png' });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  log = await run('program úvodní obrazovka');
  await p.waitForTimeout(500);
  ok((await p.getByText(/Pokračovat v práci/).isVisible().catch(() => false)) && /✓ úvodní obrazovka otevřena/.test(log), 'DA-031: program úvodní obrazovka – úvodní obrazovka zůstane otevřená i po skončení běhu');
  await p.screenshot({ path: S + '1-uvod.png' });
  await p.getByText(/Pokračovat v práci/).click();
  const popDocs = ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null);
  log = await run('program dokumentace');
  const pd = await popDocs;
  ok(!!pd && /\/cad\/dokumentace/.test(pd.url()) && /Dokumentace: http.*\/cad\/dokumentace/.test(log) && /✓ dokumentace otevřena v nové záložce prohlížeče/.test(log), `DA-028: program dokumentace – nová záložka ${pd ? pd.url() : '(žádná)'}`);
  if (pd) await pd.close().catch(() => {});
  // PDF v nové záložce: bezhlavý Chromium ho místo prohlížeče stáhne (adresa záložky zůstane prázdná) – rozhoduje požadavek na PDF z nové záložky
  const pdfReq = [];
  const onReq = (r) => { if (/mnastrojarna-cad-prirucka\.pdf/.test(r.url()) && r.isNavigationRequest()) pdfReq.push(r.url()); }; // hlavní stránka PDF nenačítá – navigace na PDF je jen z nové záložky
  ctx.on('request', onReq);
  const popPdf = ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null);
  log = await run('program příručka');
  const pp = await popPdf;
  await p.waitForTimeout(2500);
  ctx.off('request', onReq);
  ok(!!pp && pdfReq.length >= 1 && /Příručka PDF: http.*\.pdf/.test(log) && /✓ příručka PDF otevřena v nové záložce prohlížeče/.test(log), `DA-029: program příručka – nová záložka načítá PDF (${pdfReq[0] || pp?.url() || '(žádná)'})`);
  if (pp) await pp.close().catch(() => {});

  // ══ 2. 2D výkres: režimy, panel, historie (2DP-*), odkaz ve 2D (2DSH-*) ══
  await run('2d nový W24R4B');
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  const draft = (t) => p.evaluate((t) => window.mncad.draft(t), t);
  const tog = (id) => p.getAttribute(`[data-toggle="${id}"]`, 'data-on');
  await draft('čára 0,0 100,0; kružnice 50,0 20');
  await draft('režimy mřížka vyp krok vyp ortho vyp polární vyp uchop vyp');
  ok((await tog('grid')) === '0' && (await tog('snap')) === '0' && (await tog('ortho')) === '0' && (await tog('polar')) === '0' && (await tog('osnap')) === '0', '2DP-016–020: 2d režimy … vyp – všechna tlačítka stavového řádku vypnutá');
  await draft('režimy mřížka zap krok zap ortho zap uchop zap');
  ok((await tog('grid')) === '1' && (await tog('snap')) === '1' && (await tog('ortho')) === '1' && (await tog('osnap')) === '1', '2DP-016/017/018/020: MŘÍŽKA, KROK, ORTHO, UCHOP zapnuté textem');
  await draft('režimy polární zap úhel 15');
  const polTxt = await p.locator('[data-toggle="polar"]').innerText();
  ok((await tog('polar')) === '1' && (await tog('ortho')) === '0' && /15°/.test(polTxt), `2DP-019: POLÁRNÍ zap s přírůstkem 15° vypne ORTHO (jako F10) – „${polTxt}“`);
  await p.locator('[data-toggle="grid"]').click();
  const st = await draft('režimy');
  ok((await tog('grid')) === '0' && /MŘÍŽKA vyp/i.test(JSON.stringify(st)), `2DP-016: klik na MŘÍŽKA a text sdílí jeden stav – ${JSON.stringify(st).slice(0, 200)}`);
  await draft('režimy pozadí tmavé');
  ok(/TMAVÉ/.test(await p.locator('[data-draft-status]').innerText()), '2DP-023: 2d režimy pozadí tmavé – stavový řádek TMAVÉ');
  await draft('režimy pozadí světlé');
  await draft('panel hladiny');
  ok((await p.getAttribute('[data-draft-panel]', 'data-draft-panel').catch(() => null)) === 'layers', '2DP-011: 2d panel hladiny otevře panel Hladiny');
  await p.screenshot({ path: S + '2-2d-panel.png' });
  await draft('panel zavřít');
  ok((await p.locator('[data-draft-panel]').count()) === 0, '2DP-011: 2d panel zavřít = křížek panelu');
  await draft('historie');
  ok((await p.getAttribute('[data-draft-log]', 'data-open')) === '1', '2DP-030: 2d historie rozbalí historii (F2)');
  await draft('historie sbalit');
  ok((await p.getAttribute('[data-draft-log]', 'data-open')) === '0', '2DP-030: 2d historie sbalit');
  await p.bringToFront();
  log = await run('sdílet');
  const url = (/URL: (\S+)/.exec(log) || [])[1];
  ok(!!url, `2DSH: sdílet 2D výkresu vypíše URL – ${(url || log).slice(0, 80)}`);
  await p.evaluate(() => navigator.clipboard.writeText('-')).catch(() => {});
  log = await run('odkaz kopírovat');
  const c1 = await clip();
  ok(c1 === url && /✓ odkaz „W24R4B“/.test(log) && /zkopírováno do schránky/.test(log), `2DSH-011: odkaz kopírovat – schránka = URL (${c1.slice(0, 40)}…)`);
  log = await run('odkaz zpráva');
  const c2 = await clip();
  ok(c2.includes(url) && c2 !== url && /✓ zpráva s odkazem na „W24R4B“ připravena/.test(log), `2DSH-012: odkaz zpráva – schránka = zpráva s odkazem (${c2.split('\n')[0].slice(0, 60)})`);
  log = await run('odkaz whatsapp\nodkaz e-mail');
  ok(/WhatsApp: https:\/\/wa\.me\/\?text=/.test(log) && /E-mail: mailto:\?subject=/.test(log), '2DSH-017/018: odkaz whatsapp / e-mail – adresy wa.me a mailto');
  log = await run('odkaz zneplatnit');
  ok(/^✓ odkaz zneplatněn/m.test(log) || /✗.*tento odkaz zneplatnit nejde/.test(log), `2DSH-016: odkaz zneplatnit – smazán, nebo u odkazu bez úložiště ✗ s důvodem (žádné falešné ✓): ${log.split('\n').find((l) => /zneplatn/.test(l)) || ''}`);

  // ══ 3. sestava: rozložený pohled (ASM-VIEW-001) ══
  log = await run(['nový díl "Deska"', 'kvádr 100 80 10', 'nový díl "Kolík"', 'kvádr 20 20 40', 'nová sestava "Průjezd"', 'vložit "Deska" ukotvit', 'vložit "Kolík" v 40 30 50', 'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "POSUV"'].join('\n'));
  await idle();
  ok(!/^✗/m.test(log), 'sestava Průjezd: deska, kolík, vazba POSUV 40 mm');
  log = await run('sestava rozložit 150 %');
  const expl = p.locator('input[type=range][max="3"][step="0.05"]');
  ok((await expl.count()) === 1 && (await expl.inputValue()) === '1.5' && /✓ rozložený pohled 150 %/.test(log), 'ASM-VIEW-001: sestava rozložit 150 % – panel Rozložený pohled, posuvník 150 %');
  await p.screenshot({ path: S + '3-rozlozeno.png' });
  log = await run('sestava složit');
  ok((await expl.count()) === 0 && /✓ sestava složena/.test(log), 'ASM-VIEW-001: sestava složit – zpět 0 %, panel zmizí');
  log = await run('nový díl "Blok"\nkvádr 5 5 5\nsestava rozložit');
  ok(/✗.*rozložený pohled má jen sestava – „Blok“ je díl/.test(log), 'ASM-VIEW-001: v dílu ✗ s návodem (nic tiše)');
  await run('záložka "Průjezd"');

  // ══ 4. pohybová studie: panel, přehrání, graf, export zrušit (AS-466, 469, 470–472, 458, 498) ══
  log = await run('pohyb motor lineární vazba "POSUV" 40..-160 kroky 20\npohyb vůle "Deska" "Kolík" min 1\npohyb panel ukotvit');
  await idle();
  const mp = p.locator('[data-motion-panel]');
  await mp.waitFor({ timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(600);
  const inDock = () => p.evaluate(() => !!document.getElementById('mncad-motion-dock')?.querySelector('[data-motion-panel]'));
  ok((await inDock()) && (await p.getAttribute('[data-motion-dock]', 'data-motion-dock')) === 'right', 'AS-470: pohyb panel ukotvit – panel studie ukotven vpravo');
  await run('pohyb panel plovoucí');
  await p.waitForTimeout(500);
  ok(!(await inDock()) && (await mp.count()) === 1, 'AS-470: pohyb panel plovoucí – panel plovoucí nad modelem');
  await run('pohyb panel sbalit');
  await p.waitForTimeout(500);
  ok((await p.getAttribute('[data-motion-player]', 'data-motion-compact')) === '1', 'AS-471: pohyb panel sbalit – lišta přehrávání (compact)');
  await run('pohyb panel rozbalit');
  await p.waitForTimeout(500);
  ok((await p.getAttribute('[data-motion-player]', 'data-motion-compact')) === '0' && (await mp.count()) === 1, 'AS-471: pohyb panel rozbalit – panel zpět');
  await p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).catch(() => {});
  const nSteps = (await p.evaluate(() => window.mncad.motion())).steps.length;
  const scrub = p.locator('[data-motion-scrub]');
  await scrub.fill('0').catch(() => {});
  const sample = async (ms) => {
    const v = [];
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      v.push(Number(await scrub.inputValue().catch(() => -1)));
      await p.waitForTimeout(40);
    }
    return v;
  };
  log = await run('pohyb přehrát');
  const v1 = await sample(4500);
  const mids = new Set(v1.filter((x) => x > 0 && x < nSteps - 1));
  ok(/▶ přehrávání/.test(log) && v1[v1.length - 1] === nSteps - 1 && mids.size >= 3 && v1.every((x, i) => i === 0 || x >= v1[i - 1]), `AS-466: pohyb přehrát – posuvník projde ${mids.size} mezikroků až na poslední krok ${nSteps - 1} a zastaví`);
  await run('pohyb přehrát smyčka');
  const v2 = await sample(6500);
  const wraps = v2.filter((x, i) => i > 0 && x < v2[i - 1]).length;
  const afterWrap = v2.slice(v2.findIndex((x, i) => i > 0 && x < v2[i - 1]));
  ok(wraps >= 1 && afterWrap.some((x) => x >= Math.floor((nSteps - 1) / 2)), `AS-469: pohyb přehrát smyčka – ${wraps}× návrat na začátek a druhý cyklus pokračuje (max po návratu ${Math.max(...afterWrap)})`);
  await run('pohyb zastavit');
  log = await run('pohyb graf vůle');
  await p.waitForTimeout(800);
  ok((await p.locator('[data-clearance-chart-want]').count()) === 1 && /Graf „Vůle“ \[mm\]/.test(log) && /„Deska“ × „Kolík“: min/.test(log), 'AS-458: pohyb graf vůle – hodnoty v protokolu, graf vůle v panelu');
  // AS-498: export snímků → pohyb export zrušit
  const dl = p.waitForEvent('download', { timeout: 6000 }).then(() => true, () => false);
  await p.locator('[data-player-export="png"]').click();
  const cancelBtn = p.locator('[data-player-export-cancel]');
  const running = await cancelBtn.waitFor({ timeout: 20000 }).then(() => true, () => false);
  log = await run('pohyb export zrušit');
  const gone = await cancelBtn.waitFor({ state: 'detached', timeout: 30000 }).then(() => true, () => false);
  const body = await p.locator('body').innerText();
  ok(running && gone && /▸ export snímků \/ videa: zrušit/.test(log) && /Export zrušen/.test(body) && !(await dl), `AS-498: pohyb export zrušit – běžící export PNG zrušen (tlačítko Zrušit zmizí, „Export zrušen.“, nic se nestáhne)`);
  log = await run('pohyb zavřít');
  await p.waitForTimeout(500);
  ok((await p.locator('[data-motion-panel]').count()) === 0 && (await p.locator('[data-motion-player]').count()) === 0 && !!(await getDoc()).motion, 'AS-472: pohyb zavřít – panel i lišta zavřené, studie v dokumentu zůstává');

  // ══ 5. AS-526 – scénář 4. 12.: kroky 40 → 10 → 110 mm, kolize jen mezi kroky 0 a 1 ══
  log = await run('pohyb motor lineární vazba "POSUV" 40..-160 kroky 2 kolize\npohyb přehrát');
  await idle();
  await mp.waitFor({ timeout: 60000 }).catch(() => {});
  await p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).catch(() => {});
  await run('pohyb zastavit\npohyb krok 2');
  // pokyny panelu se doručí po konci běhu a fronta panelu je vykoná postupně – čekat na stav, ne na pevný čas
  await p.waitForFunction(() => document.querySelector('[data-motion-scrub]')?.value === '2' && !!document.querySelector('[data-clearance-between="0-1"]'), null, { timeout: 15000 }).catch(() => {});
  const bt = p.locator('[data-clearance-between="0-1"]');
  const sv = await scrub.inputValue().catch(() => '?');
  ok((await bt.count()) === 1 && sv === '2', `AS-526: na kroku 2 panel ukazuje „Kolize mezi kroky 0 a 1“ (posuvník ${sv}, tlačítek ${await bt.count()})`);
  await bt.click();
  await p.waitForTimeout(800);
  const midT = () => p.getAttribute('[data-clearance-mid]', 'data-clearance-mid').then(Number, () => NaN);
  const hud = () => p.locator('[data-motion-hud]').first().innerText().catch(() => '');
  let t = await midT();
  let h = await hud();
  ok(t > 0 && t < 1 && /mezipoloha mezi kroky 0 a 1/.test(h) && !/vůle: 40/.test(h), `AS-526: klik z kroku 2 → mezipoloha t = ${t} s, anotace „${h.replace(/\n/g, ' · ').slice(0, 140)}“`);
  await p.screenshot({ path: S + '5-mezipoloha.png' });
  await run('pohyb krok 2');
  await p.waitForTimeout(400);
  log = await run('pohyb přejít kolize');
  await p.waitForTimeout(800);
  t = await midT();
  ok(t > 0 && t < 1 && /Kolík \[40; 30; 0\]/.test(log), `AS-526: pohyb přejít kolize – mezipoloha t = ${t} s, kolík v desce (Z 0)`);
  await run('pohyb krok 2');
  await p.waitForTimeout(400);
  const mn = p.locator('[data-clearance-jump-mid]');
  ok((await mn.count()) === 1 && /Na minimum \(t = 0,5 s, mezi kroky 0 a 1\)/.test(await mn.innerText()), `AS-526: tlačítko „${await mn.innerText().catch(() => '')}“ (ne „Na minimum (krok 0)“)`);
  log = await run('pohyb přejít minimum');
  await p.waitForTimeout(800);
  t = await midT();
  h = await hud();
  ok(t > 0 && t < 1 && /Minimum vůle „Deska“ × „Kolík“: 0 mm mezi kroky 0 a 1/.test(log) && /vůle v mezipoloze: 0 mm/.test(h), `AS-526: pohyb přejít minimum – mezipoloha t = ${t} s, HUD „vůle v mezipoloze: 0 mm“`);
  await p.screenshot({ path: S + '5-minimum.png' });

  // ══ 6. AS-458 – dynamická studie: graf síly pružin ══
  const springs = corpus('43-springs').split('\n').filter((l) => !/^(#|pružina tabulka|pohyb stav)/.test(l)).join('\n');
  log = await run(springs);
  await idle();
  log = await run('pohyb graf rychlost');
  await p.waitForTimeout(800);
  const k1 = await p.getAttribute('[data-motion-chart]', 'data-motion-chart').catch(() => null);
  log = await run('pohyb graf síla');
  await p.waitForTimeout(800);
  const k2 = await p.getAttribute('[data-motion-chart]', 'data-motion-chart').catch(() => null);
  ok(k1 === 'vel' && k2 === 'force' && /Graf „Síla pružin“ \[N\]/.test(log), `AS-458: pohyb graf rychlost / síla přepne graf dynamiky v panelu (${k1} → ${k2})`);
  await p.screenshot({ path: S + '6-graf-sila.png' });

  // ══ 7. AS-531 – zrušení výpočtu kolizí ══
  const parts = ['nový díl "Vinutí"', 'pružina tlačná d 2 De 20 L0 60 n 10', 'nová sestava "Svazek"'];
  for (let i = 0; i < 10; i++) parts.push(`vložit "Vinutí" v ${i * 3} 0 0`);
  log = await run(parts.join('\n'));
  await idle();
  const before = JSON.stringify((await getDoc()).components.map((c) => c.placement));
  await p.evaluate(() => { window.__w24b = window.mncad.run('kolize').then(String); });
  const busy = await p.waitForFunction(() => !!window.mncad.progress(), null, { timeout: 15000 }).then(() => true, () => false);
  await p.waitForTimeout(1500);
  const wasRunning = await p.evaluate(() => window.mncad.cancel());
  const res = await p.evaluate(() => window.__w24b);
  const after = JSON.stringify((await getDoc()).components.map((c) => c.placement));
  ok(busy && wasRunning && /✗ Výpočet zrušen – dokument zůstal beze změny\./.test(res) && before === after, `AS-531: kolize zrušená uprostřed výpočtu – ${res.split('\n').find((l) => /zrušen|✓/.test(l)) || res.slice(0, 120)}`);
  log = await run('stav');
  ok(!/^✗/m.test(log), 'AS-531: po zrušení aplikace dál odpovídá (stav bez ✗)');

  ok(errs.length === 0, 'bez chyb stránky ' + errs.slice(0, 2).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
