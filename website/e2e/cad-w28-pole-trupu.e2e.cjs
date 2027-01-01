// LT28-20 – jedno pole trupu (rozteč přepážek: panel, přepážka, podélníky, spojky, okno, podlahový nosník, nýty, šrouby; 212 kusů)
// postavené dvakrát: jednou textem, jednou jen myší a klávesnicí podle téhož předpisu. Porovná se každý díl a celá sestava.
// Spuštění: E2E_BASE=http://127.0.0.1:18978 bash scripts/zkouska.sh node e2e/cad-w28-pole-trupu.e2e.cjs <složka>
const fs = require('fs');
const path = require('path');
const L = require('./lib/klik.cjs');
const K = require('./lib/klik-skript.cjs');
const { S, ok, step } = L.suite('w28-pole-trupu', process.argv[2]);
const TEXT = fs.readFileSync(path.join(__dirname, 'lib/pole-trupu.txt'), 'utf8');
const ALU = 'Hliník (2.7 g/cm³)';
const materials = { 'EN AW-2024 T3': [ALU, 'EN AW-2024 T3'], 'EN AW-7075 T6': [ALU, 'EN AW-7075 T6'], 'EN AW-2117 T4': [ALU, 'EN AW-2117 T4'], 'pryž EPDM': ['Pryž (1.2 g/cm³)', 'pryž EPDM'], PMMA: ['PMMA (plexisklo) (1.19 g/cm³)', ''] };

/** co se porovnává u dílu: rozměry, objem, počty ploch a hran, úběry a přídavky po prvcích (na 4 platné číslice) */
const shape = (st) => ({
  size: (/Rozměry: ([^·]+)/.exec(st) || [])[1], volume: (/objem ([\d\s  ,]+) cm³/.exec(st) || [])[1], faces: (/ploch (\d+) · hran \d+/.exec(st) || [])[0], ok: /0 ✗\)/.test(st) && /platná/.test(st),
  steps: [...st.matchAll(/(?:přidáno|úběr) ([\d  ,]+) mm³/g)].map((m) => m[1]).join(' '),
});
/** sestava: komponenty s polohou a natočením, seřazené */
const places = (d) => (d.components || []).map((c) => `${c.name} ${[...c.placement.position, ...c.placement.rotation].map((v) => +(+v).toFixed(4) || 0).join(' ')}`).sort();
const total = (p) => p.evaluate(() => (document.body.innerText.match(/Hmotnost ([\d, ]+) kg/) || [])[1]);

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  const a = await L.openCad(b, 'pc');
  const want = {};
  await step('01-text', a, async () => {
    for (const block of TEXT.split('\n\n')) {
      const names = [...block.matchAll(/^(?:nový díl|nová sestava) "([^"]+)"/gm)].map((m) => m[1]);
      const out = await L.run(a, block);
      if (/^✗/m.test(out)) ok(false, `text ${names}: ${out.match(/^✗.*/m)[0]}`);
      const d = await L.doc(a);
      want[d.name] = d.kind === 'assembly' ? { places: places(d), kg: await total(a) } : shape(await L.status(a));
    }
    ok(Object.keys(want).length === 22, `textem postaveno ${Object.keys(want).length} dokumentů`);
  });
  const p = await L.openCad(b, 'pc');
  const lines = [];
  await step('02-klik', p, async () => {
    let t = Date.now();
    await K.klikni(p, TEXT, {
      materials,
      log: (l) => lines.push(`${Date.now() - t} ms ${l}`),
      onPart: async (name) => {
        const d = await L.doc(p);
        const w = want[d.name];
        if (d.kind === 'assembly') {
          const got = places(d);
          const bad = got.filter((x) => !w.places.includes(x));
          ok(got.length === w.places.length && !bad.length, `${name}: ${got.length} komponent na stejných místech ${bad.slice(0, 3).join(' | ')}`);
          ok((await total(p)) === w.kg, `${name}: hmotnost ${await total(p)} kg = ${w.kg} kg`);
        } else {
          const got = shape(await L.status(p));
          ok(got.ok && w && JSON.stringify(got) === JSON.stringify(w), `${name}: ${got.volume} cm³, ${got.faces}${JSON.stringify(got) === JSON.stringify(w) ? '' : ` ≠ text ${JSON.stringify(w)} klik ${JSON.stringify(got)}`}`);
        }
        await p.screenshot({ path: `${S}${name}.png` });
        t = Date.now();
      },
    });
  });
  await step('03-step', p, async () => {
    /** STEP z nabídky Soubor; počty toho, co v něm je, a součet souřadnic všech bodů */
    const step1 = async (q, name) => {
      await q.bringToFront();
      const f = await L.download(q, async () => {
        await q.getByRole('button', { name: 'Soubor', exact: true }).first().click();
        await q.getByRole('button', { name: /STEP AP214/ }).first().click();
      }, 600000);
      fs.writeFileSync(`${S}${name}.step`, f.bytes);
      const t = f.bytes.toString('latin1');
      const n = (w) => (t.match(new RegExp(`=\\s*${w}\\s*\\(`, 'g')) || []).length;
      const sum = [...t.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]+)\)\)/g)].reduce((v, m) => m[1].split(',').map((x, i) => v[i] + Math.abs(+x)), [0, 0, 0]);
      return { dílů: n('MANIFOLD_SOLID_BREP'), vložení: n('NEXT_ASSEMBLY_USAGE_OCCURRENCE'), ploch: n('ADVANCED_FACE'), válců: n('CYLINDRICAL_SURFACE'), součet: sum.map((v) => v.toFixed(1)).join(' ') };
    };
    const [w, g] = [await step1(a, 'text'), await step1(p, 'klik')];
    ok(w.dílů > 15 && JSON.stringify(w) === JSON.stringify(g), `STEP z textu ${JSON.stringify(w)} = z klikání ${JSON.stringify(g)}`);
    const [bt, bk] = [await L.run(a, 'kusovník'), await L.run(p, 'kusovník')];
    ok(/Nýt/.test(bt) && bt === bk, `kusovník stejný (${bt.split('\n').length} řádků)`);
  });
  await a.context().close();
  fs.writeFileSync(`${S}klik.txt`, lines.join('\n'));
  ok(p.errs.length === 0, `bez chyb stránky ${p.errs.slice(0, 3).join(' | ')}`);
  await b.close();
})();
