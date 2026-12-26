// Vlna 24, kolo 4, stopy x a x2 – přesná kontrola exportovaného STEP po zpětném načtení (jedna brána), zpřesnění p-křivek
// při zápisu (x2) a formulář prvku, v prohlížeči:
//  TG2-PRESNA-KONTROLA  závit M30×2 (dřív ✗ 8 z 12 vadných ploch): menu (Soubor → STEP, „Uložit jako“) úloha „ok“, text
//                       „→ věrná kopie modelu · p-křivky zpřesněny při zápisu“ – stejně konzole `kontrola přesně step`,
//                       window.mncad.exportFile a textový `export step`; kvádr z menu ✓ „věrná kopie“
//  TXT-01 (x3a)         setback R3/6 na všech hranách (Coonsova záplata s přesnými hranicemi): ✓ věrná kopie ve všech
//                       čtyřech cestách (menu = konzole = exportFile = text; dřív ✗ 8 z 26)
//  PL-020 (x3a)         G0 výplň prostorové smyčky (horní okraj „zkosené skříňky“) → uzavřít do tělesa: ✓ ve všech čtyřech
//                       cestách (dřív výplň odmítnuta přesnou kontrolou); pravdivý ✗ = týž počet vadných ploch ve všech
//                       čtyřech cestách – vlna 24 kolo 8 (xa): vzorkem je synteticky poškozený STEP (e2e/lib/step-damage.cjs),
//                       dřív zaoblený kužel, který zápis STEP od kola 8 zapíše přesně (✓ věrná kopie)
//  TV-049               kopule přidáním i průnikem: `kontrola přesně step` ✓ věrná kopie
//  GEAR-09              šnekové kolo m2 z30: `kontrola přesně step` ✓ věrná kopie (dřív 90 vadných ploch)
//  PL-017               `měřit plocha horní` u hranolu se šikmými čely: ✗ žádná plocha (ne spodní základna −Z);
//                       formulář prvku: OK hned po zápisu hodnoty (výpočet běží) se přijme a rozhodne až výsledek – chyba
//                       nechá formulář otevřený s důvodem, úspěch ho zavře; Storno čekání zruší (nový formulář nezavře)
//  PL-021               přechodová plocha s obrácenou druhou hranou: strom prvků ✗ s vysvětlením, bez obrácení ✓
// Spuštění: E2E_BASE=http://localhost:3813 node e2e/cad-w24r4-x.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const { damageStepEdge } = require('./lib/step-damage.cjs');
const S = (process.argv[2] || '/tmp/e2e-w24r4-x').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3813').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};
const THREAD = 'nový díl "Válec se závitem"\nválec 30 12\nprvek surf.helixSweep profile=thread60 thread=M30×2 side=external turns=5 lefthand=1 mode=cut';
const badOf = (t) => { const m = /vadných ploch (\d+) z (\d+)/.exec(t || ''); return m ? `${m[1]}/${m[2]}` : null; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  // běžný uživatel s dialogem File System Access: náhrada zaznamená zápis (export z menu jde přes „Uložit jako“)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__fs = { picked: [], writes: [] };
    window.showSaveFilePicker = async (o) => {
      const name = (o && o.suggestedName) || 'x';
      window.__fs.picked.push(name);
      return { name, kind: 'file', createWritable: async () => ({ write: async (blob) => void window.__fs.writes.push([name, blob.size]), close: async () => undefined }), remove: async () => undefined };
    };
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), t).then((x) => JSON.parse(String(x)));
  // export z menu; úloha = NOVÝ prvek seznamu exportů (data-export-job = id úlohy; pořadí v seznamu nehraje roli)
  const menuStep = async () => {
    // dřívější úlohy podle window.mncad.exports() – sbalený seznam (U116) je v DOM nemá a po rozbalení by se počítaly jako nové
    const before = await p.evaluate(() => [...new Set([...window.mncad.exports().map((x) => x.id), ...[...document.querySelectorAll('[data-export-job]')].map((e) => e.getAttribute('data-export-job'))])]);
    await p.getByRole('button', { name: 'Soubor', exact: true }).click();
    await p.getByRole('button', { name: /STEP AP214/ }).first().click();
    const h = await p.waitForFunction((before) => [...document.querySelectorAll('[data-export-job]:is([data-export-state="done"], [data-export-state="error"])')].find((e) => !before.includes(e.getAttribute('data-export-job'))), before, { timeout: 300000 });
    const check = await h.evaluate((e) => e.getAttribute('data-export-check'));
    const rec = await p.evaluate(() => ((window.mncad.getDocument().outputs || []).slice(-1)[0] || {}).job || null);
    return { check, rec };
  };

  // ── TG2-PRESNA-KONTROLA: závit M30×2 – GUI (menu), konzole, exportFile a text dají jeden verdikt ✓ (x2: p-křivky zpřesněny) ──
  const REF = /→ věrná kopie modelu · p-křivky zpřesněny při zápisu: hran \d+ \(odchylka 3D křivek od ploch [\d,]+e-\d+ → [\d,]+e-8 mm\)/;
  const j0 = await run(THREAD);
  ok(j0.counts.errors === 0, `závit M30×2 postaven bez chyby (chyb ${j0.counts.errors})`);
  await p.evaluate(() => window.mncad.idle());
  const g = await menuStep();
  const gText = (g.rec && g.rec.check && g.rec.check.text) || '';
  ok(g.check === 'ok' && g.rec && g.rec.check && g.rec.check.ok === true && REF.test(gText) && !/NEPROJDE/.test(gText), `TG2: závit z menu – úloha „ok“, ✓ věrná kopie se zpřesněnými p-křivkami (${gText.slice(-200)})`);
  const fsLog = await p.evaluate(() => window.__fs);
  ok(fsLog.picked.length === 1 && fsLog.picked[0].endsWith('.step') && fsLog.writes.length === 1, `TG2: menu nabídlo „Uložit jako“ a soubor zapsalo ${JSON.stringify(fsLog)}`);
  const jk = await run('kontrola přesně step');
  ok(jk.counts.errors === 0 && !jk.entries.some((e) => e.code === 'out.reload-invalid') && jk.entries.some((e) => e.level === 'ok' && /kontrola STEP: /.test(e.text) && REF.test(e.text)), `TG2: konzole „kontrola přesně step“ ✓ věrná kopie se zpřesněním (${JSON.stringify(jk.entries.map((e) => [e.level, e.code || '', (e.text || '').slice(-120)]))})`);
  const ef = await p.evaluate(() => window.mncad.exportFile('step'));
  ok(ef && ef.check && ef.check.ok === true && REF.test(ef.check.text), `TG2: window.mncad.exportFile – týž verdikt ✓ (${ef && ef.check && ef.check.text.slice(-160)})`);
  const je = await run('export step');
  ok(!je.entries.some((e) => e.code === 'out.reload-invalid') && (je.files || []).some((f) => f.format === 'step' && f.check && f.check.ok === true), `TG2: textový „export step“ – check=ok, bez out.reload-invalid (${JSON.stringify((je.files || []).map((f) => [f.format, f.check && f.check.ok]))})`);
  await p.screenshot({ path: S + 'tg2-zavit-menu.png' });

  // ── TXT-01 / PL-020 (x3a): setback na všech hranách a G0 výplň prostorové smyčky – ✓ ve všech čtyřech cestách ──
  const four = async (name, text) => {
    const jj = await run(text);
    ok(jj.counts.errors === 0, `${name}: postaveno bez chyby (chyb ${jj.counts.errors}; ${JSON.stringify(jj.entries.filter((e) => e.level === 'error').map((e) => (e.text || '').slice(0, 140)))})`);
    await p.evaluate(() => window.mncad.idle());
    const gm = await menuStep();
    const gmText = (gm.rec && gm.rec.check && gm.rec.check.text) || '';
    ok(gm.check === 'ok' && gm.rec && gm.rec.check && gm.rec.check.ok === true && /→ věrná kopie modelu/.test(gmText) && !/NEPROJDE/.test(gmText), `${name}: menu – úloha „ok“, ✓ věrná kopie (${gmText.slice(-160)})`);
    const jc = await run('kontrola přesně step');
    ok(jc.counts.errors === 0 && !jc.entries.some((e) => e.code === 'out.reload-invalid') && jc.entries.some((e) => e.level === 'ok' && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text)), `${name}: konzole „kontrola přesně step“ ✓ věrná kopie (${JSON.stringify(jc.entries.filter((e) => /kontrola STEP|out\./.test((e.text || '') + (e.code || ''))).map((e) => [e.level, (e.text || '').slice(-120)]))})`);
    const ex = await p.evaluate(() => window.mncad.exportFile('step'));
    ok(ex && ex.check && ex.check.ok === true && /→ věrná kopie modelu/.test(ex.check.text), `${name}: window.mncad.exportFile – týž verdikt ✓ (${ex && ex.check && ex.check.text.slice(-120)})`);
    const jt = await run('export step');
    ok(!jt.entries.some((e) => e.code === 'out.reload-invalid') && (jt.files || []).some((f) => f.format === 'step' && f.check && f.check.ok === true), `${name}: textový „export step“ – check=ok, bez out.reload-invalid (${JSON.stringify((jt.files || []).map((f) => [f.format, f.check && f.check.ok]))})`);
    return jj;
  };
  await four('TXT-01 setback R3/6', 'nový díl "Kvádr S"\nkvádr 60 40 20\nzaoblit 3 setback 6');
  await p.screenshot({ path: S + 'txt01-setback.png' });
  // zkosená skříňka: 4 rovinné stěny s různou výškou rohů + dno; horní okraj E3 E6 E10 E12 neleží v rovině
  const BOXW = ['nový díl "Skříňka"',
    'skica XZ: čára 0 0 20 0 20 14 0 10 uzavřít', 'prvek surf.planar sketchId="Skica 1"',
    'skica XZ odsazení -20: čára 0 0 20 0 20 10 0 8 uzavřít', 'prvek surf.planar sketchId="Skica 2"',
    'skica YZ: čára 0 0 20 0 20 8 0 10 uzavřít', 'prvek surf.planar sketchId="Skica 3"',
    'skica YZ odsazení 20: čára 0 0 20 0 20 10 0 14 uzavřít', 'prvek surf.planar sketchId="Skica 4"',
    'skica XY: obdélník 20 20 v 10 10', 'prvek surf.planar sketchId="Skica 5"',
    'prvek surf.sew tolerance=0.01', 'výplň E3 E6 E10 E12 G0 sešít', 'prvek surf.close'].join('\n');
  const jfill = await four('PL-020 výplň G0', BOXW);
  ok(!jfill.entries.some((e) => /výplň odmítnuta/.test(e.text || '')), 'PL-020: výplň G0 prostorové smyčky přijata (žádné „výplň odmítnuta“)');
  ok(jfill.entries.some((e) => e.level === 'ok' && /Uzavřít do tělesa.*přidáno 4[\s\u00a0\u202f]?200(,0+)? mm³.*těleso platné/.test(e.text || '')), `PL-020: uzavřená skříňka – těleso platné, 4 200 mm³ (bilineární plocha přes rohy výšek 10/14/10/8) (${JSON.stringify(jfill.entries.filter((e) => /mm³/.test(e.text || '')).map((e) => e.text.slice(0, 140)))})`);
  await p.screenshot({ path: S + 'pl020-vypln-g0.png' });

  // ── TG2: pravdivý ✗ (soubor po načtení přesně neplatný) – týž počet vadných ploch ve všech čtyřech cestách ──
  // Vlna 24 kolo 8 (xa, RES7-XV-KUZEL – vědomá změna): zaoblený kužel (dřívější vzorek) zápis STEP už zapíše přesně (✓ věrná
  // kopie). Vzorek je proto ZÁMĚRNĚ poškozený soubor, ne skutečný díl: STEP kvádru z window.mncad.exportFile, jedna jeho rovná
  // hrana nahrazená „cik-cak“ lomenou čarou (e2e/lib/step-damage.cjs) – zůstane vadný, ať se zápis STEP zlepší jakkoli.
  // Otevře se (importFile) a exportuje znovu: brána rozhoduje o souboru tak, jak ho načte příjemce.
  await run('nový díl "Kvádr V"\nkvádr 40 30 20');
  await p.evaluate(() => window.mncad.idle());
  const bx = await p.evaluate(() => window.mncad.exportFile('step'));
  const DMG = damageStepEdge(Buffer.from((bx && bx.base64) || '', 'base64').toString('utf8'));
  ok(!!DMG && bx.check && bx.check.ok === true, `TG2: synteticky poškozený STEP kvádru připraven (zdroj ✓ ${bx && bx.check && bx.check.ok})`);
  fs.writeFileSync(S + 'kvadr-poskozeny.step', DMG || '');
  await p.evaluate(([n, t]) => window.mncad.importFile({ name: n, text: t }), ['kvadr-poskozeny.step', DMG]);
  await p.evaluate(() => window.mncad.idle());
  const beforeBlocked = await p.evaluate(() => window.__fs.writes.length);
  const gs = await menuStep();
  const blocked = await p.waitForFunction(() => window.mncad.getDocument().exportFailures?.find((r) => r.phase === 'verify'));
  const gsText = await blocked.evaluate((r) => r.error);
  const fsBlocked = await p.evaluate(() => window.__fs.writes.length);
  ok(gs.check === 'fail' && fsBlocked === beforeBlocked && /NEPROJDE úplnou přesnou kontrolou platnosti/.test(gsText) && !/věrná kopie/.test(gsText) && badOf(gsText) === '2/6', `TG2: poškozený soubor z menu – úloha „fail“, bez zápisu (${badOf(gsText)}; ${gsText.slice(0, 160)})`);
  const jks = await run('kontrola přesně step');
  const eks = jks.entries.find((e) => e.code === 'out.reload-invalid');
  ok(!!eks && eks.level === 'error' && badOf(eks.text) === badOf(gsText), `TG2: poškozený soubor – konzole ✗ out.reload-invalid (error), vadných ploch ${eks && badOf(eks.text)} = menu ${badOf(gsText)}`);
  const efs = await p.evaluate(() => window.mncad.exportFile('step'));
  ok(efs && efs.check && efs.check.ok === false && efs.bytes === 0 && efs.base64 === '' && badOf(efs.check.text) === badOf(gsText), `TG2: poškozený soubor – exportFile týž verdikt ✗ a žádná data (${badOf(efs && efs.check && efs.check.text)})`);
  const jes = await run('export step');
  const ees = jes.entries.find((e) => e.code === 'out.reload-invalid');
  ok(!!ees && ees.level === 'error' && badOf(ees.text) === badOf(gsText) && (jes.files || []).length === 0, `TG2: poškozený soubor – textový „export step“ ✗, soubor nevznikl (${badOf(ees && ees.text)})`);
  // týž díl z modelu (kolo 8 xa): zaoblený kužel – ✓ věrná kopie z menu
  await run('nový díl "Kužel S"\nkužel 20 5 30\nzaoblit 2');
  await p.evaluate(() => window.mncad.idle());
  const gk = await menuStep();
  const gkText = (gk.rec && gk.rec.check && gk.rec.check.text) || '';
  ok(gk.check === 'ok' && /→ věrná kopie modelu/.test(gkText) && !/NEPROJDE/.test(gkText), `TG2: zaoblený kužel z menu ✓ věrná kopie (kolo 8 xa; ${gk.check}; ${gkText.slice(-80)})`);

  // ── kvádr: menu ✓ věrná kopie, kontrola přesně step ✓ ──
  await run('nový díl "Kvádr"\nkvádr 40 30 20');
  await p.evaluate(() => window.mncad.idle());
  const gb = await menuStep();
  const gbText = (gb.rec && gb.rec.check && gb.rec.check.text) || '';
  ok(gb.check === 'ok' && /→ věrná kopie modelu$/.test(gbText), `TG2: kvádr z menu ✓ věrná kopie (${gb.check}; ${gbText.slice(-60)})`);
  const jb = await run('kontrola přesně step');
  ok(jb.counts.errors === 0 && !jb.entries.some((e) => /^out\./.test(e.code || '')) && jb.entries.some((e) => e.level === 'ok' && /→ věrná kopie modelu( \(model od minulé kontroly beze změny\))?$/.test(e.text)), `TG2: kvádr – kontrola přesně step ✓ věrná kopie (${JSON.stringify(jb.entries.map((e) => [e.level, e.code || '', (e.text || '').slice(0, 90)]))})`);

  // ── TV-049: kopule ──
  const jd = await run('nový díl "Kvádr s kopulí"\nkvádr 20 20 10\nprvek adv.dome faces=[5] height=2 radius=2 mode="add"\nkontrola přesně step');
  const dOk = jd.entries.find((e) => e.level === 'ok' && /kontrola STEP: .*→ věrná kopie modelu$/.test(e.text));
  ok(jd.counts.errors === 0 && !!dOk && /obálka 20,00 × 20,00 × 12,00 mm/.test(dOk.text), `TV-049: kopule – STEP po zpětném načtení ✓ věrná kopie, obálka nese vrchol kopule (${dOk ? dOk.text.slice(0, 160) : JSON.stringify(jd.entries.filter((e) => e.level !== 'ok').map((e) => e.text.slice(0, 120)))})`);

  const DOME = JSON.stringify({ app: 'mnastrojarna-cad', version: 2, kind: 'part', name: 'Zkrut K', material: 'ocel', features: [
    { id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [{ id: 'r1', type: 'rect', cx: 0, cy: 0, w: 12, h: 8, r: 0, angle: 0 }], constraints: [], dims: [] },
    { id: 't1', name: 'Zkrut 1', type: 'ext', ext: 'adv.twist', data: { sketch: 's1', height: 40, angle: -180, mode: 'add' } },
    { id: 'd1', name: 'Kopule 1', type: 'ext', ext: 'adv.dome', data: { faces: [5], height: 2, radius: 8, mode: 'intersect' } },
  ] });
  await run(DOME);
  const jdi = await run('kontrola přesně step');
  ok(jdi.counts.errors === 0 && !jdi.entries.some((e) => e.code === 'out.reload-invalid') && jdi.entries.some((e) => e.level === 'ok' && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text)), `TV-049: kopule průnikem na zkrutu – ✓ věrná kopie (${JSON.stringify(jdi.entries.filter((e) => /kontrola STEP|out\./.test((e.text || '') + (e.code || ''))).map((e) => [e.level, (e.text || '').slice(-140)]))})`);

  // ── GEAR-09: šnekové kolo ──
  const jw = await run('nový díl "Kolo C"\nprvek gear.wormwheel m=2 z=30 q=10 z1=1 b=0 x=0 hand="right" alpha=20 bore=0 keyway=ne hubD=0 hubL=0 hubSide="top" setScrew="" holesN=0 holesD=0 holesPcd=0 webT=0 aw=0 jn=0 out="wheel" mode="new" position=[0,0,0] axis={"kind":"axis","axis":"Z"} turn=0\nkontrola přesně step');
  ok(jw.counts.errors === 0 && !jw.entries.some((e) => e.code === 'out.reload-invalid') && jw.entries.some((e) => e.level === 'ok' && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text)), `GEAR-09: šnekové kolo – ✓ věrná kopie (x3b: obálka šneku má p-křivky přesné už ze stavby, zpřesnění nemusí nastat) (${JSON.stringify(jw.entries.filter((e) => e.level !== 'ok' || /kontrola STEP/.test(e.text)).map((e) => [e.level, e.code || '', (e.text || '').slice(-140)]))})`);

  // ── PL-017: pravidlo „horní“ u hranolu se šikmými čely ──
  const jr = await run('nový díl "Střecha"\nskica XZ: čára 0 0 60 0 60 12 30 20 0 12 uzavřít\nvysunout 40\nměřit plocha horní\nměřit plocha spodní');
  const er = jr.entries.find((e) => e.level === 'error' && e.line === 4);
  ok(!!er && /žádná plocha neodpovídá pravidlu „horní“/.test(er.text) && !jr.entries.some((e) => e.code === 'select.fallback'), `PL-017: měřit plocha horní – ✗ žádná plocha, ne spodní základna (${er ? er.text.slice(0, 140) : 'bez chyby'})`);

  // ── PL-017: formulář prvku – OK hned po zápisu hodnoty (výpočet ještě běží) ──
  // prvek s celou stavbou za úpravy (ne „po prvek“ jako zaoblení / díra): odebraný kvádr; šířka 100 ubere celé těleso = chyba
  const docJson = (w) => JSON.stringify({ app: 'mnastrojarna-cad', version: 2, material: 'ocel', kind: 'part', name: 'Kvádr F', features: [
    { id: 'b', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'c', name: 'Kvádr 2', type: 'box', size: [w, 30, 20], position: [-5, -5, -5], centered: false, mode: 'cut' },
  ] });
  const width = async () => { const d = await p.evaluate(() => window.mncad.getDocument()); const f = d.features.find((x) => x.id === 'c'); return f && f.size[0]; };
  const formOpen = () => p.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'OK' && b.offsetParent !== null));
  const openForm = async () => {
    await p.locator('aside').first().getByText('Kvádr 2', { exact: true }).first().click();
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'OK' && b.offsetParent !== null), null, { timeout: 20000 });
    await p.evaluate(() => window.mncad.idle()); await p.waitForTimeout(600);
    const idx = await p.locator('input').evaluateAll((els, v) => els.findIndex((e) => e.offsetParent !== null && e.value === v), String(await width()));
    return p.locator('input').nth(idx);
  };
  const watch = () => p.evaluate(() => { window.__w = { wait: 0, st: new Set() }; if (window.__mo17) window.__mo17.disconnect(); window.__mo17 = new MutationObserver(() => { if (document.querySelector('[data-ok-wait]') || document.querySelector('[data-form-ok-wait]')) window.__w.wait++; const s = document.querySelector('[data-form-status]'); if (s) window.__w.st.add(s.getAttribute('data-form-status')); }); window.__mo17.observe(document.body, { subtree: true, childList: true, attributes: true }); });
  const seen = () => p.evaluate(() => ({ wait: window.__w.wait, st: [...window.__w.st] }));
  const bottomBtn = (label) => p.evaluate((label) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === label && x.offsetParent !== null); if (b) b.click(); return !!b; }, label);
  try {
    await run(docJson(10));
    await p.evaluate(() => window.mncad.idle());
    let inp = await openForm();
    ok(await formOpen(), 'PL-017 GUI: formulář „Kvádr 2“ otevřen');
    // 1) hodnota s chybou + OK ihned: OK přijato, čeká na výsledek; chyba nového stavu nechá formulář otevřený s důvodem (QA3-U09)
    await watch();
    await inp.fill('100');
    await bottomBtn('OK');
    await p.waitForTimeout(300);
    const w1 = await seen();
    await p.evaluate(() => window.mncad.idle()); await p.waitForTimeout(2500);
    const st1 = await p.evaluate(() => { const s = document.querySelector('[data-form-status]'); return s ? s.getAttribute('data-form-status') : null; });
    ok(w1.wait > 0 && (await formOpen()) && st1 === 'error' && (await width()) === 100, `PL-017 GUI: šířka 100 + OK hned – OK přijato a čekalo na výpočet, formulář zůstal otevřený se stavem chyby (čekání ${w1.wait}, stav ${st1}, šířka ${await width()})`);
    await p.screenshot({ path: S + 'pl017-ok-chyba.png' });
    await bottomBtn('Storno'); await p.waitForTimeout(800); await p.evaluate(() => window.mncad.idle());
    ok(!(await formOpen()) && (await width()) === 10, `PL-017 GUI: Storno vrátí šířku 10 (${await width()})`);
    // 2) platná hodnota + OK ihned: čeká na výsledek, pak formulář zavře
    inp = await openForm();
    await watch();
    await inp.fill('20');
    await bottomBtn('OK');
    const w2 = await seen();
    await p.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'OK' && b.offsetParent !== null), null, { timeout: 60000 }).catch(() => {});
    const w2b = await seen();
    ok((w2.wait > 0 || w2b.wait > 0) && !(await formOpen()) && (await width()) === 20, `PL-017 GUI: šířka 20 + OK hned – čekalo na výsledek, pak formulář zavřen, šířka 20 (čekání ${w2b.wait}, stavy ${w2b.st.join(',')}, šířka ${await width()})`);
    // 3) OK a hned Storno: čekání zrušeno, formulář zavřený, hodnota vrácená; nově otevřený formulář staré čekání nezavře
    await p.evaluate(() => window.mncad.idle());
    inp = await openForm();
    await inp.fill('25');
    await p.evaluate(() => { const bs = [...document.querySelectorAll('button')].filter((x) => x.offsetParent !== null); const okb = bs.find((x) => x.textContent.trim() === 'OK'); const st = bs.find((x) => x.textContent.trim() === 'Storno'); okb.click(); st.click(); });
    await p.waitForTimeout(800); await p.evaluate(() => window.mncad.idle());
    ok(!(await formOpen()) && (await width()) === 20, `PL-017 GUI: OK + Storno – formulář zavřen, šířka zůstala 20 (${await width()})`);
    await openForm();
    await p.waitForTimeout(2500);
    ok(await formOpen(), 'PL-017 GUI: znovu otevřený formulář zrušené čekání OK nezavřelo');
    await bottomBtn('Storno'); await p.waitForTimeout(500);
  } catch (e) {
    ok(false, `PL-017 GUI: výjimka ${String(e.message || e).split('\n')[0]}`);
    await p.screenshot({ path: S + 'pl017-chyba.png' }).catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
  }

  // ── PL-021: přechodová plocha – strom prvků ──
  const blend = (name, flip) => JSON.stringify({ app: 'mnastrojarna-cad', version: 2, material: 'ocel', kind: 'part', name, features: [
    { id: 's1', name: 'Skica 1', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [{ id: 'l1', type: 'line', a: [0, 0], b: [40, 0] }], constraints: [], dims: [] },
    { id: 'e1', name: 'Plošné vysunutí 1', type: 'ext', ext: 'surf.extrude', data: { sketchId: 's1', distance: 10, symmetric: false, reverse: false } },
    { id: 'o1', name: 'Odsazená plocha 1', type: 'ext', ext: 'surf.offset', data: { faces: [], distance: -30, keepOriginal: true } },
    { id: 'b1', name: 'Přechodová plocha 1', type: 'ext', ext: 'surf.blend', data: { edges: [3, 7], contA: 'G1', contB: 'G2', tensionA: 0.5, tensionB: 2, flip, sew: false } },
  ] });
  const rowState = async () => {
    await p.evaluate(() => window.mncad.idle());
    await p.waitForTimeout(800);
    return p.evaluate(() => { const r = document.querySelector('[data-feature-row][data-feature-name="Přechodová plocha 1"]'); return r ? r.getAttribute('data-feature-state') : null; });
  };
  const jf = await run(blend('Obrácený přechod', true));
  const ff = jf.entries.find((e) => e.code === 'feature.failed');
  const sf = await rowState();
  ok(!!ff && /pás v 50 % šíře stáhne do čáry/.test(ff.text) && sf === 'error', `PL-021: obrácená druhá hrana – ✗ ve stromu (${sf}) i v protokolu s vysvětlením (${ff ? ff.text.slice(0, 160) : '-'})`);
  const jn = await run(blend('Přechod bez obrácení', false));
  const sn = await rowState();
  ok(jn.counts.errors === 0 && sn === 'ok', `PL-021: bez obrácení ✓ ve stromu (${sn})`);
  await p.screenshot({ path: S + 'pl021-strom.png' });

  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
