// Vlna 27, doplňky výkresu z modelu 1–3 jen klikáním (PC 1500×950, telefon 390×844):
//  01 skryté a tečné hrany jednoho pohledu a pro všechny pohledy
//  02 vynesený a sklopený průřez: nástroj, místo řezu, druh, tažení, smazání
//  03 vzhled kót: písmo, zakončení, uložení jako výchozí, nový list, soubor ven a zpět, chybný soubor
// Spuštění: E2E_BASE=http://127.0.0.1:3261 website/scripts/zkouska.sh node e2e/cad-w27-vykres-doplnky.e2e.cjs <složka>
const fs = require('fs');
const { chromium, S, GL, ok, PHONE, openCad, run, texts, newDrawing, press, calc, at, click, views, shot, win, fill, close, failed } = require('./lib/vykres27.cjs');
const DIL = ['nový díl "Víko"', 'kvádr 90 60 30', 'zaoblit 6 hrany horní', 'díra 14 skrz v 25 20', 'materiál 1.0570'].join('\n');

const dashed = (p) => p.evaluate(() => document.querySelectorAll('[data-sheet] div > svg [stroke-dasharray="3 1.2"], [data-sheet] div > svg [stroke-dasharray]').length);
const sizes = (p) => p.evaluate(() => [...new Set([...document.querySelectorAll('[data-sheet] div > svg text')].map((t) => Number(t.getAttribute('font-size'))))]);

