// Vlna 25, kolo 3, stopa a15b – A15 myší (navazuje na cad-w25-a15: náboj, lopatky a pole už tam myší prošly):
//  1) díra Ø8 skrz a její pole 16 přes dialogy pásu (Díra, Pole) = textová cesta (objem, obálka, parametry prvku)
//  2) Hirth: skica textem, Vysunout odebrat a Pole 36 přes dialogy = textová cesta
//  3) výkres: list textem bez kót, kóty tlačítkem „Doplnit vše“ v panelu Kontrola kót = `výkres dokótovat` (n× … rovnoměrně)
//  4) sdílení myší proti MÍSTNÍMU php -S (store.php; /cad/share/ přesměrováno): dialog Sdílet → krátký odkaz →
//     „QR na list výkresu“ → QR odkazu na listu; PDF bez varování
//  5) A21: odkaz na výkres s kótou „?“ otevřený jako příjemce ukáže pruh K POTVRZENÍ
// Nic na skutečné úložiště ani produkci (supabase.co / mnastrojarna.cz se ruší). Syntetická geometrie, neutrální názvy.
// Spuštění: E2E_BASE=http://127.0.0.1:3923 node e2e/cad-w25-a15b.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const S = (process.argv[2] || '/tmp/e2e-w25-a15b').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const info = (m) => console.log('info: ' + m);
const BASE = (process.env.E2E_BASE || 'http://127.0.0.1:3923').replace(/\/$/, '');
const WEB = path.resolve(__dirname, '..');
const SHARE = path.join(WEB, 'public', 'cad', 'share');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
let php = null;
async function startPhp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w25-a15b-'));
  const docroot = path.join(root, 'www');
  fs.mkdirSync(path.join(docroot, 'cad', 'share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(SHARE, f), path.join(docroot, 'cad', 'share', f));
  const port = await freePort();
  const proc = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', docroot], { stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(origin + '/cad/share/?ping')).ok) break; } catch { /* start */ } await sleep(50); }
  return { origin, root, proc };
}
const isShare = (url) => new URL(url).pathname.startsWith('/cad/share/');
const shareReqs = [];
const forward = async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  shareReqs.push(req.method() + ' ' + u.pathname + u.search.slice(0, 40));
  const headers = { ...req.headers() };
  for (const h of ['host', 'content-length', 'connection', 'accept-encoding']) delete headers[h];
  if (headers.origin) headers.origin = php.origin;
  try {
    const res = await fetch(php.origin + u.pathname + u.search, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() || undefined });
    const out = {};
    res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) out[k] = v; });
    await route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
  } catch { await route.abort('failed').catch(() => {}); }
};

