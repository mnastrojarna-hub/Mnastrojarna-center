// Vlna 27 (TV27-02 až 05): práce s hotovými tělesy SKUTEČNÝM KLIKÁNÍM na PC (1440×900) i na telefonu (390×844): otevřený díl se
// vloží jako těleso, dvěma kliknutími sedne čepem do díry, odečte se s vůlí; po změně rozměru sedí dál (číslem i tažením); klik na
// těleso nabídne přesun, kopii, pole, zrcadlení; pole má v modelu značky a počet; seznam těles má skrytí. Objemy proti výpočtu.
// Spuštění: E2E_BASE=http://127.0.0.1:3377 node e2e/cad-w27-telesa.e2e.cjs <složka>   (ONLY=pc-odecet … jen část)
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('./lib/klik.cjs');
const { ok, step, wants } = L.suite('cad-w27-telesa', process.argv[2]);
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t;
const SHOT = process.env.SHOTS;
/** okno příkazu: na PC vlevo hned vedle historie, na telefonu nad ním zůstává vidět model (majitel, OK27-01/02) */
const winOk = async (p, kind, co) => {
  const r = await p.evaluate(() => {
    const w = document.querySelector('[data-command-window]').getBoundingClientRect(), t = [...document.querySelectorAll('aside')].map((e) => e.getBoundingClientRect()).find((q) => q.width > 0), c = document.querySelector('.cad-obraz canvas').getBoundingClientRect();
    return { strom: t ? Math.round(t.right) : 0, okno: Math.round(w.left), model: Math.round(Math.min(w.top, c.bottom) - c.top), sirka: Math.round(c.right - w.right) };
  });
  if (kind === 'pc') ok(Math.abs(r.okno - r.strom) <= 2 && r.sirka > 500, `pc: okno ${co} stojí vlevo hned vedle historie (${JSON.stringify(r)})`);
  else ok(r.model >= 150, `tel: nad oknem ${co} zůstává ${r.model} px modelu`);
};
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}.png` }); };
const bodies = (p) => p.evaluate(() => window.mncad.run('výpis')).then(String);
const act = async (p, id) => { const b = p.locator(`[data-body-act="${id}"]`).first(); await b.waitFor(); await L.press(p, b); await L.idle(p); };
const form = (p, sel) => p.locator(sel).first();
const tap = async (p, loc) => { await loc.waitFor(); await loc.scrollIntoViewIfNeeded(); await L.press(p, loc); await p.waitForTimeout(250); };
const names = async (p) => { const d = await L.status(p); return (d.match(/[Tt]ělesa? [^\n]*/) ?? [''])[0]; };
const CEP = 'nový díl "Čep"\nválec 20 40';
const DESKA = 'nový díl "Deska"\nkvádr 80 60 20\ndíra 10 skrz v 55 30';

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const kind of ['pc', 'tel']) {
    if (!['odecet', 'zmena', 'tazeni', 'zdroj', 'klik', 'pole', 'seznam'].some((x) => wants(`${kind}-${x}`))) continue;
    const p = await L.openCad(b, kind, SHOT ? { deviceScaleFactor: 2 } : {});
    await step(`${kind}-odecet`, p, async () => {
      await L.run(p, CEP); await L.run(p, DESKA);
      const v0 = await L.volume(p);
      ok(near(v0, 96 - (Math.PI * 25 * 20) / 1000), `${kind}: deska s dírou ${v0} cm³`);
      await L.tab(p, 'Tělesa'); await shot(p, `${kind}-karta-telesa`);
      await L.ribbon(p, 'body.insert'); await shot(p, `${kind}-vlozit-nabidka`);
      await L.menuItem(p, 'Čep'); await L.idle(p); await shot(p, `${kind}-vlozeno`);
      ok((await L.last(p)).ext === 'body.insert' && (await L.last(p)).data.title === 'Čep', `${kind}: Čep vložen jako těleso z otevřené karty`);
      ok(near(await L.volume(p), v0 + (Math.PI * 100 * 40) / 1000, 0.05), `${kind}: v dílu jsou deska a čep vedle sebe (${await L.volume(p)})`);
      await tap(p, form(p, '[data-insert-place]')); await L.idle(p); await shot(p, `${kind}-umistit-1`); await winOk(p, kind, 'umistit');
      await L.pick(p, 'face', /^Plocha [1-3] · zakřivená/); await shot(p, `${kind}-umistit-2`);
      await L.pick(p, 'edge', /délka ≈ 31[.,]4/); /* kružnice díry Ø10 */ await L.idle(p); await shot(p, `${kind}-umisteno`);
      const f = await L.last(p);
      ok(f.ext === 'body.place' && f.data.pairs[0].a && f.data.pairs[0].b && (await L.noErrors(p)), `${kind}: dvě kliknutí stačí – čep je v ose díry ${await L.status(p)}`);
      await L.okBtn(p);
      await L.ribbon(p, 'body.cut'); await L.idle(p); await shot(p, `${kind}-odecist`);
      const c = await L.last(p);
      ok(c.type === 'combine' && c.op === 'cut' && c.tool === 'Čep', `${kind}: Odečíst samo pozná, že zůstane deska a nástroj je Čep (${c.target} − ${c.tool})`);
      const h = 96 - (Math.PI * 100 * 20) / 1000;
      ok(near(await L.volume(p), h), `${kind}: deska mínus čep ${await L.volume(p)} (vzorec ${h.toFixed(3)})`);
      await L.field(p, 'Vůle na každou stranu', '0,1'); await L.idle(p); await shot(p, `${kind}-odecist-vule`); await winOk(p, kind, 'odecist');
      const h2 = 96 - (Math.PI * 10.1 ** 2 * 20) / 1000;
      ok(near(await L.volume(p), h2), `${kind}: s vůlí 0,1 na stranu ${await L.volume(p)} (vzorec ${h2.toFixed(3)})`);
      await L.okBtn(p); ok(await L.noErrors(p), `${kind}: bez chyb`); await shot(p, `${kind}-hotovo`);
    });
    await step(`${kind}-zmena`, p, async () => {
      // posun díry číslem → čep i odečet jdou s ní (objem stejný, střed díry jinde); zpět a znovu
      const v = await L.volume(p);
      await L.run(p, 'upravit 2 position=30;25;20'); 
      ok(near(await L.volume(p), v) && (await L.noErrors(p)), `${kind}: díra posunutá číslem, čep sedí dál (${await L.volume(p)}) ${await L.status(p)}`);
      await L.run(p, 'zpět'); await L.run(p, 'znovu');
      ok(near(await L.volume(p), v) && (await L.noErrors(p)), `${kind}: zpět a znovu beze změny výsledku`);
      const txt = await p.evaluate(() => JSON.stringify(window.mncad.getDocument()));
      await L.run(p, 'nový díl "Prázdný"'); await p.evaluate((t) => window.mncad.setDocument(JSON.parse(t)), txt); await L.idle(p);
      ok(near(await L.volume(p), v) && (await L.noErrors(p)), `${kind}: uložený díl se otevře stejně`);
    });
    if (kind === 'pc') await step('pc-tazeni', p, async () => {
      // tažením šipky výšky v modelu: válec posazený na horní plochu hranolu jde s ní, objem válce drží (mezera ani zanoření nevznikne)
      await L.escAll(p); await L.run(p, 'nový díl "Tah"\nnhranol 6 40 20\nválec 20 30 v 60 0 0 nové');
      await L.tab(p, 'Tělesa'); await L.ribbon(p, 'body.place'); await L.pick(p, 'face', /^Plocha 2 · rovin/); await L.pick(p, 'face', /^Plocha ([4-9]|\d\d) · rovin.*(\+Z|0; 0; 1)/); await L.idle(p); await L.okBtn(p);
      const vyska = async () => Number((/Z (-?[\d,.]+)…(-?[\d,.]+)/.exec(await L.status(p)) ?? [])[2]?.replace(',', '.'));
      const z0 = await vyska();
      await p.locator('[data-feature-row]').filter({ hasText: 'Hranol' }).first().click(); await L.idle(p);
      const h = p.locator('[data-handle="h"], [data-handle="height"]').first(); await h.waitFor(); const q = await h.boundingBox();
      await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2 - i * 8); await p.mouse.up(); await L.idle(p); await L.okBtn(p);
      const vh = (await p.evaluate(() => window.mncad.getDocument().features[0].data.height)); const z1 = await vyska();
      ok(vh > 21 && near(z0, 50) && near(z1, vh + 30) && (await L.noErrors(p)), `pc: po tažení výšky hranolu (20 → ${vh}) válec sedí dál na jeho ploše (${z0} → ${z1})`);
    });
    if (kind === 'pc') await step('pc-zdroj', p, async () => {
      // otevřený zdroj se změnil → jen upozornění; těleso se změní až po kliknutí. Soubor .mncad a normálie jako těleso.
      await L.escAll(p); await L.run(p, 'nový díl "Kolík"\nválec 20 40'); const kolik = await p.evaluate(() => JSON.stringify(window.mncad.getDocument())); const krok = await p.evaluate(() => window.mncad.exportFile('step').then((r) => r.base64));
      await L.run(p, 'nový díl "Blok"\nkvádr 40 40 20'); await L.tab(p, 'Tělesa'); await L.ribbon(p, 'body.insert'); await L.menuItem(p, 'Kolík'); await L.idle(p); await L.okBtn(p);
      const v = await L.volume(p);
      await L.run(p, 'záložka "Kolík"\nupravit "Válec 1" radius=12\nzáložka "Blok"');
      const n = p.locator('[data-insert-stale]').first(); await n.waitFor(); await shot(p, 'pc-zdroj-zmena');
      ok(near(await L.volume(p), v), `pc: změna zdroje sama nic neudělá (${await L.volume(p)})`);
      await tap(p, n.getByRole('button', { name: /Aktualizovat/ })); await L.idle(p);
      ok(near(await L.volume(p), 32 + (Math.PI * 144 * 40) / 1000), `pc: po kliknutí na Aktualizovat platí nový stav (${await L.volume(p)})`);
      let cekam = await L.volume(p); await L.tab(p, 'Tělesa');
      for (const [nazev, data] of [['kolik-zkouska.mncad', kolik], ['kolik-zkouska.step', Buffer.from(krok, 'base64')]]) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mncad-telesa-')); fs.writeFileSync(path.join(dir, nazev), data);
        await L.ribbon(p, 'body.insert'); const [ch] = await Promise.all([p.waitForEvent('filechooser'), L.menuItem(p, /Ze souboru/)]); await ch.setFiles(path.join(dir, nazev));
        cekam += (Math.PI * 100 * 40) / 1000;
        for (let i = 0; i < 40 && !near(await L.volume(p), cekam); i++) await p.waitForTimeout(500);
        fs.rmSync(dir, { recursive: true, force: true });
        ok((await L.last(p)).ext === 'body.insert' && (await L.last(p)).data.from === 'file' && near(await L.volume(p), cekam), `pc: ${nazev} je další těleso (${await L.volume(p)})`); await L.okBtn(p);
      }
      await L.ribbon(p, 'body.insert'); await L.menuItem(p, /normálie/); await p.waitForTimeout(600); await shot(p, 'pc-normalie');
      await tap(p, p.getByRole('button', { name: /Vložit do dílu jako těleso/ }).first()); await L.idle(p);
      ok((await L.last(p)).ext === 'body.insert' && (await L.last(p)).data.from === 'library' && (await L.noErrors(p)), `pc: normálie je další těleso (${(await L.last(p)).data.title})`); await L.okBtn(p);
    });
    await step(`${kind}-klik`, p, async () => {
      await L.escAll(p); await L.run(p, 'nový díl "Kostky"\nkvádr 40 40 20\nkvádr 20 20 30 v 60 0 0 nové');
      await L.pick(p, 'face', /rovin/i); await shot(p, `${kind}-klik-nabidka`);
      const row = p.locator('[data-body-row]'); ok((await row.count()) === 1, `${kind}: klik na těleso ukáže, co s ním jde dělat (${await row.first().innerText()})`.replace(/\n/g, ' '));
      const who = await row.getAttribute('data-body-row');
      const v = await L.volume(p);
      await act(p, 'b-copy'); const f = await L.last(p);
      ok(f.type === 'copyBody' && f.source === who && (await L.volume(p)) > v, `${kind}: Kopie bere těleso, na které se kliklo (${who})`); await L.okBtn(p);
      await L.pick(p, 'face', /rovin/i); await act(p, 'b-move'); await shot(p, `${kind}-presun`);
      const g = await p.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(), b = r('[data-gizmo-bar]'), c = r('[data-viewcube]'), w = r('.cad-okno'), h = [...document.querySelectorAll('[data-gizmo-bar] button')].pop().getBoundingClientRect(); const over = (x, y) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom; return { kostka: over(b, c), okno: over(b, w), cele: h.right <= b.right + 1 && b.left >= 0 && b.right <= innerWidth }; });
      ok(!g.kostka && !g.okno && g.cele, `${kind}: pruh přesunu nezakrývá kostku ani okno a „Hotovo“ je celé (${JSON.stringify(g)})`);
      ok((await L.last(p)).type === 'transform', `${kind}: Přesunout otevře posun`); await L.okBtn(p);
      ok(await L.noErrors(p), `${kind}: bez chyb`);
    });
    await step(`${kind}-pole`, p, async () => {
      await L.escAll(p); await L.run(p, 'nový díl "Pole"\nválec 20 10'); const v = await L.volume(p);
      await L.tab(p, 'Tělesa'); await L.ribbon(p, 'body.pattern'); await L.idle(p); await L.peek(p, true); await shot(p, `${kind}-pole`); await winOk(p, kind, 'pole');
      ok(near(await L.volume(p), 3 * v, 0.03), `${kind}: pole celého tělesa 3 kusy (${await L.volume(p)})`);
      await tap(p, p.getByLabel('Přidat kus')); await L.idle(p);
      ok(near(await L.volume(p), 4 * v, 0.03), `${kind}: + přidá kus (${await L.volume(p)})`);
      await tap(p, p.locator('[data-pattern-spot="2"]')); await L.idle(p); await shot(p, `${kind}-pole-vynechani`);
      ok(near(await L.volume(p), 3 * v, 0.03) && (await L.last(p)).skip.includes(2), `${kind}: klik na kus ho vynechá (${await L.volume(p)})`);
      await tap(p, p.locator('[data-pattern-spot="2"]')); await L.idle(p);
      await tap(p, p.locator('[data-handle-label="spacing"]')); const i = p.locator('[data-handle-input="spacing"]'); await i.waitFor(); await i.fill('32,5'); await i.press('Enter'); await L.idle(p);
      ok((await L.last(p)).spacing === 32.5 && near(await L.volume(p), 4 * v, 0.03), `${kind}: rozteč číslem u šipky (${(await L.last(p)).spacing})`);
      await L.okBtn(p); ok((await p.locator('[data-pattern-spot]').count()) === 0, `${kind}: po OK značky zmizí`);
    });
    if (kind === 'pc') await step('pc-seznam', p, async () => {
      await L.escAll(p); await L.run(p, 'nový díl "Seznam"\nkvádr 40 40 20\nkvádr 20 20 30 v 60 0 0 nové');
      await p.locator('[data-body-vis]').nth(1).waitFor(); ok((await p.locator('[data-body-vis]').count()) === 2, 'pc: seznam těles má u každého oko');
      await p.locator('[data-body-vis]').nth(1).click(); await p.waitForTimeout(400); await shot(p, 'pc-seznam-skryto');
      ok((await p.locator('[data-body-vis]').nth(1).getAttribute('aria-pressed')) === 'false', 'pc: skryté těleso je v seznamu poznat');
      await p.locator('[data-body-vis]').nth(1).click();
      await p.locator('[data-body-more]').nth(1).click(); await p.waitForTimeout(300); await shot(p, 'pc-seznam-nabidka');
      await p.getByRole('button', { name: 'Smazat', exact: true }).last().click(); await L.idle(p); await L.okBtn(p);
      ok(near(await L.volume(p), 12) && (await L.noErrors(p)), `pc: smazané těleso zmizí, druhé zůstane (${await L.volume(p)})`);
    });
    ok(!p.errs.length, `${kind}: žádná chyba stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
