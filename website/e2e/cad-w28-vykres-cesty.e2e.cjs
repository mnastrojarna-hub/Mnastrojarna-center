/**
 * Vlna 28, AU28-05 až 09, 21 až 23, 25 (úplnost a čitelnost výkresu) dalšími dvěma cestami; textovou hlídá w28hlaseni/vykres-audit.test.ts.
 *  plugin  asistent volá nástroje vzdáleného MCP serveru (kontrola_zapisu → otevrit), člověk odkaz otevře, asistent čte `stav`
 *          a radu z hlášení zkopíruje do dalšího skriptu
 *  pc, tel výkres založený a dokótovaný klepáním: Kontrola kót, Doplnit vše, závorka u nálezu, poznámka, Přepočítat výkres,
 *          „Připojit k …“ u osiřelé kóty, PDF
 * Spuštění: E2E_BASE=http://127.0.0.1:3291 [ONLY=plugin|pc|tel] [E2E_MCP=<server.mjs>] node e2e/cad-w28-vykres-cesty.e2e.cjs <složka>
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const V = require('./lib/vykres27.cjs');
const { S, ok, press, calc, texts, run } = V;
const { startWeb } = require('./lib/uloziste.cjs');
const wants = (n) => !process.env.ONLY || process.env.ONLY.split(',').includes(n);
const part = async (p, n, f) => { try { await f(); } catch (e) { ok(false, `${n}: ${String((e && e.message) || e).split('\n').slice(0, 3).join(' | ').slice(0, 500)}`); await p?.screenshot({ path: `${S}${n.replace(/\W+/g, '-')}-chyba.png` }).catch(() => {}); } };
const WRONG = /dims-incomplete|dim-duplicate|dim-chain-closed|arc-center|notes-sheet|výkres přepočítat/;

const STAMP = 'výkres razítko číslo="T-1" kreslil="AI"';
const AUTO = [STAMP, 'výkres auto', 'výkres stav vše', 'výkres export pdf'];
const PART = (n, l) => [`nový díl "${n}"`, 'materiál C45', ...l];
const OKO = PART('Oko', ['kvádr 70 90 20', 'válec 70 20 v 35 90 0', 'díra 20 skrz v 35 90 20']);
const KOLIK = PART('Kolík', ['válec 8 25', 'závit M8 délka 25']);
const PRIRUBA = PART('Příruba', ['válec 80 30', 'díra 30 skrz v 0 0 30', 'díra závit M6 hloubka 14 v 28 0 30', 'pole kruhové 6 osa Z', 'zkosit 1 hrany horní']);
const DESKA = PART('Deska', ['kvádr 80 60 30', 'díra 10 skrz v 20 20 v 60 40']);
const SIKMY = PART('Kostka', ['kvádr 90 60 40', 'díra závit M14x1.25 hloubka 19 v 45 30 40 směr 0.5 0 -0.8660254']);
const DRAZKA = PART('Hřídel', ['válec 40 120 osa X', 'díra 8 hloubka 15 v 40 0 20', 'kvádr 30 8 8 v 5 -4 14 odebrat']);
const KOULE = PART('Koule', ['koule 5.2']);
const PLATE = PART('Plech', ['kvádr 80 60 20', 'díra 10 skrz v 20 20', 'díra 6 skrz v 60 40']);
const OWN = [STAMP, 'výkres A3 měřítko 1:1 pohledy přední,horní', 'výkres kóta průměr pohled horní střed 20 20', 'výkres tolerance a10 H7', 'výkres kóta vodorovně pohled horní 0 0 20 20'];

async function plugin() {
  const web = await startWeb();
  const b = await V.chromium.launch({ args: V.GL });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w28-vc-'));
  try {
    let bundle = process.env.E2E_MCP;
    if (!bundle) { bundle = path.join(tmp, 'server.mjs'); fs.writeFileSync(bundle, Buffer.from(await (await fetch(`${web.base}/cad/mcp/server.mjs`)).arrayBuffer())); }
    const { makeServer } = await import(pathToFileURL(bundle).href);
    const serve = makeServer({ version: 'e2e', site: web.base, reportUrl: null });
    let id = 0;
    const tool = async (name, args) => {
      const r = await serve(new Request(`${web.base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: { lang: 'cs', ...args } } }) }));
      const j = await r.json();
      if (!j.result) throw new Error(JSON.stringify(j).slice(0, 400));
      return { ...j.result.structuredContent, text: j.result.content.filter((x) => x.type === 'text').map((x) => x.text).join('\n') };
    };
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript((u) => { try { localStorage.setItem('mcad.report.url', u); } catch {} }, `${web.base}/__mcad_report`);
    await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
    await ctx.route('**/__mcad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
    await ctx.route('**/cad/pocitadlo/**', (r) => r.fulfill({ status: 204 }));
    /** celá cesta asistenta: kontrola zápisu → odkaz → člověk otevře → stav; `marks` = poznámky a kóty listů z otevřené záložky */
    const job = async (title, lines) => {
      const script = lines.join('\n');
      const chk = await tool('kontrola_zapisu', { script });
      ok(chk.syntax_ok, `plugin ${title}: kontrola_zapisu bez chyb ${chk.syntax_ok ? '' : chk.text.slice(0, 300)}`);
      const op = await tool('otevrit', { script, title });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
      await p.goto(op.url, { waitUntil: 'load' });
      await p.waitForSelector('[data-script-link="done"][data-script-sent]', { timeout: 420000 });
      const st = await tool('stav', { code: op.code });
      fs.writeFileSync(`${S}plugin-${title}.txt`, st.text);
      const docs = await p.evaluate(() => window.mcad.getDocument());
      await p.screenshot({ path: `${S}plugin-${title}.png` });
      ok(!errs.length, `plugin ${title}: bez chyb stránky ${errs.join(' | ')}`);
      await p.close();
      return { st, text: st.text, good: st.browser_reports?.ok === true, files: (st.browser_reports?.files ?? []).map((f) => f.name ?? f), anns: docs.drawings?.[0]?.annotations ?? [] };
    };
    const fine = (r, n, files = 1) => ok(r.good && !WRONG.test(r.text) && r.files.filter((f) => /\.pdf$/i.test(f)).length === files, `plugin ${n}: výsledek bez nálezu, PDF ${r.files.join(', ')} ${(r.text.split('\n').filter((l) => WRONG.test(l) || /✗/.test(l))[0] ?? '').slice(0, 300)}`);
    const calls = (r) => r.anns.flatMap((a) => (a.type === 'callout' ? a.lines : []));
    await part(null, 'plugin 05', async () => fine(await job('oko', [...OKO, ...AUTO]), '05 oko R35'));
    await part(null, 'plugin 06', async () => { const r = await job('kolik', [...KOLIK, ...AUTO]); fine(r, '06 závit po celé délce'); ok(r.anns.some((a) => a.type === 'dim' && a.prefix === 'M'), 'plugin 06: kóta nese označení M'); });
    await part(null, 'plugin 07', async () => { const r = await job('priruba', [...PRIRUBA, ...AUTO]); fine(r, '07 závity u sraženého čela'); ok(calls(r).some((t) => /^6× M6/.test(t)), `plugin 07: popis 6× M6 (${calls(r).join(' | ')})`); });
    await part(null, 'plugin 08', async () => fine(await job('koule', [...KOULE, STAMP, 'výkres auto', 'výkres poznámka "Pracovní návrh"', 'výkres nový A4', 'výkres auto', 'výkres stav vše', 'výkres export pdf']), '08 a 22: malá koule, dva listy a věta o návrhu'));
    await part(null, 'plugin 21', async () => { const r = await job('deska', [...DESKA, STAMP, 'výkres A3 měřítko 1:1 pohledy přední,horní,spodní', 'výkres dokótovat', 'výkres stav vše', 'výkres export pdf']); fine(r, '21 průchozí díry ve dvou pohledech'); ok(calls(r).filter((t) => /Ø10/.test(t)).join() === '2× Ø10 skrz', `plugin 21: jeden popis 2× Ø10 (${calls(r).join(' | ')})`); });
    await part(null, 'plugin 06 šikmý', async () => {
      const r = await job('sikmy', [...SIKMY, ...AUTO]);
      fine(r, '06 šikmý závit');
      const m = r.anns.filter((a) => a.type === 'callout' && /^M14×1,25/.test(a.lines[0]));
      ok(m.length === 1 && /^aux/.test(m[0].view) && !calls(r).some((t) => /Ø14/.test(t)), `plugin 06: M14×1,25 jednou v pomocném pohledu (${m.map((a) => `${a.view}: ${a.lines[0]}`).join(' | ')})`);
    });
    await part(null, 'plugin drážka', async () => fine(await job('drazka', [...DRAZKA, ...AUTO]), 'drážka vedle příčné díry'));
    await part(null, 'plugin 09', async () => {
      const base = [...PLATE, ...OWN, 'výkres smazat a5', 'smazat "Díra 1"', 'díra 14 skrz v 24 22', 'výkres přepočítat'];
      const r = await job('kota-pred', base);
      const cmds = [...new Map([...r.text.matchAll(/výkres kóta [^;·:│\n]*? místo (a\d+)/g)].reverse().map((m) => [m[1], m[0]])).values()];
      ok(cmds.length === 2, `plugin 09: hlášení nese příkaz k připojení (${cmds.join(' | ')})`);
      const y = await job('kota-po', [...base, ...cmds, 'výkres stav vše']);
      const d = y.anns.find((a) => a.type === 'dim' && a.kind === 'diameter');
      ok(d && d.r === 7 && !!d.tolerance, `plugin 09: po zkopírování příkazu kóta Ø14 s tolerancí (${JSON.stringify(d ?? null).slice(0, 160)})`);
    });
    await part(null, 'plugin 23', async () => {
      const base = [...PLATE, ...OWN, 'výkres stav vše'];
      const r = await job('dvojka-pred', base);
      const t = r.text.split('\n').find((l) => /duplicitní kóta/.test(l)) ?? '';
      const cmd = /výkres (?:smazat|upravit) a\d+(?: pomocná=ano)?/.exec(t)?.[0];
      ok(/a\d+ .*\[pohled horní\]/.test(t) && cmd, `plugin 23: nález má číslo, pohled a příkaz (${t.slice(0, 220)})`);
      const y = await job('dvojka-po', [...PLATE, ...OWN, cmd, 'výkres stav vše']);
      ok(!/dim-duplicate|duplicitní kóta/.test(y.text), 'plugin 23: příkaz z hlášení duplicitu odstranil');
    });
    await part(null, 'plugin 25', async () => {
      const r = await job('poznamka', [...PLATE, STAMP, 'výkres auto', 'výkres poznámka "Odmastit"', 'výkres poznámka "Konzervovat olejem"']);
      ok(/nahrazuje „Odmastit“.*výkres poznámka přidat "Odmastit"/.test(r.text), 'plugin 25: přepsaná poznámka se ohlásí i s příkazem');
    });
  } finally { await b.close(); web.stop(); fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** tlačítko panelu výkresu podle textu; na telefonu se panel nejdřív otevře */
const panel = async (p, tap) => { if (!(await p.locator('[data-drawing-panel]').isVisible().catch(() => false))) await press(p, '[data-drawing-panel-open], [data-panel-open]', tap); };
const btn = (p, re, tap) => panel(p, tap).then(async () => { const l = p.locator('[data-drawing-panel]').getByRole('button', { name: re }).first(); await l.scrollIntoViewIfNeeded(); await (tap ? l.tap() : l.click()); await p.waitForTimeout(400); });
/** doběhnutí příkazu z tlačítka */
const idle = async (p) => { await p.waitForTimeout(600); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 180000 }); await V.settle(p); };
const sheetAnns = (p) => p.evaluate(() => window.mcad.getDocument().drawings?.at(-1)?.annotations ?? []);

