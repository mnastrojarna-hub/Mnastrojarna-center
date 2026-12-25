// Vlna 24, kolo 3, stopa w – 13 příkazů, které tester auditu QA-3 nemohl provést (BLOKOVÁN), zkoušené u nás s WebGL
// (swiftshader / ANGLE) i bez něj, + GUI přeneseného kola 7b vlny 22 (stopa d). Neutrální geometrie a názvy.
//  ZO-014 perspektiva · ZO-016 mřížka a osy · NFP-02 zebra · NFP-03 mapa křivosti · NFP-04 tloušťka · SETV-017 navigační
//  krychle · SETF-002 šifrované úložiště · SETF-003 vymazat uložené · SETF-004 počet nedávných souborů · VY-009 tisk
//  výrobního výkresu · MOT-UI-003 stopa bodu komponenty · SITE-UI-001 poptat výrobu · GEAR-UI-001 3D náhled před vložením
//  7b-d: strom → „Označit profil jako funkční“, kontrola kót → „Dohledat podle geometrie“
// Spuštění: E2E_BASE=http://localhost:3751 node e2e/cad-w24r3-w.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const ENVS = [
  { id: 'gl', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  { id: 'nogl', args: ['--disable-3d-apis', '--disable-webgl', '--disable-webgl2', '--disable-gpu'] },
];

async function open(b, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  if (o.human) {
    // běžný uživatel (ne automatizace): navigator.webdriver = false; tisk iframu se zachytí místo systémového dialogu
    await ctx.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      const hook = (n) => {
        try {
          const w = n.contentWindow;
          if (!w || w.__hooked) return;
          w.__hooked = true;
          w.print = () => {
            const d = n.contentDocument;
            (window.__printed = window.__printed || []).push({ svgs: d.querySelectorAll('svg').length, pages: d.body.getAttribute('data-print-pages'), size: (d.querySelector('style') || {}).textContent || '', text: d.body.innerText.slice(0, 200) });
          };
        } catch { /* cizí původ */ }
      };
      const orig = Node.prototype.appendChild;
      Node.prototype.appendChild = function (n) {
        const r = orig.call(this, n);
        if (n && n.tagName === 'IFRAME') { hook(n); setTimeout(() => hook(n), 0); setTimeout(() => hook(n), 100); setTimeout(() => { if (n.contentWindow) n.contentWindow.__hooked = false; hook(n); }, 250); }
        return r;
      };
    });
  }
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + (o.path || '/cad'), { waitUntil: 'networkidle', timeout: 300000 });
  const c0 = p.getByText(/Pokračovat v práci/);
  if (await c0.isVisible({ timeout: 4000 }).catch(() => false)) await c0.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  return { ctx, p, errs };
}

