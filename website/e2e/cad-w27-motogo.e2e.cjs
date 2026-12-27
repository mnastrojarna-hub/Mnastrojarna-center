// Vlna 27, MG27-03/04/05 – hmotnost bez oceli a podsestavy ze souborů SKUTEČNÝM KLIKÁNÍM, PC (1440×900) i telefon (390×844).
//   HMOTNOST  Nástroje › Hmotnost: označení „Sklo ESG 6“ → hustota 2,5; neznámé označení → hmotnost neznámá; vlastní hustota
//             s čárkou, výraz, neplatná hodnota s vysvětlením; hmotnost kusu; uložení a načtení dokumentu; Kusovník – neúplná
//   PODSESTAVA změna podsestavy v její kartě → upozornění v panelu komponenty → „Obnovit podsestavu“; Kusovník › „Obnovit z dílů“
//   VÝKRES    sestava s podsestavami › Výkres › Výkres auto → kóty z modelu; změna dílu → jiná kóta (MG27-06)
// Syntetická geometrie. Spuštění: E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w27-motogo.e2e.cjs <složka>   (ONLY=tel …)
const K = require('./lib/klik.cjs');
const { S, ok, step, wants } = K.suite('cad-w27-motogo', process.argv[2]);
/** okno Hmotnostní vlastnosti dílu */
const openMass = async (p) => { await K.tab(p, 'Nástroje'); await K.ribbon(p, 'mass'); await p.getByText('Hmotnostní vlastnosti', { exact: true }).first().waitFor(); };
const dlg = (p) => p.locator('[role="dialog"]').last();
const massText = async (p) => (await dlg(p).innerText()).replace(/\s+/g, ' ');
const set = async (p, field, v) => { const i = dlg(p).locator(`[data-mass-field="${field}"]`); await i.scrollIntoViewIfNeeded(); await i.fill(v); await i.press('Enter'); await p.waitForTimeout(500); };
const close = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(400); };

