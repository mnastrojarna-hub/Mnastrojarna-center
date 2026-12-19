// Vlna 25, kolo 17, stopa asm – sestava v prohlížeči (window.mncad.run, stejná cesta jako CLI a HTTP):
//  S17-01 díl změněný po vložení: ⚠ asm.stale-copy u úpravy, vazeb, kolize i exportu STEP, J open ≥ 1
//  S17-06 vložit otevřenou sestavu = podsestava (záložky v GUI), cyklus = ✗
//  S17-07 prázdný díl: ⚠ asm.empty-part (ne ✓)
//  S17-05 číslo komponenty jednoho výskytu patří dílu – kusovník jeden řádek, 2 ks
// Bez sítě mimo místní server (supabase.co / mnastrojarna.cz se ruší).
// Spuštění: E2E_BASE=http://127.0.0.1:4063 node e2e/cad-w25-asm.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-asm').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const info = (m) => console.log('info: ' + m);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4063').replace(/\/$/, '');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const DESKA = ['nový díl "Deska"', 'kvádr 100 60 12', 'díra 21 skrz v 25 30'];
const CEP = ['nový díl "Čep"', 'válec 20 30'];

(async () => {
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  const real = [];
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);
  const J = (out) => (out.split('\n').find((l) => l.startsWith('J ')) || '');
  // window.mncad.run vrací konzoli pro člověka: nálezy jako „⚠ řádek N: …“
  const L = (out, n) => out.split('\n').filter((l) => new RegExp(`^[✓⚠✗ℹ] řádek ${n}:`).test(l)).join('\n');
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };

  await step('S17-01', async () => {
    const out = await run([...DESKA, ...CEP, 'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 40 jako "K48"', 'sestava vazba souosost "K48" Ø20 "D1" Ø21', 'záložka "Deska"', 'upravit "Díra 1" diameter=15', 'záložka "Nástroj"', 'sestava vazby', 'kolize', 'export step'].join('\n'));
    fs.writeFileSync(S + 's17-01.txt', out);
    ok(/^⚠ řádek 11: díl „Deska“ je v sestavě .*kopie.*změna \(geometrie\)/.test(L(out, 11)), 'S17-01 ⚠ asm.stale-copy na řádku úpravy dílu');
    ok(/vazby se řeší na kopii dílu/.test(L(out, 13)), 'S17-01 ⚠ u výpisu vazeb');
    ok(/kolize se počítá z kopie dílu/.test(L(out, 14)), 'S17-01 ⚠ u kolize');
    ok(/STEP sestavy se zapisuje z kopie dílu/.test(L(out, 15)), 'S17-01 ⚠ u exportu STEP');
    ok(/verified=0 open=[1-9]/.test(J(out)), `S17-01 J open ≥ 1 (${J(out)})`);
  });

  await step('S17-06', async () => {
    const out = await run([...DESKA, ...CEP, 'nová sestava "Podsestava"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Čep" v 25 30 12', 'nová sestava "Hlavní"', 'vložit "Podsestava" v 0 0 0 ukotvit', 'vložit "Podsestava" v 0 100 0', 'kusovník strukturovaně', 'vložit "Hlavní"'].join('\n'));
    fs.writeFileSync(S + 's17-06.txt', out);
    ok((out.match(/✓ sestava „Podsestava“ vložena jako podsestava \(2 komponent\)/g) || []).length === 2, 'S17-06 otevřená sestava vložena jako podsestava');
    ok(!/není mezi otevřenými záložkami/.test(out), 'S17-06 bez „není mezi otevřenými záložkami“');
    ok(/✗ řádek 13: sestavu „Hlavní“ nelze vložit do sestavy „Hlavní“ – obsahuje ji/.test(out), 'S17-06 vložení sestavy do sebe = ✗ cyklus');
    const doc = await p.evaluate(() => { const d = window.mncad.getDocument(); return { kind: d.kind, comps: (d.components || []).map((c) => c.source.kind) }; });
    ok(doc.kind === 'assembly' && doc.comps.filter((k) => k === 'asm').length === 2, `S17-06 dokument v GUI má 2 podsestavy (${JSON.stringify(doc)})`);
    await p.screenshot({ path: S + 's17-06.png' }).catch(() => {});
  });

  await step('S17-07', async () => {
    const out = await run([...DESKA, 'nový díl "Prázdný"', 'nová sestava "Hlavní2"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Prázdný" v 300 0 0', 'kusovník'].join('\n'));
    fs.writeFileSync(S + 's17-07.txt', out);
    ok(/⚠ řádek 7: komponenta „Prázdný“ vložena do sestavy, ale díl „Prázdný“ nemá těleso/.test(out) && !/✓ komponenta „Prázdný“/.test(out), 'S17-07 prázdný díl ⚠ asm.empty-part, ne ✓');
    ok(/⚠ řádek 8: díl „Prázdný“ nemá těleso/.test(out), 'S17-07 kusovník ⚠ asm.empty-part');
  });

  await step('S17-05', async () => {
    const out = await run([...DESKA, 'materiál 1.0503', ...CEP, 'materiál 1.0503', 'nová sestava "Nástroj3"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 40 jako "K48"', 'vložit "Čep" v 75 30 40 jako "K49"', 'sestava komponenta "K48" číslo "MN-2"', 'kusovník'].join('\n'));
    fs.writeFileSync(S + 's17-05.txt', out);
    ok(/\| Čep \| MN-2 \| 2 \|/.test(out), 'S17-05 kusovník: jeden řádek Čep MN-2 2 ks');
  });

  info('záložky: ' + (await p.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim()).slice(0, 12).join(' | '))));
  ok(real.length === 0, `žádný požadavek na skutečné úložiště / produkci (${real.slice(0, 2).join(', ')})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  await p.screenshot({ path: S + 'final.png' }).catch(() => {});
  await b.close();
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; });
