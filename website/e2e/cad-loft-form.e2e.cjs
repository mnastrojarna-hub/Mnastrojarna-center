// Native loft profile selection and feature form keyboard controls (MCAD-A04/A05).
const assert = require('node:assert/strict');
const { chromium } = require('./lib/ribbon.cjs');

const base = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1430, height: 900 } });
    page.setDefaultTimeout(30_000);
    await page.goto(`${base}/cad`, { timeout: 240_000 });
    await page.waitForFunction(() => window.mcad?.getDocument && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 180_000 });

    const run = (text) => page.evaluate((script) => window.mcad.run(script), text);
    const doc = () => page.evaluate(() => window.mcad.getDocument());
    const noProgress = () => page.waitForFunction(() => !window.mcad.progress());
    const cancel = page.getByRole('button', { name: 'Storno', exact: true });
    const panel = page.locator('aside').filter({ has: cancel });
    const confirm = panel.getByRole('button', { name: 'OK', exact: true });
    const name = panel.getByRole('textbox', { name: 'Název', exact: true });
    const profileRows = panel.getByRole('list', { name: 'Profily (v pořadí)' });
    const rowValues = () => profileRows.getByRole('combobox').evaluateAll((rows) => rows.map((row) => row.value));
    const featureRow = (id) => page.locator(`[data-feature-row="${id}"]`);
    const openLoft = async () => {
      await page.getByRole('button', { name: 'Tvorba', exact: true }).click();
      await page.getByRole('button', { name: 'Šablonovat', exact: true }).click();
      await cancel.waitFor();
    };

    const sections = Array.from({ length: 23 }, (_, index) => `skica XY odsazení ${index + 1}: kružnice 20`);
    await run(['nový díl Řezy', ...sections].join('\n'));
    await noProgress();
    const initial = await doc();
    const ids = initial.features.filter((feature) => feature.type === 'sketch').map((feature) => feature.id);
    assert.equal(ids.length, 23);

    await openLoft();
    assert.deepEqual(await rowValues(), [], 'profily vybírá uživatel (OP28)');
    for (const id of ids.slice(-2)) await panel.locator(`[data-profile-item="${id}"]`).click();
    assert.deepEqual(await rowValues(), ids.slice(-2));
    await panel.getByRole('combobox', { name: '+ Přidat profil', exact: true }).selectOption(ids[20]);
    assert.deepEqual(await rowValues(), [ids[21], ids[22], ids[20]]);
    await panel.getByText('Souvislý rozsah profilů', { exact: true }).click();
    const first = panel.getByRole('combobox', { name: 'První profil', exact: true });
    const last = panel.getByRole('combobox', { name: 'Poslední profil', exact: true });
    const apply = panel.getByRole('button', { name: 'Použít', exact: true });
    assert.equal(await apply.isEnabled(), false);
    await first.selectOption(ids[0]);
    await last.selectOption(ids.at(-1));
    await apply.press('Enter');
    assert.deepEqual(await rowValues(), ids);
    await first.selectOption(ids.at(-1));
    assert.equal(await apply.isEnabled(), false);
    await last.selectOption(ids[0]);
    await apply.click();
    const reversed = [...ids].reverse();
    assert.deepEqual(await rowValues(), reversed);
    await profileRows.getByRole('listitem').nth(1).getByRole('button', { name: 'Posunout nahoru' }).press('Enter');
    [reversed[0], reversed[1]] = [reversed[1], reversed[0]];
    assert.deepEqual(await rowValues(), reversed);
    // Return to the continuous reverse range for a valid saved loft.
    await apply.click();
    await confirm.press('Enter');
    await cancel.waitFor({ state: 'hidden' });
    const loft = (await doc()).features.at(-1);
    assert.equal(loft.type, 'loft');
    assert.deepEqual(loft.sketchIds, [...ids].reverse());
    await featureRow(loft.id).click();
    assert.deepEqual(await rowValues(), loft.sketchIds);
    await profileRows.getByRole('combobox').first().press('Escape');
    await cancel.waitFor({ state: 'hidden' });
    assert.deepEqual((await doc()).features.at(-1), loft);
    console.log('ok: explicit loft selection, both range directions, reorder and persisted profile IDs');

    await openLoft();
    await name.fill('Neuložené šablonování');
    await name.press('Escape');
    await cancel.waitFor({ state: 'hidden' });
    assert.deepEqual((await doc()).features, [...initial.features, loft]);
    await openLoft();
    await cancel.press('Enter');
    await cancel.waitFor({ state: 'hidden' });
    assert.deepEqual((await doc()).features, [...initial.features, loft]);

    await openLoft();
    await panel.getByText('Začátek a konec: šablonování do bodu, okrajové podmínky', { exact: true }).click();
    await panel.getByRole('checkbox', { name: 'Začít v bodě (špička)' }).check();
    await panel.getByRole('button', { name: 'Vyberte bod', exact: true }).click();
    const picking = panel.getByRole('button', { name: /Klikněte v modelu/ });
    await picking.waitFor();
    await name.press('Escape');
    await picking.waitFor({ state: 'hidden' });
    assert.equal(await cancel.isVisible(), true);
    await cancel.press('Escape');
    await cancel.waitFor({ state: 'hidden' });
    assert.deepEqual((await doc()).features, [...initial.features, loft]);
    console.log('ok: Escape with input, select and button focus, active reference cancelled first, Enter activates Storno');

    await run('nový díl "Kruhová žebra"\nválec 40 20\nskica XY odsazení 1: kružnice 5 v 19 0\nskica XY odsazení 19: kružnice 5 v 19 0');
    await openLoft();
    await require('./lib/klik.cjs').pickSketches(page);
    await name.fill('Dvouprofilové žebro');
    // Tab dojde přes výběr skic k prvnímu profilu
    const onFirst = () => profileRows.getByRole('combobox').first().evaluate((field) => field === document.activeElement);
    for (let i = 0; i < 12 && !(await onFirst()); i++) await page.keyboard.press('Tab');
    assert.equal(await onFirst(), true);
    await confirm.press('Enter');
    await cancel.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Pole', exact: true }).click();
    const count = panel.getByRole('textbox', { name: 'Počet kusů', exact: true });
    await count.fill('16');
    await count.press('Enter');
    assert.equal(await cancel.isVisible(), true);
    await confirm.press('Enter');
    await cancel.waitFor({ state: 'hidden' });
    assert.equal((await doc()).features.at(-1).count, 16);
    const status = await page.evaluate(() => window.mcad.status());
    assert.match(status, /, 0 ✗\)/);
    console.log('ok: positive keyboard path through a two-profile loft and a 16-instance circular pattern');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
