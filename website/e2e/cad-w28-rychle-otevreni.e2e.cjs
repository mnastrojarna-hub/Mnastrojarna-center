/**
 * Hotové tvary v souboru sestavy (vlna 28, VE28-08/12): uložená sestava se znovu otevře bez výpočtu, soubor nese opakovaný díl jednou,
 * se sestavou jde hned pracovat, tvar z jiné verze programu se přepočítá a poškozený tvar otevření nezastaví. PC i mobil.
 */
const fs = require('fs'), path = require('path');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-rychle-otevreni', process.argv[2]);
const holes = Array.from({ length: 24 }, (_, i) => `díra 6 skrz v ${20 + (i % 8) * 25} ${20 + Math.floor(i / 8) * 30}`);
const SCRIPT = ['nový díl Deska', 'kvádr 220 100 12', ...holes, 'nový díl Čep', 'válec 6 40', 'nová sestava Stojan', 'vložit "Deska" v 0 0 0', ...Array.from({ length: 40 }, (_, i) => `vložit "Čep" v ${(i % 10) * 25} ${200 + Math.floor(i / 10) * 25} 0`)].join('\n');
const FILE = 'input[type="file"][accept*=".mcad"]';

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of ['pc', 'tel']) {
    const p = await K.openCad(b, kind);
    await K.run(p, SCRIPT);
    const n0 = (await K.doc(p)).components.length;
    const s0 = (await K.status(p)).match(/hmotnost[^;|·\n]*/i)?.[0];
    const r = await p.evaluate(() => window.mcad.exportFile('mcad'));
    const raw = JSON.parse(Buffer.from(r.base64, 'base64').toString('utf8'));
    await p.context().close();
    ok(n0 === 41 && Object.keys(raw.sources ?? {}).length === 1, `${kind}: 40 stejných čepů je v souboru jednou`);
    ok(Object.keys(raw.shapes?.parts ?? {}).length === 2, `${kind}: soubor nese hotový tvar obou dílů`);
    const cases = { stejny: raw, 'jina-verze': { ...raw, shapes: { ...raw.shapes, app: 'stará' } }, poskozeny: { ...raw, shapes: { ...raw.shapes, parts: Object.fromEntries(Object.keys(raw.shapes.parts).map((k) => [k, 'AAAA'])) } } };
    for (const [name, d] of Object.entries(cases)) {
      const f = path.join(S, `${kind}-${name}.mcad`);
      fs.writeFileSync(f, JSON.stringify(d));
      const q = await K.openCad(b, kind);
      const t0 = Date.now();
      await q.locator(FILE).first().setInputFiles(f);
      await q.waitForFunction(() => window.mcad.getDocument().components?.length === 41, null, { timeout: 60000 }).catch(async () => { await q.screenshot({ path: path.join(S, 'neotevreno.png') }); });
      await K.idle(q);
      const ms = Date.now() - t0;
      ok(ms < (name === 'stejny' ? 4000 : 30000) * (Number(process.env.E2E_SLOW) || 1), `${kind} ${name}: otevřeno za ${ms} ms`);
      ok((await K.status(q)).match(/hmotnost[^;|·\n]*/i)?.[0] === s0, `${kind} ${name}: stejná hmotnost (${s0})`);
      const col = await K.run(q, 'kolize');
      ok(/žádný průnik/.test(col) && /41 komponent/.test(col), `${kind} ${name}: přesný výpočet jde hned (${col.split('\n').find((l) => /koliz/i.test(l))?.slice(0, 90)})`);
      await q.screenshot({ path: path.join(S, `${kind}-${name}.png`) });
      ok(!q.errs.length, `${kind} ${name}: bez chyb stránky ${q.errs.join(' | ')}`);
      await q.context().close();
    }
  }
  // těžký díl v sestavě nese i přesné těleso (VE28-09): kolize po otevření ho nestaví a vyjdou stejně
  {
    const plate = ['nový díl Rošt', 'kvádr 400 300 40', ...Array.from({ length: 90 }, (_, i) => `díra ${5 + (i % 4)} skrz v ${15 + (i % 18) * 21.5} ${15 + Math.floor(i / 18) * 60}`)];
    const p = await K.openCad(b, 'pc');
    await K.run(p, [...plate, 'nový díl Kolík', 'válec 12 80', 'nová sestava Blok', 'vložit "Rošt" v 0 0 0', 'vložit "Kolík" v 200 45 -20'].join('\n'));
    const clash = (s) => s.match(/Kolize:[^\n]*/)?.[0].replace(/ \(zkontrolováno.*/, '');
    const want = clash(await K.run(p, 'kolize'));
    const r = await p.evaluate(() => window.mcad.exportFile('mcad'));
    const raw = JSON.parse(Buffer.from(r.base64, 'base64').toString('utf8'));
    await p.context().close();
    const n = Object.keys(raw.shapes?.bodies ?? {}).length;
    ok(n === 1, `soubor sestavy nese přesné těleso jen u těžkého dílu (${n})`);
    for (const [name, d] of Object.entries({ telesa: raw, 'telesa-poskozena': { ...raw, shapes: { ...raw.shapes, bodies: Object.fromEntries(Object.entries(raw.shapes?.bodies ?? {}).map(([k, v]) => [k, v.slice(0, 400)])) } } })) {
      const f = path.join(S, `${name}.mcad`);
      fs.writeFileSync(f, JSON.stringify(d));
      const q = await K.openCad(b, 'pc');
      await q.locator(FILE).first().setInputFiles(f);
      await q.waitForFunction(() => window.mcad.getDocument().components?.length === 2, null, { timeout: 60000 });
      await K.idle(q);
      const t0 = Date.now();
      const got = clash(await K.run(q, 'kolize'));
      ok(!!want && got === want, `${name}: kolize stejné jako před uložením za ${Date.now() - t0} ms (${got})`);
      ok(!q.errs.length, `${name}: bez chyb stránky ${q.errs.join(' | ')}`);
      await q.context().close();
    }
  }
  // samostatný těžký díl: obraz ze souboru dřív, než ho jádro dopočítá
  const p = await K.openCad(b, 'pc');
  await K.run(p, ['nový díl Skříň', 'kvádr 400 300 40', 'zaoblit 4 hrany svislé', ...Array.from({ length: 180 }, (_, i) => `díra ${5 + (i % 4)} skrz v ${15 + (i % 18) * 21.5} ${15 + Math.floor(i / 18) * 30}`)].join('\n'));
  const vol = (await p.evaluate(() => window.mcad.run('stav'))).match(/objem[^·\n]*/i)?.[0];
  ok(!!vol, `těžký díl má objem (${vol})`);
  const r = await p.evaluate(() => window.mcad.exportFile('mcad'));
  const raw = JSON.parse(Buffer.from(r.base64, 'base64').toString('utf8'));
  await p.context().close();
  const heavy = Object.keys(raw.shapes?.parts ?? {}).length;
  ok(heavy === 1, `těžký díl nese hotový tvar (${heavy})`);
  const f = path.join(S, 'dil.mcad');
  fs.writeFileSync(f, JSON.stringify(raw));
  const q = await K.openCad(b, 'pc');
  await q.locator(FILE).first().setInputFiles(f);
  const t0 = Date.now();
  await q.waitForFunction(() => window.mcad.getDocument().features.length > 100, null, { timeout: 60000 });
  await K.idle(q);
  ok((await q.evaluate(() => window.mcad.run('stav'))).match(/objem[^·\n]*/i)?.[0] === vol, `těžký díl: po otevření stejný objem (${Date.now() - t0} ms)`);
  await q.screenshot({ path: path.join(S, 'dil.png') });
  ok(!q.errs.length, `těžký díl: bez chyb stránky ${q.errs.join(' | ')}`);
  await q.context().close();
  await b.close();
})();
