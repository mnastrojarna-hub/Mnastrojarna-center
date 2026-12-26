// Vlna 24, kolo 6, stopa vd2 (dokótovat a R8 / R16 – rozpoznání prvků) – GUI regrese na neutrálních dílech:
//  R4O1-16  kapsa zespodu: panel „Kontrola kót – co chybí“ › „Doplnit vše“ kótuje kapsu ve SPODNÍM pohledu (v horním je čárkovaná);
//           ruční kóta na skryté hraně horního pohledu → ⚠ „na skryté (čárkované) hraně … v pohledu spodní je hrana viditelná“.
//  R4O1-5   úkos: v „Co chybí“ položka „úhel úkosu 5°“, „Doplnit vše“ → úhlová kóta, n/n.
//  R4O1-6   díra se složeným úhlem: položky „výstup osy díry se složeným úhlem“ (X, Y), „Doplnit vše“ → n/n.
//  R4O1-14  zápich uvnitř válce: položka „poloha středu zápichu R3 – Ø56“, „Doplnit vše“ → n/n, Středy oblouků bez „bez středu“.
//  R4O1-10 / REG4-2-6  prolis plechu: položky Ø / hloubka / poloha osy, kuželová stěna není sražení „×30°“.
//  Textová cesta window.mncad (stejné jádro jako CLI / HTTP):
//  REG4-2-7 pole děr se zahloubením není „opakovaný profil“ · REG4-2-8 sražení v pohledech horní + pravý ·
//  REG4-2-2 / RPL-67 pružiny bez úhlů drátu, oblouky oček nekontroluje R16 · R4O1-11 úhel určený délkami (klín, kužel, R18b) ·
//  R4O1-12 pero na hřídeli souměrně k ose + text kóty × čára jiné kóty v `výkres stav` · R4O1-20 příklad tupého svaru z návodu
//  bez select.fallback · R4O1-21 návod (schema-pro-ai.md).
// Spuštění: E2E_BASE=http://localhost:3784 node e2e/cad-w24r6-vd2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3784').replace(/\/$/, '');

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
  const complete = async (name) => {
    const sz = await dc().getAttribute('data-dim-size'); const ps = await dc().getAttribute('data-dim-pos');
    const failed = await p.locator('[data-dim-failed-item]').allInnerTexts();
    ok((await dc().getAttribute('data-dim-incomplete')) === '0' && /^(\d+)\/\1$/.test(sz) && /^(\d+)\/\1$/.test(ps), `${name}: „Doplnit vše“ → velikosti ${sz}, polohy ${ps}${failed.length ? ' (nedoplněno: ' + failed.join(' | ') + ')' : ''}`);
  };
  const missRows = (re) => p.locator('[data-dim-miss]', { hasText: re });
  const lastDrawing = async () => { const d = await getDoc(); return (d.drawings || [])[d.drawings.length - 1] || {}; };
  const full = (log) => /Úplnost kót(?: po dokótování)?: velikosti (\d+)\/\1 · polohy (\d+)\/\2/.test(log);
  const fullTxt = (log) => ((/Úplnost kót[^\n]*/g.exec(log) || [''])[0]);

  // ═════════════ R4O1-16: kapsa zespodu – kóty ve spodním pohledu ═════════════
  await step('kapsa-spodni', async () => {
    await openDrawing('nový díl "Kapsa E7"\nkvádr 120 80 20\nskica XY: obdélník 50 30 v 45 35 zaoblení-rohů 5\nvysunout 8 odebrat\nvýkres A3 na šířku pohledy přední,horní,spodní\nkótovat nic\nvýkres');
    await openCheck();
    await fillAll();
    await complete('R4O1-16');
    const dims = ((await lastDrawing()).annotations || []).filter((a) => a.type === 'dim');
    const bot = dims.filter((a) => a.view === 'bottom').length;
    const rTop = dims.filter((a) => a.view === 'top' && a.kind === 'radius').length; const rBot = dims.filter((a) => a.view === 'bottom' && a.kind === 'radius').length;
    // polohy kapsy a 4× R5 ve spodním pohledu (v horním je obrys kapsy čárkovaný); celkové rozměry dílu zůstávají v horním
    ok(bot >= 3 && rBot === 1 && rTop === 0, `R4O1-16: kapsa okótovaná ve spodním pohledu (spodní ${bot} kót, R5 spodní ${rBot} / horní ${rTop})`);
    await p.screenshot({ path: S + 'kapsa-spodni.png' });
    await closeDrawing();
    const st = String(await run('nový díl "Kapsa E8"\nkvádr 120 80 20\nskica XY: obdélník 50 30 v 45 35 zaoblení-rohů 5\nvysunout 8 odebrat\nvýkres A3 na šířku pohledy přední,horní,spodní skryté ano\nvýkres kóta vodorovně pohled horní 20 50 70 50\nvýkres stav'));
    ok(/na skryté \(čárkované\) hraně v pohledu horní – v pohledu spodní je hrana viditelná, kótujte tam/.test(st), 'R4O1-16: ruční kóta na čárkované hraně horního pohledu → ⚠ s odkazem na spodní pohled');
    const st2 = String(await run('nový díl "Kapsa E9"\nkvádr 120 80 20\nskica XY: obdélník 50 30 v 45 35 zaoblení-rohů 5\nvysunout 8 odebrat\nvýkres A3 na šířku pohledy přední,horní skryté ano\nvýkres kóta vodorovně pohled horní 20 50 70 50\nvýkres stav'));
    ok(!/na skryté \(čárkované\) hraně/.test(st2), 'R4O1-16: bez spodního pohledu je kóta skryté hrany přípustná (bez ⚠)');
    await closeDrawing();
  });

  // ═════════════ R4O1-5: úkos ═════════════
  await step('ukos', async () => {
    await openDrawing('nový díl "Blok E10"\nkvádr 100 60 10\nskica XY odsazení 10: obdélník 40 30 v 50 30\nvysunout 20 úkos 5\nvýkres A3 na šířku pohledy přední,horní,levý\nkótovat nic\nvýkres');
    await openCheck();
    ok((await missRows(/úhel úkosu 5°/).count()) === 1, 'R4O1-5: v „Co chybí“ je položka „úhel úkosu 5°“');
    await fillAll();
    await complete('R4O1-5');
    const anns = (await lastDrawing()).annotations || [];
    ok(anns.some((a) => a.type === 'dim' && a.kind === 'angle'), 'R4O1-5: „Doplnit vše“ vložilo úhlovou kótu úkosu');
    await p.screenshot({ path: S + 'ukos.png' });
    await closeDrawing();
  });

  // ═════════════ R4O1-6: díra se složeným úhlem ═════════════
  await step('slozeny-uhel', async () => {
    await openDrawing('nový díl "Blok E11"\nkvádr 100 60 40\ndíra 8 skrz v 50 30 směr 0,3 0,4 -0,866\nvýkres A3 na šířku pohledy přední,horní,levý\nkótovat nic\nvýkres');
    await openCheck();
    ok((await missRows(/výstup osy díry se složeným úhlem/).count()) === 2, `R4O1-6: v „Co chybí“ jsou polohy výstupu osy X a Y (${(await missRows(/výstup osy/).allInnerTexts()).join(' | ').slice(0, 200)})`);
    // Ø díry šikmé ke všem osám se kótuje v pohledu podél osy – tlačítko „Pomocný pohled“ (jako M1-18), pak „Doplnit vše“
    const auxBtn = p.locator('[data-dim-aux-fill]').first();
    ok((await auxBtn.count()) === 1, 'R4O1-6: u Ø díry se složeným úhlem je tlačítko „Pomocný pohled“');
    if (await auxBtn.count()) {
      await auxBtn.click();
      await p.waitForFunction(() => /POHLED B/.test(document.querySelector('[data-sheet]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
    }
    await fillAll();
    await complete('R4O1-6');
    await p.screenshot({ path: S + 'slozeny-uhel.png' });
    await closeDrawing();
  });

  // ═════════════ R4O1-14: zápich uvnitř válce ═════════════
  await step('zapich', async () => {
    await openDrawing('nový díl "Kotouč E12"\nválec 60 40\nskica XZ: kružnice 6 v 28 20\nrotovat odebrat\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres');
    await openCheck();
    ok((await missRows(/poloha středu zápichu R3 – Ø56/).count()) === 1, 'R4O1-14: v „Co chybí“ je „poloha středu zápichu R3 – Ø56“');
    await fillAll();
    await complete('R4O1-14');
    const cc = await p.locator('[data-center-check]').first().getAttribute('data-center-check').catch(() => null);
    ok(cc === null || /^(\d+)\/\1$/.test(cc), `R4O1-14: Středy oblouků (R16) ${cc ?? 'bez oblouků k ověření'}`);
    await p.screenshot({ path: S + 'zapich.png' });
    await closeDrawing();
  });

  // ═════════════ R4O1-10 / REG4-2-6: prolis plechu ═════════════
  await step('prolis', async () => {
    await openDrawing('nový díl "Deska E13"\nskica XY: obdélník 120 80\nprvek sheet.base sketchId=$last t=1,5 r=1\nplech prolis 12 2 v 45 -15 v 45 15\nplech lem díry 8 3 v -45 -25 dolů\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres');
    await openCheck();
    const rows = await p.locator('[data-dim-miss]').allInnerTexts();
    ok(rows.some((t) => /Ø12 prolisu/.test(t)), 'R4O1-10: v „Co chybí“ je Ø prolisu');
    ok(!rows.some((t) => /×30°/.test(t)), 'REG4-2-6: kuželová stěna prolisu není sražení „×30°“');
    await fillAll();
    await complete('R4O1-10');
    await p.screenshot({ path: S + 'prolis.png' });
    await closeDrawing();
  });

  // ═════════════ textová cesta window.mncad ═════════════
  await step('text-prvky', async () => {
    const fl = String(await run('nový díl "Příruba E14"\nválec 160 20\ndíra 50 skrz v 0 0 20\ndíra 11 skrz v 60 0 20 zahloubení 18 11\npole kruhové 6\nsrazit 1 hrany kruhové poloměr 80\nvýkres A3 na šířku pohledy přední,horní\nvýkres dokótovat\nvýkres stav'));
    ok(!/opakovaný profil/.test(fl), 'REG4-2-7: příruba s polem děr se zahloubením – R16 nehlásí opakovaný profil');
    const ch = String(await run('nový díl "Blok E15"\nkvádr 60 40 30\nsrazit 2 hrany horní\nvýkres A4 na výšku pohledy horní,pravý\nkótovat nic\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    ok(!/sražení není v žádném pohledu vidět/.test(ch) && /2×45°/.test(ch) && full(ch), `REG4-2-8: sražení v pohledech horní + pravý okótováno – ${fullTxt(ch)}`);
    const sp = String(await run('nový díl "Pružina E16"\npružina tažná d 2 De 16 n 10,5 F0 8 očka boční\nvýkres A3 na šířku pohledy přední,levý měřítko 2:1\nvýkres tabulka pružiny ano\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    ok(!/úhel šikmé plochy/.test(sp) && !/drawing\.dims-incomplete/.test(sp), 'REG4-2-2: tažná pružina s očky – žádný úhel čelní plochy drátu, R8 bez ✗');
    const sp2 = String(await run('nový díl "Pružina E17"\npružina tažná d 2 De 16 n 10,5 F0 8 očka boční očko2 poloviční\nvýkres A3 na šířku pohledy přední,levý měřítko 2:1\nvýkres dokótovat\nvýkres stav'));
    ok(/oblouky pružiny \(očka, háky\)/.test(sp2) && !/drawing\.arc-center/.test(sp2), 'REG4-2-2: oblouky oček pružiny R16 nekontroluje (tabulka pružiny)');
    const sp3 = String(await run('nový díl "Pružina E18"\npružina tlačná d 2,5 De 20 L0 45 n 7 konce broušené\nvýkres A3 pohledy přední,horní pružiny plně\nvýkres pružiny zjednodušeně\nvýkres stav'));
    ok(!/úhel šikmé plochy|poloha šikmé plochy/.test(sp3), 'RPL-67_pruzina_vykres: tlačná pružina s broušenými konci – bez úhlu stoupání drátu');
    await closeDrawing();
  });

  await step('text-uhly', async () => {
    const W = 'nový díl "Klín E19"\nskica XZ: čára 0 0 80 0 80 20 40 40 0 40 uzavřít\nvysunout 50\nvýkres A3 na šířku pohledy přední,horní,levý\n';
    const w = String(await run(W + 'výkres dokótovat'));
    const ang = (/(\w+) 26,57° \(úhel šikmé plochy/.exec(w) || [])[1];
    ok(!!ang, 'R4O1-11: dokótovat klínu doplní úhel 26,57°');
    const w2 = String(await run(W + `výkres dokótovat\nvýkres smazat ${ang}\nvýkres kóta svisle pohled přední 80 0 80 20\nvýkres kontrola úplnosti`));
    ok(full(w2) && !/chybí[^\n]*úhel šikmé plochy/.test(w2), `R4O1-11: klín okótovaný délkami bez úhlu je úplný – ${fullTxt(w2)}`);
    const w3 = String(await run(W + 'výkres dokótovat\nvýkres kóta svisle pohled přední 80 0 80 20\nvýkres kontrola úplnosti'));
    ok(/\(R18b\): úhel šikmé plochy F\d+ – 26,57° od osy X – úhel je určen i délkami na listu/.test(w3), 'R4O1-11: úhel i obě výšky → ⚠ R18b uzavřený řetězec');
    const c = String(await run('nový díl "Čep E20"\nskica XZ: čára 0 0 0 10 30 10 50 6 70 6 70 0 uzavřít\nrotovat osa X\nvýkres A3 na šířku pohledy přední,levý\nvýkres dokótovat\nvýkres kontrola úplnosti'));
    ok(/poloha konce kužele F\d+ – X 30/.test(c) && !/\(úhel kužele F\d+/.test(c) && full(c), `R4O1-11: kužel – dokótovat doplní polohy konců, úhel nepřidá – ${fullTxt(c)}`);
    await closeDrawing();
  });

  await step('text-pero-prekryv', async () => {
    const SH = (y) => `nový díl "Hřídel E21"\nskica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít\nrotovat osa X\nskica XY odsazení 15: drážka 30 8 v 58 ${y}\nvysunout 4 odebrat obráceně\nvýkres A3 na šířku pohledy přední,horní,levý\n`;
    const s0 = String(await run(SH(0) + 'výkres dokótovat\nvýkres kontrola úplnosti'));
    ok(!/\(poloha Vysunutí 1 – Y -4\)/.test(s0) && full(s0), `R4O1-12: drážka pro pero souměrná k ose – bez kóty od siluety Ø40 – ${fullTxt(s0)}`);
    const s3 = String(await run(SH(3) + 'výkres dokótovat\nvýkres kontrola úplnosti'));
    ok(/\w+ 14 \(poloha Vysunutí 1 – Y -1\)/.test(s3) && full(s3), 'R4O1-12: drážka mimo osu – poloha 14 od povrchu čepu Ø30 v místě drážky');
    const ov = String(await run('nový díl "Hřídel E22"\nskica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít\nrotovat osa X\nskica XY odsazení 15: drážka 30 8 v 58 0\nvysunout 4 odebrat obráceně\nsrazit 1,5 hrany -X kruhové\nvýkres A3 na šířku pohledy přední,horní,levý\nvýkres dokótovat\nvýkres kóta svisle pohled horní 58 -4 58 4\nvýkres kóta svisle pohled horní 58 -20 58 -4\nvýkres stav'));
    ok(/Překryvy na listu: [1-9]\d* \([^)]*text kóty × čára jiné kóty/.test(ov), `R4O1-12: text kóty přeťatý čarou / šipkou jiné kóty je v „výkres stav“ překryv – ${((/Překryvy na listu:[^\n]*/.exec(ov)) || [''])[0]}`);
    const pl = String(await run('nový díl "Plech E23"\nskica XY: obdélník 100 60\nprvek sheet.base sketchId=$last t=2 r=1,5\nplech prolis 10 1,5 v 20 0\nplech lem díry 6 2 v -30 -15 dolů\nvýkres A3 na šířku pohledy přední,horní\nvýkres dokótovat\nvýkres stav'));
    ok(/Překryvy na listu: 0/.test(pl) && !/×30°/.test(pl), `R4O1-12 / REG4-2-6: plech – dokótovat bez překřížených textů kót – ${((/Překryvy na listu:[^\n]*/.exec(pl)) || [''])[0]}`);
    await closeDrawing();
  });

  await step('text-svar', async () => {
    const wl = String(await run('nový díl "Tupý spoj E24"\nkvádr 100 200 10 v -100 0 0\nkvádr 100 200 10 v 2 0 0 nové\ntěleso 1\nsvar tupý V 60 otupení 1 mezera 2 plocha +X\nsvar tabulka'));
    ok(!/plocha podle pravidla nenalezena/.test(wl) && !/select\.fallback/.test(wl), 'R4O1-20: příklad tupého svaru V z návodu – plocha +X aktivního tělesa bez ⚠');
    const d = await getDoc();
    const w = (d.features || []).find((f) => f.type === 'ext' && f.ext === 'weld.groove');
    ok(!!w && Array.isArray(w.data && w.data.faces) && w.data.faces.length === 1, `R4O1-20: svar má jednu plochu (${JSON.stringify(w && w.data && w.data.faces)})`);
    const sh = String(await run('nový díl "Dvě desky E25"\nkvádr 100 200 10 v -100 0 0\nkvádr 100 200 10 v 2 0 0 nové\ntěleso 1\nskořepina 2 otevřít +X'));
    ok(!/plocha podle pravidla nenalezena/.test(sh), 'R4O1-20: skořepina +X u prvního tělesa – obálka tělesa, bez ⚠');
  });

  await step('navod', async () => {
    const md = await p.evaluate(() => fetch('/cad/schema-pro-ai.md').then((r) => r.text()));
    const g = md.replace(/\s+/g, ' ');
    ok(/je položka `úhel úkosu 5° \(Vysunutí 1 · F3, F4, F5, F6\)`/.test(g), 'R4O1-21: návod – úkos je položka R8');
    ok(/\*\*Úhel určený délkami\*\*/.test(g) && /\*\*drážka pro pero na hřídeli\*\*/.test(g), 'R4O1-21: návod – úhel určený délkami, drážka pro pero');
    ok(/Chytré kóty i `výkres dokótovat` kótují prvek v pohledu, kde je jeho obrys vidět/.test(g), 'R4O1-21: návod – skryté hrany v souladu s dokótovat');
    ok(/vybírá z ploch \*\*aktivního tělesa\*\*/.test(g), 'R4O1-20: návod – pravidlo strany u více těles');
  });

  ok(errs.length === 0, `bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
