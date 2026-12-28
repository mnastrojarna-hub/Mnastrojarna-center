/** Projekt s neodeslanými hlášeními (vlna 28): po otevření na webu se odešlou SAMA, 100 %, bez kliknutí; PC i telefon. */
const fs = require('fs'), path = require('path');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-neodeslana', process.argv[2]);
const req = (n) => ({ p_request_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, p_report: { kind: 'bug', source: 'cli', version: '0.1.0', operation: 'zaoblení R5', expected: 'těleso', actual: '✗ kernel.error', code: 'kernel.error' } });
const wait = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of [undefined, 'tel']) {
    const who = kind || 'pc';
    const p = await K.openCad(b, kind);
    const ctx = p.context();
    const got = [], sealed = [];
    // vlastní zachycení příjmu (přebije náhradu z openCad) – vrátí platné id
    await ctx.route('**/__mncad_report', (r) => { let q = {}; try { q = r.request().postDataJSON(); } catch {} if (q.p_sealed) { sealed.push(q.p_sealed.id); return down ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: q.p_sealed.id }) }); } if (q.p_request_id) got.push(q.p_request_id); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: q.p_request_id || null }) }); });
    let down = false;
    const doc = JSON.parse(await p.evaluate(() => JSON.stringify(window.mncad.getDocument())));
    const mine = (n) => got.filter((x) => x.startsWith('00000000')).length === n;
    const open = async (ids) => {
      const f = path.join(S, `${who}-${ids.join('-')}.mncad`);
      fs.writeFileSync(f, JSON.stringify({ ...doc, unsentReports: ids.map(req) }));
      await p.locator('input[type="file"][accept*=".mncad"]').first().setInputFiles(f);
    };
    await open([1, 2]);
    ok(await wait(() => mine(2)), `${who}: 2 hlášení se po otevření odešla SAMA, bez kliknutí`);
    const note = await p.locator('[data-unsent-note]').innerText().catch(() => '');
    ok(/odeslal/i.test(note), `${who}: oznámení o automatickém odeslání („${note.slice(0, 80)}“)`);
    await p.screenshot({ path: path.join(S, `${who}-note.png`) });
    await open([1, 2]);
    await p.waitForTimeout(1200);
    ok(mine(2), `${who}: tentýž soubor je podruhé neposílá (příjem pozná stejné id)`);
    await open([1, 2, 3]);
    ok(await wait(() => mine(3)), `${who}: nové hlášení z dalšího souboru odejde taky samo`);
    // zašifrovaná v projektu (HL28-02): při výpadku počkají a po návratu připojení odejdou samy, jednou
    const box = (n) => ({ v: 1, id: req(n).p_request_id, k: '0123456789abcdef', e: 'QUFB', i: 'QUFB', d: 'QUFB', m: 'QUFB' });
    const f = path.join(S, `${who}-sifra.mncad`);
    fs.writeFileSync(f, JSON.stringify({ ...doc, unsentReports: { info: 'x', reports: [box(8), box(9)] } }));
    const openSealed = () => p.locator('input[type="file"][accept*=".mncad"]').first().setInputFiles(f);
    down = true;
    await openSealed();
    ok(await wait(() => sealed.length > 0), `${who}: zašifrovaná se hned zkusí odeslat`);
    await p.waitForTimeout(500);
    down = false; sealed.length = 0;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    ok(await wait(() => sealed.length === 2), `${who}: po návratu připojení odejdou obě zašifrovaná sama`);
    await openSealed();
    await p.waitForTimeout(1200);
    ok(sealed.length === 2, `${who}: podruhé se neposílají`);
    ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
})();
