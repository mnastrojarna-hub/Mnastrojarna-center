// Vlna 24, kolo 4, stopa nq (formuláře a obsluha) – GUI s WebGL (swiftshader / ANGLE) a bez WebGL (softwarový náhled).
// Neutrální geometrie a názvy (deska, žebro, kryt, koule).
//  VER-A6 / B07e  dlouhý seznam hran koutového svaru: výběr VZDÁLENÝCH řádků, seznam zůstane otevřený, drží posun i fokus.
//  VER-B10e       během přepočtu čipy data-stale + zešedlé hodnoty a okénko stavu „Počítám…“.
//  VER-QA2-10     Zpět / Znovu nemění směr pohledu – WebGL (data-cam-dir) i softwarový náhled (data-cam-angles).
//  Q-X8           po Rozložit se pohled přizpůsobí (data-cam-span / data-cam-scale).
//  Q-U07          zrcadlení komponenty: volba Zrcadlový díl × Jen poloha, náhled rozsahu, duch, vytvoření.
//  GUI-B09        tlačítko Svařenec / odvozený díl → nová záložka s prvkem a stavem vazby na sestavu.
//  Q-U04          formulář žaluzie: pole Opakovat / Rozteč v řadě (změna se propíše do prvku).
//  Q-P1           nastavení vůle: Hloubka zjemnění / Mezipolohy celkem (neplatná hodnota = hláška, nic tichého).
//  B10d           panel studie radí zaškrtávátko místo textového příkazu „pohyb kolize spojitě“.
//  Q-X9           průvodce kolem: 3D náhled v režimu náhledu s časem „náhled N ms · přesný po Vytvořit“.
//  A5             velké STL (72 tis. trojúhelníků) se otevře jako referenční síť: přepínač ve vlastnostech, měření na síti.
// Spuštění: E2E_BASE=http://localhost:3811 node e2e/cad-w24r4-nq.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3811').replace(/\/$/, '');
const ENVS = [
  { id: 'gl', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  { id: 'nogl', args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;

const docOf = (features, name = 'NQ test') => ({ app: 'mnastrojarna-cad', version: 2, name, material: 'ocel', features });
const BOX = { id: 'b', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' };

/** binární STL: UV koule R 30 (nlat × nlon pásů, póly vějířem) – uzavřená síť */
function sphereStl(file, nlat, nlon) {
  const R = 30;
  // souřadnice zaokrouhlené na 1e-4 mm a šev / póly ze stejných bodů – síť je uzavřená (každá hrana má pár)
  const q = (v) => Math.round(v * 1e4) / 1e4;
  const P = (i, j) => { if (i === 0) return [0, 0, R]; if (i === nlat) return [0, 0, -R]; const t = (Math.PI * i) / nlat, f = (2 * Math.PI * (j % nlon)) / nlon; return [q(R * Math.sin(t) * Math.cos(f)), q(R * Math.sin(t) * Math.sin(f)), q(R * Math.cos(t))]; };
  const tris = [];
  for (let i = 0; i < nlat; i++)
    for (let j = 0; j < nlon; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      if (i === 0) tris.push([a, b, c]);
      else if (i === nlat - 1) tris.push([a, b, d]);
      else { tris.push([a, b, c]); tris.push([a, c, d]); }
    }
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write('nq reference mesh', 0);
  buf.writeUInt32LE(tris.length, 80);
  let o = 84;
  for (const t of tris) {
    o += 12;
    for (const v of t) for (const x of v) { buf.writeFloatLE(x, o); o += 4; }
    o += 2;
  }
  fs.writeFileSync(file, buf);
  return tris.length;
}

async function session(env) {
  const T = `[${env.id}]`;
  const gl = env.id === 'gl';
  const b = await chromium.launch({ args: env.args });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
  const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {});
  const getDoc = () => p.evaluate(() => window.mncad.getDocument());
  const load = async (features, name) => { await p.keyboard.press('Escape').catch(() => {}); await run(JSON.stringify(docOf(features, name))); await p.waitForTimeout(1500); await idle(); };
  const tree = (name) => p.locator('aside').first().getByText(name, { exact: true }).first();
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const closeForm = async () => { if (await okBtn().isVisible().catch(() => false)) { await okBtn().click(); await p.waitForTimeout(600); if (await okBtn().isVisible().catch(() => false)) await okBtn().click().catch(() => {}); } await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300); };
  const want = (id) => !ONLY || ONLY.includes(id);
  const step = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { ok(false, `${T} ${name}: výjimka ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: S + `${env.id}-${name}-chyba.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const camOf = () => p.evaluate(() => {
    const g = document.querySelector('[data-gl-host]');
    const c = document.querySelector('[data-soft-canvas]');
    return { dir: g && g.dataset.camDir, span: g && Number(g.dataset.camSpan), angles: c && c.dataset.camAngles, scale: c && Number(c.dataset.camScale), soft: !!c && !(g && g.dataset.camDir) };
  });
  const envAttr = await p.evaluate(() => (document.querySelector('[data-soft-canvas]') ? 'soft' : 'webgl'));
  ok(gl ? envAttr === 'webgl' : envAttr === 'soft', `${T} prostředí: náhled ${envAttr}`);

  // ── VER-QA2-10: Zpět / Znovu nemění směr pohledu (WebGL i softwarový náhled) ──
  await step('qa210', async () => {
    await load([BOX]);
    await p.waitForTimeout(800);
    await blur();
    if (gl) await p.keyboard.press('2');
    else await p.locator('[data-soft-view="top"]').first().click();
    await p.waitForTimeout(900);
    const c0 = await camOf();
    const key = (c) => (gl ? c.dir : c.angles);
    // výrazná změna modelu (10× větší) a pak Zpět / Znovu klávesami
    await run('kvádr 400 200 100 v 0 0 10 přidat');
    await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(800);
    const c1 = await camOf();
    await blur();
    await p.keyboard.press('Control+z'); await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(800);
    const c2 = await camOf();
    const nUndo = (await getDoc()).features.length;
    await blur();
    await p.keyboard.press('Control+y'); await p.waitForTimeout(1500); await idle(); await p.waitForTimeout(800);
    const c3 = await camOf();
    const nRedo = (await getDoc()).features.length;
    const top = gl ? /^-?0,-?0,1$/.test(String(c0.dir)) : true;
    ok(top, `${T} QA2-10: výchozí pohled Horní (${key(c0)})`);
    ok(nUndo === 1 && nRedo === 2, `${T} QA2-10: Zpět / Znovu proběhly (prvků ${nUndo} → ${nRedo})`);
    ok(key(c0) && key(c1) === key(c0) && key(c2) === key(c0) && key(c3) === key(c0), `${T} QA2-10: směr pohledu beze změny po změně modelu, Zpět i Znovu (${[c0, c1, c2, c3].map(key).join(' | ')})`);
    const sz = (c) => (gl ? c.span : c.scale);
    ok(sz(c1) !== sz(c0) && sz(c2) !== sz(c1), `${T} QA2-10: velikost záběru se přizpůsobí (${[c0, c1, c2, c3].map(sz).join(' → ')})`);
    await p.screenshot({ path: S + `${env.id}-qa210.png` });
  });

  // ── VER-B10e: během přepočtu čipy data-stale, hodnoty zešednou, okénko stavu „Počítám…“ ──
  await step('b10e', async () => {
    await load([BOX]);
    await tree('Kvádr 1').click();
    await p.waitForTimeout(1200); await idle();
    await p.evaluate(() => {
      window.__st = { stale: 0, dim: [], computing: 0, label: 0, oldVal: null };
      const look = () => {
        const chips = document.querySelector('[data-info-chips]');
        if (chips && chips.getAttribute('data-stale') === '1') {
          window.__st.stale++;
          const v = chips.querySelector('[data-chips-values] > *');
          if (v) { window.__st.dim.push(Number(getComputedStyle(v).opacity)); window.__st.oldVal = v.textContent; }
        }
        const s = document.querySelector('[data-form-status]');
        if (s && s.getAttribute('data-form-status') === 'computing') window.__st.computing++;
        if (document.querySelector('[data-form-computing]')) window.__st.label++;
      };
      const mo = new MutationObserver(look);
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      window.__mo = mo;
    });
    const before = await p.locator('[data-chips-values]').first().innerText().catch(() => '');
    const inputs = p.locator('input');
    const idx = await inputs.evaluateAll((els) => els.findIndex((e) => e.value === '40'));
    const inp = inputs.nth(idx);
    await inp.click(); await inp.press('Control+a'); await inp.type('85'); await inp.press('Tab');
    await p.waitForTimeout(2000); await idle(); await p.waitForTimeout(500);
    const st = await p.evaluate(() => { window.__mo.disconnect(); return window.__st; });
    const after = await p.locator('[data-chips-values]').first().innerText().catch(() => '');
    const stale = await p.locator('[data-info-chips]').first().getAttribute('data-stale');
    ok(st.stale > 0 && st.dim.length > 0 && Math.min(...st.dim) < 0.9, `${T} B10e: při přepočtu čipy data-stale=1 a hodnoty zešednou (opacity ${[...new Set(st.dim)].join(', ')}; ${st.stale}×)`);
    ok(st.computing > 0 && st.label > 0, `${T} B10e: okénko stavu „Počítám…“ (computing ${st.computing}×, štítek ${st.label}×)`);
    ok(stale === null && after !== before, `${T} B10e: po přepočtu nové hodnoty bez příznaku („${before.replace(/\s+/g, ' ').slice(0, 50)}“ → „${after.replace(/\s+/g, ' ').slice(0, 50)}“)`);
    await closeForm();
  });

  // ── VER-A6 / B07e: dlouhý seznam hran koutového svaru, vzdálené řádky, posun a fokus ──
  await step('a6', async () => {
    await p.keyboard.press('Escape').catch(() => {});
    const holes = [];
    for (const y of [10, 90]) for (const x of [10, 30, 50, 70, 130, 150, 170, 190]) holes.push(`v ${x} ${y}`);
    await run(JSON.stringify(docOf([], 'Svařenec deska')));
    await p.waitForTimeout(800);
    await run(['kvádr 200 100 10', 'kvádr 10 100 40 v 95 0 10 přidat', `díra 4 skrz ${holes.join(' ')}`].join('\n'));
    await p.waitForTimeout(2000); await idle();
    const d0 = await getDoc();
    d0.features.push({ id: 'wb', name: 'Koutový svar 1', type: 'ext', ext: 'weld.bead', data: { edges: [], a: 4, measure: 'a' } });
    await run(JSON.stringify(d0));
    await p.waitForTimeout(2000); await idle();
    await tree('Koutový svar 1').click();
    await p.waitForTimeout(1500); await idle();
    await p.locator('[data-pick-info="edges"] [data-pick-list]').first().click();
    await p.locator('[data-entity-row]').nth(20).waitFor({ timeout: 30000 });
    const list = p.locator('[data-entity-list]');
    const nRows = await p.locator('[data-entity-row]').count();
    ok(nRows >= 60, `${T} B07e: dlouhý seznam hran svaru (${nRows} řádků)`);
    // posun na konec seznamu a výběr vzdálených řádků (ne prvních 12 jako dřív)
    const picks = [];
    const kept = [];
    for (const k of [nRows - 2, nRows - 6, Math.floor(nRows * 0.75)]) {
      const row = p.locator('[data-entity-row]').nth(k);
      // řádek doprostřed seznamu (posun jako uživatel kolečkem); klik pak už seznam neposouvá
      await row.evaluate((r) => r.scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(300);
      const idxAttr = await row.getAttribute('data-entity-row');
      const top0 = await list.evaluate((el) => el.scrollTop);
      await row.locator('input').click();
      picks.push(Number(idxAttr));
      await p.waitForTimeout(1600); await idle(); await p.waitForTimeout(400);
      const vis = await list.isVisible().catch(() => false);
      const top1 = await list.evaluate((el) => el.scrollTop).catch(() => -1);
      const foc = await p.evaluate((i) => { const a = document.activeElement; const r = a && a.closest && a.closest('[data-entity-row]'); return r ? r.getAttribute('data-entity-row') === String(i) : false; }, idxAttr);
      const checked = await p.locator(`[data-entity-row="${idxAttr}"] input`).isChecked().catch(() => false);
      kept.push({ vis, dTop: Math.abs(top1 - top0), foc, checked, top0 });
    }
    const f = (await getDoc()).features.find((x) => x.id === 'wb');
    const edges = (f && f.data && f.data.edges) || [];
    ok(kept.every((x) => x.vis), `${T} VER-A6: seznam zůstal otevřený po každém výběru (${kept.filter((x) => x.vis).length}/3)`);
    ok(kept.every((x) => x.top0 > 200 && x.dTop <= 2), `${T} VER-A6: posun seznamu zachován u vzdálených řádků (posun ${kept.map((x) => `${Math.round(x.top0)}±${x.dTop}`).join(', ')} px)`);
    ok(kept.every((x) => x.foc), `${T} VER-A6: fokus zůstal na vybraném řádku (${kept.map((x) => x.foc).join(', ')})`);
    ok(kept.every((x) => x.checked) && picks.every((i) => edges.includes(i)), `${T} B07e: vzdálené řádky spolehlivě vybrány – prvek má hrany ${JSON.stringify(edges)} (kliknuto ${JSON.stringify(picks)})`);
    // klávesnice: mezerník na fokusovaném řádku přepne výběr (fokus po přestavbě funguje)
    await p.keyboard.press('Space');
    await p.waitForTimeout(1600); await idle(); await p.waitForTimeout(300);
    const f2 = (await getDoc()).features.find((x) => x.id === 'wb');
    ok(((f2 && f2.data && f2.data.edges) || []).length === edges.length - 1, `${T} VER-A6: mezerník na řádku s fokusem odebere hranu (${edges.length} → ${((f2 && f2.data && f2.data.edges) || []).length})`);
    if (gl) {
      const cv = p.locator('[data-gl-host] canvas').first();
      await p.mouse.move(5, 300); await p.waitForTimeout(500);
      const a = await cv.screenshot();
      await p.locator(`[data-entity-row="${picks[1]}"]`).hover(); await p.waitForTimeout(800);
      const bshot = await cv.screenshot();
      ok(!a.equals(bshot), `${T} B07e: najetí na vzdálený řádek zvýrazní hranu ve 3D okně (WebGL)`);
    }
    await p.screenshot({ path: S + `${env.id}-a6-list.png` });
    await p.getByRole('button', { name: 'Hotovo', exact: true }).click().catch(() => {});
    await closeForm();
  });

  // ── sestava: Q-X8 rozložení, Q-U07 zrcadlení, GUI-B09 odvozený díl ──
  const asmSetup = async () => {
    await p.keyboard.press('Escape').catch(() => {});
    await run(['nový díl "Deska"', 'kvádr 100 50 10', 'nový díl "Žebro"', 'kvádr 10 50 40', 'nová sestava "Rám"', 'vložit "Deska" ukotvit', 'vložit "Žebro" v 20 0 10'].join('\n'));
    await p.waitForTimeout(2500); await idle(); await p.waitForTimeout(800);
  };
  await step('qx8', async () => {
    await asmSetup();
    const c0 = await camOf();
    await p.getByRole('button', { name: /^Rozložit/ }).first().click();
    await p.waitForTimeout(1800); await idle(); await p.waitForTimeout(500);
    const c1 = await camOf();
    const sz = (c) => (gl ? c.span : c.scale);
    ok(sz(c0) > 0 && sz(c1) > 0 && Math.abs(sz(c1) - sz(c0)) / sz(c0) > 0.03, `${T} Q-X8: po Rozložit se pohled přizpůsobil (${gl ? 'vzdálenost' : 'měřítko'} ${sz(c0)} → ${sz(c1)})`);
    await p.screenshot({ path: S + `${env.id}-qx8.png` });
    await p.getByRole('button', { name: /^Složit/ }).first().click().catch(() => {});
    await p.waitForTimeout(1200);
  });

  await step('qu07', async () => {
    if (!want('qx8')) await asmSetup();
    await tree('Žebro').click();
    await p.waitForTimeout(1200);
    const geo = p.locator('[data-mirror-mode-opt="geometry"]').first();
    await geo.waitFor({ timeout: 10000 });
    ok((await geo.getAttribute('aria-pressed')) === 'true', `${T} Q-U07: výchozí volba Zrcadlový díl (tvar)`);
    const prev = await p.locator('[data-mirror-preview]').first().innerText();
    ok(/Kopie bude|rozsah|X /.test(prev), `${T} Q-U07: náhled rozsahu před potvrzením („${prev.replace(/\s+/g, ' ').slice(0, 90)}“)`);
    await p.locator('[data-mirror-show]').first().click();
    ok((await p.locator('[data-mirror-show]').first().getAttribute('aria-pressed')) === 'true', `${T} Q-U07: duch zrcadlené kopie zapnut`);
    const n0 = (await getDoc()).components.length;
    await p.locator('[data-mirror-create]').first().click();
    await p.waitForTimeout(2500); await idle();
    const d = await getDoc();
    const last = d.components[d.components.length - 1];
    ok(d.components.length === n0 + 1 && /zrcadlov/i.test(JSON.stringify(last.alias || last.name || '')), `${T} Q-U07: vytvořen zrcadlový díl (${n0} → ${d.components.length}, „${last && (last.alias || last.name)}“)`);
    await p.screenshot({ path: S + `${env.id}-qu07.png` });
    await p.keyboard.press('Control+z').catch(() => {});
    await p.waitForTimeout(800);
  });

  await step('b09', async () => {
    if (!want('qx8') && !want('qu07')) await asmSetup();
    await p.keyboard.press('Escape').catch(() => {});
    await p.locator('[data-ribbon]').getByRole('button', { name: /Svařenec \/ odvozený díl/ }).first().click();
    await p.waitForTimeout(3000); await idle();
    const d = await getDoc();
    const f = d.features[0];
    ok(d.kind !== 'assembly' && f && f.ext === 'asm.derived', `${T} GUI-B09: nová záložka „${d.name}“ s prvkem odvozeného dílu (${f && f.ext})`);
    const info = await run('info');
    ok(/1 těles|těleso|objem/i.test(String(info)), `${T} GUI-B09: díl má těleso (${String(info).replace(/\s+/g, ' ').slice(0, 120)})`);
    await tree(f.name).click();
    await p.waitForTimeout(1200);
    const st = await p.locator('[data-derived-state]').first().getAttribute('data-derived-state');
    ok(st === 'current', `${T} GUI-B09: formulář ukazuje vazbu na sestavu (${st})`);
    ok(await p.locator('[data-derived-refresh]').first().isVisible().catch(() => false), `${T} GUI-B09: tlačítko Obnovit ze sestavy ve formuláři`);
    ok((await p.locator('[data-derived-join]').count()) === 2, `${T} GUI-B09: volba Sloučit × Oddělené objemy`);
    await p.screenshot({ path: S + `${env.id}-b09.png` });
    await closeForm();
  });

  // ── Q-U04: formulář žaluzie – Opakovat / Rozteč ──
  await step('qu04', async () => {
    await load([
      { id: 's1', name: 'Obrys', type: 'sketch', plane: { kind: 'base', name: 'XY', offset: 0 }, entities: [{ id: 'e1', type: 'rect', cx: 0, cy: 0, w: 160, h: 80, r: 0, angle: 0 }] },
      { id: 'sb', name: 'Plech 1', type: 'ext', ext: 'sheet.base', data: { sketchId: 's1', t: 1.5, r: 1.5, k: 0.4 } },
      { id: 'lv', name: 'Žaluzie 1', type: 'ext', ext: 'sheet.louvre', data: { face: [], length: 40, width: 8, height: 3, rotation: 90, points: [[-50, 0]], count: 3, pitch: 30 } },
    ], 'Kryt');
    await tree('Žaluzie 1').click();
    await p.waitForTimeout(1500); await idle();
    const field = (label) => p.locator('label, div').filter({ hasText: label }).locator('input').first();
    const cnt = p.getByLabel(/Opakovat – počet kusů v řadě/).first();
    const has = await cnt.isVisible().catch(() => false);
    const val = has ? await cnt.inputValue() : await field('Opakovat').inputValue().catch(() => '');
    ok(/^3$/.test(val), `${T} Q-U04: pole „Opakovat – počet kusů v řadě“ = 3 (${val})`);
    const pitch = p.getByLabel(/Rozteč v řadě/).first();
    ok(/^30([,.]0+)?$/.test(await pitch.inputValue().catch(() => '')), `${T} Q-U04: pole „Rozteč v řadě“ = 30`);
    const c = has ? cnt : field('Opakovat');
    await c.click(); await c.press('Control+a'); await c.type('4'); await c.press('Tab');
    await p.waitForTimeout(2000); await idle();
    const lv = (await getDoc()).features.find((x) => x.id === 'lv');
    ok(lv && lv.data.count === 4, `${T} Q-U04: změna počtu v poli se propíše do prvku (count ${lv && lv.data.count})`);
    const st = await p.evaluate(() => (window.mncad.status ? window.mncad.status() : null)).catch(() => null);
    const info = String(await run('info'));
    ok(/\(\d+ ✓, 0 ✗\)/.test(info), `${T} Q-U04: model se postavil (${info.replace(/\s+/g, ' ').slice(0, 100)}${st ? '' : ''})`);
    await p.screenshot({ path: S + `${env.id}-qu04.png` });
    await closeForm();
  });

  // ── Q-P1 + B10d: nastavení vůle studie a rada v GUI ──
  await step('qp1', async () => {
    await p.keyboard.press('Escape').catch(() => {});
    await run(['nový díl "Základ"', 'kvádr 200 120 30', 'nový díl "Vozík"', 'kvádr 200 120 30', 'nová sestava "Posuv"', 'vložit "Základ" ukotvit', 'vložit "Vozík" v 0 0 85',
      'sestava vazba vzdálenost "Vozík" spodní "Základ" horní hodnota 55 název "ZDVIH"', 'pohyb motor lineární vazba "ZDVIH" 55..25 kroky 8 kolize'].join('\n'));
    await p.waitForTimeout(3000); await idle();
    if (!(await p.locator('[data-motion-panel]').isVisible().catch(() => false))) await p.locator('[data-ribbon]').getByRole('button', { name: /Pohybová studie/ }).first().click();
    await p.locator('[data-motion-panel]').waitFor({ timeout: 15000 });
    const lim = p.locator('[data-refine-limits]').first();
    await lim.waitFor({ timeout: 10000 });
    // w24r11 (RES10-XD-SPOJITE): výchozí je automatické zjemnění – pole pevné meze až po odškrtnutí „Zjemnění automaticky“
    const autoBox = lim.locator('[data-refine-auto]').first();
    ok(await autoBox.isChecked().catch(() => false), `${T} w24r11: výchozí „Zjemnění automaticky“ zaškrtnuté`);
    await autoBox.uncheck();
    await p.waitForTimeout(400);
    ok(/"depth":6/.test(JSON.stringify(await getDoc())), `${T} w24r11: odškrtnutí uloží pevnou mez hloubka 6`);
    const depth = lim.getByLabel(/Hloubka zjemnění/).first();
    const budget = lim.getByLabel(/Mezipolohy celkem/).first();
    ok((await depth.inputValue()) === '6', `${T} Q-P1: pole Hloubka zjemnění (výchozí 6)`);
    await depth.click(); await depth.press('Control+a'); await depth.type('9'); await depth.press('Tab');
    await budget.click(); await budget.press('Control+a'); await budget.type('500'); await budget.press('Tab');
    await p.waitForTimeout(1000);
    const js = JSON.stringify(await getDoc());
    ok(/"depth":9/.test(js) && /"budget":500/.test(js), `${T} Q-P1: hloubka 9 a mezipolohy 500 uloženy ve studii`);
    await depth.click(); await depth.press('Control+a'); await depth.type('99'); await depth.press('Tab');
    await p.waitForTimeout(600);
    const bad = await p.locator('[data-refine-bad]').first().innerText().catch(() => '');
    ok(/celé číslo/.test(bad) && /"depth":9/.test(JSON.stringify(await getDoc())), `${T} Q-P1: neplatná hloubka 99 = hláška, hodnota se tiše neopraví („${bad.trim()}“)`);
    // B10d: spojitá kontrola vypnutá → štítek kontroly radí zaškrtávátko, ne textový příkaz
    await p.locator('[data-motion-continuous]').first().uncheck();
    await p.waitForTimeout(400);
    await p.locator('[data-motion-run]').first().click();
    await p.locator('[data-motion-sweep]').first().waitFor({ timeout: 120000 });
    const sw = await p.locator('[data-motion-sweep]').first().innerText();
    ok(/zaškrtněte „Kolize i mezi kroky/.test(sw) && !/pohyb kolize spojitě/.test(sw), `${T} B10d: panel radí zaškrtávátko („${sw.replace(/\s+/g, ' ').slice(0, 140)}“)`);
    await p.screenshot({ path: S + `${env.id}-qp1.png` });
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ── Q-X9: průvodce kolem – náhled v režimu náhledu ──
  await step('qx9', async () => {
    await run('nový díl "Kolo N"');
    await p.waitForTimeout(500);
    await p.locator('[data-ribbon] [data-tip-id="gear.wizard"] button').first().click();
    await p.waitForSelector('[data-gear-wizard="gallery"]', { timeout: 15000 });
    await p.locator('[data-gear-wizard] [data-gear-kind="helical"]').first().click().catch(async () => p.locator('[data-gear-wizard] [data-gear-kind="spur"]').first().click());
    await p.waitForSelector('[data-gear-wizard="table"]', { timeout: 15000 });
    const off = p.locator('[data-gear-3d="off"]');
    if (await off.count()) await off.first().click();
    const t0 = Date.now();
    await p.waitForSelector('[data-gear-3d="ready"]', { timeout: 120000 }).catch(() => {});
    const wall = Date.now() - t0;
    const ms = await p.locator('[data-gear-3d-ms]').first().innerText().catch(() => '');
    const n = Number((/(\d+)\s*ms/.exec(ms) || [])[1]);
    ok(/náhled \d+ ms · přesný po Vytvořit/.test(ms) && n > 0 && n < 5000, `${T} Q-X9: náhled kola v režimu náhledu („${ms}“, čekání ${wall} ms)`);
    await p.screenshot({ path: S + `${env.id}-qx9.png` });
    await p.locator('[data-gear-cancel] button').first().click().catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
  });

  // ── A5: velké STL jako referenční síť ──
  await step('a5', async () => {
    const file = S + 'koule-ref.stl';
    const n = sphereStl(file, 150, 240);
    await p.keyboard.press('Escape').catch(() => {});
    const t0 = Date.now();
    await p.locator('input[type=file]').first().setInputFiles(file);
    await p.waitForFunction(() => { const d = window.mncad.getDocument(); return d.features.some((f) => f.type === 'import'); }, null, { timeout: 120000 });
    await idle();
    const ms = Date.now() - t0;
    const d = await getDoc();
    const imp = d.features.find((f) => f.type === 'import');
    ok(imp && imp.ref === true, `${T} A5: ${n} trojúhelníků otevřeno jako referenční síť (ref=${imp && imp.ref}, ${ms} ms)`);
    ok(ms < 60000, `${T} A5: otevření bez převodu na těleso do minuty (${ms} ms)`);
    await tree(imp.name).click();
    await p.waitForTimeout(1200);
    ok(await p.locator('[data-import-ref="on"]').first().isVisible().catch(() => false), `${T} A5: vlastnosti importu – Referenční síť zapnutá, tlačítko „Převést na těleso“`);
    ok(await p.locator('[data-import-convert]').first().isVisible().catch(() => false), `${T} A5: tlačítko Převést na těleso je vidět`);
    await closeForm();
    const info = String(await run('info'));
    ok(/síť|mesh|plocha|objem/i.test(info), `${T} A5: info o referenční síti (${info.replace(/\s+/g, ' ').slice(0, 140)})`);
    if (gl) {
      await blur();
      await p.keyboard.press('m');
      await p.waitForTimeout(600);
      const box = await p.locator('[data-gl-host]').boundingBox();
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await p.waitForTimeout(1200);
      const txt = await p.locator('body').innerText();
      ok(/Bod na síti/.test(txt), `${T} A5: měření kliknutím na síť (Bod na síti)`);
      await p.screenshot({ path: S + `${env.id}-a5.png` });
      await p.keyboard.press('Escape').catch(() => {});
    }
  });

  ok(!errs.length, `${T} bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
}

(async () => {
  for (const env of ENVS) {
    if (process.env.ENV && process.env.ENV !== env.id) continue;
    await session(env);
  }
})().catch((e) => { console.error(e); process.exit(1); });
