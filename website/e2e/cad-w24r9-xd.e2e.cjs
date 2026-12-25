// Vlna 24, kolo 9, stopa xd – myší v prohlížeči (WebGL swiftshader):
//  RES8-XB-VYKON  průvodce soukolí (pás Tvorba → Soukolí, šnek m 2 q 8 z₁ 4 z₂ 28 s uložením) → panel Pohybová studie:
//                 + Nový motor na Závěs šneku, 0 → 90°, 12 kroků, Kolize zapnout, výchozí spojitá kontrola (zaškrtnutá):
//                 a) Spočítat → tlačítko ukazuje průběh „Počítám krok k z 12…“ (k roste), Zrušit → výpočet skončí do pár sekund,
//                    nic se neuloží, panel znovu nabízí Vypočítat;
//                 b) Spočítat znovu → doběhne (dřív přes 1100 s): žádný průnik v 13 polohách, šnek 90°, kolo 12,857°, konzole
//                    `pohyb stav` – clash.steps=0/13 real=0, bez kolize mezi polohami; neprokázané úseky poctivě ⚠ clash.uncertain;
//                 c) Kolize i mezi kroky vypnout → Spočítat → diskrétně 13 poloh bez průniku.
// Spuštění: E2E_BASE=http://localhost:3794 node e2e/cad-w24r9-xd.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w24r9-xd').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3794').replace(/\/$/, '');
const ASM = 'Šnekové soukolí m2 z4/z28';
const WORM = 'Šnek m2 q8 z4';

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

  // ═══ průvodce soukolí myší: šnek m2 q8 z4/z28 s uložením ═══
  const W = '[data-gear-wizard]';
  const rowIn = (key) => p.locator(`${W} [data-gear-row="${key}"] input`).first();
  await run('nový díl Soukoli');
  await idle();
  await ribbonTab(/^(Tvorba|Create|Erstellen)$/);
  await ribbonBtn('gear.pair').click();
  await p.waitForSelector(`${W}[data-gear-wizard="pair"]`, { timeout: 15000 });
  await p.locator('[data-gear-pair-kind]').selectOption('worm');
  await p.waitForTimeout(500);
  for (const [k, v] of [['m', '2'], ['q', '8'], ['z1', '4'], ['z2', '28']]) { await rowIn(k).fill(v); await rowIn(k).press('Tab'); await p.waitForTimeout(250); }
  await p.locator('[data-gear-pair-create] button').first().click();
  await p.waitForSelector(W, { state: 'detached', timeout: 300000 }).catch(() => {});
  await idle();
  let st = '';
  const t0 = Date.now();
  while (Date.now() - t0 < 300000) { st = String(await status()); if (/Vazby: 5 \(5 ok\)/.test(st)) break; await p.waitForTimeout(1000); }
  ok(/Vazby: 5 \(5 ok\)/.test(st) && st.includes(ASM), `průvodce – sestava „${ASM}“ s uložením (5 vazeb ok): ${(st.match(/Vazby:[^\n·]*/) || [''])[0]}`);

  // ═══ panel Pohybová studie: motor, 12 kroků, kolize, výchozí spojitá kontrola ═══
  await ribbonTab(/^(Sestava|Assembly|Baugruppe)$/);
  const motionBtn = ribbonBtn('motion');
  if (await motionBtn.isVisible().catch(() => false)) await motionBtn.click();
  else await p.locator('button', { hasText: 'Pohybová studie' }).first().click();
  const mp = p.locator('[data-motion-panel]');
  await mp.waitFor({ timeout: 15000 });
  await mp.locator('[data-motor-new]').click();
  const opts = await mp.locator('[data-motor-mate] option').allInnerTexts();
  const hingeOpt = opts.find((o) => /Závěs/.test(o) && o.includes(WORM) && /Ložisko/.test(o));
  ok(!!hingeOpt, 'rotační motor nabízí Závěs šneku v ložisku');
  if (hingeOpt) await mp.locator('[data-motor-mate]').selectOption({ label: hingeOpt });
  const to = mp.locator('[data-motor-field="to"] input').first();
  await to.fill('90'); await to.press('Tab');
  await p.waitForTimeout(300);
  await mp.locator('[data-motor-add]').click();
  await mp.locator('[data-motor]').first().waitFor({ timeout: 8000 });
  const steps = mp.locator('input[aria-label="Počet kroků"]');
  await steps.fill('12'); await steps.press('Enter');
  await p.waitForTimeout(300);
  const coll = mp.locator('[data-motion-collisions]');
  if (!(await coll.isChecked())) await coll.check();
  await p.waitForTimeout(300);
  const cont = mp.locator('[data-motion-continuous]');
  const contOn = (await cont.count()) > 0 && (await cont.isChecked());
  const d0 = await p.evaluate(() => window.mncad.getDocument().motion);
  ok(contOn && !!d0 && d0.motors.length === 1 && d0.motors[0].to === 90 && d0.steps === 12 && d0.collisions === true && !(d0.clearance && d0.clearance.refine === false), 'studie z panelu – 1 motor 0 → 90°, 12 kroků, kolize, výchozí spojitá kontrola ' + JSON.stringify(d0 && { steps: d0.steps, collisions: d0.collisions, clearance: d0.clearance, contOn }));
  const runBtn = mp.locator('[data-motion-run]');
  const runText = () => runBtn.innerText().catch(() => '');

  // a) průběh + Zrušit
  const seen = new Set();
  await runBtn.click();
  const ta = Date.now();
  let kMax = -1;
  while (Date.now() - ta < 240000) {
    const m = /Počítám krok (\d+) z (\d+)/.exec(await runText());
    if (m) { seen.add(`${m[1]}/${m[2]}`); kMax = Math.max(kMax, Number(m[1])); }
    if (kMax >= 2) break;
    await p.waitForTimeout(150);
  }
  ok(kMax >= 2 && [...seen].every((x) => /\/12$/.test(x)), `a) průběh na tlačítku: ${[...seen].map((x) => 'krok ' + x).join(', ')} (za ${((Date.now() - ta) / 1000).toFixed(1)} s)`);
  await p.screenshot({ path: S + 'xd-1-prubeh.png' });
  const cancelBtn = mp.getByRole('button', { name: 'Zrušit', exact: true });
  ok(await cancelBtn.isVisible().catch(() => false), 'a) během výpočtu je vidět tlačítko Zrušit');
  const tc = Date.now();
  await cancelBtn.click();
  await p.waitForFunction(() => !/Počítám krok/.test((document.querySelector('[data-motion-run]') || {}).innerText || ''), null, { timeout: 120000 }).catch(() => {});
  const cancelS = (Date.now() - tc) / 1000;
  const afterCancel = await runText();
  ok(!/Počítám krok/.test(afterCancel) && cancelS < 30, `a) Zrušit → výpočet skončil za ${cancelS.toFixed(1)} s, tlačítko „${afterCancel}“`);
  const resAfterCancel = await mp.locator('[data-motion-result]').count();
  ok(resAfterCancel === 0, `a) zrušený výpočet se neuložil (výsledek v panelu: ${resAfterCancel})`);
  await p.screenshot({ path: S + 'xd-2-zruseno.png' });

  // b) celý výpočet s výchozí spojitou kontrolou
  const tb = Date.now();
  seen.clear();
  await runBtn.click();
  let last = '';
  while (Date.now() - tb < 900000) {
    const txt = await runText();
    const m = /Počítám krok (\d+) z (\d+)/.exec(txt);
    if (m) seen.add(Number(m[1]));
    if (!m && (await mp.locator('[data-motion-result]').count())) break;
    last = txt;
    await p.waitForTimeout(250);
  }
  const fullS = (Date.now() - tb) / 1000;
  await idle();
  const sum = await mp.locator('[data-motion-summary]').innerText().catch(() => '');
  const sumKey = sum.split('\n').filter((l) => /Kolize|Šnek|kolo|spojit|polohách/.test(l)).join(' | ');
  ok(/Kolize: žádný průnik v 13 polohách/.test(sum) && /„Šnek m2 q8 z4“: Δ 0 mm · natáčí se 90°/.test(sum) && /„Šnekové kolo m2 z28“: Δ 0 mm · natáčí se 12,857°/.test(sum), `b) spojitě – doběhlo za ${fullS.toFixed(1)} s (průběh kroků ${[...seen].sort((x, y) => x - y).join(',')}; před koncem „${last}“): ${sumKey}`);
  ok(fullS < 180, `b) výchozí spojitá kontrola 12 kroků v prohlížeči za ${fullS.toFixed(1)} s (dřív přes 1100 s v CLI)`);
  const ps = await run('pohyb stav');
  const mo = ps.entries.find((e) => /motion steps=12 /.test(e.text || ''));
  ok(ps.counts.errors === 0 && !!mo && /clash\.steps=0\/13 .*real=0/.test(mo.text) && !/clash\.between=/.test(mo.text) && !ps.entries.some((e) => e.code === 'clash.real'), `b) konzole „pohyb stav“ – clash.steps=0/13, real=0, bez kolize mezi polohami (${mo ? mo.text.slice(0, 260) : JSON.stringify(ps.entries.map((e) => [e.level, e.code, (e.text || '').slice(0, 90)]))})`);
  const partial = !!mo && /clash\.mode=partial/.test(mo.text);
  ok(!partial || ps.entries.some((e) => e.code === 'clash.uncertain' && e.level === 'warn'), `b) neprokázané úseky mezi polohami poctivě ⚠ clash.uncertain (mode ${mo && (mo.text.match(/clash\.mode=\S+/) || [''])[0]})`);
  await p.screenshot({ path: S + 'xd-3-spojite.png' });

  // c) diskrétně (Kolize i mezi kroky vypnout) – 13 poloh
  if (await cont.isChecked()) await cont.uncheck();
  await p.waitForTimeout(300);
  const tdd = Date.now();
  await runBtn.click();
  await p.waitForFunction(() => /Počítám krok/.test((document.querySelector('[data-motion-run]') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
  await p.waitForFunction(() => !/Počítám krok/.test((document.querySelector('[data-motion-run]') || {}).innerText || '') && !!document.querySelector('[data-motion-result]'), null, { timeout: 600000 }).catch(() => {});
  const discS = (Date.now() - tdd) / 1000;
  await idle();
  const sum2 = await mp.locator('[data-motion-summary]').innerText().catch(() => '');
  const ps2 = await run('pohyb stav');
  const mo2 = ps2.entries.find((e) => /motion steps=12 /.test(e.text || ''));
  ok(!!mo2 && /clash\.steps=0\/13 .*real=0/.test(mo2.text) && /clash\.mode=discrete/.test(mo2.text) && /Kolize: žádný průnik v 13 polohách/.test(sum2) && discS < 120, `c) diskrétně za ${discS.toFixed(1)} s: ${mo2 ? mo2.text.slice(0, 200) : '-'}`);
  await p.screenshot({ path: S + 'xd-4-diskretne.png' });

  ok(errs.length === 0, 'bez chyb stránky: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