(async () => {
  php = await startPhp();
  ok((await (await fetch(php.origin + '/cad/share/?ping')).json()).ok === true, `místní PHP úložiště běží (${php.origin})`);
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const real = [];
  await ctx.route(/supabase\.co|mnastrojarna\.cz/, async (route) => { real.push(route.request().url()); await route.abort(); });
  await ctx.route(isShare, forward);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();

  const run = (t) => p.evaluate((t) => window.mcad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 240000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mcad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const confirm = async () => { if (await okBtn().isVisible().catch(() => false)) await okBtn().click(); await p.waitForTimeout(800); await idle(); };
  const clickAt = async (bb) => { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const ribbon = async (id) => { const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first(); await btn.waitFor({ timeout: 20000 }); await clickAt(await btn.boundingBox()); await p.waitForTimeout(900); await idle(); };
  const typeNum = async (label, text, key, scope) => { const inp = (scope || p).getByRole('textbox', { name: label, exact: true }).first(); await inp.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text, { delay: 30 }); if (key) await p.keyboard.press(key); await p.waitForTimeout(700); };
  const shot = async () => { await idle(); const m = await p.evaluate(() => window.mcad.measure('těleso')); const st = await run('stav'); return { V: m && m.volume, solids: Number((/Geometrie: [^·\n]*· (\d+) těles/.exec(st) || [])[1]), valid: (/Geometrie: (\S+)/.exec(st) || [])[1], bbox: (/Rozměry: [^\n]*?\(([^)]*)\)/.exec(st) || [])[1] }; };
  const same = (g, t) => !!g && !!t && !!g.bbox && Number.isFinite(g.V) && Math.abs(g.V - t.V) <= 1e-6 * Math.max(1, Math.abs(t.V)) && g.solids === t.solids && g.bbox === t.bbox;
  const fmt = (r) => `V=${r && r.V && r.V.toFixed(3)} tělesa=${r && r.solids} bbox=${r && r.bbox}`;
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); } };
  const waitSheet = async () => {
    await p.waitForSelector('[data-drawing-workspace]', { timeout: 180000 });
    await p.waitForFunction(() => !!document.querySelector('[data-sheet] > div svg'), null, { timeout: 180000 });
    await p.waitForFunction(() => !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(2500);
  };
  const closeDrawing = async () => { await p.locator('[data-drawing-workspace] header button', { hasText: /^Zavřít$/ }).first().click().catch(() => {}); await p.waitForTimeout(800); };

  const kolo = fs.readFileSync(path.join(WEB, 'src/cad/w25a15/kolo-text.txt'), 'utf8').split('\n');
  const at = (re) => kolo.findIndex((l) => re.test(l));
  const upto = (re) => kolo.slice(0, at(re)).filter((l) => l.trim() && !l.startsWith('#') && !/^zakázka /.test(l) && !/^nový díl /.test(l));
  const HOLE8 = kolo[at(/^díra 8 /)];
  const HIRTH_SK = kolo[at(/^skica YZ odsazení 25/)];
  const MODEL_BASE = upto(/^díra 8 /); // náboj + lopatky + pole 16
  const MODEL_H = upto(/^skica YZ odsazení 25/); // + díra Ø8 + pole 16
  const MODEL_R = upto(/^díra 6 /); // + Hirth + pole 36
  const MODEL_ALL = upto(/^kontrola přesně/); // + 2× Ø6 ↧10
  ok(!!HOLE8 && !!HIRTH_SK && MODEL_BASE.length >= 7, `z textového skriptu převzat model (${MODEL_ALL.length} řádků)`);

  // ── textová cesta: stavy po krocích (vlastní záložky) ──
  const T = {};
  await step('text', async () => {
    for (const [k, lines] of [['H', MODEL_H], ['R', MODEL_R], ['A', MODEL_ALL]]) { await run(`nový díl "Kolo T${k}"\n${lines.join('\n')}`); T[k] = await shot(); }
    ok(T.A && T.A.solids === 1, `textová cesta: ${fmt(T.A)}`);
  });

  // ═══ 1) díra Ø8 skrz + pole 16 myší ═══
  await step('dira', async () => {
    // integrace kola 3: práce myší uvnitř zakázky – akce GUI se zapisují do deníku (cad/job-gui.ts) → NATIVNÍ + předat HOTOVO
    await run(`zakázka začít model "Kolo GUI"\nnový díl "Kolo GUI"\n${MODEL_BASE.join('\n')}`); await idle();
    await ribbon('hole');
    await p.screenshot({ path: S + 'a15b-dira-dialog.png' }).catch(() => {});
    await typeNum('Průměr', '8', 'Tab');
    // Ukončení jsou tlačítka s obrázkem; u díry je „Skrz vše“ předvolené, klik ho jen potvrdí
    await p.getByRole('button', { name: 'Skrz vše', exact: true }).first().click(); await p.waitForTimeout(500);
    const ex = p.locator('details[data-exact-xyz]').last();
    if (!(await ex.evaluate((d) => d.open).catch(() => false))) await ex.locator('summary').click();
    await p.waitForTimeout(300);
    await typeNum('X', '105,926', 'Tab', ex);
    await typeNum('Y', '21,070', 'Tab', ex);
    await typeNum('Z', '0', 'Tab', ex);
    const flip = p.locator('label', { hasText: 'Vrtat v kladném směru osy' }).locator('input[type=checkbox]').first();
    if (!(await flip.isChecked())) await flip.check();
    await p.screenshot({ path: S + 'a15b-dira-vyplneno.png' }).catch(() => {});
    await confirm();
    const h = (await getDoc()).features.filter((f) => f.type === 'hole').pop();
    ok(h && h.diameter === 8 && h.flip === true && Math.abs(h.position[0] - 105.926) < 1e-9 && Math.abs(h.position[1] - 21.07) < 1e-9 && (h.extent ? h.extent.kind === 'throughAll' : h.depth === 0), `díra myší: Ø8 skrz v [105,926; 21,07; 0] vrtání +Z (${h && JSON.stringify({ d: h.diameter, p: h.position, flip: h.flip, ext: h.extent && h.extent.kind, depth: h.depth })})`);
    await ribbon('pattern');
    await typeNum('Počet kusů', '16', 'Tab');
    const zb = p.locator('[data-pattern-axis-ref] + div').getByRole('button', { name: 'Z', exact: true }).first();
    if (await zb.isVisible().catch(() => false)) { await zb.click(); await p.waitForTimeout(500); }
    await confirm();
    const g = await shot();
    ok(same(g, T.H), `díra Ø8 + pole 16 myší = text (${fmt(g)} · ${fmt(T.H)})`);
  });

  // ═══ 2) Hirth myší: Vysunout odebrat 35 + Pole 36 ═══
  await step('hirth', async () => {
    await run(HIRTH_SK); await idle();
    await ribbon('extrude'); await require('./lib/klik.cjs').pickSketches(p);
    const dist = p.locator('label:has(> span:text-is("Vzdálenost")) input').first();
    await dist.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('35', { delay: 30 }); await p.keyboard.press('Tab'); await p.waitForTimeout(700);
    const cut = p.locator('div:has(> p:text-is("Operace")) button', { hasText: /^Odebrat$/ }).first();
    await cut.scrollIntoViewIfNeeded(); await clickAt(await cut.boundingBox()); await p.waitForTimeout(600);
    await p.screenshot({ path: S + 'a15b-hirth-vysunout.png' }).catch(() => {});
    await confirm();
    const e = (await getDoc()).features.filter((f) => f.type === 'extrude').pop();
    ok(e && e.mode === 'cut', `Hirth: Vysunout myší odebírá (${e && e.mode}, ${e && (e.extent ? JSON.stringify(e.extent) : e.distance)})`);
    await ribbon('pattern');
    await typeNum('Počet kusů', '36', 'Tab');
    const zb = p.locator('[data-pattern-axis-ref] + div').getByRole('button', { name: 'Z', exact: true }).first();
    if (await zb.isVisible().catch(() => false)) { await zb.click(); await p.waitForTimeout(500); }
    await confirm();
    const g = await shot();
    ok(same(g, T.R), `Hirth (drážka + pole 36) myší = text (${fmt(g)} · ${fmt(T.R)})`);
    await run(kolo[at(/^díra 6 /)]); // dvě díry Ø6 ↧10 (dvě polohy) textem
    const g2 = await shot();
    ok(same(g2, T.A), `celé kolo: myš = text (${fmt(g2)} · ${fmt(T.A)})`);
  });

  // ═══ 3) výkres: list bez kót, kóty „Doplnit vše“ v panelu Kontrola kót ═══
  const stText = { s: '' };
  await step('vykres', async () => {
    await run('záložka "Kolo TA"'); await idle();
    stText.s = await run('výkres A0 řez XZ\nvýkres dokótovat\nvýkres stav');
    await closeDrawing();
    await run('záložka "Kolo GUI"'); await idle();
    await run('výkres A0 řez XZ\nkótovat nic\nvýkres');
    await waitSheet();
    const btn = p.getByRole('button', { name: /Kontrola kót – co chybí/ }).first();
    if (await btn.isVisible({ timeout: 20000 }).catch(() => false)) await btn.click();
    await p.locator('[data-dim-check]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
    const all = p.locator('[data-dim-add-all]').first();
    if (await all.isVisible().catch(() => false)) await clickAt(await all.boundingBox());
    await p.waitForFunction(() => document.querySelector('[data-dim-check]')?.getAttribute('data-dim-incomplete') === '0', null, { timeout: 180000 });
    await p.screenshot({ path: S + 'a15b-vykres.png' }).catch(() => {});
    const st = await run('výkres stav');
    fs.writeFileSync(S + 'a15b-vykres-stav-gui.txt', st);
    fs.writeFileSync(S + 'a15b-vykres-stav-text.txt', stText.s);
    const kc = (s) => (/Kontrola kót: velikosti (\d+)\/(\d+) · polohy (\d+)\/(\d+)/.exec(s) || []).slice(1).join(',');
    const vee = 180 - 2 * ((Math.atan2(3, 3) * 180) / Math.PI);
    ok(/16× rovnoměrně/.test(st) && st.includes(`36× V ${vee}° ↧3 rovnoměrně`), 'výkres myší: pole lopatek 16× a drážek Hirth „36× V 90° ↧3 rovnoměrně“');
    const [a, bb] = [kc(st).split(','), kc(stText.s).split(',')];
    ok(a.length === 4 && a[0] === a[1] && a[2] === a[3], `výkres myší: R8 úplné (${kc(st)})`);
    ok(a.join() === bb.join(), `R8 myš = text (${kc(st)} · ${kc(stText.s)})`);
    ok(!/drawing\.dims-incomplete|drawing\.arc-center/.test(st), 'výkres myší: bez dims-incomplete a arc-center');
  });

  // ═══ 3b) předání práce myší: původ NATIVNÍ (přehrání deníku s akcemi GUI) a předat HOTOVO ═══
  await step('predat-mys', async () => {
    await closeDrawing();
    await run('záložka "Kolo GUI"'); await idle();
    // tolerance H7 a poznámka k tvaru lopatek (plochy volného tvaru, R21) – jako v textové cestě; dřív až v kroku sdílení
    await run('výkres tolerance a8 H7\nvýkres poznámka "Tvar lopatek dle 3D modelu"'); await idle();
    const jr = await p.evaluate(() => { const d = window.mcad.getDocument(); return (d && d.job && d.job.journal) || []; });
    fs.writeFileSync(S + 'a15b-mys-denik.txt', jr.map((e) => `${e.gui ? 'GUI ' : '    '}${e.result} ${e.src || e.cmd}`).join('\n'));
    ok(jr.some((e) => e.gui) && jr.some((e) => e.cmd === 'výkres dokótovat'), `myš: deník zakázky nese akce GUI (${jr.filter((e) => e.gui).length} řádků) a „výkres dokótovat“ z tlačítka Doplnit vše`);
    const ov = await run('zakázka ověřit');
    fs.writeFileSync(S + 'a15b-mys-overit.txt', ov);
    ok(/origin=native /.test(ov) && /: NATIVNÍ – ověřeno přehráním/.test(ov), `myš: zakázka ověřit = NATIVNÍ (${(/Původ[^\n]*/.exec(ov) || ['?'])[0].slice(0, 160)}; ${(/přehrání deníku hlásí[^\n]*|kóty výkresu přehrání[^\n]*|geometrie [^\n]*/.exec(ov) || [''])[0].slice(0, 200)})`);
    const pr = await run('předat');
    fs.writeFileSync(S + 'a15b-mys-predat.txt', pr);
    const st = (/PROTOKOL PŘEDÁNÍ \(R24\)[^\n]*– stav ([^\n]+)/.exec(pr) || [])[1] || '?';
    ok(st === 'HOTOVO', `myš: předat – stav ${st}`);
    ok(/Původ: NATIVNÍ/.test(pr), 'myš: protokol předání „Původ: NATIVNÍ“');
    const jl = (/(?:^|\n)(J job=[^\n]*)/.exec(pr) || [])[1] || '';
    ok(/ verified=1 /.test(jl) && / origin=native /.test(jl), `myš: hlavička ${jl.slice(0, 160)}`);
    await run('výkres'); await waitSheet(); // další krok (sdílení) pracuje v otevřeném výkresu
  });

  // ═══ 4) sdílení myší (místní store.php) + QR na list ═══
  let link = '';
  await step('sdileni', async () => {
    const sb = p.locator('[data-drawing-workspace] [data-tip-id="share"] button, [data-drawing-workspace] [data-tip-id="share"]').first();
    await sb.waitFor({ timeout: 20000 });
    await clickAt(await sb.boundingBox());
    const box = p.getByRole('textbox', { name: 'Sdílený odkaz' }).first();
    await box.waitFor({ timeout: 120000 });
    await p.waitForFunction(() => { const i = [...document.querySelectorAll('input,textarea')].find((x) => x.getAttribute('aria-label') === 'Sdílený odkaz'); return !!i && /#/.test(i.value); }, null, { timeout: 120000 });
    link = await box.inputValue();
    ok(link.startsWith(BASE) && link.length < 120, `sdílet myší: krátký odkaz z místního úložiště (${link.length} znaků: ${link.replace(/#.*/, '#…')})`);
    ok(shareReqs.some((r) => /^POST \/cad\/share\//.test(r)), `úložiště = místní php -S (${shareReqs.slice(0, 3).join(' | ')})`);
    const qrb = p.getByRole('button', { name: 'QR na list výkresu' }).first();
    await qrb.waitFor({ timeout: 20000 });
    await qrb.scrollIntoViewIfNeeded();
    await p.screenshot({ path: S + 'a15b-sdilet.png' }).catch(() => {});
    await clickAt(await qrb.boundingBox());
    await p.waitForTimeout(1500); await idle();
    const d = await getDoc();
    const sh = (d.drawings || [])[(d.drawings || []).length - 1] || {};
    const qr = (sh.meta && sh.meta.qr) || null;
    ok(qr && qr.url === link, `„QR na list výkresu“: QR odkazu uložen na listu (${qr && qr.url && qr.url.replace(/#.*/, '#…')})`);
    const openAfterQr = await p.evaluate(() => !!document.querySelector('[data-drawing-workspace]'));
    ok(openAfterQr, 'po „QR na list výkresu“ zůstává výkres otevřený');
    ok(!(await p.getByRole('textbox', { name: 'Sdílený odkaz' }).first().isVisible().catch(() => false)), 'dialog Sdílet se po vložení QR zavřel (odkaz z QR se nezneplatní novým odkazem)');
    await p.waitForTimeout(800);
    if (!(await p.evaluate(() => !!document.querySelector('[data-drawing-workspace]')))) { info('výkres zavřen po zavření dialogu – znovu otevřen příkazem výkres'); await run('výkres'); }
    await waitSheet();
    const html = await p.evaluate(() => document.querySelector('[data-sheet]')?.innerHTML || '');
    ok(/QR · sdílený výkres/.test(html), 'na listu je popisek „QR · sdílený výkres“');
    await p.screenshot({ path: S + 'a15b-list-qr.png' }).catch(() => {});
    const pdf = await run('výkres export pdf');
    fs.writeFileSync(S + 'a15b-pdf.txt', pdf);
    ok(/PDF ověřeno zpětným čtením/.test(pdf) && !/^⚠|^✗/m.test(pdf), 'PDF s QR: ověřeno zpětným čtením, bez ⚠ a ✗');
    const ver = await run(`odkaz ověřit ${link}`);
    fs.writeFileSync(S + 'a15b-overit.txt', ver);
    ok(/odkaz se otevře/.test(ver), `odkaz ověřit (jako příjemce): ${(/odkaz se otevře[^\n]*/.exec(ver) || ['?'])[0].slice(0, 140)}`);
    await closeDrawing();
  });

  // ═══ 5) A21: K POTVRZENÍ na stránce sdíleného odkazu ═══
  await step('k-potvrzeni', async () => {
    const log = await run('nový díl "Deska K"\nkvádr 60 40 10\nvýkres A3 na šířku pohledy přední,horní\nvýkres dokótovat\nkóta a1 doplní zákazník\nsdílet výkres\nodkaz ověřit\nvýkres qr');
    fs.writeFileSync(S + 'a15b-kpotvrzeni.txt', log);
    const url = (/URL: (\S+)/.exec(log) || [])[1] || '';
    ok(url.startsWith(BASE) && url.length < 120, `sdílet výkres s kótou „?“: krátký odkaz (${url.replace(/#.*/, '#…')})`);
    ok(/stav předání: K POTVRZENÍ – kót k potvrzení zákazníkem 1/.test(log), 'odkaz ověřit: stav předání K POTVRZENÍ');
    ok(/QR kód odkazu na listu: verze \d+/.test(log) && !/QR[^\n]*✗/.test(log), 'výkres qr textem: QR odkazu na listu');
    await closeDrawing();
    const q = await ctx.newPage();
    q.on('pageerror', (e) => errs.push('příjemce: ' + e.message));
    await q.goto(url, { waitUntil: 'networkidle', timeout: 240000 });
    const badge = q.locator('[data-handover="k-potvrzeni"]').first();
    await badge.waitFor({ timeout: 240000 });
    const t = await badge.innerText();
    ok(/K POTVRZENÍ · 1× „\?“/.test(t), `stránka odkazu: pruh „${t}“`);
    await q.screenshot({ path: S + 'a15b-prijemce.png' }).catch(() => {});
    await q.close();
  });

  ok(real.length === 0, `nic na skutečné úložiště / produkci (${real.slice(0, 3).join(', ')})`);
  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  try { php.proc.kill(); } catch {}
  try { fs.rmSync(php.root, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.log('FAIL: ' + ((e && e.stack) || e)); process.exitCode = 1; try { php && php.proc.kill(); } catch {} });
