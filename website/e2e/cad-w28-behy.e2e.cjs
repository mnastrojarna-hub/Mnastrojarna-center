// Vlna 28, AU28-01/02/10/11/12/16/17/24/31 v okně: dávka dvou dílů, opakované smazání, ruční kóty ve skriptu, neúplná kontrola kolizí v panelu
// Spuštění: E2E_BASE=http://127.0.0.1:4044 node e2e/cad-w28-behy.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e-w28-behy').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:4044').replace(/\/$/, '');
let good = 0, bad = 0;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (c) good++; else { bad++; process.exitCode = 1; } };
process.on('unhandledRejection', (e) => ok(false, 'nezachycené odmítnutí: ' + (e && e.stack ? e.stack.slice(0, 1200) : e)));
process.on('exit', (code) => console.log(`SOUHRN cad-w28-behy: ${good} ok, ${bad} FAIL, kód ${code}`));
const PART = (n) => `nový díl "${n}"\nkvádr 60 40 10\ndíra 8 skrz v 20 20\nvýkres auto`;

const HEAVY = (k) => `nový díl "Těžký ${k}"\nkvádr ${300 + k} 200 80\ndíra 20 skrz v 30 30\npole 7 rozteč 40 směr X 4 rozteč 35 směr Y\nzaoblit 3 hrany horní\nvýkres auto\nvýkres dokótovat`;
const BALL = 'nový díl "Kulička"\nkoule 5\nmateriál 1.3505\nčíslo "K-04"\nvýkres auto\nvýkres dokótovat';
const NEST = `nový díl "Pouzdro"\nválec 20 25\ndíra 12 skrz v 0 0\nmateriál 1.2842\nnový díl "Kroužek"\nválec 30 5\ndíra 20 skrz v 0 0\nmateriál 1.2842\nnová sestava "Vložka"\nvložit "Pouzdro" ukotvit\nvložit "Kroužek" v 0 0 25\nnová sestava "Blok"\nvložit "Vložka" ukotvit\nnová sestava "Celek"\nvložit "Blok" ukotvit\nvložit "Blok" v 120 0 0\nzáložka "Pouzdro"\nvýkres auto\nzáložka "Vložka"\nvýkres připojit díly\nzavřít záložku "Pouzdro"\nzavřít záložku "Kroužek"\nzáložka "Celek"\nvýkres připojit díly`;

