// Vlna 26 (kap. 5): Nastavení → Zobrazení → „Změřit výkon“ klikáním na PC i telefonu – bez sestavy srozumitelná rada, se
// sestavou tři čísla; odeslání nese jen čísla (síť je podvržená, na skutečný server nic nejde).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./start.cjs');
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const file = path.join(process.env.E2E_BIG_DIR || os.tmpdir(), 'mn-perf-40s.step');
if (!fs.existsSync(file)) execFileSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', '40', '--simple', '--out', file], { stdio: 'inherit', timeout: 300000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [who, view] of [['PC', { width: 1400, height: 900 }], ['telefon', { width: 390, height: 844 }]]) {
    const phone = view.width < 600;
    const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone });
    const sent = [];
    await ctx.route(/\/rest\/v1\/rpc\/cad_agent_submit_report/, (r) => { sent.push(r.request().postData() || ''); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: JSON.parse(r.request().postData()).p_request_id }) }); });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await startCad(p, BASE);
    const settings = async () => {
      await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
      await p.getByRole('button', { name: 'Zobrazení', exact: true }).last().click();
      await p.locator('[data-perf-run]').scrollIntoViewIfNeeded();
      await p.locator('[data-perf-run]').click();
    };
    await settings();
    ok(/Nejdřív otevřete sestavu/.test(await p.locator('[data-perf-msg]').innerText()), `${who}: bez sestavy poradí, co udělat`);
    await p.keyboard.press('Escape');
    const wait = p.waitForEvent('filechooser');
    await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
    await p.getByText('Otevřít / importovat…', { exact: true }).first().click();
    await (await wait).setFiles(file);
    await p.waitForFunction(() => /zobrazena za/.test(document.body.innerText), null, { timeout: 240000 });
    await settings();
    await p.locator('[data-perf-result]').waitFor({ timeout: 240000 });
    const r = await p.locator('[data-perf-result]').getAttribute('data-perf-result');
    const num = (k) => Number((r.match(new RegExp(`${k}=([\\d.]+)`)) || [])[1]);
    ok(num('open_ms') > 0 && num('orbit_fps') > 0 && num('clash_ms') > 0 && num('instances') >= 40, `${who}: tři čísla (${r})`);
    ok(!/mn-perf|step/i.test(r), `${who}: ve výsledku není název souboru`);
    await p.locator('[data-perf-send]').scrollIntoViewIfNeeded();
    await p.locator('[data-perf-send]').click();
    await p.waitForFunction(() => /odeslán|nezdařilo/i.test(document.querySelector('[data-perf-msg]')?.textContent || ''), null, { timeout: 20000 });
    ok(/odeslán\./.test(await p.locator('[data-perf-msg]').innerText()), `${who}: odesláno`);
    const own = sent.filter((x) => /perf\.sample/.test(x));
    ok(own.length === 1 && !/mn-perf/.test(own[0]), `${who}: odešlo jedno hlášení perf.sample jen s čísly`);
    ok(!errs.length, `${who}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