/** PDF tlačítkem výkresu; vrátí název a velikost */
const pdf = async (p, tap) => {
  const w = p.waitForEvent('download', { timeout: 120000 });
  const l = p.locator('[data-drawing-workspace]').getByRole('button', { name: /^(Uložit |Export )?PDF/ }).first();
  await l.scrollIntoViewIfNeeded(); await (tap ? l.tap() : l.click());
  const d = await w;
  return { name: d.suggestedFilename(), size: fs.statSync(await d.path()).size };
};

async function windowPath(b, name, opts, tap) {
  const p = await V.openCad(b, opts);
  const check = async () => { await panel(p, tap); if (!(await p.locator('[data-dim-check]').count())) await btn(p, /^Kontrola kót – co chybí$/, tap); await p.locator('[data-dim-check]').waitFor(); };
  const miss = () => p.locator('[data-dim-check]').getAttribute('data-dim-incomplete');
  /** nový výkres, doplnění kót, nic nechybí a nic není dvakrát */
  const draw = async (n, lines, auto) => {
    await run(p, lines.join('\n'));
    await V.newDrawing(p, tap);
    if (auto) { await panel(p, tap); await btn(p, /^Výkres auto$/, tap); await idle(p); }
    await calc(p);
    await check();
    for (let i = 0; i < 3 && (await miss()) === '1'; i++) { await btn(p, /^Doplnit vše/, tap); await calc(p); }
    const t = await p.locator('[data-dim-check]').innerText();
    ok((await miss()) === '0', `${name} ${n}: nic nechybí (${t.split('\n').slice(0, 3).join(' | ')})`);
    ok(!/uzavřený řetěz|duplicit/i.test((await p.locator('[data-dim-rule]').allInnerTexts()).join(' ')), `${name} ${n}: bez dvojích kót ${(await p.locator('[data-dim-rule]').allInnerTexts()).join(' | ').slice(0, 300)}`);
    await V.shot(p, `${name}-${n}`);
  };
  await part(p, `${name} 05`, () => draw('05-oko', OKO));
  await part(p, `${name} 06`, async () => { await draw('06-zavit', KOLIK, true); ok((await texts(p)).some((t) => /^M8/.test(t)), `${name} 06: na listu je M8`); });
  await part(p, `${name} 07`, async () => { await draw('07-priruba', PRIRUBA, true); ok((await texts(p)).some((t) => /^6× M6/.test(t)), `${name} 07: na listu je 6× M6`); });
  await part(p, `${name} 06 šikmý`, async () => {
    await draw('06-sikmy', SIKMY, true);
    const m = (await sheetAnns(p)).filter((a) => a.type === 'callout' && /^M14×1,25/.test(a.lines[0]));
    ok(m.length === 1 && /^aux/.test(m[0].view) && !(await texts(p)).some((t) => /Ø14/.test(t)), `${name} 06: M14×1,25 jednou v pomocném pohledu (${m.map((a) => `${a.view}: ${a.lines[0]}`).join(' | ')})`);
  });
  await part(p, `${name} drážka`, () => draw('drazka', DRAZKA, true));
  await part(p, `${name} 21`, async () => {
    await draw('21-deska', DESKA);
    const one = async (n) => { const t = (await texts(p)).filter((x) => /Ø10/.test(x)); ok(t.length === 1 && /^2×/.test(t[0]), `${name} 21${n}: jeden popis 2× Ø10 (${t.join(' | ')})`); };
    await one('');
    // přidaný pohled zespodu ukazuje tytéž průchozí díry – popis se nezdvojí a nic nezačne chybět
    await panel(p, tap);
    const v = p.locator('[data-view-toggle="bottom"]').first();
    await v.scrollIntoViewIfNeeded();
    await (tap ? v.tap() : v.click());
    await calc(p);
    await check();
    for (let i = 0; i < 3 && (await miss()) === '1'; i++) { await btn(p, /^Doplnit vše/, tap); await calc(p); }
    ok((await p.evaluate(() => window.mcad.getDocument().drawings.at(-1).options.views?.bottom)) === true && (await miss()) === '0', `${name} 21 zespodu: pohled přidaný, nic nechybí`);
    await one(' zespodu');
    await V.shot(p, `${name}-21-zespodu`);
  });
  // 08, 22: malá koule s poznámkou napsanou do pole v panelu
  const noteField = () => p.locator('[data-drawing-panel] input[placeholder^="např. Nekótované"]').first();
  const note = async (t) => { await panel(p, tap); await noteField().scrollIntoViewIfNeeded(); await noteField().fill(t); await noteField().press('Enter'); await noteField().blur(); await calc(p); };
  await part(p, `${name} 08`, async () => {
    await draw('08-koule', KOULE);
    await note('Tolerance jsou návrhový odhad');
    ok((await texts(p)).some((t) => /Tolerance jsou návrhový odhad/.test(t)), `${name} 08, 22: věta o odhadu je na listu`);
    const f = await pdf(p, tap);
    ok(/\.pdf$/i.test(f.name) && f.size > 5000, `${name} 08, 22: PDF koule s poznámkou se uložilo (${f.name}, ${f.size} B)`);
  });
  // 25: poznámku z okna přepíše příkaz – text řekne, co přepsal, a vrácení se ukáže v poli i na listu
  await part(p, `${name} 25`, async () => {
    await run(p, [...PLATE, 'výkres A3 měřítko 1:1 pohledy přední,horní'].join('\n'));
    await V.settle(p);
    await note('Odmastit');
    const t = await run(p, 'výkres poznámka "Konzervovat olejem"');
    const back = /výkres poznámka přidat "Odmastit"/.exec(t)?.[0];
    ok(back, `${name} 25: přepsání se ohlásí i s příkazem (${t.replace(/\s+/g, ' ').slice(0, 260)})`);
    if (back) await run(p, back);
    await calc(p);
    const l = (await texts(p)).join(' ');
    ok(/Konzervovat olejem/.test(l) && /Odmastit/.test(l), `${name} 25: příkaz vrátil původní poznámku k nové`);
  });
  await part(p, `${name} 23`, async () => {
    await run(p, [...PLATE, ...OWN].join('\n'));
    await V.settle(p);
    await check();
    const rules = async () => (await p.locator('[data-dim-rules]').innerText()).replace(/\s+/g, ' ');
    const t = await rules();
    ok(/duplicitní kóta/.test(t) && /a5 .*a10 .*\[pohled horní\]/.test(t), `${name} 23: nález má čísla kót a pohled (${t.slice(0, 260)})`);
    await V.shot(p, `${name}-23-nalez`);
    const drop = (await p.locator('[data-dim-rule-drop]').first().innerText()).trim();
    ok(drop === 'Odebrat a5', `${name} 23: tlačítko má totéž číslo jako nález (${drop})`);
    await press(p, '[data-dim-rule-drop]', tap);
    await calc(p);
    const l = (await texts(p)).filter((x) => /Ø10/.test(x));
    ok(!/duplicitní/.test(await rules()) && l.length === 1 && /H7/.test(l[0]), `${name} 23: „Odebrat a5“ nechalo jedinou kótu Ø10 H7 (${l.join(' | ')})`);
  });
  await part(p, `${name} 09`, async () => {
    await run(p, [...PLATE, ...OWN, 'výkres smazat a5'].join('\n'));
    await V.settle(p);
    await run(p, 'smazat "Díra 1"\ndíra 14 skrz v 24 22');
    await calc(p);
    const rc = p.locator('[data-drawing-recompute], [data-stale-recompute]').filter({ visible: true }).first();
    await rc.waitFor();
    if (tap) await rc.tap(); else await rc.click();
    await calc(p);
    const strip = p.locator('[data-drawing-orphans]');
    await strip.waitFor();
    ok((await strip.getAttribute('data-drawing-orphans')) === '2' && (await p.locator('[data-orphan-offer]').count()) === 2, `${name} 09: dvě osiřelé kóty, obě s tlačítkem (${(await strip.innerText()).replace(/\s+/g, ' ').slice(0, 300)})`);
    const fit = await p.evaluate(() => [...document.querySelectorAll('[data-orphan-offer]')].map((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 28; }));
    ok(fit.every(Boolean), `${name} 09: tlačítka jsou celá na obrazovce`);
    await V.shot(p, `${name}-09-pred`);
    for (let i = 0; i < 2; i++) { await press(p, '[data-orphan-offer]', tap); await calc(p); }
    ok(!(await strip.count()), `${name} 09: po klepnutí na „Připojit k …“ nezbyla osiřelá kóta`);
    const l = await texts(p);
    ok(l.some((t) => /Ø14/.test(t)) && l.some((t) => /H7/.test(t)), `${name} 09: na listu Ø14 s tolerancí H7`);
    await p.waitForTimeout(800);
    const d = (await sheetAnns(p)).filter((a) => a.type === 'dim' && a.kind === 'diameter');
    ok(d.length === 1 && d[0].r === 7 && !!d[0].tolerance && !d[0].text, `${name} 09: kóta má hodnotu z modelu a toleranci (${JSON.stringify(d).slice(0, 200)})`);
    await V.shot(p, `${name}-09-po`);
  });
  ok(!p.errs.length, `${name}: bez chyb stránky ${p.errs.join(' | ')}`);
  await p.context().close();
}

(async () => {
  if (wants('plugin')) await plugin().catch((e) => ok(false, `plugin: ${String(e).slice(0, 500)}`));
  const b = await V.chromium.launch({ args: V.GL });
  for (const [n, o, t] of [['pc', {}, false], ['tel', V.PHONE, true]]) if (wants(n)) await windowPath(b, n, o, t).catch((e) => ok(false, `${n}: ${String(e).slice(0, 500)}`));
  await b.close();
  console.log(V.failed() ? `NEPROŠLO ${V.failed()}` : 'VŠE OK');
})();
