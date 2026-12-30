// Vlna 28 (TR28) – ohýbaná trubka klikáním: PC i telefon, syntetická geometrie.
//  body   Klikat body ve 3D: rovina, body, posun šipkou, vlastní poloměr; klik a textový příkaz dají shodné těleso
//  dilna  tabulka ohybů (změna úhlu), sedlový konec, díra, kontrola s radou a zdrojem, CSV, šablona PDF, plášť DXF
//  vykres tabulka trubky na listu, vypnutí v panelu
// Spuštění: E2E_BASE=http://127.0.0.1:<port> node e2e/cad-w28-trubky.e2e.cjs <složka> (ONLY=tel-body jen část)
const K = require('./lib/klik.cjs');
const fs = require('fs');
const { S, ok, step } = K.suite('w28-trubky', process.argv[2]);
const shot = (p, n) => p.screenshot({ path: `${S}${n}.png` });
const data = async (p) => (await K.feats(p)).filter((f) => f.ext === 'tube.bent').pop()?.data;
const hit = async (p, sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await K.press(p, l); await p.waitForTimeout(350); };
const numbers = (path) => path.split(';').map((r) => r.trim().split(/\s+/).slice(0, 3).map(Number));
const openBox = async (p, tag) => { if (!(await p.locator(`[data-tube-box="${tag}"][open]`).count())) await hit(p, `[data-tube-box="${tag}"] > summary`); };
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }, sel);

