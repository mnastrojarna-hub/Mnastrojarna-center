// E2E: záložky dokumentů na mobilu (vlastní řádek pod lištou, seznam v dolním listu) a výkres, který nezakrývá
// lištu se záložkami (mobil i počítač). Spuštění (produkční server na :3100): node e2e/cad-tabs-mobile.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CAD = (process.env.E2E_BASE || 'http://localhost:3100') + '/cad';
const coreReady = (page) => page.waitForFunction(() => !document.body.innerText.includes('Načítám jádro') && !!document.querySelector('[role=tab]'), null, { timeout: 120000 });
const start = async (page) => {
  const c = page.getByText('Pokračovat v práci');
  if (await c.isVisible({ timeout: 6000 }).catch(() => false)) await c.click();
  await coreReady(page); await page.waitForTimeout(1200);
};
const tabInfo = (page) => page.locator('[role=tab]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: (e.querySelector('input') ? e.querySelector('input').value : e.innerText).replace(/\n|×/g, '').trim(), x: Math.round(r.x), w: Math.round(r.width), y: Math.round(r.y), visible: r.width > 40 && r.right <= window.innerWidth + 1 }; }));

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  // ── mobil ──
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errs = []; m.on('pageerror', (e) => errs.push(e.message));
  await m.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 }); await start(m);
  const tabs = await tabInfo(m);
  ok(tabs.length === 1 && tabs[0].visible && tabs[0].y >= 36, `mobil: záložka je ve vlastním řádku pod lištou a je vidět (${JSON.stringify(tabs)})`);
  ok(!(await m.getByTitle('Nový díl', { exact: true }).isVisible().catch(() => false)), 'mobil: rychlá tlačítka Nový/Otevřít/Uložit jsou skrytá (jsou v nabídce Soubor)');
  await m.getByRole('button', { name: 'Soubor', exact: true }).click();
  await m.getByRole('button', { name: /Příruba DN50/ }).click(); await m.waitForTimeout(3500);
  await m.getByRole('button', { name: 'Soubor', exact: true }).click();
  await m.getByRole('button', { name: /Hřídel s osazením/ }).click(); await m.waitForTimeout(3500);
  await m.getByRole('button', { name: 'Soubor', exact: true }).click();
  await m.getByRole('button', { name: 'Nová sestava', exact: true }).click(); await m.waitForTimeout(1500); // prázdná sestava zůstává jako 3. záložka
  // R26: na telefonu jedna karta (aktivní díl) s počtem, ostatní v seznamu; vedle ní pruh Model → STEP → Výkres → PDF → DXF
  const picker = m.locator('[data-family-picker]').first();
  const active = () => m.locator('[data-active-card]').innerText();
  ok((await picker.getAttribute('data-family-picker')) === '3', `mobil: tlačítko ukazuje 3 otevřené dokumenty (${await picker.getAttribute('data-family-picker')})`);
  ok((await picker.boundingBox()).width > 60, 'mobil: název aktivního dokumentu má čitelnou šířku');
  await m.screenshot({ path: S + 'mobile-tabs.png', clip: { x: 0, y: 0, width: 390, height: 130 } });
  await picker.click(); await m.waitForTimeout(600);
  const item = (re) => m.locator('[data-cad-menu]').getByRole('button', { name: re }).first();
  ok(await item(/Příruba DN50/).isVisible() && await item(/Hřídel s osazením/).isVisible() && await item(/Nová sestava/).isVisible(), 'mobil: seznam otevřených dokumentů ukazuje všechny tři');
  await m.screenshot({ path: S + 'mobile-tabs-list.png' });
  await item(/Příruba DN50/).click(); await m.waitForTimeout(1200);
  ok(/Příruba DN50/.test(await active()), 'mobil: výběr ze seznamu přepne dokument (' + await active() + ')');
  // výkres je člen pruhu, ne další dokument; pruh zůstává vidět
  await m.getByRole('button', { name: 'Soubor', exact: true }).click();
  await m.getByRole('button', { name: /Výkres PDF/ }).click(); await m.waitForTimeout(3000);
  ok((await picker.getAttribute('data-family-picker')) === '3' && await m.locator('[data-member="drawing"][aria-current]').count() === 1, 'mobil: výkres nemá vlastní záložku, v pruhu je aktivní člen Výkres');
  const ws = await m.locator('[data-drawing-workspace]').boundingBox();
  ok(ws && ws.y >= 76, `mobil: okno výkresu začíná pod pruhem (y=${ws && Math.round(ws.y)})`);
  ok(await m.locator('[data-family-phone]').isVisible(), 'mobil: pruh je při otevřeném výkresu vidět');
  await m.screenshot({ path: S + 'mobile-tabs-drawing.png' });
  await m.locator('[data-member="model"]').first().click(); await m.waitForTimeout(1200);
  ok(!(await m.locator('[data-drawing-workspace]').isVisible().catch(() => false)), 'mobil: klepnutí na Model opustí výkres');
  // ── počítač: výkres nezakrývá záložky v hlavičce ──
  const d = await b.newPage({ viewport: { width: 1400, height: 850 } });
  await d.goto(CAD, { waitUntil: 'networkidle', timeout: 180000 }); await start(d);
  ok((await tabInfo(d))[0].y < 36, 'počítač: záložky jsou v horní liště');
  await d.getByRole('button', { name: 'Soubor', exact: true }).click();
  await d.getByRole('button', { name: /Příruba DN50/ }).click(); await d.waitForTimeout(3500);
  await d.getByRole('button', { name: 'Soubor', exact: true }).click();
  await d.getByRole('button', { name: /Výkres PDF/ }).click(); await d.waitForTimeout(3000);
  const wsd = await d.locator('[data-drawing-workspace]').boundingBox();
  ok(wsd && Math.round(wsd.y) >= 76, `počítač: výkres začíná pod lištou a pruhem (y=${wsd && Math.round(wsd.y)})`);
  ok(await d.locator('[role=tablist]').isVisible() && await d.locator('[data-family-strip]').isVisible() && (await tabInfo(d)).length === 1, 'počítač: karta dílu i pruh zůstávají při výkresu vidět');
  await d.locator('[data-member="model"]').first().click(); await d.waitForTimeout(1000);
  ok(!(await d.locator('[data-drawing-workspace]').isVisible().catch(() => false)), 'počítač: Model v pruhu přepne z výkresu na model');
  await d.locator('[data-member="drawing"]').first().click(); await d.waitForTimeout(1000);
  ok(await d.locator('[data-drawing-workspace]').isVisible(), 'počítač: Výkres v pruhu otevře výkres zpět');
  await d.screenshot({ path: S + 'desktop-tabs-drawing.png' });
  ok(errs.length === 0, 'bez JS chyb ' + errs.join(' | '));
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
