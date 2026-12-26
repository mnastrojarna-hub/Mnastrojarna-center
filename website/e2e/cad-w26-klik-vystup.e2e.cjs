// Vlna 26, stopa KLIK (AU26-13, N20-05): výstupy a pohyb SKUTEČNÝM KLIKÁNÍM na PC (1440×900) i na telefonu (390×844).
//   export   Data › Export: STL, 3MF, OBJ, GLB, WRL – objem a rozměry souboru spočte nezávislé čtení, ne MNCAD
//   vydani   Výkres › Vydat list jako rev. A → změna modelu → pruh s „Vydat novou revizi B“ → Zrušit vydání
//   pohyb    Pohybová studie: nový lineární motor na vazbě, rozsah, Vypočítat, časová osa, tabulka CSV
//   davka    N20-05: celý model (24 prvků s poli, šroubovicemi a ozubením) vložený najednou bez WebGL; karta nesmí spadnout
// Spuštění: E2E_BASE=http://127.0.0.1:3377 node e2e/cad-w26-klik-vystup.e2e.cjs <složka>   (ONLY=tel-export … jen část)
const fs = require('fs');
const L = require('./lib/klik.cjs');
const { S, ok, step, wants } = L.suite('cad-w26-klik-vystup', process.argv[2]);

// kvádr s průchozí dírou: objem 60·40·20 − π·5²·20
const DESKA = 'nový díl "Klik deska"\nkvádr 60 40 20 v 0 0 0\ndíra průchozí 10 v 30 20';
const VOL = 60 * 40 * 20 - Math.PI * 25 * 20;
const FORMATS = [['stl', /^STL/, 'readStl', 1], ['3mf', /^3MF/, 'read3mf', 1], ['obj', /^Wavefront OBJ/, 'readObj', 1], ['glb', /^glTF/, 'readGlb', 1000], ['wrl', /^VRML/, 'readWrl', 1]];

async function exporty(p, k) {
  await L.run(p, DESKA);
  await L.tab(p, 'Data');
  for (const [ext, label, read, mm] of FORMATS)
    await step(`${k}-export-${ext}`, p, async () => {
      const d = await L.download(p, async () => { await L.ribbon(p, 'export'); await L.menuItem(p, label); });
      const m = L[read](d.bytes);
      const v = m.volume * mm ** 3;
      const size = m.size.map((x) => x * mm).sort((a, b) => b - a);
      ok(d.name.toLowerCase().endsWith('.' + ext) && Math.abs(v - VOL) / VOL < 0.005, `${k}: Export › ${ext}: ${d.name}, ${m.triangles} trojúhelníků, objem ${v.toFixed(0)} mm³ (výpočet ${VOL.toFixed(0)})`);
      ok([60, 40, 20].every((x, i) => Math.abs(size[i] - x) < 0.05), `${k}: ${ext}: rozměry ${size.map((x) => x.toFixed(2)).join(' × ')} mm`);
      await L.idle(p);
    });
}

async function vydani(p, k) {
  await L.run(p, DESKA);
  await L.tab(p, 'Data');
  await L.ribbon(p, 'drw');
  await p.locator('[data-sheet]').waitFor({ timeout: 60000 });
  await L.idle(p);
  const panel = p.getByRole('button', { name: /Panel listu/ }).first();
  const openPanel = async () => { if (k === 'tel' && !(await p.locator('[data-issue-section]').first().isVisible())) await L.press(p, panel); };
  const issued = async () => (await L.doc(p)).drawings?.[0]?.issued;
  await openPanel();
  const vydat = p.locator('[data-issue-btn]').first();
  await vydat.scrollIntoViewIfNeeded(); await L.press(p, vydat); await p.waitForTimeout(600);
  const a = await issued();
  ok(a?.rev === 'A' && !!a.modelRev, `${k}: Vydat list jako rev. A zapíše vydání s revizí modelu (${JSON.stringify(a)})`);
  ok((await p.locator('[data-sheet-issued="A"]').count()) > 0, `${k}: záložka listu nese odznak rev. A`);
  // změna modelu: list je zastaralý a pruh nabídne revizi B
  await L.run(p, 'upravit "Kvádr 1" height=25');
  await L.run(p, 'výkres');
  await p.locator('[data-sheet]').waitFor();
  const banner = p.locator('[data-drawing-stale-banner]').first();
  await banner.waitFor({ timeout: 20000 });
  ok(/Model se změnil po vydání rev\. A/.test(await banner.innerText()), `${k}: po změně modelu pruh oznámí zastaralý vydaný list`);
  const nova = p.locator('[data-issue-new="B"]').first();
  await nova.scrollIntoViewIfNeeded(); await L.press(p, nova); await p.waitForTimeout(600);
  const c = await issued();
  ok(c?.rev === 'B' && c.modelRev !== a?.modelRev && !(await banner.isVisible()), `${k}: Vydat novou revizi B zapíše B s novou revizí modelu a pruh zmizí`);
  await openPanel();
  const zrus = p.locator('[data-issue-withdraw]').first();
  await zrus.scrollIntoViewIfNeeded(); await L.press(p, zrus); await p.waitForTimeout(600);
  const potvrd = p.getByRole('button', { name: /^(Zrušit vydání|Ano|OK)$/ }).last();
  if ((await issued()) && (await potvrd.isVisible())) { await L.press(p, potvrd); await p.waitForTimeout(500); }
  ok(!(await issued()), `${k}: Zrušit vydání vydání odebere`);
}

