// Vlna 25, kolo 17 (stopa mcpd): v prohlížeči (window.mncad.run) řez + dokótovat nepřidá k vlastní kótě „2× Ø6 H7“ duplicitní
// auto popis „2× Ø6 ↧10“ (AG17-04), výkresové prostředí ho po otevření nepřidá také (mergeSmart s pohledy), a návod pro agenty
// (rezim-pro-agenty.md cs/en/de) už nevelí „otázku polož v odpovědi“ – otázka jde předávací zprávou MNCADu (AG17-09).
// Syntetická geometrie (kotouč s nábojem), žádný vnější požadavek: vše mimo místní server se zastaví.
// Spuštění: E2E_BASE=http://localhost:4062 node e2e/cad-w25-mcpd.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-mcpd').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://localhost:4062').replace(/\/$/, '');
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });

const MODEL = [
  'nový díl Náboj',
  'skica XZ: lomená 20 0 120 0 120 12 40 50 40 70 20 70 20 0',
  'rotovat 360 osa Z',
  'díra 8 skrz v 105,926 21,070',
  'pole kruhové 16 osa Z v 0 0 0',
  'skica YZ: lomená -3 70 3 70 0 67 -3 70',
  'vysunout 45 odebrat',
  'pole kruhové 36 osa Z v 0 0 0',
  'díra 6 hloubka 10 v 30 0 70',
  'pole kruhové 2 osa Z v 0 0 0',
];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
    const external = [];
    await ctx.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(BASE).origin) return route.continue();
      external.push(url.href);
      return route.abort();
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('dialog', (d) => d.accept());

    // ── AG17-09: návod pro agenty (cs/en/de) ──
    const md = async (f) => (await p.request.get(`${BASE}/cad/${f}`)).text();
    const cs = await md('rezim-pro-agenty.md');
    const en = await md('rezim-pro-agenty.en.md');
    const de = await md('rezim-pro-agenty.de.md');
    ok(!/v odpovědi polož/.test(cs) && /během zakázky jen předávací zprávou MNCADu \(R24\)/.test(cs), 'rezim-pro-agenty.md: otázka během zakázky jen předávací zprávou (R24), ne v odpovědi');
    ok(!/ask the question in your answer/.test(en) && /during a job only through the MNCAD handover message \(R24\)/.test(en), 'rezim-pro-agenty.en.md: totéž anglicky');
    ok(!/die Frage in der Antwort stellen/.test(de) && /während eines Auftrags nur über die Übergabenachricht von MNCAD \(R24\)/.test(de), 'rezim-pro-agenty.de.md: totéž německy');

    // ── AG17-04: řez + dokótovat bez duplicity ──
    await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
    const c = p.getByText('Pokračovat v práci');
    if (await c.isVisible({ timeout: 8000 }).catch(() => false)) await c.click();
    await coreReady(p);
    await p.waitForTimeout(800);
    const run = (t) => p.evaluate((t) => window.mncad.run(t), t);
    const log1 = await run([...MODEL, 'výkres A0 měřítko 1:1 pohledy přední,horní,iso', 'výkres dokótovat', 'výkres tolerance Ø6 H7', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'log1.txt', log1);
    ok(/2× Ø6 ↧10 H7|2× Ø6 H7/.test(log1), 'po tolerovaní je na listu kóta 2× Ø6 s H7');
    const log2 = await run(['výkres řez XZ', 'výkres dokótovat', 'výkres stav'].join('\n'));
    fs.writeFileSync(S + 'log2.txt', log2);
    ok(/Duplicity: žádné/.test(log2), 'řez + dokótovat: výkres stav hlásí „Duplicity: žádné“');
    const top = /horní: (.*)$/m.exec(log2)?.[1] ?? '';
    ok(top !== '' && !/2× Ø6 ↧10(?! H7)(?: ·|$)/.test(top), `horní pohled bez duplicitního „2× Ø6 ↧10“ (${top.slice(0, 160)})`);
    ok(!/smazat a\d+.*H7|H7.*smazat a\d+/.test(log2), 'rada nenavrhuje smazat kótu s tolerancí H7');

    // výkresové prostředí po otevření (mergeSmart v GUI s pohledy) duplicitu nepřidá
    await run('výkres');
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await p.waitForTimeout(4000);
    const texts = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent || ''));
    const plain = texts.filter((t) => /2× Ø6 ↧10/.test(t) && !/H7/.test(t));
    ok(texts.length > 0, `výkresové prostředí vykreslilo list (${texts.length} textů)`);
    ok(plain.length === 0, `na listu není popis „2× Ø6 ↧10“ bez H7 (${plain.join(' | ') || '0'})`);
    await p.screenshot({ path: S + 'vykres.png' });
    const log3 = await run('výkres stav');
    fs.writeFileSync(S + 'log3.txt', log3);
    ok(/Duplicity: žádné/.test(log3), 'po otevření výkresového prostředí stále „Duplicity: žádné“');

    ok(external.length === 0, `žádný vnější požadavek (${external.slice(0, 3).join(', ') || '0'})`);
    ok(errs.length === 0, `bez chyb stránky ${errs.join(' | ')}`);
  } finally {
    await b.close();
  }
  console.log(fails ? `FAIL ${fails}` : 'VŠE OK');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exitCode = 1; });
