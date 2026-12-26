// Vlna 24, kolo 8, stopa xa – přesné analytické plochy v zápisu STEP, v prohlížeči a myší (Soubor → STEP AP214):
//  RES7-XV-KUZEL  kužel 20 5 30 + zaoblit 2 (vřetenový anuloid u špičky): export z menu → úloha „ok“, ✓ věrná kopie modelu;
//                 stažený soubor znovu otevřený (importFile = Otevřít) → kontrola přesně: valid=1 vcheck=exact bad=0, týž objem
//                 (dřív ✗ out.reload-invalid, 1 z 5 ploch vadná)
//  RES7-XV-TV034  průnik dvou kuželů se zakulacenou špičkou (neutrální geometrie, model přesně platný ≈ 11,946 cm³) – totéž
//                 (dřív ✗ out.reload-invalid, 3 ze 7 ploch vadné)
//  brána          synteticky poškozený STEP (e2e/lib/step-damage.cjs – jedna hrana kvádru záměrně mimo plochy) otevřený
//                 a exportovaný z menu → úloha „fail“, ✗ NEPROJDE úplnou přesnou kontrolou (2 z 6), nikdy „věrná kopie“
// Spuštění: E2E_BASE=http://localhost:3790 node e2e/cad-w24r8-xa.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const { damageStepEdge } = require('./lib/step-damage.cjs');
const S = (process.argv[2] || '/tmp/e2e-w24r8-xa').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3790').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

