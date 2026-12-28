/** Export celého projektu (vlna 28, PR28): skutečným klikáním na PC i mobilu – výběr, hledání, formáty, zrušení a pokračování, obsah ZIPu. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-projekt', process.argv[2]);
const zipOf = (f) => {
  const r = spawnSync('python3', ['-I', '-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps({n:len(z.read(n)) for n in z.namelist()}))', f], { encoding: 'utf8' });
  return JSON.parse(r.stdout);
};
const SCRIPT = ['nový díl Deska', 'kvádr 80 60 10', 'díra 10,5 skrz v 40 30', 'výkres A3 na šířku pohledy přední,horní', 'nový díl Čep', 'válec 10 40', 'nová sestava Přípravek', 'vložit Deska', 'vložit Čep v 100 0 0', 'vložit Čep v 130 0 0'].join('\n');

(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const kind of [undefined, 'tel']) {
    const who = kind || 'pc';
    const p = await K.openCad(b, kind);
    await K.run(p, SCRIPT);
    await p.waitForTimeout(1500);
    ok(!(await p.locator('[data-drawing-workspace]').count()) && !(await K.doc(p)).drawings?.length, `${who}: výkres dílu neotevře výkres nad sestavou a nezaloží jí list`);
    await K.tab(p, 'Data');
    await K.ribbon(p, 'export');
    await K.menuItem(p, /Celý projekt/);
    const dlg = p.locator('[data-project-dialog]');
    await dlg.waitFor();
    ok((await dlg.locator('[data-project-row]').count()) === 4, `${who}: soupis = sestava, 2 díly a výkres`);
    ok(/2×/.test(await dlg.locator('[data-project-row="Čep"]').innerText()), `${who}: opakovaný díl jednou s počtem kusů`);
    const wide = await dlg.evaluate((e) => { let w = e; while (w && !/fixed/.test(getComputedStyle(w).position)) w = w.parentElement; return document.documentElement.scrollWidth <= innerWidth && e.scrollWidth <= e.clientWidth + 1; });
    ok(wide, `${who}: okno se vejde na šířku`);
    await p.screenshot({ path: path.join(S, `${who}-okno.png`) });
    await dlg.locator('[data-project-find]').fill('cep');
    ok((await dlg.locator('[data-project-row]').count()) === 1, `${who}: hledání bez háčků najde Čep`);
    const go = p.locator('[data-project-go] button');
    // jen čep: vše pryč přes skupiny, pak zaškrtnout nalezený řádek
    await dlg.locator('[data-project-find]').fill('');
    for (const g of ['assembly', 'part', 'drawing']) await K.press(p, dlg.locator(`[data-project-check="${g}"]`));
    ok(await go.isDisabled(), `${who}: bez výběru export nejde spustit`);
    await K.press(p, dlg.locator('[data-project-row="Čep"] input'));
    const one = await K.download(p, () => K.press(p, go));
    const f1 = path.join(S, `${who}-cep.zip`);
    fs.writeFileSync(f1, one.bytes);
    ok(JSON.stringify(Object.keys(zipOf(f1)).sort()) === JSON.stringify(['soupis projektu.csv', 'Čep.step']), `${who}: vybraný díl = jen jeho STEP a soupis (${Object.keys(zipOf(f1)).join(', ')})`);
    await dlg.locator('[data-project-result]').waitFor();
    // vše, zrušit a pokračovat
    for (const g of ['assembly', 'part', 'drawing']) if (!(await dlg.locator(`[data-project-check="${g}"]`).isChecked())) await K.press(p, dlg.locator(`[data-project-check="${g}"]`));
    await K.press(p, dlg.locator('[data-project-check="stl"]'));
    await K.press(p, go);
    await dlg.locator('[data-project-progress]').waitFor();
    await K.press(p, p.getByRole('button', { name: 'Zrušit export' }));
    await p.getByRole('button', { name: 'Pokračovat', exact: true }).waitFor({ timeout: 60000 });
    ok(/Zastaveno/.test(await dlg.locator('[data-project-progress]').innerText()), `${who}: zrušení řekne, kolik je hotovo`);
    await p.screenshot({ path: path.join(S, `${who}-zastaveno.png`) });
    const all = await K.download(p, () => K.press(p, go));
    const f2 = path.join(S, `${who}-vse.zip`);
    fs.writeFileSync(f2, all.bytes);
    const z = zipOf(f2);
    ok(['Přípravek.step', 'Přípravek.stl', 'Přípravek kusovník.csv', 'Deska.step', 'Deska.stl', 'Deska výkres.pdf', 'Čep.step', 'Čep.stl', 'soupis projektu.csv'].every((n) => z[n] > 50) && Object.keys(z).length === 9, `${who}: po pokračování úplný ZIP (${Object.keys(z).join(', ')})`);
    await dlg.locator('[data-project-result]').waitFor();
    ok(!(await dlg.locator('[data-project-progress]').isVisible()), `${who}: průběh po dokončení zmizí`);
    await p.screenshot({ path: path.join(S, `${who}-hotovo.png`) });
    ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();
})();