(async () => {
  for (const env of ENVS) {
    const b = await chromium.launch({ args: env.args });
    const T = `[${env.id}]`;
    const safe = async (name, fn) => {
      if (ONLY && !ONLY.test(name)) return;
      try { await fn(); } catch (e) { ok(false, `${T} ${name}: výjimka ${e.message.split('\n')[0]}`); }
    };
    let { ctx, p, errs } = await open(b);
    const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
    const idle = () => p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 180000 }).catch(() => {});
    const tab = (n) => p.evaluate((n) => { const row = document.querySelector('[data-ribbon]').previousElementSibling; const b = [...row.querySelectorAll(':scope > button')].find((x) => x.innerText.trim() === n); if (!b) throw new Error('karta ' + n); b.click(); }, n).then(() => p.waitForTimeout(300));
    const rib = (l) => p.evaluate((l) => { const b = [...document.querySelectorAll('[data-ribbon] button')].find((x) => (x.getAttribute('aria-label') || x.innerText).replace('▼', '').trim() === l); if (!b) throw new Error('tlačítko ' + l); b.click(); }, l).then(() => p.waitForTimeout(500));
    const gl = env.id === 'gl';
    const CANVAS = gl ? '[data-gl-host] canvas' : '[data-soft-canvas]';
    // statistika pixelů plátna 3D okna / náhledu (bez pozadí): počet, tmavé, sytě červené / modré / zelené, otisk
    const stats = (sel = CANVAS) => p.evaluate((sel) => {
      const c = document.querySelector(sel);
      if (!c || !c.width) return null;
      const o = document.createElement('canvas');
      o.width = c.width; o.height = c.height;
      const g = o.getContext('2d');
      g.drawImage(c, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0, dark = 0, red = 0, blue = 0, green = 0, hash = 0;
      for (let i = 0; i < d.length; i += 4 * 3) {
        const R = d[i], G = d[i + 1], B = d[i + 2], A = d[i + 3];
        if (A < 200) continue;
        n++;
        const l = (R + G + B) / 3;
        if (l < 60) dark++;
        if (R > G + 50 && R > B + 50) red++;
        if (B > R + 50 && B > G + 20) blue++;
        if (G > R + 40 && G > B + 40) green++;
        hash = (hash * 31 + ((R >> 3) << 10) + ((G >> 3) << 5) + (B >> 3)) | 0;
      }
      return { n, dark, red, blue, green, hash };
    }, sel);
    const fmt = (s) => (s ? `n ${s.n}, tmavé ${s.dark}, červ ${s.red}, modr ${s.blue}, zel ${s.green}` : 'bez plátna');

    await run('nový díl "Analyza"\nkvádr 80 50 20\nválec 12 25 v 40 25 20');
    await idle();
    await p.waitForTimeout(1500);
    const envAttr = await p.evaluate(() => document.querySelector('[data-env-status]')?.getAttribute('data-env-status') || (document.querySelector('[data-soft-canvas]') ? 'soft' : 'webgl'));
    ok(gl ? envAttr !== 'soft' : envAttr === 'soft', `${T} prostředí: ${envAttr}`);

    // ── ZO-014 perspektiva ──
    await safe('ZO-014', async () => {
      await tab('Zobrazení');
      await rib('Pravoúhlá');
      await p.waitForTimeout(600);
      const o1 = await stats();
      await rib('Perspektiva');
      await p.waitForTimeout(800);
      const p1 = await stats();
      const proj = await p.locator('[data-projection]').first().innerText().catch(() => '');
      if (gl) {
        const a = await p.locator('[data-gl-host]').getAttribute('data-projection-gl');
        ok(a === 'persp' && /perspektiva/.test(proj) && o1 && p1 && o1.hash !== p1.hash, `${T} ZO-014: Perspektiva přepne kameru (data-projection-gl ${a}, „${proj}“), obraz se změní (pravoúhlá ${fmt(o1)} → perspektiva ${fmt(p1)})`);
      } else {
        const lim = await p.evaluate(() => [...document.querySelectorAll('[data-soft-limit]')].map((x) => x.getAttribute('data-soft-limit')).join(','));
        ok(/perspektiva jen ve WebGL/.test(proj), `${T} ZO-014: bez WebGL stavový řádek poctivě „${proj}“ (omezení prostředí, ne chyba; limity: ${lim || 'skryté'})`);
      }
      await p.screenshot({ path: S + `${env.id}-zo014.png` });
      await rib('Pravoúhlá');
    });

    // ── ZO-016 mřížka a osy ──
    await safe('ZO-016', async () => {
      await tab('Zobrazení');
      const before = await stats();
      const g0 = gl ? await p.locator('[data-gl-host]').getAttribute('data-grid') : null;
      await rib('Mřížka a osy');
      await p.waitForTimeout(700);
      const after = await stats();
      const g1 = gl ? await p.locator('[data-gl-host]').getAttribute('data-grid') : null;
      const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('mn-cad-settings-v2') || '{}').showGrid);
      if (gl) ok(g0 !== g1 && before && after && before.n !== after.n, `${T} ZO-016: Mřížka a osy ${g0} → ${g1}, pixely 3D okna ${before && before.n} → ${after && after.n}, Nastavení showGrid=${stored}`);
      else ok(typeof stored === 'boolean', `${T} ZO-016: přepínač se uloží (showGrid=${stored}); bez WebGL náhled mřížku nekreslí – vypsáno v omezeních prostředí`);
      await rib('Mřížka a osy');
    });

    // ── NFP-02/03/04 formařské plochy ──
    const surf = async (mode) => {
      const panel = p.locator('div.absolute.z-20').filter({ hasText: 'Formařské nástroje' });
      if (!(await panel.count())) {
        await tab('Nástroje').catch(() => {});
        await p.getByRole('button', { name: /Formařské nástroje/ }).first().click();
        await p.waitForTimeout(600);
        await panel.getByRole('button', { name: 'Plochy', exact: true }).click();
        await p.waitForTimeout(300);
      }
      const label = { none: /^Vypnuto$/, zebra: /Zebra pruhy/, curvature: /Mapa křivosti/, thickness: /Tloušťka stěn/ }[mode];
      await panel.locator('label').filter({ hasText: label }).first().click();
      await p.waitForTimeout(1800);
      return panel;
    };
    await safe('NFP', async () => {
      await surf('none');
      const base = await stats();
      await surf('zebra');
      const z = await stats();
      await p.screenshot({ path: S + `${env.id}-nfp02-zebra.png` });
      if (gl) ok(z && base && z.dark > base.dark * 2 + 50, `${T} NFP-02: zebra pruhy ve 3D okně (tmavé pixely ${base && base.dark} → ${z && z.dark})`);
      else {
        const lim = await p.evaluate(() => document.body.innerHTML.includes('pruhy odrazu'));
        ok(z && base && z.hash === base.hash, `${T} NFP-02: bez WebGL zebra není (obraz beze změny ${fmt(z)}); omezení prostředí uvedeno v seznamu „Proč nevidím 3D?“ (${lim ? 'text v DOM' : 'seznam skrytý'})`);
      }
      await surf('curvature');
      const c = await stats();
      await p.screenshot({ path: S + `${env.id}-nfp03-curv.png` });
      ok(c && base && c.green + c.red + c.blue > 200 && c.hash !== base.hash, `${T} NFP-03: mapa křivosti barevně (${fmt(c)}; bez mapy ${fmt(base)})`);
      const panel = await surf('thickness');
      const lim = panel.locator('label').filter({ hasText: 'Minimální tloušťka' }).locator('input').first();
      const setLim = async (v) => { if (await lim.count()) { await lim.fill(String(v)); await lim.press('Tab'); } else { const i = panel.locator('input[type=number]').last(); await i.fill(String(v)); await i.press('Tab'); } await p.waitForTimeout(2500); };
      await setLim(1);
      const t1 = await stats();
      const info1 = await panel.innerText();
      await setLim(30);
      const t30 = await stats();
      const info30 = await panel.innerText();
      await p.screenshot({ path: S + `${env.id}-nfp04-thick.png` });
      ok(t1 && t30 && t30.red > t1.red + 200, `${T} NFP-04: tloušťka stěn – limit 1 mm červených ${t1 && t1.red}, limit 30 mm ${t30 && t30.red} (${(info30.match(/[^\n]*pod limitem[^\n]*/) || [''])[0] || info1.slice(-80)})`);
      await surf('none');
      await p.keyboard.press('Escape').catch(() => {});
    });

    // ── SETV-017 navigační krychle ──
    await safe('SETV-017', async () => {
      const cube = () => p.locator('[data-viewcube]').first().getAttribute('data-viewcube').catch(() => null);
      const toggle = async () => {
        await p.keyboard.press('Control+,'); await p.waitForTimeout(500);
        await p.getByRole('button', { name: /^Zobrazení$/ }).last().click(); await p.waitForTimeout(300);
        await p.getByText('Navigační krychle (ViewCube)').first().click();
        await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(700);
      };
      const c0 = await cube();
      await toggle();
      const c1 = await cube();
      const vis1 = gl ? await p.locator('[data-viewcube]').first().isVisible() : null;
      const s1 = await p.evaluate(() => JSON.parse(localStorage.getItem('mn-cad-settings-v2') || '{}').showViewCube);
      await toggle();
      const c2 = await cube();
      const vis2 = gl ? await p.locator('[data-viewcube]').first().isVisible() : null;
      if (gl) ok(c0 === 'on' && c1 === 'off' && vis1 === false && s1 === false && c2 === 'on' && vis2 === true, `${T} SETV-017: Nastavení → Navigační krychle vypnout skryje krychli (${c0} → ${c1}, viditelná ${vis1}) a zapnout vrátí (${c2}, ${vis2})`);
      else ok(s1 === false, `${T} SETV-017: bez WebGL se volba uloží (showViewCube ${s1}); krychle patří 3D oknu, náhled má vlastní tlačítka pohledů`);
    });

    // ── GEAR-UI-001 3D náhled před vložením ──
    await safe('GEAR-UI-001', async () => {
      await run('nový díl "Kolo N"');
      await p.getByRole('button', { name: /^(Vytvořit)$/ }).first().click().catch(() => {});
      await p.waitForTimeout(300);
      await p.locator('[data-ribbon] [data-tip-id="gear.wizard"] button').first().click();
      await p.waitForSelector('[data-gear-wizard="gallery"]', { timeout: 15000 });
      await p.locator('[data-gear-wizard] [data-gear-kind="spur"]').first().click();
      await p.waitForSelector('[data-gear-wizard="table"]', { timeout: 15000 });
      const z = p.locator('[data-gear-wizard] [data-gear-row="z"] input').first();
      await z.fill('12'); await z.press('Tab');
      const off = p.locator('[data-gear-3d="off"]');
      if (await off.count()) await off.first().click();
      await p.waitForSelector('[data-gear-3d="ready"]', { timeout: 120000 }).catch(() => {});
      await p.waitForTimeout(1200);
      const st3 = await p.locator('[data-gear-3d]').first().getAttribute('data-gear-3d');
      const mv = await p.locator('[data-gear-3d] [data-mini-view]').first().getAttribute('data-mini-view').catch(() => null);
      const msg = await p.locator('[data-gear-3d]').first().innerText().catch(() => '');
      await p.screenshot({ path: S + `${env.id}-gear-ui-001.png` });
      if (gl) ok(st3 === 'ready' && mv === 'webgl' && !/vyžaduje WebGL/.test(msg), `${T} GEAR-UI-001: 3D náhled čelního kola z 12 (stav ${st3}, náhled ${mv})`);
      else {
        const s = await stats('[data-gear-3d] [data-mini-soft-canvas]');
        ok(st3 === 'ready' && mv === 'soft' && s && s.n > 300 && !/vyžaduje WebGL/.test(msg), `${T} GEAR-UI-001: bez WebGL náhled kola softwarově (stav ${st3}, náhled ${mv}, ${fmt(s)})`);
      }
      await p.locator('[data-gear-cancel] button').first().click().catch(() => {});
      await p.keyboard.press('Escape').catch(() => {});
    });

    // ── MOT-UI-003 stopa bodu komponenty ──
    await safe('MOT-UI-003', async () => {
      await run(['nový díl "Deska A"', 'kvádr 200 100 10', 'nový díl "Blok B"', 'kvádr 20 20 20', 'nová sestava "Studie T"', 'vložit "Deska A" ukotvit', 'vložit "Blok B" v 0 0 67,5', 'sestava vazba vzdálenost "Blok B" spodní "Deska A" horní hodnota 57,5 název "ZDVIH"', 'sestava vazba rovnoběžně "Blok B" +X "Deska A" +X', 'sestava vazba rovnoběžně "Blok B" +Y "Deska A" +Y', 'pohyb motor lineární vazba "ZDVIH" 57,5..27,15 kroky 10 čas 0,5'].join('\n'));
      await idle();
      const mp = p.locator('[data-motion-panel]');
      if (!(await mp.count())) {
        await p.getByRole('button', { name: 'Sestava', exact: true }).first().click().catch(() => {});
        await p.locator('button', { hasText: /^Pohybová studie$/ }).first().click().catch(() => {});
        await mp.waitFor({ timeout: 30000 });
      }
      const tr = mp.locator('[data-motion-trace]');
      if (!(await tr.isChecked())) await tr.check();
      await p.waitForTimeout(300);
      // bod v souřadnicích komponenty: roh bloku [10; 0; 20] (pole X Y Z panelu)
      const vec = mp.locator('label', { hasText: 'Bod v souřadnicích komponenty' }).locator('xpath=..').locator('input');
      const nIn = await vec.count();
      if (nIn >= 3) { await vec.nth(0).fill('10'); await vec.nth(0).press('Tab'); await vec.nth(2).fill('20'); await vec.nth(2).press('Tab'); }
      await mp.locator('[data-motion-run]').click();
      await p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).catch(() => {});
      const res = await p.evaluate(() => window.mncad.motion());
      const traced = (res.steps || []).filter((s) => s.trace).length;
      const dl = p.waitForEvent('download', { timeout: 30000 }).catch(() => null);
      await mp.locator('[data-motion-export="csv"]').click();
      const f = await dl;
      const csv = f ? fs.readFileSync(await f.path(), 'utf8') : '';
      const head = csv.split('\n')[0] || '';
      const rows = csv.split('\n').filter((l) => /^\d/.test(l));
      const zCol = head.split(';').indexOf('Stopa Z');
      const zs = rows.map((r) => Number((r.split(';')[zCol] || '').replace(',', '.')));
      ok(traced >= 10 && /Stopa X;Stopa Y;Stopa Z/.test(head) && zCol > 0 && zs.length >= 10 && Math.abs(zs[0] - zs[zs.length - 1]) > 20, `${T} MOT-UI-003: stopa bodu v ${traced} krocích, CSV se sloupci Stopa X/Y/Z (Z ${zs[0]} → ${zs[zs.length - 1]} mm, bod pole ${nIn})`);
      if (!gl) {
        await run('pohyb krok 10'); await p.waitForTimeout(1200);
        const ol = await p.locator('[data-soft-canvas]').getAttribute('data-overlay-lines');
        const s = await stats();
        await p.screenshot({ path: S + `${env.id}-mot-ui-003-trace.png` });
        ok(Number(ol) >= 9 && s && s.red > 5, `${T} MOT-UI-003: bez WebGL stopa bodu v softwarovém náhledu (úseček ${ol}, ${fmt(s)})`);
      }
      if (gl) {
        // poslední krok s 3D stopou × bez stopy: stopa se kreslí do 3D okna
        await run('pohyb krok 10'); await p.waitForTimeout(1200);
        const withT = await stats();
        await p.screenshot({ path: S + `${env.id}-mot-ui-003-trace.png` });
        await tr.uncheck(); await p.waitForTimeout(300);
        await mp.locator('[data-motion-run]').click();
        await p.waitForFunction(() => document.querySelector('[data-motion-panel]')?.getAttribute('data-motion-state') === 'ok', null, { timeout: 180000 }).catch(() => {});
        await run('pohyb krok 10'); await p.waitForTimeout(1200);
        const noT = await stats();
        ok(withT && noT && withT.hash !== noT.hash, `${T} MOT-UI-003: stopa ve 3D okně (se stopou ${fmt(withT)} × bez ${fmt(noT)})`);
      }
      await p.screenshot({ path: S + `${env.id}-mot-ui-003.png` });
    });

    // ── SITE-UI-001 poptat výrobu (automatizace: STEP + návrh e-mailu bez poštovního programu) ──
    await safe('SITE-UI-001', async () => {
      await run('nový díl "Poptavka N"\nkvádr 40 30 10');
      await idle();
      const dl = p.waitForEvent('download', { timeout: 60000 }).catch(() => null);
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Poptat výrobu/.test(x.innerText.trim())); if (!b) throw new Error('tlačítko Poptat výrobu'); b.click(); });
      const f = await dl;
      await p.waitForTimeout(800);
      const mail = await p.evaluate(() => document.body.dataset.rfqMail || '');
      const u = mail ? new URL(mail) : null;
      const step = f ? fs.readFileSync(await f.path(), 'utf8').slice(0, 200) : '';
      ok(!!f && /\.step$/.test(f.suggestedFilename()) && /ISO-10303-21/.test(step) && u && /^mailto:/.test(mail) && /Poptavka N/.test(u.searchParams.get('subject') || '') && /Poptavka_N\.step|Poptavka N\.step/.test(u.searchParams.get('body') || ''), `${T} SITE-UI-001: STEP ${f && f.suggestedFilename()} stažen, návrh e-mailu ${u && u.pathname} „${u && u.searchParams.get('subject')}“`);
    });

    // ── VY-009 tisk výrobního výkresu (automatizace = PDF; běžný uživatel = tisk listu přes iframe) ──
    await safe('VY-009', async () => {
      await run('nový díl "Tisk N"\nkvádr 60 40 10\nvýkres');
      await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
      await p.waitForTimeout(3000);
      const dl = p.waitForEvent('download', { timeout: 60000 }).catch(() => null);
      await p.locator('[data-drawing-workspace] button').filter({ hasText: /^Tisk$/ }).first().click();
      const f = await dl;
      ok(!!f && /\.pdf$/.test(f.suggestedFilename()), `${T} VY-009: v automatizaci Tisk = PDF listu bez systémového dialogu (${f && f.suggestedFilename()})`);
      await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).click().catch(() => {});
      // běžný uživatel
      const h = await open(b, { human: true });
      await h.p.evaluate(() => window.mncad.run('nový díl "Tisk H"\nkvádr 60 40 10\nvýkres'));
      await h.p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
      await h.p.waitForTimeout(3000);
      await h.p.locator('[data-drawing-workspace] button').filter({ hasText: /^Tisk$/ }).first().click();
      await h.p.waitForFunction(() => (window.__printed || []).length > 0, null, { timeout: 30000 }).catch(() => {});
      const pr = await h.p.evaluate(() => window.__printed || []);
      ok(pr.length === 1 && pr[0].svgs >= 1 && /size:\s*(297|420|210)/.test(pr[0].size), `${T} VY-009: běžný uživatel – Tisk pošle list do tisku prohlížeče (${pr.length ? `svg ${pr[0].svgs}, ${pr[0].size.match(/size:[^;]*/)}` : 'nic'})`);
      ok(h.errs.length === 0, `${T} VY-009: bez chyb stránky (${h.errs.slice(0, 2).join(' | ')})`);
      await h.ctx.close();
    });

    // ── 7b-d GUI: Označit profil jako funkční (strom), Dohledat podle geometrie (kontrola kót) ──
    if (gl) await safe('7b-d', async () => {
      await run('nový díl "Profil P"\nkvádr 100 60 20\nskica XY 20\nobdélník 30 20 v 50 30\nvysunout 5 odebrat');
      await idle();
      const item = p.locator('[data-feature-row], [data-tree-item]').filter({ hasText: 'Vysunutí 1' }).first();
      let clicked = false;
      if (await item.count()) { await item.click({ button: 'right' }); clicked = true; }
      else { const t = p.getByText('Vysunutí 1', { exact: true }).first(); await t.click({ button: 'right' }); clicked = true; }
      await p.waitForTimeout(400);
      const mi = p.locator('button', { hasText: 'Označit profil jako funkční' }).first();
      const has = clicked && (await mi.count()) > 0;
      if (has) await mi.click();
      await p.waitForTimeout(1500);
      const d = await p.evaluate(() => window.mncad.getDocument());
      ok(has && (d.functional || []).some((m) => m.profile), `${T} 7b-d: pravé tlačítko na prvek ve stromu → Označit profil jako funkční (${(d.functional || []).length} označení)`);
      await run('funkční F2 ±0,02\nupravit "Kvádr 1" size=110;60;20');
      await idle();
      const log = await run('funkční dohledat');
      ok(/dohledán|dohledáno/.test(log), `${T} 7b-d: funkční dohledat po změně modelu – ${log.split('\n').find((l) => /dohled/.test(l)) || log.slice(0, 120)}`);
    });

    ok(errs.length === 0, `${T} bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
    await ctx.close();

    // ── SETF-002 / SETF-004 / SETF-003 v čistém profilu (jen u jednoho prostředí – úložiště na WebGL nezávisí) ──
    if (env.id === 'gl') await safe('SETF', async () => {
      ({ ctx, p, errs } = await open(b));
      const run2 = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
      const openFiles = async () => { await p.keyboard.press('Control+,'); await p.waitForTimeout(500); await p.getByRole('button', { name: /^Soubory$/ }).last().click(); await p.waitForTimeout(300); };
      await openFiles();
      await p.getByLabel('Nové heslo', { exact: true }).fill('zkouska-1234');
      await p.getByLabel('Heslo znovu', { exact: true }).fill('zkouska-1234');
      await p.getByRole('button', { name: 'Zapnout šifrované úložiště' }).click();
      await p.waitForTimeout(500);
      const msg = await p.getByText(/Šifrované úložiště je zapnuté a odemčené/).first().isVisible().catch(() => false);
      await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(300);
      for (let i = 1; i <= 5; i++) {
        await run2(`nový díl "Tajny dil ${i}"\nkvádr ${10 + i} 20 5`);
        await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 60000 }).catch(() => {});
        await p.waitForTimeout(1600); // automatické uložení po 600 ms
      }
      const keys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mn-cad-doc-') && k !== 'mn-cad-doc-v1'));
      const plain = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mn-cad-')).some((k) => (localStorage.getItem(k) || '').includes('Tajny dil')));
      ok(msg && keys.length >= 5 && !plain, `SETF-002: šifrované úložiště zapnuto, ${keys.length} dokumentů uloženo, název dílu v úložišti nečitelný (prostý text: ${plain})`);
      // nová karta (bez klíče relace) – zamčeno, špatné heslo neodemkne, správné ano a nedávné soubory jsou vidět
      const p2 = await ctx.newPage();
      await p2.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
      await p2.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      const startRecent = async (pg) => {
        if (!(await pg.getByText('Nedávné', { exact: true }).first().isVisible().catch(() => false))) {
          await pg.keyboard.press('Escape');
          await pg.keyboard.press('Control+K');
          await pg.getByPlaceholder(/Hledat příkaz/).fill('Úvodní obrazovka');
          await pg.locator('button[data-i]', { hasText: 'Úvodní obrazovka' }).first().click();
          await pg.waitForTimeout(800);
        }
      };
      await startRecent(p2);
      const lockTxt = await p2.getByText(/uložená šifrovaně/).first().isVisible().catch(() => false);
      const pin = p2.getByLabel('Heslo úložiště').first();
      await pin.fill('spatne'); await pin.press('Enter'); await p2.waitForTimeout(800);
      const wrong = await p2.getByText('Nesprávné heslo.').first().isVisible().catch(() => false);
      await pin.fill('zkouska-1234'); await pin.press('Enter'); await p2.waitForTimeout(1500);
      const listed = await p2.locator('li button', { hasText: /Tajny dil/ }).count();
      ok(lockTxt && wrong && listed >= 5, `SETF-002: nová karta zamčená (${lockTxt}), špatné heslo odmítnuto (${wrong}), po odemknutí ${listed} nedávných souborů`);
      await p2.close();
      // SETF-004: počet nedávných 3 → seznam i uložené dokumenty zkrácené hned po OK
      await openFiles();
      const rl = p.locator('[data-settings-recent-limit]');
      await rl.fill('0');
      const inval = await p.locator('[data-settings-recent-invalid]').isVisible().catch(() => false);
      await rl.fill('3');
      await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.waitForTimeout(1500);
      const keys3 = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mn-cad-doc-') && k !== 'mn-cad-doc-v1').length);
      const p3 = await ctx.newPage();
      await p3.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
      await p3.waitForFunction(() => !!window.mncad, null, { timeout: 240000 });
      await startRecent(p3);
      const pin3 = p3.getByLabel('Heslo úložiště').first();
      if (await pin3.isVisible().catch(() => false)) { await pin3.fill('zkouska-1234'); await pin3.press('Enter'); await p3.waitForTimeout(1500); }
      const listed3 = await p3.locator('li button', { hasText: /Tajny dil/ }).count();
      ok(inval && keys3 <= 3 && listed3 === 3, `SETF-004: neplatný počet 0 označen (${inval}); počet 3 → nedávných ${listed3}, uložených dokumentů ${keys3}`);
      await p3.close();
      // SETF-003: Vypnout a smazat uložené (potvrzení na stránce) → nic nezůstane, nastavení ano
      await openFiles();
      await p.getByRole('button', { name: 'Vypnout a smazat uložené' }).click();
      await p.locator('[data-ask="confirm"]').waitFor({ timeout: 5000 });
      await p.locator('[data-ask-ok]').click(); await p.waitForTimeout(800);
      const left = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mn-cad-doc') || k === 'mn-cad-recent-v1' || k === 'mn-cad-tabs-v1'));
      const settingsKept = await p.evaluate(() => !!localStorage.getItem('mn-cad-settings-v2'));
      ok(left.length === 0 && settingsKept, `SETF-003: Vypnout a smazat uložené → uložené dokumenty pryč (${left.join(',') || 'nic'}), nastavení zůstalo (${settingsKept})`);
      // v režimu „neukládat“: Vymazat vše uložené v prohlížeči (např. po dřívější verzi)
      await p.evaluate(() => { localStorage.setItem('mn-cad-doc-v1', '{"stary":1}'); localStorage.setItem('mn-cad-doc-x1', '{}'); });
      await p.getByRole('button', { name: 'Vymazat vše uložené v prohlížeči' }).click();
      await p.locator('[data-ask="confirm"]').waitFor({ timeout: 5000 });
      await p.locator('[data-ask-ok]').click(); await p.waitForTimeout(600);
      const left2 = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mn-cad-doc')));
      ok(left2.length === 0, `SETF-003: Vymazat vše uložené v prohlížeči → ${left2.length} dokumentů`);
      ok(errs.length === 0, `SETF: bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
      await ctx.close();
    });
    await b.close();
  }
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
