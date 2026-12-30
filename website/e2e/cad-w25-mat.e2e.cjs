// Vlna 25, stopa mat (A18, MAT-5) – dialogy Pole (kruhové, lineární), Přesunout / otočit a Rotovat myší i klávesnicí
// (čárka v čísle, Enter, Tab, Esc, osa vybraná klikem). Výsledek GUI se musí shodovat s textovou cestou
// (window.mcad.run): stejný objem, počet těles a obálka. Jen syntetické díly.
// Spuštění: E2E_BASE=http://localhost:3904 node e2e/cad-w25-mat.e2e.cjs <složka>
const { chromium } = require('./lib/ribbon.cjs');
const fs = require('fs');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3904').replace(/\/$/, '');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(BASE + '/cad', { waitUntil: 'networkidle', timeout: 240000 });
  const cont = p.getByText(/Pokračovat v práci/);
  if (await cont.isVisible({ timeout: 6000 }).catch(() => false)) await cont.click();
  await p.waitForFunction(() => !!window.mcad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1000);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  const run = (t) => p.evaluate((t) => window.mcad.run(t), t).then(String);
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(300); };
  const getDoc = () => p.evaluate(() => window.mcad.getDocument());
  const okBtn = () => p.getByRole('button', { name: 'OK', exact: true }).first();
  const tree = (name) => p.locator('aside').first().getByText(name, { exact: true }).first();
  /** objem (přesně), počet těles, platnost a obálka aktivního dílu */
  const shot = async () => {
    await idle();
    const m = await p.evaluate(() => window.mcad.measure('těleso'));
    const st = await run('stav');
    // „Geometrie: platná · 1 těleso“, „Rozměry: 40 × 10 × 20 mm (X 0…40, Y -10…0, Z 0…20)“
    const solids = Number((/Geometrie: [^·\n]*· (\d+) těles/.exec(st) || [])[1]);
    const valid = (/Geometrie: (\S+)/.exec(st) || [])[1];
    const bbox = (/Rozměry: [^\n]*?\(([^)]*)\)/.exec(st) || [])[1];
    return { V: m && m.volume, solids, valid, bbox };
  };
  const same = (g, t) => !!g && !!t && !!g.bbox && Number.isFinite(g.solids) && Number.isFinite(g.V) && Math.abs(g.V - t.V) <= 1e-6 * Math.max(1, Math.abs(t.V)) && g.solids === t.solids && g.bbox === t.bbox;
  const fmt = (r) => `V=${r && r.V && r.V.toFixed(4)} tělesa=${r && r.solids} bbox=${r && r.bbox} valid=${r && r.valid}`;
  const ribbon = async (id) => {
    const btn = p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first();
    await btn.waitFor({ timeout: 20000 });
    const bb = await btn.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(120);
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(900); await idle();
  };
  /** pole formuláře (Num má aria-label = popisek): klik myší, vybrat vše, napsat, zakončit klávesou */
  const typeNum = async (label, text, key) => {
    const inp = p.getByRole('textbox', { name: label, exact: true }).first();
    await inp.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.type(text, { delay: 30 });
    if (key) await p.keyboard.press(key);
    await p.waitForTimeout(700);
  };
  /** tlačítko volby pod popiskem (Seg) – kliknutí myší */
  const seg = async (label, option) => {
    const btn = p.locator('div', { has: p.locator(`> p:text-is("${label}")`) }).getByRole('button', { name: option, exact: true }).first();
    const bb = await btn.boundingBox();
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(500);
  };
  /** OK myší, pokud je formulář ještě otevřený (Enter v poli formulář sám potvrdí) */
  const confirm = async () => { if (await okBtn().isVisible().catch(() => false)) await okBtn().click(); await p.waitForTimeout(800); await idle(); };
  const formOpen = () => okBtn().isVisible().catch(() => false);
  const textPath = async (name, script) => { const log = await run(`nový díl "${name}"\n${script}`); ok(!/(^|\n)✗/.test(log), `${name}: textová cesta bez ✗ (${log.split('\n').filter((l) => /^✗/.test(l)).join(' | ').slice(0, 200)})`); return shot(); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(false, `${name}: výjimka ${String((e && e.message) || e).split('\n')[0].slice(0, 300)}`); await p.screenshot({ path: S + `err-${name}.png` }).catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); } };

  // ── 1. Kruhové pole: Počet Tab, Celkový úhel s čárkou + Enter, osa klikem (Y → Z), OK; pak Esc nic nezmění ──
  await step('pole-kruhove', async () => {
    await run('nový díl "Pole kruhové GUI"\nválec 4 10 v 20 0 0');
    await idle();
    await ribbon('pattern');
    const f0 = (await getDoc()).features.find((f) => f.type === 'pattern');
    ok(!!f0 && f0.kind === 'circular', `kruhové: tlačítko Pole otevřelo formulář kruhového pole (${f0 && f0.kind})`);
    await typeNum('Počet kusů', '4', 'Tab');
    // osa kruhového pole: volby X / Y / Z hned pod „Zadat osu odkazem…“ – klik myší (Y, pak Z)
    for (const ax of ['Y', 'Z']) {
      const btn = p.locator('[data-pattern-axis-ref] + div').getByRole('button', { name: ax, exact: true }).first();
      await btn.scrollIntoViewIfNeeded();
      const bb = await btn.boundingBox();
      await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(600);
      const fa = (await getDoc()).features.find((x) => x.type === 'pattern');
      ok(fa && fa.axis === ax, `kruhové: osa ${ax} vybraná klikem (${fa && fa.axis})`);
    }
    await typeNum('Celkový úhel', '180,0');
    await p.screenshot({ path: S + 'pole-kruhove.png' }).catch(() => {});
    // Enter v poli zapíše hodnotu pole a formulář nechá otevřený (Enter = OK jen mimo textové pole, cad-app onKey)
    await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    const fe = (await getDoc()).features.find((x) => x.type === 'pattern');
    ok((await formOpen()) && fe && fe.angle === 180, `kruhové: Enter v poli zapsal úhel 180 (čárka) a formulář zůstal otevřený (${fe && fe.angle})`);
    await confirm();
    ok(!(await formOpen()), 'kruhové: OK myší formulář zavřel');
    const f = (await getDoc()).features.find((x) => x.type === 'pattern');
    ok(f && f.count === 4 && Math.abs(f.angle - 180) < 1e-9 && f.axis === 'Z', `kruhové: GUI zapsalo počet 4, úhel 180 (čárka), osu Z (${JSON.stringify(f && { count: f.count, angle: f.angle, axis: f.axis })})`);
    const g = await shot();
    const t = await textPath('Pole kruhové text', 'válec 4 10 v 20 0 0\npole kruhové 4 úhel 180 osa Z');
    ok(same(g, t), `kruhové: GUI = text (${fmt(g)} · ${fmt(t)})`);
    ok(g.solids >= 1 && g.valid !== '0', `kruhové: platné těleso (${fmt(g)})`);
    // Esc: rozepsaný počet 9 se nezapíše
    await run('záložka "Pole kruhové GUI"'); await idle();
    await tree('Pole 1').click(); await p.waitForTimeout(1200); await idle();
    await typeNum('Počet kusů', '9', 'Escape');
    await p.waitForTimeout(800);
    await p.keyboard.press('Escape'); await p.waitForTimeout(600); await idle();
    const f2 = (await getDoc()).features.find((x) => x.type === 'pattern');
    ok(f2 && f2.count === 4, `kruhové: Esc v poli Počet kusů nic nezapsal (count=${f2 && f2.count})`);
    const g2 = await shot();
    ok(same(g2, g), `kruhové: po Esc model beze změny (${fmt(g2)})`);
  });

  // ── 2. Lineární pole: druh klikem, Počet Tab, Rozteč 12,5 Enter ──
  await step('pole-linearni', async () => {
    await run('nový díl "Pole lineární GUI"\nválec 4 10');
    await idle();
    await ribbon('pattern');
    await seg('Druh pole', 'Lineární');
    await typeNum('Počet kusů', '3', 'Tab');
    await typeNum('Rozteč', '12,5');
    await p.screenshot({ path: S + 'pole-linearni.png' }).catch(() => {});
    await p.keyboard.press('Enter'); await p.waitForTimeout(800);
    await confirm();
    const f = (await getDoc()).features.find((x) => x.type === 'pattern');
    ok(f && f.kind === 'linear' && f.count === 3 && Math.abs(f.spacing - 12.5) < 1e-9, `lineární: GUI zapsalo 3 × 12,5 (${JSON.stringify(f && { kind: f.kind, count: f.count, spacing: f.spacing, direction: f.direction })})`);
    const g = await shot();
    const t = await textPath('Pole lineární text', 'válec 4 10\npole 3 rozteč 12,5 směr X');
    ok(same(g, t), `lineární: GUI = text (${fmt(g)} · ${fmt(t)})`);
  });

  // ── 3. Přesunout / otočit (těleso): Otočení 90 Tab, osa X klikem, OK = `otočit o 90 kolem X` ──
  await step('otocit-teleso', async () => {
    await run('nový díl "Otočit GUI"\nkvádr 40 20 10');
    await idle();
    await ribbon('transform');
    await typeNum('Otočení', '90', 'Tab');
    await seg('Globální osa otočení', 'X');
    await p.screenshot({ path: S + 'otocit.png' }).catch(() => {});
    await confirm();
    await p.keyboard.press('Escape').catch(() => {}); await idle();
    const f = (await getDoc()).features.find((x) => x.type === 'transform');
    ok(f && f.rotateAngle === 90 && f.rotateAxis === 'X', `otočit: GUI zapsalo 90° kolem X (${JSON.stringify(f && { a: f.rotateAngle, ax: f.rotateAxis })})`);
    const g = await shot();
    const t = await textPath('Otočit text', 'kvádr 40 20 10\notočit o 90 kolem X');
    ok(same(g, t), `otočit: GUI = text (${fmt(g)} · ${fmt(t)})`);
    const t2 = await textPath('Otočit text 2', 'kvádr 40 20 10\notoč těleso o 90° kolem osy X');
    ok(same(t2, t), `otočit: lidský zápis „otoč těleso o 90° kolem osy X“ = kanonický (${fmt(t2)})`);
  });

  // ── 4. Rotovat (profil): úhel s čárkou + Enter, osa – druh ze seznamu, Z klikem ──
  await step('rotovat', async () => {
    await run('nový díl "Rotovat GUI"\nskica XZ: obdélník 10 30 roh 5 0');
    await idle();
    await ribbon('revolve'); await require('./lib/klik.cjs').pickSketches(p);
    await typeNum('Úhel', '270,0', 'Tab');
    await p.locator('label:has(> span:text-is("Osa rotace")) select').first().selectOption('global');
    await p.waitForTimeout(400);
    const zb = p.locator('div.flex.gap-1').getByRole('button', { name: 'Z', exact: true }).first();
    await zb.click(); await p.waitForTimeout(500);
    await p.screenshot({ path: S + 'rotovat.png' }).catch(() => {});
    await confirm();
    const f = (await getDoc()).features.find((x) => x.type === 'revolve');
    ok(f && Math.abs(f.angle - 270) < 1e-9 && f.axisDef && f.axisDef.kind === 'global' && f.axisDef.axis === 'Z', `rotovat: GUI zapsalo 270° kolem globální Z (${JSON.stringify(f && { angle: f.angle, axisDef: f.axisDef })})`);
    const g = await shot();
    const t = await textPath('Rotovat text', 'skica XZ: obdélník 10 30 roh 5 0\nrotovat 270 osa Z');
    ok(same(g, t), `rotovat: GUI = text (${fmt(g)} · ${fmt(t)})`);
    const t2 = await textPath('Rotovat text 2', 'skica XZ: obdélník 10 30 roh 5 0\nrotuj 270° kolem osy Z');
    ok(same(t2, t), `rotovat: lidský zápis „rotuj 270° kolem osy Z“ = kanonický (${fmt(t2)})`);
  });

  // ── 5. Rotací vyříznout (varianta tlačítka Rotovat, vlna 26): operace Odebrat je předvolená ──
  await step('rotaci-vyriznout', async () => {
    const pre = 'kvádr 60 60 20 v -30 -30 0\nskica XZ: obdélník 10 8 roh 5 6';
    await run(`nový díl "Vyříznout GUI"\n${pre}`);
    await idle();
    await ribbon('revolveCut'); await require('./lib/klik.cjs').pickSketches(p);
    await typeNum('Úhel', '360', 'Tab');
    await p.getByRole('combobox', { name: 'Osa rotace' }).first().selectOption('global').catch(async () => p.locator('select').filter({ has: p.locator('option[value="global"]') }).first().selectOption('global'));
    await p.waitForTimeout(400);
    await p.locator('div.flex.gap-1').getByRole('button', { name: 'Z', exact: true }).first().click();
    await confirm();
    const f = (await getDoc()).features.find((x) => x.type === 'revolve');
    ok(f && f.mode === 'cut', `rotací vyříznout: tlačítko předvolilo Odebrat (${f && f.mode})`);
    const g = await shot();
    const t = await textPath('Vyříznout text', `${pre}\nrotovat 360 osa Z odebrat`);
    ok(same(g, t) && t.V < 72000 - 1, `rotací vyříznout: GUI = text (${fmt(g)} · ${fmt(t)})`);
  });

  ok(!errs.length, `bez chyb stránky (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
