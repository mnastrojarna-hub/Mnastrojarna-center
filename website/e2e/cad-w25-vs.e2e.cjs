// E2E vlna 25 (stopa VS): konzole Textové příkazy – první řádek jsou pravidla s odkazem a „začni: zakázka začít“,
// zakázka začít vrátí pravidla (MNCAD-RULES), každá odpověď nese hlavičku stavu J/P, po chybě přijde rada „? <kód> …“.
// Syntetická geometrie, neutrální názvy. Spuštění (server na :3902): E2E_BASE=http://localhost:3902 node e2e/cad-w25-vs.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3902') + '/cad';
const coreReady = (page) => page.waitForFunction(() => document.body.innerText.includes('OCCT') && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(p); await p.waitForTimeout(800);
  await p.waitForFunction(() => !!window.mncad, null, { timeout: 60000 });

  // ── API: pravidla jako první pole ──
  const pol = await p.evaluate(() => window.mncad.policy);
  ok(pol && /^MNCAD-RULES [0-9a-f]{8}$/.test(pol.stamp), 'window.mncad.policy.stamp = MNCAD-RULES <otisk> ' + (pol && pol.stamp));
  ok(pol && /zakázka začít/.test(pol.start) && /^https?:\/\//.test(pol.url), 'policy: začni + odkaz na úplná pravidla');

  // ── konzole: první řádek = pravidla ──
  await p.keyboard.press('Control+Shift+K'); await p.waitForTimeout(600);
  const rules = p.locator('[data-agent-rules]');
  ok(await rules.isVisible(), 'konzole ukazuje řádek pravidel');
  const rulesText = await rules.innerText();
  ok(/zakázka začít/.test(rulesText) && (await rules.getAttribute('data-agent-rules')) === pol.stamp, 'řádek pravidel: „začni: zakázka začít“ a otisk');
  ok((await rules.locator('a').count()) >= 1, 'řádek pravidel má odkaz na úplná pravidla');

  const input = p.locator('#agent-input');
  const out = p.locator('[data-agent-output]');
  const run = async (text) => {
    const clear = p.getByRole('button', { name: 'Vymazat', exact: true });
    if (await clear.isEnabled().catch(() => false)) await clear.click();
    await input.fill(text); await input.press('Control+Enter');
    await p.waitForFunction(() => { const o = document.querySelector('[data-agent-output]'); return !!o && /(^|\n)J job=/.test(o.textContent || ''); }, null, { timeout: 120000 });
    await p.waitForTimeout(300);
    return out.textContent();
  };

  // ── zakázka začít vrátí pravidla; odpověď nese hlavičku ──
  let log = await run('zakázka začít model "Zkouška"\nkvádr 20 20 5');
  fs.writeFileSync(S + 'w25-vs-start.txt', log);
  ok(log.includes('MNCAD-RULES'), 'zakázka začít vrátí pravidla s otiskem');
  ok(/J job=Z\d{8}-[0-9a-f]{4}/.test(log), 'hlavička J s číslem zakázky');
  ok(/(^|\n)P /.test(log), 'hlavička P (pravidlo pro další krok)');

  // ── chyba → rada ──
  log = await run('foo bar');
  fs.writeFileSync(S + 'w25-vs-error.txt', log);
  ok(/P po chybě/.test(log), 'po chybě P po chybě');
  ok(/\? parse\.error .+→/.test(log), 'po chybě rada „? parse.error … → kapitola“');

  // ── stav zakázky ──
  log = await run('zakázka stav');
  ok(/foo bar/.test(log) || /deník|journal/i.test(log), 'zakázka stav ukazuje deník');

  // ── API: start a run vrací hlavičku ──
  const st = await p.evaluate(() => window.mncad.start('model', 'Druhá'));
  ok(/job\.active|zakázka/i.test(st), 'window.mncad.start při aktivní zakázce odpoví (job.active) ' + st.slice(0, 120).replace(/\n/g, ' '));
  const short = await p.evaluate(() => window.mncad.run('kvádr 5 5 5', { protocol: 'short' }));
  ok(/(^|\n)J job=/.test(short) && /(^|\n)P /.test(short), 'window.mncad.run (short) nese hlavičku J/P');

  await p.screenshot({ path: S + 'w25-vs-console.png' });
  ok(errs.length === 0, 'bez JS chyb ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
