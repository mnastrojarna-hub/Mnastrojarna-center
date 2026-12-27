/** Projekt s neodeslanými hlášeními (vlna 28): po otevření na webu se odešlou SAMA, 100 %, bez kliknutí; PC i telefon. */
const fs = require('fs'), path = require('path');
const { chromium, GL, DEVICES, BASE, openCad } = require('./lib/klik.cjs');
const OUT = process.argv[2] || 'e2e-out/w28-neodeslana';
fs.mkdirSync(OUT, { recursive: true });
let bad = 0, good = 0;
const ok = (v, t) => { console.log(`${v ? 'ok' : 'FAIL'}: ${t}`); v ? good++ : bad++; };
const req = (n) => ({ p_request_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, p_report: { kind: 'bug', source: 'cli', version: '0.1.0', operation: 'zaoblení R5', expected: 'těleso', actual: '✗ kernel.error', code: 'kernel.error' } });
const wait = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };

(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [who, dev] of [['pc', { viewport: { width: 1366, height: 768 } }], ['telefon', DEVICES['Pixel 7'] || require('playwright').devices['Pixel 7']]]) {
    const ctx = await b.newContext(dev);
    const got = [];
    await ctx.route('**/hlaseni-zkouska/**', (r) => { const q = r.request().postDataJSON(); got.push(q.p_request_id); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: q.p_request_id }) }); });
    await ctx.addInitScript((u) => localStorage.setItem('mncad.report.url', u), `${BASE}/hlaseni-zkouska/`);
    const p = await openCad(ctx);
    const doc = JSON.parse(await p.evaluate(() => JSON.stringify(window.mncad.getDocument())));
    const mine = (n) => got.filter((x) => x.startsWith('00000000')).length === n;
    const open = async (ids) => {
      const f = path.join(OUT, `${who}-${ids.join('-')}.mncad`);
      fs.writeFileSync(f, JSON.stringify({ ...doc, unsentReports: ids.map(req) }));
      await p.locator('input[type="file"][accept*=".mncad"]').first().setInputFiles(f);
    };
    await open([1, 2]);
    ok(await wait(() => mine(2)), `${who}: 2 hlášení se po otevření odešla SAMA, bez kliknutí`);
    const note = await p.locator('[data-unsent-note]').innerText().catch(() => '');
    ok(/odeslal/i.test(note), `${who}: oznámení o automatickém odeslání („${note.slice(0, 80)}“)`);
    await p.screenshot({ path: path.join(OUT, `${who}-note.png`) });
    await open([1, 2]);
    await p.waitForTimeout(1200);
    ok(mine(2), `${who}: tentýž soubor je podruhé neposílá (příjem pozná stejné id)`);
    await open([1, 2, 3]);
    ok(await wait(() => mine(3)), `${who}: nové hlášení z dalšího souboru odejde taky samo`);
    ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`SOUHRN cad-w28-neodeslana: ${good} ok, ${bad} FAIL`);
  process.exit(bad ? 1 : 0);
})();
