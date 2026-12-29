// Vlna 26 (A0): spolehlivý start výkonových zkoušek. `locator.isVisible({ timeout })` nečeká – parametr timeout Playwright
// ignoruje a vrátí stav hned. Na vytíženém stroji se tlačítko „Pokračovat v práci“ vykreslí o chvíli později, zkouška ho
// přeskočila, úvodní obrazovka zůstala přes 3D okno a otáčení 300 dílů nenakreslilo ani jeden snímek → exit 1.

/** zavře úvodní obrazovku (počká na ni) a počká na jádro OCCT */
async function startCad(p, base, until = 'networkidle') {
  await p.goto(base + '/cad', { waitUntil: until, timeout: 300000 });
  const c = p.getByText('Pokračovat v práci');
  if (await c.waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false)) {
    await c.click();
    await c.waitFor({ state: 'hidden', timeout: 10000 });
  }
  // na telefonu stavový řádek verzi jádra neukazuje – stačí, že se jádro nenačítá a aplikace odpovídá
  await p.waitForFunction(() => (document.body.innerText.includes('OCCT') || (innerWidth < 600 && !!window.mcad)) && !/Načítám jádro|Loading the OpenCascade kernel/.test(document.body.innerText), null, { timeout: 240000 });
}

/** co je ve středu 3D okna – musí to být plátno, jinak myš neotáčí model, ale kliká do okna přes něj */
const canvasOnTop = (p, x, y) => p.evaluate(([a, b]) => {
  const e = document.elementFromPoint(a, b);
  return e ? (e.tagName === 'CANVAS' ? '' : `${e.tagName} ${(e.textContent || '').trim().slice(0, 60)}`) : 'nic';
}, [x, y]);

module.exports = { startCad, canvasOnTop };
