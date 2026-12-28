/** Sdílení vybraných položek projektu (vlna 28, PR28-03): výběr v okně, potvrzení zmínky o nevybraném dílu, obsah odkazu u příjemce. PC i mobil. */
const path = require('path');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-sdilet', process.argv[2]);
const SCRIPT = ['nový díl Deska', 'kvádr 80 60 10', 'výkres A3 na šířku pohledy přední,horní', 'výkres poznámka "Lícuje s dílem Kolík"', 'nový díl Čep', 'válec 10 40', 'nový díl Kolík', 'válec 6 30', 'nová sestava Přípravek', 'vložit Deska', 'vložit Čep v 100 0 0', 'vložit Kolík v 140 0 0'].join('\n');

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of [undefined, 'tel']) {
    const who = kind || 'pc';
    const p = await K.openCad(b, kind);
    await K.run(p, SCRIPT);
    await p.waitForTimeout(1000);
    // jen odkaz bez úložiště: obsah se dá otevřít bez serveru
    await K.press(p, p.locator('[title^="Sdílet odkazem"]:visible').first());
    const box = p.locator('[data-share-pick]');
    await box.waitFor();
    const link = p.getByRole('textbox', { name: 'Sdílený odkaz' });
    const url = async () => {
      for (let i = 0; i < 80; i++) {
        const v = await link.inputValue();
        if (/^https?:/.test(v)) return v;
        await p.waitForTimeout(250);
      }
      return '';
    };
    const whole = await url();
    ok(!!whole, `${who}: celý projekt má odkaz hned`);
    await K.press(p, box.locator('[data-share-some]'));
    ok(await p.locator('[data-share-live]').isDisabled(), `${who}: živě při výběru nejde – posílá všechny záložky`);
    ok((await box.locator('[data-project-row]').count()) === 5, `${who}: seznam = sestava, 3 díly a výkres (${await box.locator('[data-project-row]').count()})`);
    await K.press(p, box.locator('[data-project-row="Kolík"] input'));
    ok(/pošlou bez: Kolík/.test((await box.locator('[data-share-pick-note]').allInnerTexts()).join(' ')) || /pošle bez: Kolík/.test((await box.locator('[data-share-pick-note]').allInnerTexts()).join(' ')), `${who}: řekne, bez čeho se sestava pošle`);
    await box.locator('[data-share-leak]').waitFor();
    await p.waitForTimeout(900);
    ok(!/^https?:/.test(await link.inputValue()), `${who}: poznámka zmiňuje nevybraný díl – bez potvrzení odkaz nevznikne`);
    ok(await p.getByRole('button', { name: 'Kopírovat odkaz' }).isDisabled(), `${who}: kopírovat nejde`);
    const fits = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    ok(fits, `${who}: okno se vejde na šířku`);
    await p.screenshot({ path: path.join(S, `${who}-potvrdit.png`) });
    await K.press(p, box.locator('[data-project-check="agree"]'));
    ok(!!(await url()), `${who}: po potvrzení odkaz vznikne`);
    // bez výkresu zmínka zmizí a potvrzení není potřeba
    await K.press(p, box.locator('[data-project-check="drawing"]'));
    await box.locator('[data-share-leak]').waitFor({ state: 'detached' });
    await p.waitForTimeout(600);
    const part = await url();
    ok(!!part && part !== whole, `${who}: výběr má vlastní odkaz`);
    const q = await K.openCad(b, kind);
    await q.goto(part, { waitUntil: 'load' }); // celá adresa z okna, jako když ji příjemce klepne ve zprávě
    {
      for (let i = 0; i < 60 && !(await K.doc(q))?.components?.length; i++) await q.waitForTimeout(500);
      const d = await K.doc(q);
      const text = JSON.stringify(d);
      ok(d.name === 'Přípravek' && d.components.map((c) => c.name).sort().join() === 'Deska,Čep', `${who}: příjemce vidí jen vybrané díly (${d.components?.map((c) => c.name).join()})`);
      ok(!text.includes('Kolík'), `${who}: v datech u příjemce není nevybraný díl ani jménem`);
      await q.screenshot({ path: path.join(S, `${who}-prijemce.png`) });
      await q.context().close();
    }
    // nic nevybráno
    await K.press(p, box.locator('[data-project-check="assembly"]'));
    if (await box.locator('[data-project-check="part"]').isChecked()) await K.press(p, box.locator('[data-project-check="part"]'));
    else { await K.press(p, box.locator('[data-project-check="part"]')); await K.press(p, box.locator('[data-project-check="part"]')); }
    ok(/Vyberte aspoň jednu/.test(await link.inputValue()), `${who}: prázdný výběr odkaz nevytvoří a řekne proč`);
    await K.press(p, box.locator('[data-share-all]'));
    ok(!!(await url()), `${who}: zpět na celý projekt`);
    ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})();
