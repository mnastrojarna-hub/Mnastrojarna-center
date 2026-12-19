// Vlna 25, stopa hl – automatické hlášení chyb v prohlížeči (plán kap. 4a.2; HL-1 … HL-5):
//  a) syntetická chyba v konzoli (zaoblení R50 na kvádru 40×30×10) → MNCAD sám odešle hlášení (bez tajemství a kontaktů); požadavek se
//     zachytí na místní náhradě příjmu (localStorage `mncad.report.url` → route interception): správný tvar
//     (p_request_id UUID, p_report kind/source=browser/version/operation/expected/actual/code/step), path=console,
//     bez tajemství a kontaktů (kolo 17c: názvy zůstat smí); konzole vypíše ℹ oznámení o prvním odeslání;
//  b) stejná chyba podruhé → žádný nový požadavek (otisk jednou za relaci);
//  c) window.mncad.run `nahlásit "…"` → friction (path=api); import hotového tělesa po selhání → blocker bypass.suspected;
//  d) Nastavení (Ctrl+,) → přepínač „Automaticky hlásit chyby MNCADu“ vypnout → další chyba nic neodešle;
//  e) za celý běh žádný požadavek na skutečný příjem (supabase.co / mnastrojarna.cz).
// Spuštění: E2E_BASE=http://127.0.0.1:3901 node e2e/cad-w25-hl.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-hl').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3901').replace(/\/$/, '');
const SINK = `${BASE}/__mncad_report`;
const NAME = 'Neutralni Gama';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};
const consoleRun = async (p, text) => {
  const ta = p.locator('#agent-input');
  await ta.fill(text);
  const before = await p.evaluate(() => document.querySelector('[data-agent-output]')?.getAttribute('data-run-id') || '');
  await p.keyboard.press('Control+Enter');
  await p.waitForFunction((prev) => { const o = document.querySelector('[data-agent-output]'); return !!o && o.getAttribute('data-run-id') !== prev && o.getAttribute('data-run-state') === 'done'; }, before, { timeout: 180000 });
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript((sink) => { try { localStorage.setItem('mncad.report.url', sink); } catch {} }, SINK);
  const reqs = [];
  const real = [];
  await ctx.route('**/__mncad_report', async (route) => {
    const body = route.request().postData() || '';
    reqs.push({ body, headers: route.request().headers() });
    let id = null;
    try { id = JSON.parse(body).p_request_id; } catch {}
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id }) });
  });
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await start(p, `${BASE}/cad?agent=0`);
  const waitReqs = async (n, ms = 15000) => { const t0 = Date.now(); while (reqs.length < n && Date.now() - t0 < ms) await p.waitForTimeout(200); };
  const last = () => JSON.parse(reqs[reqs.length - 1].body);

  // ═══ a) chyba v konzoli ═══
  await p.evaluate(() => window.mncad.openConsole());
  await p.locator('#agent-input').waitFor({ timeout: 20000 });
  await consoleRun(p, `nový díl "${NAME}"\nkvádr 40 30 10\nzaoblit 50 hrany svislé`);
  await waitReqs(1);
  ok(reqs.length === 1, `a) chyba v konzoli → jedno hlášení na náhradě příjmu (${reqs.length})`);
  if (reqs.length) {
    const r = last();
    const rep = r.p_report || {};
    ok(UUID.test(r.p_request_id || ''), `a) p_request_id je UUID v4 (${r.p_request_id})`);
    ok(['bug', 'blocker'].includes(rep.kind) && rep.source === 'browser' && rep.code === 'feature.failed' && rep.step === 3, `a) tvar: kind=${rep.kind} source=${rep.source} code=${rep.code} step=${rep.step}`);
    ok(typeof rep.version === 'string' && rep.version.length > 0 && typeof rep.expected === 'string' && /feature=zaoblit/.test(rep.actual || ''), `a) verze ${rep.version}, actual: ${(rep.actual || '').slice(0, 120)}`);
    ok(/^zaoblit 50 hrany svislé · path=console$/.test(rep.operation || ''), `a) operation = řádek příkazu s cestou: ${rep.operation}`);
    const keys = Object.keys(rep).sort().join(',');
    ok(/^(actual,code,(duration_ms,)?expected,kind,operation,source,step,version)$/.test(keys), `a) jen povolená pole: ${keys}`);
    // kolo 17c (rozhodnutí majitele): názvy zůstat smí, maskují se jen tajemství a kontakty
    ok(!/https?:\/\/|\/home\/(?!<user>)|C:\\\\Users\\\\(?!<user>)/.test(JSON.stringify(rep)), 'a) žádná domovská složka ani odkaz v těle požadavku');
  }
  const out = String(await p.evaluate(() => document.querySelector('[data-agent-output]')?.textContent || ''));
  const summary = String(await p.locator('[data-console-summary]').innerText().catch(() => ''));
  ok(/MNCAD odeslal hlášení chyby/.test(out + summary) && /odesláno hlášení: 1/.test(out + summary), 'a) konzole vypíše ℹ oznámení o prvním odeslání a počet odeslaných');
  await p.screenshot({ path: S + 'w25-hl-console.png' });

  // ═══ b) stejná chyba znovu → bez nového požadavku ═══
  await consoleRun(p, `nový díl "${NAME} 2"\nkvádr 40 30 10\nzaoblit 50 hrany svislé`);
  await p.waitForTimeout(2000);
  ok(reqs.length === 1, `b) stejný otisk podruhé neodejde (${reqs.length} požadavků)`);
  const st = String(await p.evaluate(() => window.mncad.run('nahlásit stav')));
  ok(/automatické hlášení: zapnuto · odesláno 1/.test(st) && /otisků 1/.test(st), `b) nahlásit stav: ${(st.match(/automatické hlášení:[^\n]*/) || [''])[0]}`);

  // ═══ c) zádrhel od agenta (API) a podezření na obejití ═══
  await p.evaluate(() => window.mncad.run('nahlásit "neutrální zádrhel: chybí volba"'));
  await waitReqs(2);
  const fr = reqs.length >= 2 ? JSON.parse(reqs[1].body).p_report : {};
  ok(fr.kind === 'friction' && fr.code === 'report.friction' && /path=api/.test(fr.operation || '') && fr.expected === 'neutrální zádrhel: chybí volba', `c) nahlásit "…" → friction přes API (${fr.kind} ${fr.code} ${fr.operation})`);
  await p.evaluate(() => window.mncad.run('otevřít "Hotovy blok.step"'));
  await waitReqs(4);
  // v prohlížeči soubor není ve vstupech (✗ file.missing u řádku importu se hlásí zvlášť) – pokus o import se počítá
  const bp = reqs.map((r) => JSON.parse(r.body).p_report).find((x) => x.code === 'bypass.suspected') || {};
  ok(bp.kind === 'blocker' && bp.code === 'bypass.suspected' && /failed=feature\.failed/.test(bp.actual || '') && /otevřít "Hotovy blok\.step"/.test(bp.operation || ''), `c) import hotového tělesa po selhání → blocker bypass.suspected, řádek příkazu celý (kolo 17c) (${bp.code}; ${(bp.operation || '')})`);

  // ═══ d) vypnutí v Nastavení ═══
  await p.keyboard.press('Escape');
  await p.keyboard.press('Control+,'); await p.waitForTimeout(700);
  const tg = p.locator('[data-auto-report-toggle] input[type=checkbox]');
  ok(await tg.isChecked().catch(() => false), 'd) Nastavení: přepínač „Automaticky hlásit chyby MNCADu“ je výchozí zapnutý');
  await p.screenshot({ path: S + 'w25-hl-settings.png' });
  await p.locator('[data-auto-report-toggle] label').click();
  await p.waitForTimeout(300);
  ok(!(await tg.isChecked().catch(() => true)), 'd) přepínač vypnut kliknutím');
  const stored = await p.evaluate(() => localStorage.getItem('mncad.auto-report.v1') || '');
  ok(/"disabled":true/.test(stored), 'd) vypnutí uloženo v prohlížeči');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const before = reqs.length;
  const off = String(await p.evaluate(() => window.mncad.run('nový díl "Delta"\nkvádr 10 10 10\nzaoblit 30 hrany svislé')));
  await p.waitForTimeout(2000);
  ok(reqs.length === before, `d) po vypnutí další chyba nic neodešle (${reqs.length - before})`);
  ok(!/odesláno hlášení/.test(off), 'd) po vypnutí žádný řádek o odeslání');

  // ═══ e) nic na skutečný příjem ═══
  ok(real.length === 0, `e) žádný požadavek na skutečný příjem (${real.join(', ')})`);
  ok(errs.length === 0, `bez chyb stránky (${errs.join(' | ').slice(0, 200)})`);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
