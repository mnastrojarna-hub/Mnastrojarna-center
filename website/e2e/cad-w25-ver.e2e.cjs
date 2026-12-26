// Vlna 25 (stopa ver): formulář /cad/report odesílá jen přes podvržený příjem. Žádný požadavek mimo místní server neodejde.
// Spuštění: E2E_BASE=http://localhost:3905 node e2e/cad-w25-ver.e2e.cjs
const { chromium } = require('./lib/ribbon.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3905').replace(/\/$/, '');
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };

(async () => {
  const b = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
    const external = [];
    const intake = [];
    let reply = 'fail';
    // Každý požadavek mimo místní server se zastaví. Příjem hlášení odpoví podvržená funkce.
    await ctx.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(BASE).origin) return route.continue();
      if (url.pathname.endsWith('/rest/v1/rpc/cad_agent_submit_report')) {
        const body = JSON.parse(route.request().postData() || '{}');
        intake.push({ url: url.href, body, apikey: route.request().headers().apikey || '' });
        if (reply === 'fail') return route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: body.p_request_id }) });
      }
      external.push(url.href);
      return route.abort();
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(BASE + '/cad/report', { waitUntil: 'networkidle', timeout: 240000 });
    ok(await p.getByRole('heading', { name: 'Nahlásit problém v CADu' }).isVisible(), 'stránka hlášení se otevře česky');
    ok(intake.length === 0, 'otevření stránky nic neodešle');

    // Neplatný vstup (soukromý odkaz) se odmítne bez odeslání.
    await p.locator('input[name=operation]').fill('sdílet');
    await p.locator('textarea[name=expected]').fill('krátký odkaz');
    await p.locator('textarea[name=actual]').fill('https://example.test/s#tajny-klic');
    await p.getByRole('button', { name: 'Odeslat hlášení' }).click();
    await p.waitForTimeout(500);
    ok(intake.length === 0 && await p.getByText('Zkontrolujte požadované údaje').isVisible(), 'soukromý odkaz v textu: chyba formuláře, nic neodesláno');

    // Nepotvrzené doručení: hlášení zůstane uložené pro opakování se stejným ID.
    await p.locator('textarea[name=actual]').fill('odkaz se nevytvořil');
    await p.locator('input[name=step]').fill('3');
    await p.getByRole('button', { name: 'Odeslat hlášení' }).click();
    await p.getByText('Přijetí hlášení se nepodařilo potvrdit.').waitFor({ timeout: 15000 });
    ok(intake.length === 1 && intake[0].body.p_report.source === 'browser' && intake[0].body.p_report.step === 3 && intake[0].body.p_report.version !== 'unknown' && /^\d+\.\d+\.\d+/.test(intake[0].body.p_report.version), `první pokus: 1 požadavek, pole ${JSON.stringify(intake[0]?.body?.p_report)}`);
    ok(/^sb_publishable_/.test(intake[0].apikey), 'v hlavičce je jen veřejný publishable klíč');
    const firstId = intake[0].body.p_request_id;
    const stored = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mncad.pending-issue-report:')));
    ok(stored.length === 1 && stored[0].endsWith(firstId), 'nepotvrzené hlášení je uložené v prohlížeči');

    reply = 'ok';
    await p.getByRole('button', { name: 'Zkusit odeslat znovu' }).click();
    await p.getByText('Hlášení bylo přijato. ID hlášení').waitFor({ timeout: 15000 });
    ok(intake.length === 2 && intake[1].body.p_request_id === firstId && JSON.stringify(intake[1].body) === JSON.stringify(intake[0].body), 'opakování posílá totéž ID a týž obsah');
    const left = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mncad.pending-issue-report:')).length);
    ok(left === 0, 'po potvrzení se uložené hlášení smaže');
    ok(external.length === 0, `žádný jiný vnější požadavek (${external.join(', ') || '0'})`);
    ok(errs.length === 0, `bez chyb stránky ${errs.join(' | ')}`);
  } finally {
    await b.close();
  }
  console.log(fails ? `FAIL ${fails}` : 'VŠE OK');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exitCode = 1; });
