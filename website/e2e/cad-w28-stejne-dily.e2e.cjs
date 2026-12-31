/** Dva díly stejného jména v jedné podsestavě: klik v modelu, výběr odkazem, vazba a skrytí míří na ten kus, na který člověk ukázal; starší odkaz bez pořadí platí dál. */
const K = require('./lib/klik.cjs');
const { ok, S, step } = K.suite('cad-w28-stejne-dily', process.argv[2]);
(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  const p = await K.openCad(b, 'pc');
  const r0 = await K.run(p, ['nový díl "Kostka"', 'kvádr 10 10 10', 'nová sestava "Rám"', 'vložit "Kostka"', 'vložit "Kostka" v 50 0 0', 'nový díl "Deska"', 'kvádr 10 10 4', 'nová sestava "Celek"', 'vložit "Rám"', 'vložit "Deska" v 25 0 0', 'pohled shora'].join('\n'));
  ok(!/^✗/m.test(r0), `sestava s podsestavou ${(r0.match(/^✗.*/m) || [''])[0]}`);
  await p.waitForTimeout(2500);
  const ids = () => p.evaluate(() => window.mcad.selection().map((s) => s.id));
  const canvas = p.locator('main canvas').first();
  const at = async (dx) => {
    const r = await canvas.boundingBox();
    await K.escAll(p);
    await K.pressAt(p, r.x + r.width / 2 + dx, r.y + r.height / 2 + dx * 0.45);
    await p.waitForTimeout(400);
    return ids();
  };

  await step('klik', p, async () => {
    // kostky leží souměrně po stranách desky; klikáme od středu ven po jejich spojnici, až první klik mimo desku trefí kostku
    const first = async (dir) => { for (let d = 60; d < 420; d += 24) { const s = await at(dir * d); if (s.some((x) => /Kostka/.test(x))) return s.join(); } return ''; };
    const [left, right] = [await first(-1), await first(1)];
    await p.screenshot({ path: `${S}klik.png` });
    ok(/#1\/Kostka#1/.test(left) && /#1\/Kostka#2/.test(right), `klik vlevo a vpravo vybere různé kusy: ${left} · ${right}`);
  });

  await step('odkaz', p, async () => {
    const pick = (id) => p.evaluate((x) => { window.mcad.select([x]); return window.mcad.selection().map((s) => s.id).join(); }, id);
    const [second, old] = [await pick('comp:#1/Kostka#2'), await pick('comp:#1/Kostka')];
    ok(second === 'comp:#1/Kostka#2', `odkaz na druhý kus vybere druhý kus (${second})`);
    ok(old === 'comp:#1/Kostka#1', `starší odkaz bez pořadí vybere první kus jako dřív (${old})`);
  });

  await step('vazba', p, async () => {
    const r = await K.run(p, 'sestava vazba kontakt "#1/Kostka#2" -Z "Deska" +Z');
    const d = await K.doc(p);
    const inner = d.components[0].source.doc.components.map((c) => c.id);
    const leaf = d.mates?.at(-1)?.a.leaf ?? '';
    ok(!/^✗/m.test(r) && leaf.split('/').pop() === inner[1], `vazba drží druhý kus (${leaf}) ${(r.match(/^✗.*/m) || [''])[0]}`);
  });

  await step('skrytí', p, async () => {
    const hidden = async () => (await K.doc(p)).components[0].source.doc.components.map((c) => !!c.hidden).join();
    await K.run(p, 'sestava skrýt "#1/Kostka#2"');
    ok((await hidden()) === 'false,true', `skrytý je jen druhý kus (${await hidden()})`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${S}skryto.png` });
    await K.run(p, 'sestava zobrazit "#1/Kostka#2"');
    ok((await hidden()) === 'false,false', 'zobrazení vrátí oba kusy');
  });
  ok(!p.errs.length, `bez chyb stránky ${p.errs.join(' | ')}`);
  await b.close();
})();
