#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
// Vlna 28 (VE28-11): část programu se napoprvé nestáhne → stránka nespadne, stáhne ji znovu a jde dál (start i otevření výkresu).
// E2E_BASE=<web> node e2e/cad-w28-vypadek-site.e2e.cjs [out-dir/]
const { chromium } = require('playwright');
const { startCad } = require('./w26vykon/start.cjs');
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3300';
const OUT = process.argv[2] || '/tmp/';
let failed = 0;
const ok = (v, name, more = '') => { console.log(`${v ? 'ok' : 'FAIL'}: ${name}${more ? ` – ${more}` : ''}`); if (!v) failed++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' })).newPage();
  let armed = 0, cut = 0; // kolikrát ještě spadne každá nová část
  const tries = new Map();
  await p.route('**/_next/static/chunks/**', (r) => {
    const u = r.request().url(), n = tries.get(u) ?? 0;
    tries.set(u, n + 1);
    if (r.request().resourceType() === 'script' && /\/\d+\.[0-9a-f]{16}\.js$/.test(u) && n < armed) { cut++; return r.abort('internetdisconnected'); }
    return r.continue();
  });
  armed = 1;
  await startCad(p, BASE, 'load'); // ne „klid sítě“: požadavek vlákna ukončeného při výpadku podle Playwrightu nikdy neskončí
  ok(cut > 0, 'start: odložené části napoprvé spadly a CAD se přesto spustil', `${cut} výpadků`);
  const before = cut;
  armed = 2;
  const r = String(await p.evaluate(() => window.mcad.run('nový díl "Deska"\nkvádr 80 50 10\nvýkres auto\nzáložka "Výkres – Deska"')));
  await p.waitForTimeout(6000);
  ok(/těleso platné/.test(r) && /výkres auto: A4/.test(r), 'díl a výkres vznikly i přes výpadky', /výkres auto: A4/.test(r) ? '' : r.slice(0, 500));
  ok((await p.locator('[data-page-failed]').count()) === 0, 'stránka nespadla', `${cut - before} dalších výpadků`);
  await p.screenshot({ path: `${OUT}vypadek.png` });
  // jen části stahované uvnitř výpočetního vlákna: dřív jádro navždy viselo na „Načítám jádro“ a nic se nenahlásilo
  const q = await (await b.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' })).newPage();
  const seen = new Set();
  await q.route('**/_next/static/chunks/**', (x) => {
    const u = x.request().url();
    if (!/_next\/static\/chunks/.test(x.request().headers().referer || '') || seen.has(u)) return x.continue();
    seen.add(u);
    return x.abort('internetdisconnected');
  });
  await startCad(q, BASE, 'load');
  ok(seen.size > 3, 'výpadek uvnitř výpočetního vlákna: jádro se přesto spustilo', `${seen.size} výpadků`);
  ok((await q.locator('[data-modal-backdrop]').count()) === 0, 'žádná falešná hláška o pádu jádra');
  await b.close();
  console.log(failed ? `SELHALO ${failed}` : 'VŠE OK');
  process.exit(failed ? 1 : 0);
})();