async function pohyb(p, k) {
  await L.run(p, ['nový díl "Vodítko"', 'kvádr 100 20 10', 'nový díl "Jezdec"', 'kvádr 20 20 10', 'nová sestava "Klik pohyb"', 'vložit "Vodítko" ukotvit', 'vložit "Jezdec" v 0 0 10', 'sestava vazba vzdálenost "Jezdec" -X "Vodítko" -X hodnota 10'].join('\n'));
  await L.tab(p, 'Sestava');
  await L.ribbon(p, 'motion');
  await p.locator('[data-motion-panel]').waitFor();
  const click = async (sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await L.press(p, l); await p.waitForTimeout(300); };
  const num = async (f, v) => { const i = p.locator(`[data-motor-field="${f}"] input`).first(); await i.scrollIntoViewIfNeeded(); await i.fill(v); await i.press('Enter'); await p.waitForTimeout(200); };
  await click('[data-motor-new]');
  await click('[data-motor-kind="linear"]');
  await num('from', '10');
  await num('to', '2*25');
  await click('[data-motor-add]');
  const st = async () => (await L.doc(p)).motion;
  const m = (await st())?.motors?.[0];
  ok(m && m.kind === 'linear' && m.from === 10 && m.to === 50, `${k}: Nový motor › Lineární 10 → 50 mm (${JSON.stringify(m)})`);
  await click('[data-motion-run]');
  await p.locator('[data-motion-result]').first().waitFor({ timeout: 120000 });
  await L.idle(p);
  ok(!(await p.locator('[data-motion-error]').count()), `${k}: Vypočítat pohyb bez chyby`);
  const scrub = p.locator('[data-motion-scrub]').first();
  await scrub.scrollIntoViewIfNeeded();
  const x = await scrub.boundingBox();
  const at = async (q) => { await L.pressAt(p, x.x + x.width * q, x.y + x.height / 2); await p.waitForTimeout(300); return p.locator('[data-motion-step]').first().innerText(); };
  const a = await at(0.03); const b = await at(0.97);
  ok(a !== b, `${k}: časová osa mění krok (${a.slice(0, 40).replace(/\n/g, ' ')} → ${b.slice(0, 40).replace(/\n/g, ' ')})`);
  const d = await L.download(p, () => click('[data-motion-export="csv"]'));
  const csv = d.bytes.toString('utf8');
  ok(/50(?:[.,]0+)?/.test(csv) && csv.trim().split('\n').length > 5, `${k}: Tabulka CSV ${d.name} (${csv.trim().split('\n').length} řádků)`);
}

/** N20-05: syntetický přípravek – 24 prvků v jednom vložení */
const DAVKA = [
  'nový díl "Dávka"', 'kvádr 300 200 20 v 0 0 0', 'zaoblení 2 hrany svislé',
  ...[0, 1, 2, 3].flatMap((i) => [`díra průchozí 6 v ${20 + i * 5} ${20 + i * 40}`, `pole 12 rozteč 22 směr X`]),
  ...[0, 1, 2, 3].flatMap((i) => [`válec 24 30 v ${40 + i * 70} 100 20`, `závit M24 délka 25 v ${40 + i * 70} 100 25 šroubovice`]),
  'kvádr 250 4 6 v 25 180 20', 'pole 3 rozteč -8 směr Y', 'kvádr 4 10 6 v 25 5 20', 'pole 40 rozteč 6 směr X',
  'díra 20 hloubka 10 v 150 60', 'díra 8 skrz v 150 60', 'stav',
];

