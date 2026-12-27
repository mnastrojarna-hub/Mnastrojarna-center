// Vlna 25, stopa prov (A10, kap. 4a.3) – doklad původu v prohlížeči (WebGL swiftshader), syntetický díl s neutrálním názvem:
//  a) text v zakázce (zakázka začít → díl → zakázka ověřit) – `= … verdict=native`, hlavička J origin=native;
//  b) sdílet odkazem bez omezení (odkaz s dokumentem – žádné úložiště, nic nejde ven) → nová karta (čistá relace) otevře odkaz:
//     pruh sdíleného dokumentu ukazuje štítek „uvádí: NATIVNÍ – ověřeno přehráním“, tlačítko Ověřit přehraje deník
//     v prohlížeči → štítek „NATIVNÍ – ověřeno přehráním“ (data-origin=native);
//  c) úprava mimo deník (smazání prvku myší v Historii – díra zmizí, deník ji má) → sdílet → příjemce: Ověřit = NEOVĚŘENO;
//  d) telefon (390×844): pruh se štítkem a tlačítkem se vejde, bez vodorovného posuvníku.
// Spuštění: E2E_BASE=http://localhost:3912 node e2e/cad-w25-prov.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w25-prov').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3912').replace(/\/$/, '');

const start = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  const c = p.getByText(/Pokračovat v práci|Continue working|Weiterarbeiten/);
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await p.waitForFunction(() => !!window.mncad && !document.body.innerText.includes('Načítám jádro') && !document.body.innerText.includes('Načítám CAD jádro'), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
};
const SCRIPT = ['zakázka začít model "Zkouška původu"', 'nový díl "Deska"', 'kvádr 40 30 10', 'díra 6 skrz v 20 15', 'zakázka ověřit'].join('\n');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  const page = async (vp = { width: 1500, height: 950 }) => {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    // nic ven: požadavky mimo testovaný server se zahodí (Supabase, hlášení, analytika)
    await p.route((u) => !String(u).startsWith(BASE), (r) => r.abort());
    return p;
  };
  const p = await page();
  await start(p, `${BASE}/cad?agent=0`);
  const run = (t) => p.evaluate((t) => window.mncad.run(t), t).then(String);

  // ═══ a) zakázka + díl + zakázka ověřit ═══
  const out = await run(SCRIPT);
  fs.writeFileSync(S + 'a-run.txt', out);
  ok(/Původ „Deska“: NATIVNÍ – ověřeno přehráním/.test(out) && /^\s*origin=native job=Z\S+ journal=[0-9a-f]{8} /m.test(out), `zakázka ověřit = NATIVNÍ: ${(out.match(/^\s*origin=[^\n]*/m) || [''])[0].trim().slice(0, 160)}`);
  ok(/\nJ job=Z\S+ .*origin=native/.test(out), `hlavička J origin=native: ${(out.match(/\nJ [^\n]*/) || [''])[0].trim()}`);

  // ═══ b) sdílet (odkaz s dokumentem) → příjemce v čisté relaci → Ověřit ═══
  const sh = await run('sdílet odkazem bez omezení');
  fs.writeFileSync(S + 'b-share.txt', sh);
  const url = (sh.match(/https?:\/\/\S+#s=\S+/) || [''])[0];
  ok(!!url, `odkaz vznikl (${url.length} znaků)`);
  const q = await page();
  await start(q, url.replace(/^https?:\/\/[^/]+/, BASE));
  // vlna 27 (OK27-10): původ je v nízkém pruhu pod „Podrobnosti“
  const vic = (x) => x.locator('[data-info-bar="share"] [data-info-more]').click({ timeout: 30000 });
  await vic(q);
  const badge = q.locator('[data-testid="share-origin"]').first();
  await badge.waitFor({ timeout: 30000 }).catch(() => {});
  const claimed = await badge.innerText().catch(() => '');
  ok(/uvádí: NATIVNÍ – ověřeno přehráním/.test(claimed), `pruh odkazu: štítek odesílatele „${claimed.replace(/\s+/g, ' ').trim()}“`);
  await q.screenshot({ path: S + 'b-claimed.png' });
  await badge.getByRole('button', { name: /Ověřit/ }).click();
  await q.locator('[data-testid="share-origin"] [data-origin="native"]').waitFor({ timeout: 120000 }).catch(() => {});
  const verified = await badge.innerText().catch(() => '');
  ok((await q.locator('[data-testid="share-origin"] [data-origin="native"]').count()) === 1 && /NATIVNÍ – ověřeno přehráním/.test(verified), `Ověřit (přehrání v prohlížeči): „${verified.replace(/\s+/g, ' ').trim()}“`);
  await q.screenshot({ path: S + 'b-verified.png' });

  // ═══ c) úprava mimo deník (smazání prvku myší) → NEOVĚŘENO ═══
  // myší: Historie → řádek díry → formulář → Smazat prvek → OK (mimo deník zakázky)
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'Historie'); if (b) b.click(); });
  await p.waitForTimeout(300);
  const hole = (await p.evaluate(() => window.mncad.getDocument())).features.find((f) => f.type === 'hole');
  await p.locator(`[data-feature-row="${hole.id}"]`).first().click({ timeout: 10000 });
  await p.waitForTimeout(500);
  await p.locator('button[title="Smazat prvek"]').first().click({ timeout: 10000 });
  await p.locator('[data-ask-ok]').first().click({ timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const st = String(await p.evaluate(() => window.mncad.status()));
  const holeGone = /prvků 1 /.test(st) && !/Díra 1 \[hole/.test(st);
  ok(holeGone, `smazání díry myší v GUI (${(st.match(/prvků \d+[^\n]*/) || [''])[0]})`);
  const sh2 = await run('sdílet odkazem bez omezení');
  const url2 = (sh2.match(/https?:\/\/\S+#s=\S+/) || [''])[0];
  fs.writeFileSync(S + 'c-share.txt', `${st}\n---\n${sh2}`);
  const r = await page();
  await start(r, url2.replace(/^https?:\/\/[^/]+/, BASE));
  await vic(r);
  const badge2 = r.locator('[data-testid="share-origin"]').first();
  await badge2.waitFor({ timeout: 30000 }).catch(() => {});
  const claimed2 = await badge2.innerText().catch(() => '');
  ok(!/NATIVNÍ/.test(claimed2), `po úpravě myší odesílatel neuvádí NATIVNÍ: „${claimed2.replace(/\s+/g, ' ').trim()}“`);
  await badge2.getByRole('button', { name: /Ověřit/ }).click();
  await r.waitForFunction(() => !!document.querySelector('[data-testid="share-origin"] [data-origin="undetermined"], [data-testid="share-origin"] [data-origin="native"]'), null, { timeout: 120000 }).catch(() => {});
  const v2 = await r.locator('[data-testid="share-origin"] [data-origin]').first().getAttribute('data-origin').catch(() => null);
  ok(v2 === 'undetermined', `Ověřit po úpravě mimo deník = NEOVĚŘENO (data-origin=${v2})`);
  await r.screenshot({ path: S + 'c-unverified.png' });

  // ═══ d) telefon ═══
  const m = await page({ width: 390, height: 844 });
  await start(m, url.replace(/^https?:\/\/[^/]+/, BASE));
  await vic(m);
  const mb = m.locator('[data-testid="share-origin"]').first();
  await mb.waitFor({ timeout: 30000 }).catch(() => {});
  const box = await mb.boundingBox().catch(() => null);
  const sw = await m.evaluate(() => document.documentElement.scrollWidth);
  ok(!!box && box.x >= 0 && box.x + box.width <= 392 && sw <= 392, `telefon: štítek a Ověřit v pruhu (x ${box && Math.round(box.x)}–${box && Math.round(box.x + box.width)}, šířka stránky ${sw})`);
  await m.screenshot({ path: S + 'd-phone.png' });

  ok(!errs.length, `bez chyb stránky ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
