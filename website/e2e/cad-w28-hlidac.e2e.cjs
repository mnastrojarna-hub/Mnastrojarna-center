/** Hlídač stránky (vlna 28, HL28-03): co se v prohlížeči nečekaně rozbije, nahlásí se samo – i když se CAD vůbec nenačte. */
const path = require('path');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-hlidac', process.argv[2]);
const wait = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
/** příjem hlášení; `on.ok = false` = příjem nejde */
const intake = async (ctx, got, on = { ok: true }) => ctx.route('**/__mcad_report', (r) => {
  if (!on.ok) return r.abort();
  let q = {}; try { q = r.request().postDataJSON(); } catch {}
  if (q.p_report) got.push(q.p_report);
  return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: q.p_request_id || null }) });
});
const has = (got, code) => got.filter((x) => x.code === code);

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of [undefined, 'tel']) {
    const who = kind || 'pc';
    const p = await K.openCad(b, kind);
    const ctx = p.context(), got = [], on = { ok: true };
    await intake(ctx, got, on);
    await p.evaluate(() => { setTimeout(() => { const x = undefined; x.tajnyDil; }, 0); });
    ok(await wait(() => has(got, 'page.error').length === 1), `${who}: neošetřená výjimka se nahlásila sama`);
    await p.evaluate(() => { void Promise.reject(new Error('soubor Tajny-dil.step')); });
    ok(await wait(() => has(got, 'page.promise').length === 1), `${who}: odmítnutý slib se nahlásil sám`);
    ok(!/Tajny|tajnyDil'/.test(JSON.stringify(got)), `${who}: název dílu v hlášení není`);
    await p.evaluate(() => { void Promise.reject(new DOMException('x', 'AbortError')); });
    await p.waitForTimeout(800);
    ok(has(got, 'page.promise').length === 1, `${who}: zrušení uživatelem se nehlásí`);
    // ztráta 3D zobrazení
    const lost = await p.evaluate(() => { for (const c of document.querySelectorAll('canvas')) { const e = c.getContext('webgl2')?.getExtension('WEBGL_lose_context'); if (e) { e.loseContext(); return true; } } return false; });
    ok(lost && (await wait(() => has(got, 'page.webgl-lost').length === 1)), `${who}: ztráta 3D zobrazení se nahlásila`);
    // příjem nejde → zůstane; po návratu připojení odejde bez kliknutí
    on.ok = false;
    await p.evaluate(() => { setTimeout(() => { throw new RangeError('druha'); }, 0); });
    await p.waitForTimeout(1500);
    ok(has(got, 'page.error').length === 1, `${who}: bez příjmu nic neodešlo`);
    on.ok = true;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    ok(await wait(() => has(got, 'page.error').length === 2), `${who}: po návratu připojení odešlo samo`);
    await ctx.close();
  }
  // CAD se nenačte (chybí část programu) → vysvětlení místo bílé stránky; hlášení odejde při dalším otevření
  {
    const ctx = await b.newContext(), got = [];
    await ctx.addInitScript((u) => localStorage.setItem('mcad.report.url', u), `${K.BASE()}/__mcad_report`);
    await intake(ctx, got);
    // jen <script src>: části CADu stránka vypisuje i v předstažení, a právě ty mají chybět
    const html = ((await (await ctx.request.get(`${K.BASE()}/cad/`)).text()).match(/<script[^>]*src="[^"]*"/g) || []).join('\n');
    let block = true;
    await ctx.route('**/_next/static/chunks/**', (r) => (block && !html.includes(new URL(r.request().url()).pathname) ? r.abort() : r.continue()));
    const p = await ctx.newPage();
    await p.goto(`${K.BASE()}/cad/`);
    ok(await p.locator('[data-page-failed]').waitFor({ timeout: 20000 }).then(() => true, () => false), 'CAD se nenačetl: vysvětlení a tlačítko místo bílé stránky');
    await p.screenshot({ path: path.join(S, 'spadlo.png') });
    ok(!got.length, 'hlásič se také nenačetl – hlášení čeká uložené');
    block = false;
    await p.locator('[data-page-failed] button').click();
    ok(await wait(() => has(got, 'page.render').length === 1, 30000), 'po novém načtení hlášení odešlo samo');
    // karta zmizela bez zavření
    await p.evaluate(() => localStorage.setItem('mcad.beats.v1', JSON.stringify({ x: { t: Date.now() - 600000, v: '0.1.0-stara', visible: true } })));
    await p.reload();
    ok(await wait(() => has(got, 'page.killed').length === 1, 30000), 'karta zmizelá bez zavření se nahlásila');
    await p.reload();
    await p.waitForTimeout(6000);
    ok(has(got, 'page.killed').length === 1, 'běžné zavření a načtení se jako pád nehlásí');
    await ctx.close();
  }
  // chyba jádra, kterou volající zahodí (nastavení jazyka jádra při startu), se přesto nahlásí
  {
    const ctx = await b.newContext(), got = [];
    await ctx.addInitScript((u) => {
      localStorage.setItem('mcad.report.url', u);
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (m, ...r) {
        if (m && m.op === 'lang') return void setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { id: m.id, ok: false, error: 'umělá chyba „Tajný díl“' } })), 0);
        return post.call(this, m, ...r);
      };
    }, `${K.BASE()}/__mcad_report`);
    await intake(ctx, got);
    const p = await ctx.newPage();
    await p.goto(`${K.BASE()}/cad/`);
    ok(await wait(() => has(got, 'kernel.swallowed').length === 1, 30000), 'zahozená chyba jádra se nahlásila sama');
    ok(/umělá chyba/.test(JSON.stringify(got)) && !/Tajný/.test(JSON.stringify(got)), 'hlášení nese hlášku bez názvu dílu');
    await ctx.close();
  }
  // pád celého pracovního vlákna: program jede dál náhradní cestou, chyba přesto odejde
  {
    const ctx = await b.newContext(), got = [];
    await ctx.addInitScript((u) => {
      localStorage.setItem('mcad.report.url', u);
      const W = window.Worker;
      window.__w = [];
      window.Worker = class extends W { constructor(...a) { super(...a); window.__w.push(this); } };
    }, `${K.BASE()}/__mcad_report`);
    await intake(ctx, got);
    const p = await ctx.newPage();
    await p.goto(`${K.BASE()}/cad/`);
    await p.waitForFunction(() => window.__w.length > 0, null, { timeout: 30000 });
    await p.waitForTimeout(3000);
    await p.evaluate(() => window.__w[0].dispatchEvent(new ErrorEvent('error', { message: 'Uncaught TypeError: umělý pád vlákna' })));
    ok(await wait(() => got.some((x) => /umělý pád vlákna/.test(JSON.stringify(x))), 30000), 'pád pracovního vlákna se nahlásil sám');
    await ctx.close();
  }
  await b.close();
})();
