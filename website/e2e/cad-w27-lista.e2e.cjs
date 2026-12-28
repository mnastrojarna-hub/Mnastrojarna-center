// Vlna 27 (LI27): hustší lišta, nová sestava na viditelných místech a cesta dílu do sestavy – klikáním jako člověk.
//   E2E_BASE=… node e2e/cad-w27-lista.e2e.cjs   (E2E_WHO=PC|telefon, E2E_SHOTS=složka na obrázky)
/** telefon: po prvním příkazu je hlavička schovaná – šipka „Ukázat všechny lišty“ ji vytáhne */
const vse = async (p) => {
  const cil = p.locator('[data-to-asm]').first(), b = p.locator('[data-lista-vse]').first();
  for (let i = 0; i < 40 && !(await cil.isVisible().catch(() => false)); i++) { if (await b.isVisible().catch(() => false)) await b.click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400); }
};
const { chromium } = require('playwright');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');
const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const who = [['PC', { viewport: { width: 1536, height: 864 } }], ['telefon', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
  await Promise.all(who.filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO).map(async ([w, o]) => {
    const phone = w === 'telefon';
    const ctx = await b.newContext({ locale: 'cs-CZ', ...o });
    await ctx.route(/supabase\.co|mncad_report/, (r) => r.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(30000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${w}-${n}.png`) }); };
    const doc = () => p.evaluate(() => window.mncad.getDocument());
    const until = (f, a) => p.waitForFunction(f, a, { timeout: 30000, polling: 100 });
    const isAsm = (n) => until((k) => { const d = window.mncad.getDocument(); return d.kind === 'assembly' && (d.components ?? []).length === k; }, n);
    const isPart = () => until(() => { const d = window.mncad.getDocument(); return d.kind !== 'assembly' && !d.features.length; });
    const item = (n) => p.locator('[data-cad-menu]').getByText(n, { exact: true }).first();
    // na telefonu je v téže nabídce nahoře i seznam otevřených karet, založení je pod ním
    const plus = async (n) => { await p.locator(phone ? '[data-family-picker]' : '[data-family-new]').first().click(); await p.locator('[data-cad-menu]').getByText(n, { exact: true }).last().click(); };
    const file = async (n) => { await p.getByRole('button', { name: 'Soubor', exact: true }).first().click(); await item(n).click(); };
    /** kvádr z Primitiv a potvrzení formuláře */
    const kostka = async () => {
      await p.locator('[data-ribbon-group="Primitiva"] button').first().click();
      await p.getByRole('button', { name: /^OK/ }).first().click();
      await until(() => window.mncad.getDocument().features.length === 1);
    };
    const toAsm = p.locator('[data-to-asm]').first();
    try {
      await startCad(p, BASE);
      if (!phone) {
        for (const t of ['Tvorba', 'Plochy', 'Plech', 'Svařence', 'Nástroje', 'Zobrazení']) {
          await p.locator('header ~ div').getByRole('button', { name: t, exact: true }).first().click();
          await p.waitForTimeout(200);
          const s = await p.evaluate(() => { const e = document.querySelector('[data-ribbon-strip]'); const cut = [...e.querySelectorAll('button span.line-clamp-2')].filter((x) => x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent); return { sw: e.scrollWidth, cw: e.clientWidth, cut }; });
          ok(s.sw <= s.cw + 1, `PC: karta ${t} se na šířku 1536 vejde bez posouvání (${s.sw}/${s.cw})`);
          ok(!s.cut.length, `PC: karta ${t}: popisky nejsou useknuté ${s.cut.join(', ')}`);
        }
        await p.locator('header ~ div').getByRole('button', { name: 'Tvorba', exact: true }).first().click();
        await p.locator('header button[title="Nová sestava"]').click();
        await isAsm(0);
        ok(true, 'PC: Nová sestava v horní liště');
        await plus('Nový díl');
      }
      await isPart();
      ok((await toAsm.count()) === 0, `${w}: u prázdného dílu se vložení do sestavy nenabízí`);
      await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
      ok((await item('Nový díl').isVisible()) && (await item('Nová sestava').isVisible()) && (await item('Nový 2D výkres').isVisible()), `${w}: Soubor nabízí nový díl, sestavu i 2D výkres`);
      await shot('1-soubor');
      await p.keyboard.press('Escape');

      await kostka();
      await vse(p);
      await toAsm.scrollIntoViewIfNeeded();
      // DD27-01: při otáčení se kreslí v plném rozlišení displeje, i když jsou snímky pomalé (tady vždy, kreslí procesor)
      const cv = p.locator('main canvas').first();
      const bx = await cv.boundingBox();
      const ostrost = () => cv.evaluate((c) => c.width / c.clientWidth);
      const klid = await ostrost();
      const vPohybu = [];
      if (!phone) {
        await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
        await p.mouse.down({ button: 'right' });
        for (let i = 0; i < 25; i++) { await p.mouse.move(bx.x + bx.width / 2 + i * 6, bx.y + bx.height / 2 + i * 2); await p.waitForTimeout(40); vPohybu.push(await ostrost()); }
        await shot('2-otaceni');
        await p.mouse.up({ button: 'right' });
        ok(Math.min(...vPohybu) >= klid && klid >= 1, `PC: při otáčení zůstává díl ostrý (rozlišení ${Math.min(...vPohybu)} / v klidu ${klid})`);
      }
      ok((await toAsm.getAttribute('data-to-asm')) === 'new', `${w}: bez otevřené sestavy stačí jedno kliknutí`);
      await shot('2-dil');
      await toAsm.click();
      await isAsm(1);
      const a1 = await doc();
      ok(a1.components[0].fixed === true && !!a1.components[0].origin, `${w}: vznikla sestava „${a1.name}“, první díl stojí pevně`);
      await p.waitForTimeout(800);
      await shot('3-sestava');

      await plus('Nový díl');
      await isPart();
      await kostka();
      await vse(p);
      await toAsm.scrollIntoViewIfNeeded();
      await toAsm.click();
      await shot('4-nabidka');
      await item(`Do sestavy: ${a1.name}`).click();
      await isAsm(2);
      const a2 = await doc();
      ok(a2.name === a1.name && a2.components[1].placement.position[0] > 0 && !a2.components[1].fixed, `${w}: druhý díl přibyl do téže sestavy vedle prvního (x = ${a2.components[1].placement.position[0]})`);
      // celý druhý díl je vidět: pravý dolní roh vloženého kvádru leží uvnitř 3D okna
      const x2 = a2.components[1].placement.position[0];
      const seen = await p.waitForFunction((x) => { const q = window.mncadTest.screenOfPoint([x + 30, 0, 10]); return q && q.x > 0 && q.x < window.innerWidth && q.y > 0 && q.y < window.innerHeight; }, x2, { timeout: 15000 }).then(() => true, () => false);
      ok(seen, `${w}: po vložení je vidět i nový díl`);
      await shot('5-dva-dily');
      await p.locator('header button[title="Zpět (Ctrl+Z)"]').click();
      await isAsm(1);
      await p.locator('header button[title="Znovu (Ctrl+Y)"]').click();
      await isAsm(2);
      ok(true, `${w}: vložení jde vzít zpět i vrátit`);

      // sestava pozná změnu dílu v jeho kartě
      const name = a2.components[1].source.doc.name;
      if (phone) { await p.locator('[data-family-picker]').click(); await p.locator('[data-cad-menu]').getByText(name).first().click(); } else await p.locator(`[role=tab][data-card="${name}"] button`).first().click();
      await until(() => window.mncad.getDocument().kind !== 'assembly');
      await p.evaluate(() => window.mncad.run('díra 8 skrz v 5 5'));
      if (phone) { await p.locator('[data-family-picker]').click(); await p.locator('[data-cad-menu]').getByText(a1.name).last().click(); } else await p.locator(`[role=tab][data-card="${a1.name}"] button`).first().click();
      await isAsm(2);
      await p.locator('[data-family-take]').waitFor();
      ok(true, `${w}: po změně dílu sestava nabídne převzít změnu`);

      await plus('Nová sestava');
      await isAsm(0);
      ok(true, `${w}: Nová sestava z ${phone ? 'nabídky karet' : 'tlačítka +'}`);
      await file('Nový díl');
      await isPart();
      await file('Nová sestava');
      await isAsm(0);
      ok(true, `${w}: Nová sestava z nabídky Soubor`);
      ok(!errs.length, `${w}: bez chyb stránky ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) {
      ok(false, `${w}: ${e.message.slice(0, 600)}`);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${w}-chyba.png`) }).catch(() => undefined);
    }
    await ctx.close();
  }));
  await b.close();
})();