async function body(p, w) {
  await K.run(p, `nový díl "Trubka ${w}"`);
  await K.tab(p, 'Tvorba');
  await K.ribbon(p, 'tube.bent');
  await p.waitForSelector('[data-tube-form]');
  await K.idle(p);
  ok(await fits(p, '[data-tube-form]'), `${w}: okno trubky se vejde na šířku`);
  await K.field(p, 'Vnější průměr', '20');
  await K.field(p, 'Vnitřní průměr', '16');
  await K.field(p, 'Poloměr ohybu', '42,5');
  await K.idle(p);
  await shot(p, `01-${w}-okno`);
  await hit(p, '[data-tube-draw-start]');
  await p.waitForSelector('[data-tube-draw]');
  ok(await fits(p, '[data-tube-bar]'), `${w}: lišta klikání se vejde na šířku`);
  await hit(p, '[data-tube-clear]');
  await hit(p, '[data-tube-plane="XZ"]');
  const b = await p.locator('[data-tube-draw]').boundingBox();
  const visible = await p.evaluate(([x, y, h]) => { for (let f = h * 0.95; f > 0; f -= 10) if (document.elementFromPoint(x, y + f)?.closest('[data-tube-draw]')) return f / h; return 0; }, [b.x + b.width * 0.3, b.y, b.height]);
  const at = (fx, fy) => K.pressAt(p, b.x + b.width * fx, b.y + b.height * Math.min(visible, 1) * fy);
  await at(0.25, 0.9);
  if (w === 'pc') { await p.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.45); await p.waitForTimeout(200); ok(/\S+ \S+ \S+/.test((await p.getAttribute('[data-tube-hover]', 'data-tube-hover')) || ''), 'pc: u myši jsou souřadnice a délka'); }
  await at(0.25, 0.4);
  if (w !== 'pc') { const h = (await p.locator('[data-tube-bar]').boundingBox()).height; ok(h < 60, `${w}: lišta klikání je na jeden řádek a nezakrývá model (${Math.round(h)} px)`); }
  await shot(p, `02-${w}-klikani`);
  await at(0.75, 0.4);
  await hit(p, '[data-tube-plane="YZ"]');
  await at(0.62, 0.72);
  await K.idle(p);
  const n = Number(await p.getAttribute('[data-tube-points]', 'data-tube-points'));
  ok(n === 4, `${w}: čtyři kliky = čtyři body (${n})`);
  await hit(p, '[data-tube-undo]');
  ok((await p.getAttribute('[data-tube-points]', 'data-tube-points')) === '3', `${w}: Smazat poslední ubere bod`);
  await at(0.62, 0.72);
  await K.idle(p);
  const err = await p.locator('[data-tube-err]').innerText().catch(() => '');
  ok(!err, `${w}: body jdou ohnout ${err}`);
  await shot(p, `03-${w}-nakreslena`);
  await hit(p, '[data-tube-end]');
  let d = await data(p);
  const q = numbers(d.path);
  ok(q.length === 4 && q[0][1] === 0 && q[1][1] === 0 && q[2][1] === 0 && Math.abs(q[3][0] - q[2][0]) < 1e-6 && q[3][1] !== 0, `${w}: tři body v rovině XZ a čtvrtý v YZ (${d.path})`);
  // posun bodu šipkou
  await K.peek(p, true);
  await hit(p, '[data-tube-point="0"]');
  const arrow = p.locator('[data-tvary-handles] [data-handle="Z"]').first();
  if (await arrow.count()) {
    const r = await arrow.boundingBox();
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    if (w === 'pc') { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 15, { steps: 4 }); await p.mouse.move(x, y + 40, { steps: 5 }); await shot(p, `04-${w}-posun`); await p.mouse.up(); }
    else { const c = await p.context().newCDPSession(p); const t = (type, yy) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: yy }] }); await t('touchStart', y); for (let i = 1; i <= 8; i++) { await t('touchMove', y + 5 * i); await p.waitForTimeout(40); } await shot(p, `04-${w}-posun`); await t('touchEnd', y); }
    await K.idle(p);
    const z = numbers((await data(p)).path);
    ok(z[0][2] < q[0][2] && z[0][0] === q[0][0] && JSON.stringify(z.slice(1)) === JSON.stringify(q.slice(1)), `${w}: šipka Z posunula jen bod 1 (${q[0][2]} → ${z[0][2]})`);
  } else ok(false, `${w}: šipka Z u bodu není`);
  await K.peek(p, false);
  await hit(p, '[data-tube-own-r="1"]');
  const own = p.getByLabel('Poloměr ohybu 1', { exact: true }).first();
  if (await own.count()) { await own.fill('35'); await own.press('Enter'); } 
  await K.okBtn(p);
  d = await data(p);
  ok(/r35/.test(d.path.replace(/\s+/g, '')), `${w}: vlastní poloměr ohybu (${d.path})`);
  ok(await K.noErrors(p), `${w}: těleso bez chyb`);
  const v = await K.volume(p);
  const spots = (x) => x.replace(/ r ?/g, ' r');
  // totéž příkazem
  await K.run(p, `nový díl "Trubka ${w} příkaz"`);
  await K.run(p, `trubka ohýbaná 20 16 r 42,5 body ${spots(d.path)}`);
  const d2 = await data(p);
  const v2 = await K.volume(p);
  ok(v > 0 && v === v2 && numbers(d2.path).join() === numbers(d.path).join(), `${w}: klik a příkaz dají shodné těleso (${v} = ${v2} cm³)`);
}