async function flow(b, kind) {
  if (!wants(kind)) return;
  const p = await K.openCad(b, kind);
  await step(`${kind}-hmotnost`, p, async () => {
    await K.run(p, 'nový díl "Tabule"\nkvádr 1000 1000 6');
    await openMass(p);
    const name = dlg(p).locator('input[type="text"]').first();
    await name.fill('Sklo ESG 6'); await name.press('Enter'); await p.waitForTimeout(500);
    ok(/Hmotnost 15(,0+)? kg/.test(await massText(p)), `${kind}: sklo 1000×1000×6 = 15 kg – ${/Hmotnost [^O]*/.exec(await massText(p))?.[0].slice(0, 80)}`);
    await p.screenshot({ path: `${S}${kind}-sklo.png` });
    await close(p);
    await K.run(p, 'nový díl "Neznámý"\nkvádr 100 100 100\nmateriál XY-123');
    await openMass(p);
    ok(/neznámá/.test(await massText(p)), `${kind}: neznámé označení = hmotnost neznámá, ne podle oceli`);
    const cls = dlg(p).locator('select').first();
    ok((await cls.inputValue()) === '', `${kind}: nabídka Materiál neukazuje ocel, když je materiál neznámý`);
    await cls.selectOption('ocel'); await p.waitForTimeout(400);
    ok((await K.doc(p)).density === 7.85 && /Hmotnost 7,850* kg/.test(await massText(p)), `${kind}: zvolená třída Ocel platí i u neznámého označení`);
    await set(p, 'density', '');
    await set(p, 'density', 'abc');
    ok((await dlg(p).locator('[role="alert"]').count()) === 1 && (await K.doc(p)).density === undefined, `${kind}: neplatná hustota se vysvětlí a nezapíše`);
    await set(p, 'density', '0,6');
    ok((await K.doc(p)).density === 0.6 && /Hmotnost 0,60* kg/.test(await massText(p)), `${kind}: vlastní hustota 0,6 (čárka) → 0,6 kg`);
    await set(p, 'density', '(0.5+0,7)/2');
    ok((await K.doc(p)).density === 0.6, `${kind}: výraz s tečkou i čárkou`);
    await p.screenshot({ path: `${S}${kind}-hustota.png` });
    await set(p, 'massEach', '3,25');
    ok((await K.doc(p)).massEach === 3.25 && /zadaná ručně/.test(await massText(p)), `${kind}: hmotnost kusu 3,25 kg má přednost`);
    await p.screenshot({ path: `${S}${kind}-hmotnost-kusu.png` });
    await set(p, 'massEach', ''); await set(p, 'density', '');
    const d = await K.doc(p);
    ok(d.massEach === undefined && d.density === undefined && /neznámá/.test(await massText(p)), `${kind}: prázdná pole = zpět k třídě / neznámé`);
    await close(p);
  });
  await step(`${kind}-kusovnik`, p, async () => {
    await K.run(p, 'nový díl "Kov"\nkvádr 100 100 100\nnová sestava "Celek M"\nvložit "Kov" ukotvit\nvložit "Neznámý" v 300 0 0');
    await K.tab(p, 'Sestava'); await K.ribbon(p, 'bom');
    const t = await massText(p);
    ok(/7,85/.test(t) && /neúplná|NEÚPLNÁ/i.test(t), `${kind}: kusovník – součet označený jako neúplný`);
    await p.screenshot({ path: `${S}${kind}-kusovnik.png` });
    await close(p);
  });
  await step(`${kind}-podsestava`, p, async () => {
    await K.run(p, 'nový díl "Nosník"\nkvádr 100 10 10\nnová sestava "Rám"\nvložit "Nosník" ukotvit\nnová sestava "Hala"\nvložit "Rám" ukotvit');
    const parts = async () => (await K.doc(p)).components[0].source.doc.components.length;
    await K.run(p, 'záložka "Rám"\nvložit "Nosník" v 0 50 0\nzáložka "Hala"');
    ok((await parts()) === 1, `${kind}: změna podsestavy se do hlavní sestavy nepřepsala potichu`);
    if (kind === 'tel') { const m = p.getByRole('button', { name: /^(Strom|Správce|Historie)/ }).first(); if (await m.isVisible().catch(() => false)) await K.press(p, m); await p.waitForTimeout(400); }
    const row = p.locator('span', { hasText: /^Rám$/ }).last();
    await row.scrollIntoViewIfNeeded(); await K.press(p, row); await p.waitForTimeout(700);
    const note = p.locator('[data-copy-stale="asm"]').first();
    await note.waitFor(); await note.scrollIntoViewIfNeeded();
    ok(/Podsestava je starší/.test(await note.innerText()), `${kind}: panel komponenty hlásí starší podsestavu`);
    await p.screenshot({ path: `${S}${kind}-podsestava.png` });
    await K.press(p, p.locator('[data-refresh-btn="sub"]').first()); await p.waitForTimeout(600); await K.idle(p);
    ok((await parts()) === 2 && (await p.locator('[data-copy-stale]').count()) === 0, `${kind}: „Obnovit podsestavu“ převzalo změnu, upozornění zmizelo`);
    await K.run(p, 'záložka "Rám"\nvložit "Nosník" v 0 90 0\nzáložka "Hala"');
    await K.escAll(p); await K.tab(p, 'Sestava'); await K.ribbon(p, 'bom');
    const btn = p.locator('[data-refresh-btn="bom"]').first(); await btn.waitFor(); await btn.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${S}${kind}-kusovnik-obnova.png` });
    await K.press(p, btn); await p.waitForTimeout(600); await K.idle(p);
    ok((await parts()) === 3, `${kind}: Kusovník › Obnovit z dílů převzal i podsestavu`);
    await close(p);
    await K.run(p, 'sestava obnovit samo ano\nzáložka "Rám"\nvložit "Nosník" v 0 130 0\nzáložka "Hala"\nstav');
    ok((await parts()) === 4, `${kind}: volba „samo“ převzala změnu při přechodu na sestavu`);
  });
  await step(`${kind}-vykres`, p, async () => {
    await K.run(p, 'nový díl "Trám"\nkvádr 300 40 40\nnový díl "Sloup"\nkvádr 40 40 200\nnová sestava "Rám V"\nvložit "Trám" ukotvit\nvložit "Sloup" v 0 0 40\nnová sestava "Hala V"\nvložit "Rám V" ukotvit\nvložit "Rám V" v 0 500 0');
    await K.tab(p, 'Výkres'); await K.ribbon(p, 'drw');
    const drawn = async () => { await p.waitForFunction(() => { const a = document.querySelector('[data-drawing-auto]'); return !!document.querySelector('[data-sheet] svg text') && (!a || !a.disabled) && !/Promítám pohledy/.test(document.body.innerText); }, null, { timeout: 180000 }); await p.waitForTimeout(1500); };
    const texts = () => p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent.trim()));
    await drawn();
    if (kind === 'tel' && await p.locator('[data-drawing-panel-open]').isVisible().catch(() => false)) { await p.locator('[data-drawing-panel-open]').tap(); await p.waitForTimeout(500); }
    const auto = p.locator('[data-drawing-auto]').first(); await auto.scrollIntoViewIfNeeded(); await K.press(p, auto); await p.waitForTimeout(800); await drawn();
    const t = await texts();
    ok((await K.doc(p)).drawings?.length === 1 && t.includes('300') && t.includes('Trám') && t.includes('Sloup') && !(await p.getByText('rovina řezu neprotíná těleso').count()), `${kind}: výkres sestavy z modelu – kóta 300, díly podsestavy v kusovníku, žádný prázdný řez`);
    await p.screenshot({ path: `${S}${kind}-vykres.png` });
    await K.run(p, 'záložka "Trám"\nupravit "Kvádr 1" size=340;40;40\nzáložka "Rám V"\nsestava obnovit vše\nzáložka "Hala V"\nsestava obnovit vše');
    if (!(await p.locator('[data-sheet] svg text').count())) { await K.tab(p, 'Výkres'); await K.ribbon(p, 'drw'); }
    await drawn();
    const t2 = await texts();
    ok(t2.includes('340') && !t2.includes('300'), `${kind}: po změně dílu a obnově podsestavy má výkres kótu 340`);
    await p.screenshot({ path: `${S}${kind}-vykres-zmena.png` });
  });
  ok(p.errs.length === 0, `${kind}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  try { for (const k of ['pc', 'tel']) await flow(b, k); } finally { await b.close(); }
})();