(async () => {
  const br = await chromium.launch();
  const p = await (await br.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
  p.on('pageerror', (e) => ok(false, 'chyba stránky: ' + String(e).slice(0, 300)));
  await p.goto(BASE + '/cad', { waitUntil: 'load' });
  await p.waitForFunction(() => window.mcad && typeof window.mcad.run === 'function', null, { timeout: 180000 });
  const run = (t) => p.evaluate((x) => window.mcad.run(x, { protocol: 'full' }), t).then(String);

  const a = await run(`zakázka začít model "Z"\n${PART('A')}\nvýkres export pdf "a.pdf"\nvýkres tolerance a999 H7\n${PART('B')}\nvýkres export pdf "b.pdf"`);
  fs.writeFileSync(S + 'davka.txt', a);
  const open = (n) => a.split('\n').filter((l) => /drawing\.output-working/.test(l) && l.includes(`"${n}"`) && /není na listu/.test(l)).length;
  ok(open('B') === 0, 'AU28-24 okno: chyba dílu A není otevřeným bodem dílu B');
  ok(/^F pdf "a\.pdf".*own=open/m.test(a) && /^F pdf "b\.pdf".*own=ok/m.test(a), 'AU28-02 okno: stav každého souboru zvlášť: ' + a.split('\n').filter((l) => /^F /.test(l)).join(' | ').slice(0, 300));

  const d = await run('smazat "Díra 2"');
  const e = await run('smazat "Díra 2"');
  ok(!/^✗/m.test(d) && !/^✗/m.test(e) && /už proběhlo/.test(e), 'AU28-17 okno: druhé smazání v dalším běhu není chyba');

  const s = await run(`${PART('C')}\nvýkres kóta šikmo pohled horní 20 20 60 40\nvýkres značka drsnost Ra 1,6 na Ø8\nexport skript "c"`);
  fs.writeFileSync(S + 'skript.txt', s);
  ok(/NENÍ úplná kopie/.test(s) && /drsnost/.test(s), 'AU28-12 okno: nepřenesené položky jmenovitě');

  const o = ['nový díl "Deska"', 'kvádr 200 200 10'];
  const pos = (i) => `${15 + 33 * (i % 6)} ${15 + 33 * Math.floor(i / 6)}`;
  for (let i = 0; i < 36; i++) o.push(`díra 8 skrz v ${pos(i)}`);
  o.push('nový díl "Kolík"', 'válec 7,9 30', 'nová sestava "S"', 'vložit "Deska" ukotvit');
  for (let i = 0; i < 36; i++) o.push(`vložit "Kolík" v ${pos(i)} -5`);
  const k = await run(o.join('\n') + '\nkolize limit 0,01');
  const left = +(/open=(\d+)/.exec(k) || [])[1];
  ok(left > 0 && /NENÍ hotová/.test(k), `AU28-16 okno: neúplná kontrola řekne chybějící dvojice (${left})`);
  // člověk: panel Kolize s neúplnou kontrolou → Pokračovat myší
  await p.keyboard.press('Escape');
  if (!(await p.locator('[data-clash-panel]').isVisible().catch(() => false))) {
    await p.evaluate(() => document.querySelector('[data-console-close]')?.click());
    const con = p.locator('[data-tool="asmClashPanel"], [data-testid="clash-open"]').first();
    if (await con.isVisible().catch(() => false)) await con.click();
  }
  await p.screenshot({ path: S + 'kolize-pred.png' });
  const panel = p.locator('[data-clash-open]').first();
  const seen = await panel.isVisible().catch(() => false);
  ok(seen, 'AU28-16 okno: panel ukazuje pokrytí a nezkontrolované dvojice');
  if (seen) {
    ok(+(await panel.getAttribute('data-clash-open')) === left, 'panel má stejný počet jako text');
    await p.locator('[data-clash-resume]').first().click();
    await p.waitForFunction(() => document.querySelector('[data-clash-open]')?.getAttribute('data-clash-open') === '0', null, { timeout: 120000 });
    ok(true, 'tlačítko Pokračovat dopočítalo zbytek');
    await p.screenshot({ path: S + 'kolize-po.png' });
    ok(/výsledek má všech/.test(await run('kolize seznam bez výsledku')), 'text po pokračování myší: výsledek mají všechny dvojice');
  }

  // AU28-31: list dílu uvnitř otevřené podsestavy se dostane do celku
  const n = await run(`${PART('Čep')}\nnová sestava "Pod"\nvložit "Čep" ukotvit\nnová sestava "Celek"\nvložit "Pod" ukotvit\nzáložka "Čep"\nvýkres list nový "Druhý"\nzáložka "Celek"\nsestava obnovit vše`);
  fs.writeFileSync(S + 'podsestava.txt', n);
  const sheets = await p.evaluate(() => { const d = window.mcad.getDocument?.(); return JSON.stringify(d ?? null).split('"Druhý"').length - 1; });
  ok(!/^✗ .*op\.failed/m.test(n) && sheets > 0, `AU28-31 okno: nový list dílu podsestavy je v celku (${sheets})`);
  const nest = await run(NEST);
  ok(/výkresy vyráběných dílů 1\/2/.test(nest), 'AU28-31 okno: list dílu zavřeného v podsestavě se dostane do celku');

  // AU28-01: dvakrát uložený soubor je v soupisu jednou a nese otisk posledního stažení
  const crypto = require('crypto');
  const saved = [];
  p.on('download', (d) => saved.push(d));
  const twice = JSON.parse(await p.evaluate(() => window.mcad.run('nový díl "M"\nkvádr 30 20 10\nuložit "m.mcad"\ndíra 5 skrz v 10 10\nuložit "m.mcad"', { protocol: 'json' })));
  await p.waitForTimeout(1000);
  const mine = twice.files.filter((f) => f.name === 'm.mcad');
  const shas = [];
  for (const d of saved) shas.push(crypto.createHash('sha256').update(fs.readFileSync(await d.path())).digest('hex'));
  ok(mine.length === 1 && shas.length === 2 && mine[0].sha256 === shas[1], `AU28-01 okno: soupis nese otisk posledního uložení (${shas.length} stažení)`);

  // AU28-10: export malého dílu ve velké zakázce nepřehrává cizí díly
  const t0 = Date.now();
  const big = await run(`zakázka začít model "Velká"\n${[0, 1, 2, 3, 4, 5].map(HEAVY).join('\n')}\n${BALL}`);
  const build = Date.now() - t0;
  const t1 = Date.now();
  const small = await run('záložka "Kulička"\nexport step "kulicka.step"\nvýkres export pdf "kulicka.pdf"');
  const exp = Date.now() - t1;
  fs.writeFileSync(S + 'kulicka.txt', big + '\n=====\n' + small);
  ok(/^F step "kulicka\.step".*check=ok/m.test(small) && /^F pdf "kulicka\.pdf"/m.test(small) && exp < 15000, `AU28-10 okno: export malého dílu ${(exp / 1000).toFixed(1)} s, stavba zakázky ${(build / 1000).toFixed(1)} s`);

  // AU28-11: konzole – klávesnice, hotový soubor je vidět a stažený, zatímco běh počítá dál
  await p.keyboard.press('Control+Shift+K');
  await p.fill('#agent-input', `nový díl "R"\nkvádr 20 20 20\nexport step "r.step"\n${[10, 11, 12].map(HEAVY).join('\n')}`);
  const down = p.waitForEvent('download', { timeout: 60000 }).then((d) => d.suggestedFilename());
  await p.keyboard.press('Control+Enter');
  await p.waitForSelector('[data-run-ready]', { timeout: 60000 });
  const told = await p.locator('[data-run-ready]').innerText();
  const state = await p.locator('[data-run-status]').getAttribute('data-run-status');
  const api = await p.evaluate(() => JSON.stringify(window.mcad.runs().filter((r) => r.ready)));
  await p.screenshot({ path: S + 'hotovo-hned.png' });
  ok(state === 'running' && /r\.step/.test(told) && /check=ok/.test(told), 'AU28-11 okno: konzole hlásí hotový soubor, běh ještě počítá: ' + told.slice(0, 160));
  ok(/r\.step/.test(api), 'AU28-11 okno: totéž vrací window.mcad.runs()');
  ok((await down) === 'r.step', 'AU28-11 okno: soubor je stažený hned');
  await p.waitForSelector('[data-run-status="done"]', { timeout: 180000 });
  ok(await p.locator('[data-run-ready]').count() === 0, 'po běhu platí protokol, průběžná zpráva zmizí');
  await br.close();
})();
