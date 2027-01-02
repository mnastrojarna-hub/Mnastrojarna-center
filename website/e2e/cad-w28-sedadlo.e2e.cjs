// LT28-29: sedadlo jen myší a klávesnicí – vzpěra nohy (9 tvarů), válec a víko aretace, kabelová průchodka z tvarů, trhací nýt
// a samojistná matice s šroubem z normálií, podsestava „Válec aretace s víkem“. Objem a hmotnost se porovnají s textovou verzí.
// Spuštění: E2E_BASE=http://127.0.0.1:4377 node e2e/cad-w28-sedadlo.e2e.cjs <složka>
const fs = require('fs');
const path = require('path');
const L = require('./lib/klik.cjs');
const { ok, step, S } = L.suite('cad-w28-sedadlo', process.argv[2]);
const SRC = path.join(__dirname, '../testdata/letadlo/sedadlo');
const near = (a, b, t = 0.011) => Math.abs(a - b) <= t;
const kg = (t) => { const m = /Hmotnost\s+([\d\s  ]+(?:,\d+)?) kg/.exec(t); return m ? parseFloat(m[1].replace(/[^\d,]/g, '').replace(',', '.')) : NaN; };
const typed = async (p, t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };

/** řádky textu dílu → kroky člověka: [tvar, čísla, poloha, osa, operace] – zkouška kliká přesně to, co stojí v textu */
const shapes = (file) => fs.readFileSync(path.join(SRC, file), 'utf8').split('\n').map((l) => l.replace(/( osa [XYZ])( v [-\d. ]+\d)/, '$2$1')).map((l) => /^(válec|kvádr|trubka) ([\d. ]+?)(?: v ([-\d.]+) ([-\d.]+) ([-\d.]+))?(?: osa ([XYZ]))?(?: (přidat|odebrat))?$/.exec(l.trim())).filter(Boolean).map((m) => ({ kind: m[1], n: m[2].split(' ').map(Number), at: [m[3] || 0, m[4] || 0, m[5] || 0].map(Number), axis: m[6] || 'Z', op: m[7] }));
const head = (file) => { const t = fs.readFileSync(path.join(SRC, file), 'utf8'); return { name: /nový díl "(.+)"/.exec(t)[1], mat: /materiál (.+)/.exec(t)[1] }; };
const fillVec = async (p, label, v) => {
  const det = p.locator('details[data-exact-xyz]', { has: p.locator(`p[data-vec-label]:text-is("${label}")`) }).first();
  if ((await det.getAttribute('open')) === null) await det.locator('summary').click();
  for (let i = 0; i < 3; i++) { const q = det.getByRole('textbox', { name: 'XYZ'[i], exact: true }).first(); await q.fill(String(v[i])); await q.press('Enter'); }
};

/** jeden tvar z karty Tvorba */
async function shape(p, s) {
  await L.tab(p, 'Tvorba');
  await L.ribbon(p, { válec: 'cylinder', kvádr: 'box', trubka: 'tube' }[s.kind]);
  if (s.kind === 'kvádr') {
    const box = p.locator('div', { has: p.locator('> p[data-vec-label]:text-is("Rozměry (X × Y × Z)")') }).last();
    for (let i = 0; i < 3; i++) { const q = box.getByRole('textbox', { name: 'XYZ'[i], exact: true }).first(); await q.fill(String(s.n[i])); await q.press('Enter'); }
  } else if (s.kind === 'trubka') { await L.field(p, 'Ø vnější', s.n[0]); await L.field(p, 'Ø vnitřní', s.n[1]); await L.field(p, 'Délka', s.n[2]); } else { await L.field(p, 'Průměr', s.n[0]); await L.field(p, 'Výška', s.n[1]); }
  if (s.kind !== 'kvádr' && s.axis !== 'Z') await p.getByRole('button', { name: s.axis, exact: true }).first().click();
  await fillVec(p, s.kind === 'kvádr' ? 'Poloha' : 'Poloha podstavy', s.at);
  if (s.op) await L.button(p, s.op === 'přidat' ? 'Přidat' : 'Odebrat');
  await L.okBtn(p);
}

async function part(p, file, first) {
  const h = head(file);
  if (!first) { await p.getByRole('button', { name: 'Nový díl', exact: true }).first().click(); await L.idle(p); }
  await p.locator('[aria-label="Název dokumentu"]').first().click();
  await typed(p, h.name);
  for (const s of shapes(file)) await shape(p, s);
  return material(p, h.mat);
}
/** označení materiálu: Nástroje → Hmotnost (hustota se pozná z označení) */
async function material(p, mat) {
  await L.tab(p, 'Nástroje');
  await L.ribbon(p, 'mass');
  const d = p.getByRole('dialog', { name: 'Hmotnostní vlastnosti' }).first();
  await d.waitFor();
  const q = d.locator('input[title^="Volný text do razítka"]').first();
  await q.fill(mat);
  await q.press('Enter');
  await L.idle(p);
  const m = kg(await d.innerText());
  await p.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });
  return m;
}