/** nejvyšší skutečná paměť (RSS) procesů karet tohoto prohlížeče v MB; -1 = systém ji neukáže */
function peakMB() {
  let top = -1;
  try {
    for (const d of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) try {
      if (!fs.readFileSync(`/proc/${d}/cmdline`, 'latin1').includes('--type=renderer')) continue;
      top = Math.max(top, Math.round(Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync(`/proc/${d}/status`, 'utf8'))[1]) / 1024));
    } catch {}
  } catch {}
  return top;
}
async function davka(p, k) {
  const soft = await p.evaluate(() => { const c = document.createElement('canvas'); return !c.getContext('webgl2') && !c.getContext('webgl'); });
  ok(soft, `${k}: prohlížeč nemá WebGL (softwarový náhled)`);
  const mem = async () => { try { return Math.round((await p.evaluate(() => performance.memory.usedJSHeapSize)) / 1048576); } catch { return -1; } };
  const m0 = await mem();
  const p0 = peakMB();
  await p.evaluate(() => window.mncad.openConsole());
  await p.getByLabel('Textové příkazy nebo JSON', { exact: true }).fill(DAVKA.join('\n'));
  const t0 = Date.now();
  await L.press(p, p.getByRole('button', { name: 'Provést', exact: true }));
  let ticks = 0; let seen = 0; let worst = 0;
  while (Date.now() - t0 < 600000) { // stránka musí po celou dobu odpovídat
    const t = Date.now();
    const pr = await p.evaluate(() => window.mncad.progress());
    worst = Math.max(worst, Date.now() - t); ticks++;
    if (pr) seen++; else if (seen || Date.now() - t0 > 15000) break;
    await p.waitForTimeout(250);
  }
  await L.idle(p);
  const st = await L.status(p);
  const n = (await L.feats(p)).length;
  ok(n >= 22 && /, 0 ✗\)/.test(st), `${k}: dávka ${n} prvků najednou za ${Math.round((Date.now() - t0) / 1000)} s bez ✗ ${st.split('\n').filter((l) => /✗ /.test(l)).slice(0, 2).join(' / ').slice(0, 300)}`);
  ok(seen > 0, `${k}: během dávky je vidět průběh (${seen} z ${ticks} dotazů)`);
  ok(worst < 8000, `${k}: stránka odpovídá i během výpočtu (nejdelší odpověď ${worst} ms)`);
  const top = peakMB();
  ok(top < 2000, `${k}: paměť karty během dávky nejvýš ${top} MB (před dávkou ${p0} MB)`);
  console.log(`   paměť stránky ${m0} → ${await mem()} MB, objem ${await L.volume(p)} cm³`);
  const again = await L.run(p, 'stav');
  ok(/Dávka/.test(again) && !p.errs.some((e) => /PÁD/.test(e)), `${k}: karta po dávce žije a počítá dál`);
}

async function flow(b, k) {
  for (const [name, fn] of [['export', exporty], ['vydani', vydani], ['pohyb', pohyb]]) {
    if (!wants(`${k}-${name}`) && !(name === 'export' && FORMATS.some(([e]) => wants(`${k}-export-${e}`)))) continue;
    const p = await L.openCad(b, k);
    if (name === 'export') await fn(p, k); else await step(`${k}-${name}`, p, () => fn(p, k));
    ok(p.errs.length === 0, `${k}-${name}: žádná chyba stránky ${p.errs[0] || ''}`);
    await p.context().close();
  }
}

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const k of ['pc', 'tel']) await flow(b, k);
  await b.close();
  for (const k of ['pc', 'tel']) {
    if (!wants(`${k}-davka`)) continue;
    const c = await L.chromium.launch({ args: ['--disable-gpu', '--disable-webgl', '--disable-webgl2', '--disable-3d-apis', '--enable-precise-memory-info'] });
    const p = await L.openCad(c, k);
    await step(`${k}-davka`, p, () => davka(p, k));
    ok(p.errs.length === 0, `${k}-davka: žádná chyba stránky ${p.errs[0] || ''}`);
    await c.close();
  }
})().catch((e) => { ok(false, 'pád zkoušky: ' + String(e).slice(0, 400)); process.exit(1); });
