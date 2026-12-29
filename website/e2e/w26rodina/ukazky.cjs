// Obrázky rodiny souborů (R26) pro člověka: PC a telefon. Spuštění: E2E_BASE=… node e2e/w26rodina/ukazky.cjs <složka>
const { chromium } = require('playwright');
const { GL, PHONE, ASM, openCad, run, settle, state } = require('./lib.cjs');
const S = process.argv[2].replace(/\/?$/, '/');
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3291';
(async () => {
  const b = await chromium.launch({ args: GL });
  for (const [n, o] of [['pc', { deviceScaleFactor: 2 }], ['telefon', PHONE]]) {
    if (process.argv[3] && process.argv[3] !== n) continue;
    const p = await openCad(b, BASE, { fs: true, ...o });
    const tap = n !== 'pc';
    console.log((await run(p, ASM)).split('\n').filter((l) => /^[✗⚠]/.test(l)).join('\n'));
    await run(p, 'záložka "Deska"\nvýkres A4');
    await p.waitForTimeout(1500);
    if (await p.locator('[data-drawing-workspace]').count()) await settle(p);
    const hit = async (sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (tap) await l.tap(); else await l.click(); };
    await p.screenshot({ path: `${S}${n}-1-vykres.png` });
    await hit('[data-member="pdf"]'); await p.waitForTimeout(9000);
    await hit('[data-member="step"]'); await p.waitForTimeout(6000);
    await p.screenshot({ path: `${S}${n}-2-soubory.png` });
    await p.evaluate(() => { window.__perm = 'prompt'; });
    await hit('[data-member="model"]'); await p.waitForTimeout(1500);
    await run(p, 'kvádr 20 20 30');
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${S}${n}-3-zastarale.png` });
    if (tap) { await hit('[data-family-picker]'); await p.waitForTimeout(600); await p.screenshot({ path: `${S}${n}-4-vyber.png` }); await p.keyboard.press('Escape'); }
    await run(p, 'záložka "Přípravek"'); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${S}${n}-5-sestava.png` });
    if (await p.locator('[data-family-parts]').count()) { await hit('[data-family-parts]'); await p.waitForTimeout(600); await p.screenshot({ path: `${S}${n}-6-dily.png` }); }
    console.log(n, JSON.stringify(await state(p)), p.errs.join('\n'));
    await p.context().close();
  }
  await b.close();
})();
