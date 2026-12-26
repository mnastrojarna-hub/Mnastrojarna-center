// Vlna 24, kolo 9, stopa xc – zbytky zápisu STEP po kole 8, v prohlížeči a myší (Soubor → STEP AP214):
//  RES8-XA-POL  koule 30 + válec 6 40 v 5 0 -20 odebrat (otvor přes šev koule) a totéž se dvěma otvory: export z menu →
//               úloha „ok“, ✓ věrná kopie; stažený soubor znovu otevřený (importFile = Otevřít) → kontrola přesně
//               valid=1 vcheck=exact bad=0, týž objem (dřív čtečka zahodila výběžky k pólům: V 0,79 místo 13,347 cm³)
//  RES8-XA-K1   kvádr 20 20 10 + koule 16 v 10 10 10 + zaoblit 1: soubor nese přesný anuloid (TOROIDAL_SURFACE), po
//               znovuotevření 0 z 28 vadných, týž objem (dřív ✗ out.reload-invalid 1/28)
//  RES8-XA-K9   kužel 30 10 30 + válec 6 40 v 8 0 -5 odebrat (okraj otvoru tečný k horní kružnici kužele): po znovuotevření
//               0 ze 4 vadných, týž objem (dřív plocha kužele vadná)
//  brána        synteticky poškozený STEP (e2e/lib/step-damage.cjs) otevřený a exportovaný z menu → úloha „fail“,
//               ✗ NEPROJDE úplnou přesnou kontrolou, nikdy „věrná kopie“
// Spuštění: E2E_BASE=http://localhost:3793 node e2e/cad-w24r9-xc.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const { damageStepEdge } = require('./lib/step-damage.cjs');
const S = (process.argv[2] || '/tmp/e2e-w24r9-xc').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3793').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

const PARTS = [
  ['RES8-XA-POL', 'koule s otvorem přes šev', 'nový díl "Koule s otvorem"\nkoule 30\nválec 6 40 v 5 0 -20 odebrat', /SPHERICAL_SURFACE/],
  ['RES8-XA-POL', 'koule se dvěma otvory', 'nový díl "Koule se dvěma otvory"\nkoule 30\nválec 6 40 v 5 0 -20 odebrat\nválec 6 40 v -5 0 -20 odebrat', /SPHERICAL_SURFACE/],
  ['RES8-XA-K1', 'kvádr + koule + zaoblit 1', 'nový díl "Kvádr s koulí"\nkvádr 20 20 10\nkoule 16 v 10 10 10\nzaoblit 1', /TOROIDAL_SURFACE/],
  ['RES8-XA-K9', 'kužel + otvor tečný k horní kružnici', 'nový díl "Kužel s otvorem"\nkužel 30 10 30\nválec 6 40 v 8 0 -5 odebrat', /CONICAL_SURFACE/],
];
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

  let i = 0;
  for (const [row, name, text, surf] of PARTS) {
    i++;
    const j = await run(text);
    ok(j.counts.errors === 0, `${row}: ${name} postaven bez chyby (chyb ${j.counts.errors})`);
    await idle();
    const m = checkOf(await full('kontrola přesně'));
    ok(m.valid === '1' && m.vcheck === 'exact' && m.bad === 0, `${row}: ${name} – model přesně platný, V ${m.V} cm³ (${m.line.slice(0, 200)})`);
    const g = await menuStep();
    ok(g.check === 'ok' && g.ok === true && /→ věrná kopie modelu/.test(g.text) && !/NEPROJDE|out\.reload-invalid/.test(g.text), `${row}: ${name} – Soubor → STEP (myš): úloha „ok“, ✓ věrná kopie (${g.file}; ${g.text.slice(-200)})`);
    ok(surf.test(g.bytes.toString('utf8')), `${row}: ${name} – stažený soubor nese přesnou plochu ${surf.source} (${g.bytes.length} B)`);
    await p.screenshot({ path: S + `xc-${i}-${row.toLowerCase()}-export.png` });
    const r = await reopen(`xc-${i}.step`, g.bytes);
    ok(r.valid === '1' && r.vcheck === 'exact' && r.bad === 0 && r.V === m.V, `${row}: ${name} – stažený STEP znovu otevřen → kontrola přesně 0 vadných ploch, V ${r.V} = model ${m.V} cm³ (${r.line.slice(0, 200)})`);
    await p.screenshot({ path: S + `xc-${i}-${row.toLowerCase()}-reopen.png` });
  }

  // brána zůstává: synteticky poškozený soubor (kvádr z menu, jedna hrana mimo obě roviny) → ✗ z menu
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
  await p.screenshot({ path: S + 'xc-brana-poskozeny.png' });

  ok(errs.length === 0, `bez chyb stránky (${JSON.stringify(errs.slice(0, 3))})`);
  await b.close();
})().catch((e) => { console.error('FAIL: výjimka', e); process.exitCode = 1; });
