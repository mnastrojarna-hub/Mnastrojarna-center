/** Slovníky jen podle potřeby (vlna 28, VE28-11): česky se při startu nestahuje žádný, /en a /de mají rozhraní i hlášky jádra ve svém jazyce, cizí název se pozná i česky. */
const fs = require('fs');
const K = require('./lib/klik.cjs');
const { ok, S } = K.suite('cad-w28-slovniky', process.argv[2]);
/** hláška, která je jen ve slovníku */
const WORDS = [['en', 'Create a Base flange first.'], ['de', 'Erstellen Sie zuerst ein Grundblech.']];
(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const [path, lang, ui, mass] of [['/cad', 'cs', /Soubor/, /objem/i], ['/en/cad', 'en', /File/, /volume/i], ['/de/cad', 'de', /Datei/, /Volumen/i]]) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } });
    await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
    const p = await ctx.newPage();
    const errs = [], dicts = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    ctx.on('response', async (r) => { if (!/\.js$/.test(r.url())) return; const t = await r.text().catch(() => ''); for (const [l, w] of WORDS) if (t.includes(w)) dicts.push(l); });
    await p.goto(K.BASE() + path, { waitUntil: 'load', timeout: 240000 });
    await p.waitForFunction(() => !!window.mcad, null, { timeout: 240000 });
    await p.waitForTimeout(1200);
    const at0 = [...new Set(dicts)].join();
    ok(at0 === (lang === 'cs' ? '' : lang), `${lang}: při startu slovník „${at0 || 'žádný'}“`);
    ok(ui.test(await p.locator('body').innerText()), `${lang}: rozhraní ve svém jazyce`);
    const out = String(await p.evaluate(() => window.mcad.run('nový díl "A"\nkvádr 10 20 30\nmateriál Steel\nstav')));
    const mat = await p.evaluate(() => window.mcad.getDocument().material);
    ok(mass.test(out) && mat && mat !== 'none', `${lang}: „materiál Steel“ se pozná (${mat}) a výpis je ve svém jazyce`);
    const bad = String(await p.evaluate(() => window.mcad.run('zaoblit 500')));
    ok(lang === 'cs' ? /[ěščřž]/.test(bad) : !/nepodařilo|příliš|poloměr/i.test(bad), `${lang}: hláška jádra ve svém jazyce (${bad.split('\n').find((l) => /✗/.test(l))?.slice(0, 110)})`);
    ok(!errs.length, `${lang}: bez chyb stránky ${errs.join(' | ')}`);
    await p.screenshot({ path: `${S}${lang}.png` });
    await ctx.close();
  }
  await b.close();
})();
