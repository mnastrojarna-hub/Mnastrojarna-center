// Vlna 25 kolo 18 (stopa obejit) v prohlížeči – změny jádra a hlášení sdílené s CLI, PC i telefon:
//  - AG1-17: opakované ⚠ téhož kódu v jednom běhu = JEDNO automatické hlášení s počtem (count=N), ✗ zůstává samostatně;
//  - OB18-05: v prohlížeči (bez značky zakázky agenta) „zakázka začít / zakázka konec“ dál funguje (✓ ukončena),
//    kód job.end-agent patří jen agentovi v zakázce z `mncad start` – GUI se nemění;
//  - hlášení jen na místní podvržený příjem (nic na supabase.co / mnastrojarna.cz).
// Syntetické díly, neutrální názvy. Spuštění (server na :4081): E2E_BASE=http://127.0.0.1:4081 node e2e/cad-w25-obejit18.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-obejit18').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4081').replace(/\/$/, '');
const coreReady = (page) => page.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });

async function scenario(b, name, viewport, mobile) {
  const ctx = await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile, acceptDownloads: true });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${BASE}/__mncad_report`);
  const real = [];
  const got = [];
  await ctx.route('**/__mncad_report', async (route) => {
    let j = {};
    try { j = JSON.parse(route.request().postData() || '{}'); got.push({ code: j.p_report && j.p_report.code, actual: (j.p_report && j.p_report.actual) || '' }); } catch { got.push({ code: '?' }); }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: j.p_request_id || null }) });
  });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });

  // AG1-17: 6× parse.unused (nevyužitá slova) v jednom běhu + jedna chyba ✗ – počet řádků ze vzorce, ne z hlavy
  const N = 6;
  const lines = ['nový díl "Deska Q"'];
  lines.push('kvádr 40 30 6');
  for (let i = 0; i < N; i++) lines.push(`díra 3 skrz v ${5 + 5 * i} 10 navic${i}`);
  lines.push('upravit "Neexistuje" radius=3');
  const n0 = got.length;
  const t = String(await p.evaluate((s) => window.mncad.run(s), lines.join('\n')));
  fs.writeFileSync(S + `${name}-ag117.txt`, t);
  const warns = (t.match(/^⚠ řádek \d+: nevyužitá slova/gm) || []).length;
  ok(warns >= N, `${name} AG1-17: protokol má ${N}× ⚠ parse.unused (${warns})`);
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !(got.slice(n0).some((g) => g.code === 'parse.unused') && got.slice(n0).some((g) => g.code !== 'parse.unused'))) await p.waitForTimeout(300);
  await p.waitForTimeout(1500);
  const pu = got.slice(n0).filter((g) => g.code === 'parse.unused');
  ok(pu.length === 1, `${name} AG1-17: jedno hlášení parse.unused (${pu.length})`);
  ok(pu.length === 1 && new RegExp(`count=${N} `).test(pu[0].actual), `${name} AG1-17: hlášení nese count=${N} (${pu[0] && pu[0].actual.slice(0, 80)})`);
  ok(got.slice(n0).some((g) => g.code !== 'parse.unused' && g.code !== '?'), `${name} AG1-17: chyba ✗ odešla samostatně (${got.slice(n0).map((g) => g.code).join(',')})`);

  // OB18-05: GUI zakázka začít / konec beze změny (konzole agenta)
  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  if (!(await p.locator('#agent-input').isVisible().catch(() => false))) { await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', code: 'KeyK', ctrlKey: true, shiftKey: true, bubbles: true }))); await p.waitForTimeout(600); }
  const input = p.locator('#agent-input');
  const script = ['zakázka začít model "Deska K"', 'kvádr 40 30 6', 'zakázka konec'].join('\n');
  let tk = '';
  if (await input.isVisible().catch(() => false)) {
    const out = p.locator('[data-agent-output]');
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(script);
    await input.press('Control+Enter');
    await p.waitForFunction(() => /(^|\n)J job=/.test((document.querySelector('[data-agent-output]') || {}).textContent || ''), null, { timeout: 300000 });
    tk = (await out.textContent()) || '';
  } else {
    console.log(`ok: ${name}: konzole agenta skrytá (telefon) – stejné jádro přes window.mncad.run`);
    tk = String(await p.evaluate((x) => window.mncad.run(x), script));
  }
  fs.writeFileSync(S + `${name}-zakazka.txt`, tk);
  ok(/✓ zakázka \S+ ukončena/.test(tk), `${name} OB18-05: GUI zakázka konec ✓ ukončena`);
  ok(!/job\.end-agent/.test(tk), `${name} OB18-05: v GUI bez job.end-agent`);
  await p.screenshot({ path: S + `${name}-konzole.png` }).catch(() => {});

  ok(real.length === 0, `${name}: žádný požadavek na skutečný příjem (${real.length})`);
  ok(errs.length === 0, `${name}: bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

let b = null;
(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await scenario(b, 'pc', { width: 1400, height: 900 }, false);
  await scenario(b, 'telefon', { width: 390, height: 844 }, true);
  await b.close();
})().catch(async (e) => { console.log('FAIL: ' + (e && e.stack || e)); process.exitCode = 1; if (b) await b.close().catch(() => {}); });
