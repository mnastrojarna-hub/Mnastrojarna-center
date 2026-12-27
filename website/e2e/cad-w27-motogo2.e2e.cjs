// Vlna 27, MG27-10 až 17 SKUTEČNÝM KLIKÁNÍM, PC (1440×900) i telefon (390×844).
//   BARVY    Výstup/Data: barva dílu z nabídky + barva vybrané plochy → Export › STEP → barvy v souboru → Vložit zpět; barva podsestavy
//            v panelu komponenty → STEP sestavy → načtení zpět
//   VÝKRES   sestava s podsestavou → Výkres auto → Přehledový list → změna dílu → jedno tlačítko → označené pohledy → Vzít na vědomí
//   HMOTNOST okno Hmotnost sestavy a Kusovník: součet z předpokladů
//   ÚČEL     2D výkres › Zdrojový model › List není výkres modelu
// Syntetická geometrie. Spuštění: E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w27-motogo2.e2e.cjs <složka>   (ONLY=tel …)
const fs = require('fs');
const path = require('path');
const K = require('./lib/klik.cjs');
const { S, ok, step, wants } = K.suite('cad-w27-motogo2', process.argv[2]);
const stepColors = (buf) => [...new Set([...buf.toString('latin1').matchAll(/COLOUR_RGB\s*\(\s*''\s*,\s*([\d.E+-]+)\s*,\s*([\d.E+-]+)\s*,\s*([\d.E+-]+)/g)].map((m) => '#' + m.slice(1, 4).map((x) => { const l = parseFloat(x); return Math.round(l * 255).toString(16).padStart(2, '0'); }).join('')))];
const exportStep = async (p) => { await K.escAll(p); await K.tab(p, 'Data'); return K.download(p, async () => { await K.ribbon(p, 'export'); await K.menuItem(p, /STEP/); }, 180000); };
const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 1);
const has = (list, c) => list.some((x) => near(x, c));

