// Vlna 27, MG27-06 – výkres velké sestavy SKUTEČNÝM KLIKÁNÍM, PC (1440×900) i telefon (390×844), syntetická sestava 48 podsestav /
// 624 těles / 65 různých dílů:
//   otevření výkresu → průběh s textem → Zrušit → Promítnout znovu → list → Výkres auto → list celý v okně, kusovník po podsestavách;
//   po ručním zvětšení a jiném formátu se list znovu přizpůsobí; stránka při výpočtu reaguje.
// Spuštění: E2E_BASE=http://127.0.0.1:4084 node e2e/cad-w27-velky-vykres.e2e.cjs <složka>   (ONLY=tel …)
const K = require('./lib/klik.cjs');
const { S, ok, step, wants } = K.suite('cad-w27-velky-vykres', process.argv[2]);
const [KINDS, PLATES, PINS, COPIES] = [8, 8, 5, 6];
function script() {
  const L = ['nový díl "Kolík"', 'válec 6 20', 'materiál 1.7131'];
  for (let k = 0; k < KINDS; k++) for (let p = 0; p < PLATES; p++) L.push(`nový díl "Deska ${k + 1}-${p + 1}"`, `kvádr ${100 + 4 * k} ${60 + 3 * p} ${6 + (p % 3)}`, `díra ${8 + p} skrz v 40 30`, 'materiál 1.0570');
  for (let k = 0; k < KINDS; k++) {
    L.push(`nová sestava "Modul ${k + 1}"`);
    for (let p = 0; p < PLATES; p++) L.push(`vložit "Deska ${k + 1}-${p + 1}" ${p ? `v 0 0 ${p * 30}` : 'ukotvit'}`);
    for (let i = 0; i < PINS; i++) L.push(`vložit "Kolík" v ${10 + 18 * i} 10 ${8 + 30 * (i % (PLATES - 1))}`);
  }
  L.push('nová sestava "Hala"');
  for (let k = 0; k < KINDS; k++) for (let c = 0; c < COPIES; c++) L.push(`vložit "Modul ${k + 1}" v ${k * 170} ${c * 130} 0${k + c ? '' : ' ukotvit'}`);
  return L.join('\n');
}
const sheetShown = (p) => p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.body.innerText), null, { timeout: 240000 });
/** celý list (papír) leží v plátně výkresu a využívá ho; u telefonu ho nesmí krýt panel */
const fits = (p) => p.evaluate(() => {
  const c = document.querySelector('[data-sheet]'); const s = [...c.querySelectorAll('svg')].map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const r = c.getBoundingClientRect(); const e = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2);
  return { in: s.left >= r.left - 1 && s.right <= r.right + 1 && s.top >= r.top - 1 && s.bottom <= r.bottom + 1, full: Math.max(s.width / r.width, s.height / r.height), free: c.contains(e), format: c.getAttribute('data-sheet-format') };
});
const panel = async (p) => { const o = p.locator('[data-drawing-panel-open]'); if (p.kind === 'tel' && (await o.isVisible().catch(() => false))) { await K.press(p, o); await p.waitForTimeout(500); } };
const auto = async (p) => {
  await panel(p); const a = p.locator('[data-drawing-auto]').first(); await a.scrollIntoViewIfNeeded(); await K.press(p, a); await p.waitForTimeout(800);
  await p.waitForFunction(() => { const x = document.querySelector('[data-drawing-auto]'); return !x || !x.disabled; }, null, { timeout: 300000 });
  await K.idle(p); await p.waitForTimeout(600); await K.idle(p);
};

async function flow(b, kind) {
  if (!wants(kind)) return;
  const p = await K.openCad(b, kind);
  await step(`${kind}-zrusit`, p, async () => {
    await K.run(p, script());
    await K.tab(p, 'Výkres'); await K.ribbon(p, 'drw');
    await p.evaluate(() => { window.__lag = 0; let l = performance.now(); setInterval(() => { const n = performance.now(); window.__lag = Math.max(window.__lag, n - l); l = n; }, 50); });
    // rychlý stroj: Zrušit hned po prvním kroku s počtem dílů, snímek průběhu až z opakovaného výpočtu
    const label = await p.waitForFunction(() => /^Výkres: .* \d+\/\d+/.exec(document.querySelector('[data-compute-label]')?.textContent || '')?.[0], null, { timeout: 60000, polling: 50 });
    await K.press(p, p.locator('[data-compute-cancel]'));
    ok(true, `${kind}: průběh říká, co se dělá – ${await label.jsonValue()}`);
    const again = p.locator('[data-drawing-again]'); await again.waitFor({ timeout: 15000 });
    ok(!(await p.evaluate(() => window.mncad.progress())), `${kind}: Zrušit výpočet ukončí`);
    ok(/zrušen/i.test(await again.locator('..').innerText()), `${kind}: okno řekne, že je výpočet zrušený`);
    await p.waitForTimeout(500); await p.screenshot({ path: `${S}${kind}-zruseno.png` });
    await K.press(p, again); await p.locator('[data-compute-label]').waitFor({ timeout: 5000 }).catch(() => {}); await p.screenshot({ path: `${S}${kind}-prubeh.png` });
    await sheetShown(p); await K.idle(p); await p.waitForTimeout(600); await K.idle(p);
    const f = await fits(p);
    ok(f.in && f.free, `${kind}: Promítnout znovu nakreslí list a celý se vejde do okna (${f.format})`);
    ok((await K.doc(p)).drawings[0].options.bomLevel === 'subs', `${kind}: první list má kusovník a pozice po podsestavách`);
    const lag = Math.round(await p.evaluate(() => window.__lag));
    ok(lag < 5000, `${kind}: stránka při výpočtu reaguje (nejdelší prodleva ${lag} ms)`);
    await p.screenshot({ path: `${S}${kind}-list.png` });
  });
  await step(`${kind}-auto`, p, async () => {
    const plus = p.locator('[data-drawing-zoom] button').nth(1);
    for (let i = 0; i < 4; i++) await K.press(p, plus);
    ok(!(await fits(p)).in, `${kind}: list je ručně zvětšený přes okraj`);
    await auto(p);
    const f = await fits(p);
    ok(f.in && f.free && f.full > 0.8, `${kind}: po Výkres auto je vidět celý list přes okno (${f.format}, ${Math.round(f.full * 100)} %)`);
    await p.screenshot({ path: `${S}${kind}-auto.png` });
    const st = await K.run(p, 'výkres stav');
    ok(/pozice a kusovník souhlasí: řádků 8, kusů 48/.test(st), `${kind}: pozice = kusovník = model (8 podsestav, 48 kusů)`);
  });
  ok(!p.errs.length, `${kind}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}
(async () => {
  const b = await K.chromium.launch({ args: K.GL });
  for (const k of ['pc', 'tel']) await flow(b, k);
  await b.close();
})();
