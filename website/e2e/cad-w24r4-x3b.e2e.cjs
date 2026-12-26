// Vlna 24, kolo 4, stopa x3b – PAIR-08: šnekové soukolí m2 q8, čtyřchodý šnek, kolo z28 v prohlížeči (WebGL swiftshader).
// Dřív kolize sestavy hlásila statický průnik 0,2 mm³ (boky kola = šroubová evolventa, ne obálka šneku). Teď:
//  1. GUI průvodce soukolí (pás Tvorba → Soukolí, druh „Šnek a šnekové kolo“, m 2, q 8, z₁ 4, z₂ 28) → sestava s vazbou Ozubení
//  2. GUI Kolize (pás Sestava → Kolize): panel „Bez průniku“ (data-clash-state=ok), žádná skupina šnek × kolo
//  3. uložení (ložisko šneku + čep kola: Ukotvit + Závěs) a pohyb o jednu rozteč kola – šnek 0 → 90° (z₁ 4: 1/7 otáčky
//     = 1 zub kola 12,857°), 4 kroky, kolize v polohách: žádný průnik v 5 polohách, kolo se natočí o 12,857°
// Spuštění: E2E_BASE=http://localhost:3811 node e2e/cad-w24r4-x3b.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r4-x3b').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3811').replace(/\/$/, '');
const ASM = 'Šnekové soukolí m2 z4/z28';
const WORM = 'Šnek m2 q8 z4';
const WHEEL = 'Šnekové kolo m2 z28';

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t, { protocol: 'json' }), t).then((x) => JSON.parse(String(x)));
  const status = () => p.evaluate(() => window.mncad.status());
  const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 600000 }).catch(() => {}); await p.waitForTimeout(300); };
  const ribbonBtn = (id) => p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
  const ribbonTab = async (re) => { await p.getByRole('button', { name: re }).first().click().catch(() => {}); await p.waitForTimeout(300); };
  const W = '[data-gear-wizard]';
  const rowIn = (key) => p.locator(`${W} [data-gear-row="${key}"] input`).first();

  // ── 1. GUI průvodce soukolí: šnek a šnekové kolo ──
  await run('nový díl Soukoli');
  await idle();
  await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
  await ribbonBtn('gear.pair').click();
  await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
  await p.locator('[data-gear-pair-kind]').selectOption('worm');
  await p.waitForTimeout(500);
  for (const [k, v] of [['m', '2'], ['q', '8'], ['z1', '4'], ['z2', '28']]) { await rowIn(k).fill(v); await rowIn(k).press('Tab'); await p.waitForTimeout(250); }
  const calc = (await p.locator('[data-gear-calc]').allInnerTexts().catch(() => [])).join(' · ');
  ok(/36/.test(calc), `průvodce: osová vzdálenost a 36 mm v souhrnu (${calc.replace(/\s+/g, ' ').slice(0, 160)})`);
  await p.screenshot({ path: S + 'x3b-1-pruvodce.png' });
  await p.locator('[data-gear-pair-create] button').first().click();
  await p.waitForSelector(W, { state: 'detached', timeout: 300000 }).catch(() => {});
  await idle();
  let st = '';
  const t0 = Date.now();
  // w24r8 xb (RES7-XV-PAIR08-POHYB): průvodce šnek vkládá i uložení – ložisko šneku a čep kola (Ukotvit ×2, Závěs ×2)
  while (Date.now() - t0 < 300000) { st = String(await status()); if (/Vazby: 5 \(5 ok\)/.test(st)) break; await p.waitForTimeout(1000); }
  ok(/Vazby: 5 \(5 ok\)/.test(st) && st.includes(ASM), `průvodce: sestava „${ASM}“ s vazbou Ozubení + uložení ok (${(st.match(/Vazby:[^\n·]*/) || [''])[0]})`);

  // ── 2. GUI Kolize: bez průniku (dřív 0,2 mm³ šnek × kolo) ──
  await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
  await p.getByRole('button', { name: /^(Kolize|Clash|Kollision)/ }).first().click();
  const state = await p.waitForFunction(() => { const s = document.querySelector('[data-clash-panel]')?.getAttribute('data-clash-state'); return s === 'ok' || s === 'clash' ? s : null; }, null, { timeout: 600000 }).then((h) => h.jsonValue(), () => null);
  const panel = await p.evaluate(() => { const el = document.querySelector('[data-clash-panel]'); return el ? el.parentElement.parentElement.innerText : ''; });
  ok(state === 'ok' && /Bez průniku/.test(panel) && !/0,2\d* mm³/.test(panel), `Kolize v GUI: stav ${state}, „Bez průniku“ (${panel.replace(/\s+/g, ' ').slice(0, 200)})`);
  await p.screenshot({ path: S + 'x3b-2-kolize.png' });
  const jc = await run('kolize');
  const cl = jc.entries.find((e) => e.code === 'clash');
  ok(!!cl && /total=0 .*real=0/.test(cl.text) && !jc.entries.some((e) => e.code === 'clash.real'), `konzole kolize: ${cl ? cl.text.slice(0, 160) : '-'}`);

  // ── 3. uložení + pohyb o jednu rozteč kola s kolizemi ──
  const setup = [
    'nový díl "Ložisko"', 'kvádr 12 12 3,5', 'díra 10,2 skrz v 6 6',
    'nový díl "Čep"', 'válec 11,8 14',
    `záložka "${ASM}"`,
    'vložit "Ložisko" v 30 13 13 otočení -90 0 0', 'sestava vazba ukotvit "Ložisko"', `sestava vazba závěs "${WORM}" Ø10 "Ložisko" Ø10,2`,
    'vložit "Čep" v 0 0 0', 'sestava vazba ukotvit "Čep"', `sestava vazba závěs "${WHEEL}" Ø12 "Čep" Ø11,8`,
  ].join('\n');
  // w24r8 xb: uložení už vložil průvodce (Ložisko / Čep + Závěs) – ruční rám jen u starší sestavy bez něj
  const wiz = JSON.stringify(await run('sestava vazby')).includes('Ložisko Šnek m2 q8 z4');
  const js = wiz ? { counts: { errors: 0 }, entries: [] } : await run(setup);
  await idle();
  ok(js.counts.errors === 0, `uložení šneku a kola (Ukotvit + Závěs) bez chyby (${JSON.stringify(js.entries.filter((e) => e.level === 'error').map((e) => e.text.slice(0, 120)))})`);
  const jm = await run(`pohyb kolize diskrétně\npohyb motor rotační "${WORM}" 0..90 kroky 4 kolize`);
  await idle();
  const mo = jm.entries.find((e) => /motion steps=4 /.test(e.text || ''));
  ok(jm.counts.errors === 0 && !!mo && /clash\.steps=0\/5 .*real=0/.test(mo.text) && !jm.entries.some((e) => e.code === 'clash.real'), `pohyb šnek 0 → 90° (rozteč kola) ve 4 krocích: žádný průnik v 5 polohách (${mo ? mo.text.slice(0, 220) : JSON.stringify(jm.entries.map((e) => [e.level, e.code, (e.text || '').slice(0, 100)]))})`);
  const turn = (mo && mo.text) || '';
  // natočení po dílech: text konzole (protokol json nese jen záznamy s kódem) – `pohyb detail` = řádek na díl s „natáčí se“
  const con = String(await p.evaluate(() => window.mncad.run('pohyb detail', { protocol: 'console' })));
  await idle();
  const line = (re) => (con.split('\n').find((l) => re.test(l)) || '').trim();
  const wl = line(/Šnekové kolo m2 z28.*rozsah pohybu/);
  const sl = line(/Šnek m2 q8 z4.*rozsah pohybu/);
  ok(/natáčí se 12,857°/.test(wl) && /natáčí se 90°/.test(sl), `pohyb: šnek 90°, kolo 12,857° = jeden zub (${turn.slice(0, 40)} | ${wl} | ${sl})`);
  await p.screenshot({ path: S + 'x3b-3-pohyb.png' });

  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
