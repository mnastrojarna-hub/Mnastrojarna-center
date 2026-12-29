// NA28-05: na každé kartě stojí příkazy od nejpoužívanějšího vlevo (tabulka src/cad/w28nacrt/usage-order.ts); PC i mobil.
// Spuštění: E2E_BASE=http://127.0.0.1:8942 node e2e/cad-w28-poradi.e2e.cjs <složka>
const fs = require('fs'), path = require('path');
const L = require('./lib/klik.cjs');
const { ok, step, S } = L.suite('cad-w28-poradi', process.argv[2]);
const src = fs.readFileSync(path.join(__dirname, '../src/cad/w28nacrt/usage-order.ts'), 'utf8');
const USAGE = Object.fromEntries([...src.matchAll(/^ {2}"?([a-z:-]+)"?: T\(["`]([\s\S]*?)["`]\)/gm)].map((m) => [m[1], m[2].trim().split(/[\s|]+/).map((x) => x.replace('*', ''))]));

(async () => {
  const b = await L.chromium.launch({ args: L.GL });
  for (const k of ['pc', 'tel']) {
    const p = await L.openCad(b, k);
    /** skupiny viditelné lišty: jména tlačítek (skupina variant bez karty) */
    const bar = () => p.evaluate(() => { const s = [...document.querySelectorAll('[data-ribbon-strip]')].filter((e) => e.offsetParent).at(-1); return [...s.querySelectorAll('[data-ribbon-group]')].map((g) => ({ g: g.dataset.ribbonGroup, x: g.getBoundingClientRect().left, c: [...g.querySelectorAll('[data-cmd]')].map((e) => e.dataset.cmd.split('/').pop()) })); });
    const check = async (ctx, name) => {
      await p.waitForTimeout(350);
      const g = await bar(), t = USAGE[ctx], all = g.flatMap((x) => x.c), best = g.map((x) => Math.min(...x.c.map((c) => t.indexOf(c))));
      ok(g.length && all.every((c) => t.includes(c)), `${k} ${name}: každé tlačítko má své místo ${all.filter((c) => !t.includes(c))}`);
      ok(best.every((v, i) => !i || v > best[i - 1]) && g.every((x, i) => !i || x.x > g[i - 1].x), `${k} ${name}: skupiny stojí od nejpoužívanější (${g.map((x) => x.g).join(' · ')})`);
      ok(new Set(g.map((x) => x.g)).size === g.length, `${k} ${name}: žádná skupina není dvakrát`);
      await p.screenshot({ path: `${S}${k}-${ctx.replace(':', '-')}.png` });
    };
    const tab = async (name) => { await L.showBar(p); const l = p.getByRole('button', { name, exact: true }); for (let i = (await l.count()) - 1; i >= 0; i--) if (await l.nth(i).isVisible()) { await L.press(p, l.nth(i)); return; } throw new Error(`karta ${name} není vidět`); };
    await step(`${k}-dil`, p, async () => {
      await L.run(p, 'nový díl "D"\nkvádr 100 60 20\nskica plocha horní: bod 1 1');
      for (const [c, n] of [['create', 'Tvorba'], ['body', 'Tělesa'], ['surface', 'Plochy'], ['sheet', 'Plech'], ['weld', 'Svařence'], ['tools', 'Nástroje'], ['view', 'Zobrazení'], ['drawing', 'Výkres'], ['data', 'Data']]) { await L.tab(p, n); await check(c, n); }
    });
    await step(`${k}-sestava`, p, async () => {
      await L.run(p, 'nová sestava "S"');
      await L.tab(p, 'Sestava'); await check('asm', 'Sestava');
    });
    await step(`${k}-2d`, p, async () => {
      await L.run(p, '2d nový "V"');
      for (const [c, n] of [['home', 'Výkres'], ['draw', 'Kreslení'], ['modify', 'Úpravy'], ['layers', 'Hladiny'], ['annotate', 'Poznámky'], ['blocks', 'Bloky'], ['layout', 'Rozvržení'], ['output', 'Výstup']]) { await tab(n); await check(`draft:${c}`, `2D ${n}`); }
    });
    await p.close();
  }
  await b.close();
})();