async function flow(b, name, o, tap) {
  const p = await openCad(b, o);
  await run(p, DIL);
  await newDrawing(p, tap);
  const part = async (id, fn) => {
    try { await fn(); } catch (e) {
      ok(false, `${name} ${id}: ${String(e).slice(0, 400)}`);
      await shot(p, `${name}-${id}-chyba`);
      if (await p.locator('[data-drawing-workspace]').count()) await close(p, tap).catch(() => {});
    }
  };
  await part('01', async () => {
    const n0 = await dashed(p);
    await click(p, 'front', 0.5, 0.35, tap);
    ok(await win(p, 'front'), `${name}: klik na pohled otevřel jeho okno`);
    await press(p, '[data-dw-volba="view-hidden"] [data-v="on"]', tap); await calc(p);
    const n1 = await dashed(p);
    ok(n1 > n0, `${name}: skryté hrany jen v jednom pohledu (čárkovaných ${n0} → ${n1})`);
    await press(p, '[data-dw-volba="view-tangent"] button >> nth=2', tap); await calc(p);
    await shot(p, name + '-01-hrany');
    await press(p, '[data-dw-act="edges-all"]', tap); await calc(p);
    const n2 = await dashed(p);
    ok(n2 > n1, `${name}: hrany stejně ve všech pohledech (${n1} → ${n2})`);
    await close(p, tap);
  });
  await part('02', async () => {
    await press(p, '[data-view-tool="removed"]', tap);
    await click(p, 'front', 0.3, 0.5, tap); await click(p, 'front', 0.3, 0.5, tap);
    await calc(p);
    ok(await win(p, 'cut:B') && (await texts(p)).some((t) => /B.B/.test(t)), `${name}: vynesený průřez B–B dvěma kliky a jeho okno`);
    await fill(p, '[data-dw-num="cut-at"]', '62,5'); await calc(p);
    ok(/62[,.]5/.test(await p.locator('[data-dw-num="cut-at"]').inputValue()), `${name}: místo řezu s desetinnou čárkou`);
    await fill(p, '[data-dw-num="cut-at"]', '400'); await calc(p);
    ok((await texts(p)).some((t) => /B.B/.test(t)) && await win(p, 'cut:B'), `${name}: místo řezu mimo díl se nepřijme, průřez zůstal`);
    await fill(p, '[data-dw-num="cut-at"]', '30,5'); await calc(p);
    await shot(p, name + '-02-vyneseny');
    await press(p, '[data-dw-volba="cut-form"] [data-v="revolved"]', tap); await calc(p);
    ok(!(await texts(p)).some((t) => /B.B/.test(t)), `${name}: přepnuto na sklopený průřez v pohledu`);
    if (!tap) {
      const v0 = await p.locator('[data-dw-num="cut-at"]').inputValue();
      const v = (await views(p)).find((x) => x.key === 'front');
      const a = await at(p, 'front', (Number(v0.replace(',', '.')) - v.x0) / v.w, 0.5);
      await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 20, a[1], { steps: 4 }); await p.mouse.move(a[0] + 45, a[1], { steps: 4 }); await p.mouse.up();
      await calc(p);
      const v1 = await p.locator('[data-dw-num="cut-at"]').inputValue();
      ok(Number(v1.replace(',', '.')) > Number(v0.replace(',', '.')) + 3, `${name}: sklopený průřez posunutý tažením (${v0} → ${v1})`);
    }
    await shot(p, name + '-02-sklopeny');
    await press(p, '[data-dw-act="remove"], [data-dw-act="hide"]', tap); await calc(p);
    ok(!(await p.locator('[data-dw-win^="cut:"]').count()), `${name}: průřez smazaný z okna`);
    await close(p, tap);
  });
  await part('03', async () => {
    await press(p, '[data-dw="dimlook"]', tap);
    ok(await win(p, 'dim-look'), `${name}: okno Vzhled kót`);
    await fill(p, '[data-dw-num="look-text"]', '5,5');
    await press(p, '[data-dw-volba="look-arrow"] [data-v="slash"]', tap); await calc(p);
    ok((await sizes(p)).includes(5.5), `${name}: kóty listu mají písmo 5,5`);
    await p.locator('[data-dim-look-preview]').scrollIntoViewIfNeeded(); await shot(p, name + '-03-vzhled');
    const pre = await p.locator('[data-dim-look-preview]').evaluate((e) => [...e.querySelectorAll('text')].map((t) => t.textContent).join(' '));
    ok(!/NaN/.test(await p.locator('[data-dim-look-preview]').innerHTML()) && /46/.test(pre) && /16 ±0[,.]1/.test(pre) && /Ø8[,.]5/.test(pre), `${name}: náhled ukazuje kóty (${pre.replace(/\s+/g, ' ')})`);
    await fill(p, '[data-dw-num="look-text"]', '50');
    ok(await p.locator('[data-dw-win] [role="alert"]').isVisible(), `${name}: nesmyslná velikost písma je odmítnutá s mezemi`);
    await fill(p, '[data-dw-num="look-text"]', '5,5');
    await p.locator('[data-dw-look="name"]').fill('Firma');
    await p.locator('[data-dw-look="def"]').check();
    await press(p, '[data-dw-look="save"]', tap);
    ok(await p.locator('[data-dw-look="use"]').inputValue() === 'Firma', `${name}: styl uložený a vybraný`);
    const [dl] = await Promise.all([p.waitForEvent('download'), press(p, '[data-dw-act="look-export"]', tap)]);
    const f = S + name + '-' + dl.suggestedFilename();
    await dl.saveAs(f);
    ok(/kotstyl\.json$/.test(f) && JSON.parse(fs.readFileSync(f, 'utf8')).look.text === 5.5, `${name}: styl v souboru ${dl.suggestedFilename()}`);
    await p.locator('[data-dw-look="use"]').selectOption(''); await calc(p);
    ok(!(await sizes(p)).includes(5.5), `${name}: styl podle norem vrátil písmo 3,5`);
    fs.writeFileSync(S + 'jiny.json', '{"app":"jine"}');
    await p.locator('[data-dw-look="file"]').setInputFiles(S + 'jiny.json');
    await p.waitForTimeout(400);
    ok(await p.locator('[data-dw-win] [role="alert"]').isVisible(), `${name}: cizí soubor je odmítnutý`);
    await p.locator('[data-dw-look="file"]').setInputFiles(f);
    await calc(p);
    ok((await sizes(p)).includes(5.5), `${name}: styl načtený ze souboru platí na listu`);
    await close(p, tap);
    const st = String(await run(p, 'výkres list přidat\nvýkres styl kót'));
    ok(/Firma/.test(st) && /5[,.]5/.test(st), `${name}: nový list převzal výchozí styl firmy`);
  });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  const b = await chromium.launch({ args: GL });
  const only = process.env.ONLY;
  if (only !== 'tel') await flow(b, 'PC', {}, false);
  if (only !== 'pc') await flow(b, 'telefon', PHONE, true);
  await b.close();
  console.log(failed() ? 'NEPROŠLO' : 'VŠE OK');
})();