async function dilna(p, w) {
  await K.run(p, `nový díl "Dílna ${w}"`);
  await K.run(p, 'trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 300; 300 250 300');
  await K.run(p, 'materiál S235JR');
  await p.evaluate(() => window.mcad.run('upravit "Ohýbaná trubka" outer=30'));
  await K.idle(p);
  if (w === 'tel') { await K.press(p, p.getByRole('button', { name: 'Správce historie' }).locator('visible=true').first()); await p.waitForTimeout(500); }
  const row = p.getByText('Ohýbaná trubka', { exact: true }).first();
  await row.click({ button: 'right' });
  await K.button(p, 'Upravit parametry');
  await p.waitForSelector('[data-tube-form]');
  // tabulka ohybů
  await K.button(p, 'Tabulka ohybů');
  await p.waitForSelector('[data-tube-lra]');
  await K.field(p, 'Úhel 2', '45');
  await K.idle(p);
  const q = numbers((await data(p)).path);
  const u = [0, 1, 2].map((k) => q[2][k] - q[1][k]); const x = [0, 1, 2].map((k) => q[3][k] - q[2][k]);
  const ang = Math.acos(u.reduce((s, c, k) => s + c * x[k], 0) / Math.hypot(...u) / Math.hypot(...x)) * 180 / Math.PI;
  ok(Math.abs(ang - 45) < 1e-3, `${w}: úhel 45° v tabulce ohybů změnil body (${ang.toFixed(4)}°)`);
  await shot(p, `05-${w}-tabulka`);
  // konec a díra
  await openBox(p, 'ends');
  await p.locator('[data-tube-end-side="b"] select').first().selectOption('cope');
  await p.waitForTimeout(500);
  await openBox(p, 'holes');
  await hit(p, '[data-tube-hole-add]');
  await K.idle(p);
  const d = await data(p);
  ok(d.bEnd === 'cope' && /\d/.test(d.holes || ''), `${w}: sedlový konec a díra (${d.bD}, ${d.holes})`);
  await shot(p, `06-${w}-konce`);
  // kontrola: malý poloměr
  await K.field(p, 'Poloměr ohybu', '50');
  await K.idle(p);
  const warn = p.locator('[data-tube-finding][data-level]').filter({ hasText: 'R50' }).first();
  await warn.scrollIntoViewIfNeeded();
  await K.press(p, warn.locator('summary'));
  ok(/Rada|zvětšit/.test(await warn.innerText()) && /NASA|Machine Design/.test(await warn.innerText()), `${w}: malý poloměr má radu a zdroj`);
  await shot(p, `07-${w}-kontrola`);
  await K.field(p, 'Poloměr ohybu', '90');
  await K.idle(p);
  // výstupy
  await hit(p, '[data-tube-out-open]');
  await p.waitForSelector('[data-tube-table]');
  await p.waitForSelector('[data-pattern-view="ready"]', { timeout: 60000 });
  await p.waitForTimeout(500);
  ok(await fits(p, '[data-shape-window]'), `${w}: okno výstupů se vejde na šířku`);
  await shot(p, `08-${w}-vystupy`);
  const csv = await K.download(p, () => hit(p, '[data-out="csv"]'));
  fs.writeFileSync(S + `${w}-${csv.name}`, csv.bytes);
  ok(csv.bytes.toString('utf8').split('\n').length > 5, `${w}: CSV ohybů (${csv.name})`);
  const pdf = await K.download(p, () => hit(p, '[data-out="pdf"]'));
  fs.writeFileSync(S + `${w}-${pdf.name}`, pdf.bytes);
  ok(pdf.bytes.subarray(0, 5).toString() === '%PDF-', `${w}: šablona konce PDF 1:1`);
  const dxf = await K.download(p, () => hit(p, '[data-out="dxf"]'));
  ok(/OBRYS/.test(dxf.bytes.toString('latin1')), `${w}: plášť DXF (${dxf.name})`);
  await p.keyboard.press('Escape');
  await K.okBtn(p);
  ok(await K.noErrors(p), `${w}: těleso bez chyb`);
}

async function vykres(p, w) {
  await K.run(p, `nový díl "Výkres ${w}"`);
  await K.run(p, 'trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 300; 300 250 300 konec sedlo 48 pod 60 díry 8 100 90 skrz');
  await K.run(p, 'materiál S235JR');
  const out = await K.run(p, 'výkres nový');
  ok(!/neúplné/.test(out), `${w}: list je úplně okótovaný`);
  await p.evaluate(() => window.mcad.run('výkres')).catch(() => {});
  await K.idle(p);
  await p.waitForTimeout(3000);
  await shot(p, `09-${w}-vykres`);
}

(async () => {
  for (const w of ['pc', 'tel']) for (const [n, fn] of [['body', body], ['dilna', dilna], ['vykres', vykres]]) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(`${w}-${n}`)) continue;
    const b = await K.chromium.launch({ args: K.GL });
    const p = await K.openCad(b, w);
    await step(`${w}-${n}`, p, () => fn(p, w));
    ok(!p.errs.length, `${w}-${n}: stránka bez chyb ${p.errs.join(' | ')}`);
    await b.close();
  }
})();