async function flow(b, kind) {
  if (!wants(kind)) return;
  const p = await K.openCad(b, kind);
  await step(`${kind}-barvy-dil`, p, async () => {
    await K.run(p, 'nový díl "Barevný"\nkvádr 60 40 20');
    await K.tab(p, 'Zobrazení'); await K.ribbon(p, 'color'); await K.menuItem(p, 'Modrá'); await K.idle(p);
    ok((await K.doc(p)).color === '#4f81bd', `${kind}: Barva tělesa › Modrá`);
    await K.run(p, 'vyber F1');
    if (kind === 'tel' && !(await p.locator('[data-vis="color"]').isVisible().catch(() => false))) { await K.press(p, p.locator('[data-vis="flip"]').first()); await p.waitForTimeout(400); }
    await K.press(p, p.locator('[data-vis="color"]')); await K.menuItem(p, 'Červená'); await K.idle(p);
    ok(Object.values((await K.doc(p)).faceColors ?? {}).includes('#e03930'), `${kind}: Barva plochy › Červená`);
    const d = await exportStep(p);
    const c = stepColors(d.bytes);
    ok(has(c, '#4f81bd') && has(c, '#e03930'), `${kind}: STEP nese barvu dílu i plochy – ${c.join(' ')}`);
    const f = path.join(S, `${kind}-barevny.step`); fs.writeFileSync(f, d.bytes);
    await K.idle(p);
    await p.locator('input[type=file]').first().setInputFiles(f);
    await p.waitForFunction(() => /file|import/i.test(JSON.stringify(window.mncad.getDocument().features ?? []).slice(0, 400)), null, { timeout: 60000 });
    await K.idle(p); await p.waitForTimeout(1200);
    const back = JSON.stringify({ ...(await K.doc(p)), features: undefined }).toLowerCase();
    ok(/4f81bd/.test(back) && /e03930/.test(back), `${kind}: otevřený STEP má zpět barvu dílu i plochy`);
    await p.screenshot({ path: `${S}${kind}-step-zpet.png` });
  });
  await step(`${kind}-barvy-sestava`, p, async () => {
    await K.run(p, 'nový díl "Nosník B"\nkvádr 100 10 10\nnová sestava "Rám B"\nvložit "Nosník B" ukotvit\nnová sestava "Hala B"\nvložit "Rám B" ukotvit\nvložit "Rám B" v 0 80 0');
    if (kind === 'tel') { const m = p.getByRole('button', { name: /^(Strom|Správce|Historie)/ }).first(); if (await m.isVisible().catch(() => false)) await K.press(p, m); await p.waitForTimeout(400); }
    const row = p.locator('span', { hasText: /^Rám B/ }).last();
    await row.scrollIntoViewIfNeeded(); await K.press(p, row); await p.waitForTimeout(700);
    const grab = p.locator('[data-low-toggle][aria-expanded="false"]').first(); if (kind === 'tel' && await grab.isVisible().catch(() => false)) { await K.press(p, grab); await p.waitForTimeout(500); }
    const col = p.locator('label', { hasText: /^Barva$/ }).locator('input[type=color]').last(); await col.waitFor(); await col.scrollIntoViewIfNeeded();
    await col.fill('#22aa44'); await K.idle(p);
    const cs = (await K.doc(p)).components;
    const painted = cs.filter((c) => c.color === '#22aa44');
    ok(painted.length === 1 && painted[0].source.doc.components.every((x) => x.color === '#22aa44'), `${kind}: barva v panelu platí i pro díly podsestavy`);
    await p.screenshot({ path: `${S}${kind}-barva-podsestavy.png` });
    const d = await exportStep(p);
    ok(has(stepColors(d.bytes), '#22aa44'), `${kind}: STEP sestavy nese barvu podsestavy – ${stepColors(d.bytes).join(' ')}`);
  });
  await step(`${kind}-hmotnost`, p, async () => {
    await K.run(p, 'nový díl "Odhad"\nkvádr 100 100 100\nmateriál S235\nnová sestava "Podsestava P"\nvložit "Odhad" ukotvit\nnová sestava "Celek P"\nvložit "Podsestava P" ukotvit');
    await K.tab(p, 'Sestava'); await K.ribbon(p, 'bom'); await p.waitForTimeout(500);
    ok((await p.locator('[data-bom-mass-assumed]').count()) === 0, `${kind}: známý materiál se jako předpoklad neoznačí`);
    await K.escAll(p);
    await K.run(p, 'nový díl "Bez materiálu"\nkvádr 100 100 100\nmateriál S235\nmateriál nerez\nzáložka "Podsestava P"\nvložit "Bez materiálu" v 200 0 0\nzáložka "Celek P"\nsestava obnovit vše');
    await K.tab(p, 'Sestava'); await K.ribbon(p, 'bom');
    const n = p.locator('[data-bom-mass-assumed]').first(); await n.waitFor(); await n.scrollIntoViewIfNeeded();
    ok((await n.getAttribute("title")) === "Bez materiálu", `${kind}: Kusovník – součet z předpokladů jmenuje díl z podsestavy`);
    await p.screenshot({ path: `${S}${kind}-predpoklad.png` });
    await K.escAll(p);
  });
  await step(`${kind}-obnova`, p, async () => {
    await K.run(p, 'nový díl "Trám O"\nkvádr 300 40 40\nnový díl "Sloup O"\nkvádr 40 40 200\nnová sestava "Rám O"\nvložit "Trám O" ukotvit\nvložit "Sloup O" v 0 0 40\nnová sestava "Hala O"\nvložit "Rám O" ukotvit\nvložit "Rám O" v 0 500 0');
    await K.escAll(p); await K.tab(p, 'Výkres'); await K.ribbon(p, 'drw');
    const drawn = async () => { await p.waitForFunction(() => { const a = document.querySelector('[data-drawing-auto]'); return !!document.querySelector('[data-sheet] svg text') && (!a || !a.disabled) && !/Promítám pohledy/.test(document.body.innerText); }, null, { timeout: 180000 }); await p.waitForTimeout(1500); };
    const panel = async () => { const o = p.locator('[data-drawing-panel-open]'); if (kind === 'tel' && await o.isVisible().catch(() => false)) { await o.tap(); await p.waitForTimeout(500); } };
    await drawn(); await panel();
    const auto = p.locator('[data-drawing-auto]').first(); await auto.scrollIntoViewIfNeeded(); await K.press(p, auto); await p.waitForTimeout(800); await drawn(); await panel();
    const sw = p.locator('[data-dim-overview]').first(); 
    if (!(await sw.isVisible().catch(() => false))) { const s = p.getByRole('button', { name: 'Kontrola kót – co chybí' }).first(); { await s.scrollIntoViewIfNeeded(); await K.press(p, s); await p.waitForTimeout(400); } }
    await sw.waitFor(); await sw.scrollIntoViewIfNeeded(); await K.press(p, sw); await drawn();
    ok(/PŘEHLEDOVÝ LIST/.test(await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent).join('|'))), `${kind}: Přehledový list – patička to říká`);
    await p.screenshot({ path: `${S}${kind}-prehled.png` });
    await K.run(p, 'záložka "Trám O"\nupravit "Kvádr 1" size=400;40;40\nzáložka "Hala O"');
    if (!(await p.locator('[data-sheet] svg text').count())) await K.press(p, p.locator('button', { hasText: /^\s*Výkres\s*✓/ }).locator('visible=true').first()); // krok „Výkres ✓“ v horní liště (Výkres › Výkres by založil druhý)
    await drawn();
    ok(!/Výkres 2/.test(await p.evaluate(() => document.body.innerText)), `${kind}: otevřel se týž výkres`);
    const re = p.locator('[data-drawing-stale-copy-refresh]').first(); await re.waitFor(); await re.scrollIntoViewIfNeeded(); await K.press(p, re);
    await p.locator('[data-change-marks]').first().waitFor({ state: 'attached', timeout: 90000 }); await K.idle(p); await drawn();
    const t = await p.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((x) => x.textContent.trim()));
    const dd = await K.doc(p);
    ok(t.includes('400') && !t.includes('300') && dd.components[0].source.doc.components[0].source.doc.features[0].size[0] === 400, `${kind}: jedno tlačítko obnovilo podsestavu i výkres (400)`);
    ok((await p.locator('[data-change-view]').count()) > 0, `${kind}: změněné pohledy jsou orámované (${await p.locator('[data-change-view]').count()})`);
    await p.screenshot({ path: `${S}${kind}-zmeny.png` });
    const done = p.locator('[data-changes-done]').first(); await done.scrollIntoViewIfNeeded(); await K.press(p, done); await p.waitForTimeout(600);
    ok((await p.locator('[data-change-view]').count()) === 0, `${kind}: Vzít na vědomí značky smaže`);
  });
  await step(`${kind}-ucel`, p, async () => {
    await K.run(p, '2d nový "Schéma"\n2d čára 0,0 100,0\n2d čára 100,0 100,50');
    await K.press(p, p.locator('[data-draft-tab="output"]').first()); await p.waitForTimeout(400);
    const src = p.locator('[data-draft-workspace] [data-ribbon] button').filter({ hasText: 'Zdrojový model' }).first(); await src.scrollIntoViewIfNeeded(); await K.press(p, src); await p.waitForTimeout(500);
    const box = p.locator('[data-draft-purpose]').first(); await box.waitFor(); await box.scrollIntoViewIfNeeded();
    await K.press(p, box.locator('summary')); await p.waitForTimeout(300);
    await p.locator('[data-draft-purpose-kind]').selectOption({ label: 'schéma' });
    await p.locator('[data-draft-purpose-why]').fill('rozvržení haly pro jednání');
    await K.press(p, p.locator('[data-draft-purpose-set]')); await p.waitForTimeout(500);
    ok(/schéma|schema/i.test(JSON.stringify((await K.doc(p)).draft?.ext?.purpose ?? '')) , `${kind}: účel listu zapsaný klikáním`);
    await p.screenshot({ path: `${S}${kind}-ucel.png` });
  });
  ok(p.errs.length === 0, `${kind}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  try { for (const k of ['pc', 'tel']) await flow(b, k); } finally { await b.close(); }
})();
