// Vlna 24, kolo 4, stopa x – přesná kontrola exportovaného STEP po zpětném načtení (jedna brána) a plochy, v prohlížeči:
//  TG2-PRESNA-KONTROLA  export STEP z menu (Soubor → STEP, dialog „Uložit jako“) u závitu M30×2: úloha „fail“, záznam ✗ text
//                       „NEPROJDE úplnou přesnou kontrolou“ – stejný počet vadných ploch jako konzole `kontrola přesně step`
//                       a window.mncad.exportFile (kód out.reload-invalid, úroveň error); kvádr z menu ✓ „věrná kopie“
//  TV-049               kopule: `kontrola přesně step` ✓ věrná kopie (plocha rotace elipsy přežije zpětné načtení)
//  PL-017               `měřit plocha horní` u hranolu se šikmými čely: ✗ žádná plocha (ne spodní základna −Z)
//  PL-021               přechodová plocha s obrácenou druhou hranou: strom prvků ✗ s vysvětlením, bez obrácení ✓
// Spuštění: E2E_BASE=http://localhost:3803 node e2e/cad-w24r4-x.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r4-x').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3803').replace(/\/$/, '');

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
    const before = await p.evaluate(() => [...document.querySelectorAll('[data-export-job]')].map((e) => e.getAttribute('data-export-job')));
    await p.getByRole('button', { name: 'Soubor', exact: true }).click();
    await p.getByRole('button', { name: /STEP/ }).first().click();
    const h = await p.waitForFunction((before) => [...document.querySelectorAll('[data-export-job][data-export-state="done"]')].find((e) => !before.includes(e.getAttribute('data-export-job'))), before, { timeout: 300000 });
    const check = await h.evaluate((e) => e.getAttribute('data-export-check'));
    const rec = await p.evaluate(() => ((window.mncad.getDocument().outputs || []).slice(-1)[0] || {}).job || null);
    return { check, rec };
  };

  // ── TG2-PRESNA-KONTROLA: závit M30×2 – GUI (menu), konzole a exportFile dají jeden verdikt ──
  const j0 = await run(THREAD);
  ok(j0.counts.errors === 0, `závit M30×2 postaven bez chyby (chyb ${j0.counts.errors})`);
  await p.evaluate(() => window.mncad.idle());
  const g = await menuStep();
  const gText = (g.rec && g.rec.check && g.rec.check.text) || '';
  ok(g.check === 'fail' && g.rec && g.rec.check && g.rec.check.ok === false && /NEPROJDE úplnou přesnou kontrolou platnosti/.test(gText) && !/věrná kopie/.test(gText), `TG2: export STEP z menu – úloha „fail“, ✗ soubor po zpětném načtení přesně neplatný, nikdy „věrná kopie“ (${gText.slice(0, 200)})`);
  const fsLog = await p.evaluate(() => window.__fs);
  ok(fsLog.picked.length === 1 && fsLog.picked[0].endsWith('.step'), `TG2: menu nabídlo „Uložit jako“ ${JSON.stringify(fsLog.picked)}`);
  const jk = await run('kontrola přesně step');
  const ek = jk.entries.find((e) => e.code === 'out.reload-invalid');
  ok(!!ek && ek.level === 'error' && badOf(ek.text) !== null && badOf(ek.text) === badOf(gText), `TG2: konzole „kontrola přesně step“ = ✗ out.reload-invalid (error), vadných ploch ${ek && badOf(ek.text)} = menu ${badOf(gText)}`);
  const ef = await p.evaluate(() => window.mncad.exportFile('step'));
  ok(ef && ef.check && ef.check.ok === false && badOf(ef.check.text) === badOf(gText) && /NEPROJDE úplnou přesnou kontrolou/.test(ef.check.text), `TG2: window.mncad.exportFile – týž verdikt ✗ (${badOf(ef && ef.check && ef.check.text)})`);
  const je = await run('export step');
  const ee = je.entries.find((e) => e.code === 'out.reload-invalid');
  ok(!!ee && ee.level === 'error' && badOf(ee.text) === badOf(gText) && (je.files || []).some((f) => f.format === 'step' && f.check && f.check.ok === false), `TG2: textový „export step“ – ✗ out.reload-invalid, check=fail (${badOf(ee && ee.text)})`);
  await p.screenshot({ path: S + 'tg2-zavit-menu.png' });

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

  // ── PL-017: pravidlo „horní“ u hranolu se šikmými čely ──
  const jr = await run('nový díl "Střecha"\nskica XZ: čára 0 0 60 0 60 12 30 20 0 12 uzavřít\nvysunout 40\nměřit plocha horní\nměřit plocha spodní');
  const er = jr.entries.find((e) => e.level === 'error' && e.line === 4);
  ok(!!er && /žádná plocha neodpovídá pravidlu „horní“/.test(er.text) && !jr.entries.some((e) => e.code === 'select.fallback'), `PL-017: měřit plocha horní – ✗ žádná plocha, ne spodní základna (${er ? er.text.slice(0, 140) : 'bez chyby'})`);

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
