// Vlna 24, kolo 3b, stopa h1 – protokol TEXT/GUI (text proti myši) v prohlížeči:
//  TXT-03 / TXT-04  2d výpis e2 při předvýběru e1 + skutečné řádky dávky v JSON protokolu konzole (window.mncad.run)
//  2D-40-pořadí     dvě široké křivky v překryvu: po „pořadí e1 dopředu“ je v překryvu na plátně červená e1
//  TXT-06           akce surf.analysis v konzoli = tabulka návaznosti; window.mncad.action ohlásí otevřený panel (ne chybu)
//  AKCE-gear.*      window.mncad.action("gear.pair") / konzole „akce gear.wizard“: ✓ a přesné příkazy
//  TXT-05 / SOUK    soukolí cyklodisk: varování cykloreduktoru, „Kotouč N10“ bez hlášky údaje razítka
//  POH-media        pohyb export png/webm délka 0,3 fps 4: protokol řekne prodloužení na 2 snímky; lastExport = stažený soubor
// Spuštění: E2E_BASE=http://localhost:3773 node e2e/cad-w24r3b-h1.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const S = (process.argv[2] || '/tmp/e2e-w24r3b-h1').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3773').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
const start = async (page) => { const c = page.getByText('Pokračovat v práci'); if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click(); await coreReady(page); await page.waitForTimeout(800); };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  await start(p);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !!(window.mncad && window.mncad.run), null, { timeout: 240000 });
  const run = async (text) => String(await p.evaluate((t) => window.mncad.run(t), text));
  const runJson = async (text) => JSON.parse(String(await p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), text)));

  // ── TXT-03 / TXT-04: vstup 46 (9 řádků), neutrální název ──
  const scen = ['2d nový Vypis', '2d čára 0,0 30,0', '2d kružnice 15,10 5', '2d vyber e1', '2d výpis e2', '2d výpis', '2d vyber nic', '2d výpis e2', '2d stav'].join('\n');
  const j = await runJson(scen);
  const at = (re) => j.entries.filter((e) => re.test(e.text || '') || re.test(e.detail || '')).map((e) => e.line);
  ok(j.counts.errors === 0, `TXT-03 výpis e2 při předvýběru e1 bez chyby (chyb ${j.counts.errors})`);
  ok(JSON.stringify(at(/Kružnice e2 ·/)) === '[5,8]', `TXT-03/04 výpis kružnice e2 na řádcích 5 a 8 (${JSON.stringify(at(/Kružnice e2 ·/))})`);
  ok(JSON.stringify(at(/Úsečka e1 ·/)) === '[6]', `TXT-03 samotné „2d výpis“ = předvybraná úsečka na řádku 6 (${JSON.stringify(at(/Úsečka e1 ·/))})`);
  ok(JSON.stringify(at(/^Kružnice: e2/)) === '[3]' && JSON.stringify(at(/Entit: 2/)) === '[9]', `TXT-04 každý člen dávky na svém řádku (kružnice ${JSON.stringify(at(/^Kružnice: e2/))}, stav ${JSON.stringify(at(/Entit: 2/))})`);
  const jerr = await runJson('2d nový Chyba\n2d čára 0,0 30,0\n2d kružnice 15,10 5\n\n2d výpis e9');
  ok(JSON.stringify(jerr.entries.filter((e) => e.level === 'error').map((e) => e.line)) === '[5]', `TXT-04 chyba uprostřed dávky na řádku 5, ne L1 (${JSON.stringify(jerr.entries.filter((e) => e.level === 'error').map((e) => [e.line, e.text]))})`);

  // ── 2D-40-pořadí: dvě široké křivky v překryvu, plátno ──
  await run('2d nový Poradi');
  await p.waitForSelector('[data-draft-workspace]', { timeout: 90000 });
  await p.waitForTimeout(500);
  const draft = (s) => p.evaluate((s) => window.mncad.draft(s), s);
  let r = await draft('křivka 0,0 100,0; upravit-křivku e1 šířka 4; vlastnosti e1 barva 1; křivka 20,0 120,0; upravit-křivku e2 šířka 4; vlastnosti e2 barva 5; zoom okno -10,-20 130,20');
  ok(r.ok, '2D-40 dvě křivky šířky 4 (červená e1, modrá e2)');
  const center = async () => {
    await p.waitForTimeout(700);
    return p.evaluate(() => {
      const c = document.querySelector('[data-draft-canvas] canvas');
      const g = c.getContext('2d');
      const d = g.getImageData(Math.round(c.width / 2), Math.round(c.height / 2), 1, 1).data;
      return [d[0], d[1], d[2]];
    });
  };
  const isRed = (c) => c[0] > 180 && c[1] < 80 && c[2] < 80;
  const isBlue = (c) => c[2] > 180 && c[0] < 80 && c[1] < 80;
  const before = await center();
  ok(isBlue(before), `2D-40 výchozí pořadí: v překryvu modrá e2 navrch (${before})`);
  r = await draft('pořadí e1 dopředu');
  const ids = await p.evaluate(() => window.mncad.getDocument().draft.entities.map((e) => e.id));
  const after = await center();
  ok(r.ok && JSON.stringify(ids) === '["e2","e1"]', `2D-40 pořadí entit [e2, e1] (${JSON.stringify(ids)})`);
  ok(isRed(after), `2D-40 po „pořadí e1 dopředu“: v překryvu červená e1 navrch (${after})`);
  await p.locator('[data-draft-canvas]').screenshot({ path: S + '2d-poradi.png' });
  // TXT-03 v příkazovém řádku 2D (GUI): předvýběr e1, napsané „výpis e3“ vypíše e3
  await draft('kružnice 60,30 5');
  const cmd = async (t) => { const i = p.locator('[data-draft-input]'); await i.click(); await i.fill(t); await i.press('Enter'); await p.waitForTimeout(400); };
  await cmd('vyber e1');
  await cmd('výpis e3');
  // řádek příkazů ukazuje poslední řádky výpisu: plocha 78,5398 = kružnice e3 (r 5); bez opravy by byl poslední výpis křivky e1
  const dlog = await p.locator('[data-draft-log]').innerText();
  ok(/Plocha: 78\.5398/.test(dlog) && /Průměr: 10\.0000/.test(dlog), `TXT-03 příkazový řádek 2D: „výpis e3“ při předvýběru e1 vypíše kružnici e3 (${dlog.replace(/\n/g, ' | ').slice(-140)})`);
  await p.keyboard.press('Escape');

  // ── TXT-06: akce surf.analysis (plochy s jedním přechodem, neutrální název) ──
  const surf = '{"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plochy","features":[{"id":"s1","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"l1","type":"line","a":[0,0],"b":[40,0]}],"constraints":[],"dims":[]},{"id":"e1","name":"Plošné vysunutí 1","type":"ext","ext":"surf.extrude","data":{"sketchId":"s1","distance":10,"symmetric":false,"reverse":false}},{"id":"o1","name":"Odsazená plocha 1","type":"ext","ext":"surf.offset","data":{"faces":[],"distance":-30,"keepOriginal":true}},{"id":"b1","name":"Přechodová plocha 1","type":"ext","ext":"surf.blend","data":{"edges":[3,7],"contA":"G1","contB":"G2","tensionA":0.5,"tensionB":2,"flip":false,"sew":true,"edgesSigs":{"3":{"t":"LINE","c":[20,0,10],"s":40,"n":8},"7":{"t":"LINE","c":[20,30,10],"s":40,"n":8}}}}]}';
  const js = await runJson([surf, 'analýza návaznosti', 'vyber E3 E5', 'akce surf.analysis'].join('\n'));
  const okL = (n) => js.entries.filter((e) => e.line === n && e.level === 'ok').map((e) => e.text);
  ok(js.counts.errors === 0 && !JSON.stringify(js.entries).includes('nic nevytvořila'), `TXT-06 akce surf.analysis bez chyby „nic nevytvořila“ (chyb ${js.counts.errors})`);
  ok(okL(4).some((t) => /^návaznost \d+ hran/.test(t)) && okL(4)[0] === okL(2)[0], `TXT-06 akce = stejná tabulka jako analýza návaznosti (${okL(2)[0]} | ${okL(4)[0]})`);
  const act = await p.evaluate(() => window.mncad.action('surf.analysis').then((x) => ({ ok: true, log: x.log }), (e) => ({ ok: false, log: String(e && e.message) })));
  ok(act.ok && /panel otevřen/.test(act.log) && /analýza návaznosti/.test(act.log), `TXT-06 window.mncad.action: úspěch a přesný příkaz (${act.log.replace(/\n/g, ' | ').slice(0, 160)})`);
  await p.waitForTimeout(500);
  ok(/Návaznost a křivost hran/.test(await p.locator('body').innerText()), 'TXT-06 panel Návaznost a křivost hran je otevřený');

  // ── AKCE-gear.wizard / gear.pair ──
  const ga = await p.evaluate(() => window.mncad.action('gear.pair').then((x) => ({ ok: true, log: x.log }), (e) => ({ ok: false, log: String(e && e.message) })));
  ok(ga.ok && /soukolí čelní m 2 z1 20 z2 40/.test(ga.log), `AKCE-gear.pair window.mncad.action: přesný příkaz soukolí (${ga.log.replace(/\n/g, ' | ').slice(0, 160)})`);
  const gw = await runJson('nový díl KoloT\nakce gear.wizard\nakce gear.wizard čelní m 2 z 24 b 20');
  ok(gw.counts.errors === 0 && gw.entries.some((e) => e.line === 2 && e.level === 'ok' && /akce Kola a ozubení/.test(e.text)), 'AKCE-gear.wizard bez parametrů: ✓ a přesné příkazy');
  ok(gw.entries.some((e) => e.line === 3 && /Ozubené kolo m2 z24/.test(e.text || '')), 'AKCE-gear.wizard s parametry vytvoří kolo');

  // ── TXT-05 / SOUK-cyklodisk-razitko ──
  const cy = await run('soukolí cyklodisk n 10 dp 60 čep 6 e 1,5\nnový díl "Kotouč N10"\nkvádr 10 10 10');
  ok(/cykloidní reduktor je bez vazby/.test(cy) && !/spojte kola vazbou ručně/.test(cy), 'TXT-05 cyklodisk: varování o kinematice, ne rada „vazba ozubení“');
  ok(!/údaj razítka/.test(cy), 'SOUK název „Kotouč N10“ bez hlášky údaje razítka (drsnost)');

  // ── POH-media: studie 2 s, export 0,3 s při 4 fps ──
  let log = await run(['nový díl "Deska M"', 'kvádr 100 50 10', 'nový díl "Posuvka M"', 'kvádr 100 50 10'].join('\n'));
  log += await run(['nová sestava "Studie M"', 'vložit "Deska M" ukotvit', 'vložit "Posuvka M" v 0 0 40', 'sestava vazba vzdálenost "Posuvka M" spodní "Deska M" horní hodnota 30 název "ZDVIH"', 'sestava vazba rovnoběžně "Posuvka M" +X "Deska M" +X', 'sestava vazba rovnoběžně "Posuvka M" +Y "Deska M" +Y', 'pohyb motor lineární vazba "ZDVIH" 30..10 kroky 20 čas 2', 'pohyb spustit'].join('\n'));
  ok(!/^✗/m.test(log), 'POH-media studie 2 s / 20 kroků');
  await p.waitForFunction(() => document.querySelector('[data-motion-player]')?.getAttribute('data-player-state') === 'ok', null, { timeout: 90000 }).catch(() => {});
  for (const kind of ['png', 'webm']) {
    const dl = p.waitForEvent('download', { timeout: 240000 }).catch(() => null);
    const out = await run(`pohyb export ${kind} délka 0,3 fps 4`);
    ok(/zadáno 0,3 s = méně než 2 snímky při 4 fps → nejkratší video 2 snímky = 0,5 s/.test(out), `POH-media ${kind}: protokol řekne prodloužení na 2 snímky`);
    ok(/window\.mncad\.motion\(\)\.lastExport/.test(out), `POH-media ${kind}: protokol řekne, kde je identita souboru`);
    const f = await dl;
    const file = f ? path.join(S, `pohyb-${kind}${path.extname(f.suggestedFilename())}`) : null;
    if (f) await f.saveAs(file);
    ok(!!file, `POH-media ${kind}: soubor stažen (${f && f.suggestedFilename()})`);
    await p.waitForTimeout(500);
    const m = await p.evaluate(() => window.mncad.motion().then((x) => x.lastExport || null));
    if (file && m) {
      const buf = fs.readFileSync(file);
      const sha = crypto.createHash('sha256').update(buf).digest('hex');
      ok(m.ok && m.file === f.suggestedFilename() && m.bytes === buf.length && m.sha256 === sha && m.frames === 2, `POH-media ${kind}: lastExport = stažený soubor (${m.file}, ${m.bytes} B, SHA-256 ${String(m.sha256).slice(0, 12)}…, ${m.frames} snímků, ${m.seconds} s)`);
      ok(new RegExp(`SHA-256 ${sha}`).test(m.text), `POH-media ${kind}: hláška exportu nese SHA-256 souboru`);
    } else ok(false, `POH-media ${kind}: lastExport ${JSON.stringify(m)}`);
  }

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
