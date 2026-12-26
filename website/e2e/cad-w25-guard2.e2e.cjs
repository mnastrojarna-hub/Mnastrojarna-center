// Vlna 25, kolo 7, stopa guard2 (úkol 4): zakázka otevřená v GUI zamkne automatické hlášení stejně jako CLI/MCP.
//  a) bez zakázky: hlášení je zapnuté (výchozí stav);
//  b) `zakázka začít model` v konzoli → `nahlásit vyp` hlášení NEvypne, konzole vypíše kit.report-disabled a na místní
//     příjem odejde hlášení kit.report-disabled (attempt=nahlasit-vyp); další chyba se dál hlásí;
//  c) Nastavení → přepínač „Automaticky hlásit chyby MNCADu“ zůstane zapnutý, ukáže důvod (data-auto-report-locked)
//     a odejde kit.report-disabled (attempt=gui-toggle); v prohlížeči se vypnutí neuloží;
//  d) `zakázka konec` → zámek zmizí, přepínač hlášení zase vypne (jako dřív);
//  e) nic na skutečný příjem (supabase.co / mnastrojarna.cz) – jen místní náhrada přes localStorage `mncad.report.url`.
// Spuštění: E2E_BASE=http://127.0.0.1:3973 node e2e/cad-w25-guard2.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-guard2').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3973').replace(/\/$/, '');
const SINK = `${BASE}/__mncad_report`;
const rep = (x) => { try { return JSON.parse(x.body).p_report || {}; } catch { return {}; } };
const waitFor = async (pred, ms) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 200)); return pred(); };

let b = null;
(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((sink) => { try { localStorage.setItem('mncad.report.url', sink); } catch {} }, SINK);
  const reqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => { reqs.push({ at: Date.now(), body: route.request().postData() || '' }); let id = null; try { id = JSON.parse(route.request().postData()).p_request_id; } catch {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) }); });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1500);
  await p.keyboard.press('Escape').catch(() => {});

  const disabledReqs = (attempt) => reqs.filter((x) => rep(x).code === 'kit.report-disabled' && new RegExp(`attempt=${attempt}`).test(rep(x).operation || ''));
  const toggle = p.locator('[data-auto-report-toggle] input[type=checkbox]');
  const openSettings = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Control+,'); await p.waitForTimeout(700); };

  // a) výchozí stav
  await openSettings();
  ok(await toggle.isChecked().catch(() => false), 'a) bez zakázky je automatické hlášení zapnuté');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // b) zakázka v GUI + `nahlásit vyp`
  const startOut = String(await p.evaluate(() => window.mncad.run('nový díl "Neutralni E2E"\nkvádr 40 30 10\nzakázka začít model "Neutralni E2E"')));
  const job = (startOut.match(/Z\d{8}-[0-9a-z]+/i) || [])[0] || '';
  ok(!!job, `b) zakázka otevřená v GUI (${job || startOut.slice(0, 160)})`);
  await p.waitForTimeout(800);
  const offOut = String(await p.evaluate(() => window.mncad.run('nahlásit vyp')));
  ok(/kit\.report-disabled/.test(offOut), `b) \`nahlásit vyp\` během zakázky vypíše kit.report-disabled („${offOut.replace(/\s+/g, ' ').slice(0, 160)}“)`);
  await waitFor(() => disabledReqs('nahlasit-vyp').length > 0, 20000);
  const r1 = disabledReqs('nahlasit-vyp');
  ok(r1.length === 1 && (rep(r1[0]).operation || '').includes(`job=${job}`), `b) na místní příjem odešlo kit.report-disabled attempt=nahlasit-vyp (${r1.length}; ${r1[0] ? rep(r1[0]).operation : '-'})`);
  const before = reqs.length;
  await p.evaluate(() => window.mncad.run('zaoblit 30 hrany svislé')).catch(() => {});
  await waitFor(() => reqs.length > before, 20000);
  const after = reqs.slice(before).map(rep);
  ok(after.some((r) => r.kind === 'bug' || r.kind === 'friction' || r.kind === 'blocker'), `b) chyba po \`nahlásit vyp\` se dál hlásí (${after.map((r) => r.code).join(', ') || 'nic'})`);

  // c) přepínač v Nastavení
  await openSettings();
  ok(await toggle.isChecked().catch(() => false), 'c) přepínač je během zakázky zapnutý');
  await p.locator('[data-auto-report-toggle] label').click();
  await p.waitForTimeout(500);
  ok(await toggle.isChecked().catch(() => false), 'c) kliknutí přepínač nevypne (zakázka je otevřená)');
  const note = await p.locator('[data-auto-report-locked]').innerText().catch(() => '');
  ok(/kit\.report-disabled/.test(note) && note.includes(job), `c) přepínač ukáže důvod („${note}“)`);
  await p.screenshot({ path: S + 'w25-guard2-settings-locked.png' }).catch(() => {});
  await waitFor(() => disabledReqs('gui-toggle').length > 0, 20000);
  const r2 = disabledReqs('gui-toggle');
  ok(r2.length === 1 && (rep(r2[0]).operation || '').includes(`job=${job}`), `c) na místní příjem odešlo kit.report-disabled attempt=gui-toggle (${r2.length}; ${r2[0] ? rep(r2[0]).operation : '-'})`);
  const stored = await p.evaluate(() => localStorage.getItem('mncad.auto-report.v1') || '');
  ok(!/"disabled":true/.test(stored), 'c) vypnutí se v prohlížeči neuložilo');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // d) po ukončení zakázky přepínač hlášení vypne
  const endOut = String(await p.evaluate(() => window.mncad.run('zakázka konec')));
  await p.waitForTimeout(800);
  await openSettings();
  await p.locator('[data-auto-report-toggle] label').click();
  await p.waitForTimeout(500);
  ok(!(await toggle.isChecked().catch(() => true)), `d) po \`zakázka konec\` přepínač hlášení vypne („${endOut.replace(/\s+/g, ' ').slice(0, 100)}“)`);
  ok((await p.locator('[data-auto-report-locked]').count()) === 0, 'd) bez zakázky žádné upozornění zámku');
  await p.screenshot({ path: S + 'w25-guard2-settings-unlocked.png' }).catch(() => {});
  await p.keyboard.press('Escape');

  // e) nic na skutečný příjem
  ok(real.length === 0, `e) žádný požadavek na skutečný příjem (${real.length})`);
  ok(reqs.every((x) => !/Neutralni/.test(x.body)), `e) hlášení (${reqs.length}) bez názvu dílu a zakázky`);
  ok(errs.length === 0, `bez chyb stránky (${errs.slice(0, 2).join(' | ')})`);
  fs.writeFileSync(S + 'guard2-reports.json', JSON.stringify(reqs.map((x) => ({ at: x.at, ...rep(x) })), null, 1));
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => b && b.close().catch(() => {}));