const CONE = 'nový díl "Kužel Z"\nkužel 20 5 30\nzaoblit 2';
/** průnik dvou kuželů se zakulacenou špičkou (kužel Ø40 → 0 × 50 v ose Y + koule R8 ve špičce, kopie tělesa posunutá k počátku) */
const TWO_CONES = JSON.stringify({
  app: 'mnastrojarna-cad', version: 2, kind: 'part', name: 'Průnik kuželů', material: 'ocel',
  features: [
    { id: 'k1', name: 'Kužel A', type: 'cone', radius1: 20, radius2: 0, height: 50, position: [0, 0, 0], axis: 'Y', mode: 'new' },
    { id: 's1', name: 'Koule A', type: 'sphere', radius: 8, position: [0, 0, 0], mode: 'add', positionRef: { kind: 'vertex', index: 1, sig: { t: 'V', c: [9.999999747378752e-5, 40, 4.440892098500626e-15], s: 0 } } },
    { id: 'c1', name: 'Kopie A', type: 'copyBody', source: '', translate: [50, 0, 0], newName: 'Těleso B' },
    {
      id: 't1', name: 'Posun A', type: 'transform', translate: [10, 0, 0], rotateAxis: 'Z', rotateAngle: 0, scale: 1, body: 'Těleso B',
      translateRef: { a: { kind: 'edge', index: 0, at: 'center', sig: { t: 'CIRCLE', c: [30, 2.7192621468937822e-31, -2.4492935982947065e-15], s: 125.66370614359172, r: 20 } }, b: { kind: 'csys' } },
    },
    { id: 'p1', name: 'Průnik A', type: 'combine', target: '', tool: 'Těleso 1', op: 'intersect', keepTool: false },
  ],
  activeBody: 'Těleso B',
});
/** řádek `= L… check` úplného protokolu `kontrola přesně`: objem, platnost, metoda, vadné plochy */
const checkOf = (full) => {
  const l = String(full).split('\n').find((x) => /^= L\d+ check /.test(x)) || '';
  // vadné plochy jen u neplatného (`bad=N`); platné těleso je nemá
  const m = / V=([\d.]+)cm3 .* valid=(\d) vcheck=(\w+)(?: bad=(\d+))?/.exec(l);
  return m ? { V: m[1], valid: m[2], vcheck: m[3], bad: Number(m[4] || 0), line: l } : { line: l };
};
const badOf = (t) => { const m = /vadných ploch (\d+) z (\d+)/.exec(t || ''); return m ? `${m[1]}/${m[2]}` : null; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), t).then((x) => JSON.parse(String(x)));
  const full = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'full' }), t).then(String);
  const idle = () => p.evaluate(() => window.mncad.idle());
  // export myší: Soubor → STEP AP214; úloha = NOVÝ prvek seznamu exportů (data-export-job), soubor = stažený soubor
  const menuStep = async (blocked = false) => {
    const before = await p.evaluate(() => [...new Set([...window.mncad.exports().map((x) => x.id), ...[...document.querySelectorAll('[data-export-job]')].map((e) => e.getAttribute('data-export-job'))])]);
    await p.getByRole('button', { name: 'Soubor', exact: true }).click();
    await p.waitForTimeout(400);
    const button = p.getByRole('button', { name: /STEP AP214 \(\.step\)/ }).first();
    const downloads = [];
    const onDownload = (d) => downloads.push(d);
    if (blocked) p.on('download', onDownload);
    const [d] = await Promise.all([blocked ? Promise.resolve(null) : p.waitForEvent('download', { timeout: 300000 }), button.click()]);
    const h = await p.waitForFunction((before) => [...document.querySelectorAll('[data-export-job]:is([data-export-state="done"], [data-export-state="error"])')].find((e) => !before.includes(e.getAttribute('data-export-job'))), before, { timeout: 300000 });
    const check = await h.evaluate((e) => e.getAttribute('data-export-check'));
    if (blocked) {
      const failure = await p.waitForFunction(() => window.mncad.getDocument().exportFailures?.find((r) => r.phase === 'verify'));
      const text = await failure.evaluate((r) => r.error);
      p.off('download', onDownload);
      return { check, text, ok: false, downloads: downloads.length };
    }
    const rec = await p.evaluate(() => ((window.mncad.getDocument().outputs || []).slice(-1)[0] || {}).job || null);
    const bytes = fs.readFileSync(await d.path());
    fs.writeFileSync(S + d.suggestedFilename(), bytes);
    return { check, text: (rec && rec.check && rec.check.text) || '', ok: rec && rec.check ? rec.check.ok : null, file: d.suggestedFilename(), bytes };
  };
  const reopen = async (name, bytes) => {
    await p.evaluate(([n, b64]) => window.mncad.importFile({ name: n, base64: b64 }), [name, bytes.toString('base64')]);
    await idle();
    return checkOf(await full('kontrola přesně'));
  };

  for (const [row, name, text, vol] of [
    ['RES7-XV-KUZEL', 'zaoblený kužel', CONE, '4.03'],
    ['RES7-XV-TV034', 'průnik kuželů', TWO_CONES, '11.946'],
  ]) {
    const j = await run(text);
    ok(j.counts.errors === 0, `${row}: ${name} postaven bez chyby (chyb ${j.counts.errors})`);
    await idle();
    const m = checkOf(await full('kontrola přesně'));
    ok(m.valid === '1' && m.vcheck === 'exact' && m.bad === 0 && m.V === vol, `${row}: model přesně platný, V ${m.V} cm³ (${m.line.slice(0, 200)})`);
    const g = await menuStep();
    ok(g.check === 'ok' && g.ok === true && /→ věrná kopie modelu/.test(g.text) && !/NEPROJDE|out\.reload-invalid/.test(g.text), `${row}: Soubor → STEP (myš) – úloha „ok“, ✓ věrná kopie (${g.file}; ${g.text.slice(-200)})`);
    ok(/SURFACE_OF_REVOLUTION|SPHERICAL_SURFACE/.test(g.bytes.toString('utf8')), `${row}: stažený soubor nese přesné rotační plochy (${g.bytes.length} B)`);
    await p.screenshot({ path: S + `xa-${row.toLowerCase()}-export.png` });
    const r = await reopen(`${row.toLowerCase()}.step`, g.bytes);
    ok(r.valid === '1' && r.vcheck === 'exact' && r.bad === 0 && r.V === m.V, `${row}: stažený STEP znovu otevřen → kontrola přesně 0 vadných ploch, V ${r.V} = model ${m.V} cm³ (${r.line.slice(0, 200)})`);
    await p.screenshot({ path: S + `xa-${row.toLowerCase()}-reopen.png` });
  }

  // brána zůstává: synteticky poškozený soubor (kvádr z menu, jedna hrana „cik-cak“ mimo obě roviny) → ✗ z menu
  const jb = await run('nový díl "Kvádr V"\nkvádr 40 30 20');
  ok(jb.counts.errors === 0, 'brána: kvádr postaven');
  await idle();
  const gb = await menuStep();
  ok(gb.check === 'ok' && /→ věrná kopie modelu$/.test(gb.text), `brána: kvádr z menu ✓ věrná kopie (${gb.text.slice(-60)})`);
  const DMG = damageStepEdge(gb.bytes.toString('utf8'));
  ok(!!DMG, 'brána: synteticky poškozený STEP kvádru připraven (e2e/lib/step-damage.cjs)');
  fs.writeFileSync(S + 'kvadr-poskozeny.step', DMG || '');
  const rd = await reopen('kvadr-poskozeny.step', Buffer.from(DMG || '', 'utf8'));
  ok(rd.valid === '0' && rd.vcheck === 'exact' && rd.bad === 2, `brána: poškozený soubor otevřen → kontrola přesně NEPLATNÉ, 2 vadné plochy (${rd.line.slice(0, 200)})`);
  const gd = await menuStep(true);
  ok(gd.check === 'fail' && gd.ok === false && gd.downloads === 0 && /NEPROJDE úplnou přesnou kontrolou platnosti/.test(gd.text) && badOf(gd.text) === '2/6' && !/věrná kopie/.test(gd.text), `brána: Soubor → STEP poškozeného souboru → úloha „fail“, ✗ (${badOf(gd.text)}), nikdy „věrná kopie“ (${gd.text.slice(0, 200)})`);
  await p.screenshot({ path: S + 'xa-brana-poskozeny.png' });

  ok(errs.length === 0, `bez chyb stránky (${JSON.stringify(errs.slice(0, 3))})`);
  await b.close();
})().catch((e) => { console.error('FAIL: výjimka', e); process.exitCode = 1; });