/** normálie z okna Normálie jako nový díl */
async function std(p, q, re) {
  await L.tab(p, 'Tvorba');
  await p.locator('[data-ribbon]').getByText('Normálie', { exact: true }).first().click();
  await p.getByRole('dialog').locator('input').first().fill(q);
  await p.waitForFunction((r) => new RegExp(r).test(document.body.innerText), re.source);
  await p.getByRole('button', { name: 'Vložit jako nový díl' }).click();
  await L.idle(p);
}
/** otevřené díly do nové sestavy s polohami a natočením z panelu */
async function assembly(p, rows) {
  await p.getByRole('button', { name: 'Nová sestava', exact: true }).first().click();
  await L.idle(p);
  for (const [name, pos, rot] of rows) {
    await p.locator('[data-ribbon]').getByText(/Vložit díl/).first().click();
    await L.menuItem(p, new RegExp('Otevřený díl: ' + name));
    await L.idle(p);
    for (const [label, v] of [['Poloha [mm]', pos], ['Natočení X / Y / Z [°]', rot]])
      for (let i = 0; i < 3; i++) {
        const q = p.locator('div', { has: p.locator(`> p[data-vec-label]:text-is("${label}")`) }).last().getByRole('textbox', { name: 'XYZ'[i], exact: true }).first();
        await q.fill(String(v[i]));
        await q.press('Enter');
        await L.idle(p);
      }
  }
  const c = (await L.doc(p)).components;
  ok(c.length === rows.length && rows.every(([, pos, rot], i) => pos.every((x, k) => near(c[i].placement.position[k], x, 1e-6)) && rot.every((x, k) => near(c[i].placement.rotation[k], x, 1e-6))), `pc: ${rows.length} komponenty na svých místech`);
}

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  const p = await L.openCad(b, 'pc');
  const want = { 'vzpera.txt': [241.02, 0.677], 'pruchodka.txt': [6.02, 0.007], 'aretace-valec.txt': [46.17, 0.13], 'aretace-viko.txt': [5.8, 0.016] };
  let first = true;
  for (const [file, [v, m]] of Object.entries(want))
    await step('pc-' + file.replace('.txt', ''), p, async () => {
      const t0 = Date.now();
      const was = first;
      first = false;
      const gm = await part(p, file, was);
      const gv = await L.volume(p);
      ok(near(gv, v) && near(gm, m, 0.0015) && (await L.noErrors(p)), `pc: ${head(file).name} klikáním ${gv} cm³, ${gm} kg (textem ${v} cm³, ${m} kg), ${Math.round((Date.now() - t0) / 1000)} s`);
      await p.screenshot({ path: `${S}${file}.png` });
    });
  await step('pc-podsestava', p, async () => {
    await assembly(p, [['Válec aretace', [0, 0, 0], [0, 0, 0]], ['Víko válce aretace', [0, 0, 0], [0, 0, 0]]]);
    const st = await L.status(p);
    const sv = /objem Σ? ?([\d\s  ,]+) cm³/.exec(st);
    const [gv, gm] = [sv ? parseFloat(sv[1].replace(/[^\d,]/g, '').replace(',', '.')) : NaN, kg(await p.evaluate(() => document.body.innerText))];
    ok(near(gv, 51.97, 0.02) && near(gm, 0.146, 0.005), `pc: podsestava ${gv} cm³, ${gm} kg (textem 51,97 cm³, 0,146 kg)${sv ? '' : ' – stav: ' + st.slice(0, 400)}`);
    await p.locator('[data-ribbon]').getByText('Kolize', { exact: true }).first().click();
    await p.waitForFunction(() => /Žádný průnik komponent/.test(document.body.innerText), null, { timeout: 60000 });
    ok(true, 'pc: kontrola kolizí tlačítkem – bez kolize');
    await p.screenshot({ path: S + 'pc-podsestava.png' });
  });
  await step('pc-normalie', p, async () => {
    await p.getByRole('button', { name: 'Nový díl', exact: true }).first().click();
    await L.idle(p);
    await std(p, 'trhací nýt 4x8', /ISO 15977 – 4×8/);
    ok(near(await L.volume(p), 0.13) && (await L.noErrors(p)), 'pc: trhací nýt Ø4×8 z okna Normálie – objem 0,13 cm³ jako textem');
    await std(p, 'ISO 4762 M6x40', /M6×40/);
    await std(p, 'DIN 985 M6', /DIN 985/);
    await assembly(p, [['Pojistná matice M6', [0, 0, -30], [0, 0, 0]], ['Šroub M6×40', [0, 0, 0], [0, 0, 0]]]);
    await p.locator('[data-ribbon]').getByText('Kolize', { exact: true }).first().click();
    await p.waitForFunction(() => /v závitu|závitov/i.test(document.body.innerText), null, { timeout: 60000 });
    const txt = await p.evaluate(() => document.body.innerText);
    ok(!/nelze vyhodnotit|nevyhodnotiteln/i.test(txt), 'pc: šroub v samojistné matici je závitový záběr, nic nevyhodnotitelného');
    await p.screenshot({ path: S + 'pc-normalie.png' });
  });
  ok(!p.errs.length, 'pc: bez chyb stránky ' + p.errs.join(' | '));
  await b.close();
})().catch((e) => { console.log('FAIL: ' + e.message); process.exitCode = 1; process.exit(1); });
