// Vlna 24, kolo 4, stopa d2 – samostatný 2D CAD: GUI scénáře protokolu TEXT/GUI ze 4. 12. na aktuální verzi
//  2DK-008 (B56)  pás Oblouk ▾ Počátek, střed, konec → druhý bod je střed (čtvrtkružnice R 20,2494)
//  2DOR-001…004 (B80)  Pořadí ▾ Dopředu / Dozadu / Nad objekty / Pod objekty → pořadí v datech i barva pixelu v překryvu
//  2DH-005 (B84)  předvýběr → Zmrazit hladinu objektu → výběr prázdný, Delete nic nesmaže
//  2DH-010 (U94)  Měřítko čar ▾ LTSCALE 2 / 0,5 / 1 klikem
//  2DTR-004       Kopie: první bod (3,6) + Enter = posunutí (výchozí režim i Jednou)
//  2DHS-012 (B74) Šrafa: dvě oblasti, Zpět (klik na volbu ve výzvě), třetí oblast, Enter → hranice bez vrácené oblasti
//  2DTS-004 (B58) Text: Standard ▾ jiný styl → starý text beze změny
//  2DMF-001 (B59) editor odstavcového textu: výběr + B → kód {\f<písmo stylu>|b1;…}
// Spuštění: E2E_BASE=http://localhost:3806 node e2e/cad-w24r4-d2.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r4-d2').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3806').replace(/\/$/, '');
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(800);
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.mncad.run('2d nový D2'));
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await p.waitForTimeout(600);

  const draft = (s) => p.evaluate((s) => window.mncad.draft(s), s);
  const doc = () => p.evaluate(() => window.mncad.getDocument().draft);
  const ents = async () => (await doc()).entities;
  const ids = async () => new Set((await ents()).map((e) => e.id));
  const fresh = async (before) => (await ents()).filter((e) => !before.has(e.id));
  const input = () => p.locator('[data-draft-input]');
  const cmd = async (t) => { const i = input(); await i.click(); await i.fill(t); await i.press('Enter'); await p.waitForTimeout(300); };
  const tab = async (t) => { await p.locator(`[data-draft-tab="${t}"]`).click(); await p.waitForTimeout(250); };
  const btn = (label) => p.locator('[data-draft-workspace] [data-ribbon]').getByRole('button', { name: new RegExp('^' + label + '\\s*▼?$') }).first();
  // od vlny 26 je příkaz s nabídkou ve skupině variant: položka se hledá v rozbalené nabídce skupiny (▼)
  const menu = async (label, item) => { const own = btn(label); if (await own.count() && /▼/.test(await own.innerText())) { await own.click(); await p.waitForTimeout(200); await p.locator('[data-cad-menu] button').filter({ hasText: item }).first().click(); } else await p.evaluate(async (l) => { const b = await window.__rib(l); if (!b) throw new Error('položka ' + l); b.click(); }, item); await p.waitForTimeout(350); };
  const count = () => p.locator('[data-draft-count]').innerText();
  const prompt = () => p.locator('[data-draft-prompt]').innerText().catch(() => '');
  const esc = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(200); };

  // ── 2DK-008 (B56): Oblouk ▾ Počátek, střed, konec ──
  await tab('draw');
  let before = await ids();
  await menu('Oblouk', 'Počátek, střed, konec');
  const C = [238.9288263, 41.1922295], R = 20.2494493;
  await cmd(`${C[0] - R},${C[1]}`);
  ok(/střed/i.test(await prompt()), `B56 druhá výzva se ptá na střed („${await prompt()}“)`);
  await cmd(`${C[0]},${C[1]}`);
  await cmd(`${C[0]},${C[1] - R}`);
  let nw = await fresh(before);
  const arc = nw.find((e) => e.type === 'arc');
  const span = arc ? (((arc.a1 - arc.a0) % 360) + 360) % 360 : NaN;
  ok(!!arc && near(arc.c[0], C[0], 1e-6) && near(arc.c[1], C[1], 1e-6) && near(arc.r, R, 1e-6) && near(span, 90, 1e-6), `B56 nabídka Počátek, střed, konec → střed ${arc && arc.c.map((v) => v.toFixed(7))}, R ${arc && arc.r.toFixed(7)}, rozpětí ${span}° (čekáno ${C.join(', ')}, R ${R}, 90°)`);
  await esc();

  // ── 2DOR-001…004 (B80): Pořadí z pásu – data i pixel v překryvu ──
  before = await ids();
  await draft('obdélník 0,0 40,40; obdélník 20,0 60,40');
  const [r1, r2] = (await fresh(before)).map((e) => e.id);
  before = await ids();
  await draft(`šrafa plná objekty ${r1}`);
  const red = (await fresh(before))[0].id;
  before = await ids();
  await draft(`šrafa plná objekty ${r2}`);
  const blue = (await fresh(before))[0].id;
  await draft(`vlastnosti ${red} barva 1; vlastnosti ${blue} barva 5; zoom okno -10,-10 70,50`);
  await esc();
  await p.waitForTimeout(400);
  const box = await p.locator('[data-draft-canvas]').boundingBox();
  const pixel = async (X, Y) => {
    const v = JSON.parse(await p.getAttribute('[data-draft-canvas]', 'data-view'));
    const sx = box.x + (X - v.cx) * v.scale + v.w / 2, sy = box.y + v.h / 2 - (Y - v.cy) * v.scale;
    return p.evaluate(([x, y]) => { const cv = document.querySelector('[data-draft-canvas] canvas'); const r = cv.getBoundingClientRect(); const k = cv.width / r.width; return Array.from(cv.getContext('2d').getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), 1, 1).data); }, [sx, sy]);
  };
  const colorAt = async () => { await p.waitForTimeout(300); const px = await pixel(30, 20); return px[0] > 180 && px[1] < 90 && px[2] < 90 ? 'red' : px[2] > 180 && px[0] < 90 && px[1] < 90 ? 'blue' : `?${px.slice(0, 3)}`; };
  const order = async () => (await ents()).map((e) => e.id).filter((id) => id === red || id === blue).join(',');
  ok((await order()) === `${red},${blue}` && (await colorAt()) === 'blue', `B80 výchozí: modrá výplň (později v seznamu) nahoře (${await colorAt()})`);
  await tab('modify');
  await cmd(`vyber ${blue}`);
  await menu('Pořadí', 'Dozadu');
  await esc();
  ok((await order()) === `${blue},${red}` && (await colorAt()) === 'red', `B80 Dozadu (2DOR-002): ${blue} na začátku seznamu a v překryvu je vidět červená (${await order()}, ${await colorAt()})`);
  await cmd(`vyber ${blue}`);
  await menu('Pořadí', 'Dopředu');
  await esc();
  ok((await order()) === `${red},${blue}` && (await colorAt()) === 'blue', `B80 Dopředu (2DOR-001): ${blue} na konci a nahoře (${await order()}, ${await colorAt()})`);
  await cmd(`vyber ${red}`);
  await menu('Pořadí', 'Nad objekty');
  ok(/referenční/i.test(await prompt()), `B80 Nad objekty: výzva k referenčním objektům („${await prompt()}“)`);
  await cmd(blue);
  await cmd('');
  await esc();
  let all = (await ents()).map((e) => e.id);
  ok(all.indexOf(red) === all.indexOf(blue) + 1 && (await colorAt()) === 'red', `B80 Nad objekty (2DOR-003): ${red} ihned za ${blue}, v obraze nahoře (${await colorAt()})`);
  await cmd(`vyber ${red}`);
  await menu('Pořadí', 'Pod objekty');
  await cmd(blue);
  await cmd('');
  await esc();
  all = (await ents()).map((e) => e.id);
  ok(all.indexOf(red) === all.indexOf(blue) - 1 && (await colorAt()) === 'blue', `B80 Pod objekty (2DOR-004): ${red} ihned před ${blue}, v obraze pod ní (${await colorAt()})`);
  await p.screenshot({ path: S + 'd2-b80-order.png' });

  // ── 2DH-005 (B84): předvýběr → Zmrazit hladinu objektu → Delete ──
  before = await ids();
  await draft('hladina nová H1; hladina aktuální H1; kružnice 100,100 5; hladina aktuální 0');
  const fc = (await fresh(before))[0].id;
  await cmd(`vyber ${fc}`);
  ok(/vybráno 1/.test(await count()), `B84 předvýběr kružnice (${await count()})`);
  await tab('layers');
  await btn('Zmrazit hladinu objektu').click();
  await p.waitForTimeout(400);
  ok((await doc()).layers.find((l) => l.name === 'H1').frozen === true, 'B84 hladina H1 zmrazená');
  ok(!/vybráno/.test(await count()), `B84 po zmrazení nic vybráno (${await count()})`);
  await p.keyboard.press('Delete');
  await p.waitForTimeout(400);
  ok((await ents()).some((e) => e.id === fc), `B84 Delete po zmrazení kružnici ${fc} nesmazal`);
  await esc();

  // ── 2DH-010 (U94): Měřítko čar z nabídky ──
  for (const v of ['2', '0,5', '1']) {
    await btn('Měřítko čar \\(LTSCALE [^)]*\\)').click();
    await p.waitForTimeout(250);
    await p.locator('[data-cad-menu] button').filter({ hasText: new RegExp(`^LTSCALE ${v}$`) }).first().click();
    await p.waitForTimeout(400);
    const lts = (await doc()).vars.ltscale;
    ok(lts === Number(v.replace(',', '.')), `U94 Měřítko čar ▾ LTSCALE ${v} klikem → ${lts}`);
  }

  // ── 2DTR-004: Kopie – první bod jako posunutí + Enter ──
  before = await ids();
  await draft('kružnice 25,40 10');
  const kc = (await fresh(before))[0].id;
  await esc();
  for (const mode of [null, 'jednou']) {
    before = await ids();
    await cmd('kopie');
    await cmd(kc);
    await cmd('');
    if (mode) { await cmd('režim'); await cmd(mode); }
    await cmd('3,6');
    const pr = await prompt();
    ok(/Enter = první bod jako posunutí/.test(pr), `2DTR-004 ${mode || 'výchozí'}: výzva druhého bodu říká Enter = posunutí („${pr}“)`);
    await cmd('');
    nw = await fresh(before);
    const cp = nw.find((e) => e.type === 'circle');
    ok(nw.length === 1 && cp && cp.c[0] === 28 && cp.c[1] === 46 && cp.r === 10, `2DTR-004 ${mode || 'výchozí'}: Enter → kopie z (25,40) do (28,46) R10 (${JSON.stringify(nw.map((e) => e.c))})`);
    const log = await p.locator('[data-draft-log]').innerText().catch(() => '');
    ok(/zkopírováno entit: 1/.test(log.split('\n').slice(-6).join(' ')), `2DTR-004 ${mode || 'výchozí'}: protokol „zkopírováno entit: 1“`);
    await esc();
  }

  // ── 2DHS-012 (B74): Zpět během tvorby šrafy (klik na volbu) ──
  before = await ids();
  await draft('kružnice 200,0 5; kružnice 250,0 5; kružnice 300,0 5');
  const [h1, , h3] = (await fresh(before)).map((e) => e.id);
  await draft('zoom rozsah');
  await esc();
  before = await ids();
  await cmd('šrafa');
  await cmd('200,0');
  await cmd('250,0');
  await p.locator('[data-draft-prompt] [data-kw="undo"]').first().click();
  await p.waitForTimeout(300);
  await cmd('300,0');
  await cmd('');
  const hatch = (await fresh(before)).find((e) => e.type === 'hatch');
  ok(!!hatch && JSON.stringify(hatch.boundary) === JSON.stringify([h1, h3]) && hatch.loops.length === 2, `B74 Zpět vrátil oblast i z hranic: boundary ${hatch && JSON.stringify(hatch.boundary)}, smyček ${hatch && hatch.loops.length} (čekáno [${h1},${h3}], 2)`);
  await esc();

  // ── 2DTS-004 (B58): Text: Standard ▾ SIROKY → starý text beze změny ──
  before = await ids();
  await draft('styl-textu nový SIROKY šířka 2 sklon 20; styl-textu aktuální Standard; text 0,-50 5 0 "STARY"');
  const told = (await fresh(before))[0];
  await tab('annotate');
  await menu('Text: Standard', 'SIROKY');
  const d58 = await doc();
  const tnow = d58.entities.find((e) => e.id === told.id);
  ok(d58.vars.textstyle === 'SIROKY', `B58 aktuální styl z nabídky pásu: ${d58.vars.textstyle}`);
  ok(JSON.stringify(tnow) === JSON.stringify(told) && tnow.style === undefined, `B58 starý text beze změny a bez stylu (${JSON.stringify(tnow)})`);
  await draft('styl-textu aktuální Standard');

  // ── 2DMF-001 (B59): editor odstavcového textu – výběr + B ──
  await draft('zoom okno -30,-150 160,0');
  await p.waitForTimeout(300);
  before = await ids();
  await btn('Odstavcový text').click();
  await p.waitForTimeout(200);
  await cmd('0,-80');
  await cmd('80,-100');
  const edOpen = await p.locator('[data-annot-editor]').isVisible().catch(() => false);
  ok(edOpen, 'B59 MTEXT otevře editor');
  if (edOpen) {
    await p.locator('[data-annot-editor-text]').fill('TUCNE normal');
    await p.locator('[data-annot-editor-text]').evaluate((el) => { el.focus(); el.setSelectionRange(0, 5); });
    await p.locator('[data-annot-editor-tools] button[title="Tučně"]').click();
    await p.waitForTimeout(150);
    await p.locator('[data-annot-editor-ok]').click();
    await p.waitForTimeout(500);
  }
  const mt = (await fresh(before)).find((e) => e.type === 'mtext');
  const font = ((await doc()).textStyles.find((t) => t.name === 'Standard') || {}).font;
  ok(!!mt && mt.s.startsWith(`{\\f${font}|b1;TUCNE}`), `B59 tlačítko B zapíše {\\f${font}|b1;TUCNE} (${mt && JSON.stringify(mt.s)}) – SVG font-weight=bold ověřuje vitest draft-w24r4d2 / draft-w24h`);
  await esc();

  await p.screenshot({ path: S + 'd2-end.png' });
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.log('FAIL: výjimka ' + (e && e.stack || e)); process.exitCode = 1; process.exit(1); });
