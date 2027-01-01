// LT28-20: tentýž předpis dílu a sestavy jako text pro agenta, ale postavený jen myší a klávesnicí – pás, formuláře, skica,
// vložení do sestavy. Žádný textový příkaz se nepouští; řádky předpisu jen říkají, co má člověk naklikat.
// Umí právě to, co používá pole trupu: skica (oblouk, úsečka, čára se zaoblením), vysunutí, rotace, kvádr, válec, pole
// přímé a kruhové, normálie, sestava s podsestavami.
const L = require('./klik.cjs');

const num = (v) => String(v).replace('.', ',');
const wait = (p, ms = 250) => p.waitForTimeout(ms);
/** prvek formuláře podle popisku; kontejner = boční formulář */
const inForm = (p, label) => p.locator('input:visible').and(p.getByLabel(label, { exact: true }));

async function setNumber(p, loc, v) {
  await loc.scrollIntoViewIfNeeded();
  await loc.click({ clickCount: 3 });
  await p.keyboard.type(num(v));
  await p.keyboard.press('Tab');
  await wait(p, 120);
}
/** X / Y / Z: první trojice (poloha) nebo druhá (natočení, směr) */
async function setXyz(p, v, set = 0) {
  const more = p.locator('details:not([open]) > summary:visible').filter({ hasText: 'Přesně' });
  while (await more.count()) { await more.first().click(); await wait(p, 120); }
  for (const [i, k] of ['X', 'Y', 'Z'].entries()) await setNumber(p, inForm(p, k).nth(set), v[i]);
}
async function mode(p, op) {
  if (!op || op === 'přidat') return;
  await L.button(p, { odebrat: 'Odebrat', 'průnik': 'Průnik' }[op]);
}

// ── skica ──
async function typePoints(p, pts) {
  const c = await p.locator('[data-sketch-canvas]').boundingBox();
  await p.mouse.move(c.x + c.width / 2 + 60, c.y + c.height / 2 - 60);
  for (const q of pts) {
    await p.keyboard.type(q.map(num).join(';'));
    await wait(p, 40);
    await p.keyboard.press('Enter');
    await wait(p, 80);
  }
}
async function drawing(p, text) {
  for (const part of text.split(';').map((x) => x.trim()).filter(Boolean)) {
    const w = part.split(/\s+/);
    if (w[0] === 'oblouk') { const n = w.slice(1).map(Number); await L.ribbon(p, 'arc'); await typePoints(p, [[n[0], n[1]], [n[4], n[5]], [n[2], n[3]]]); }
    else if (w[0] === 'úsečka') { const n = w.slice(1).map(Number); await L.ribbon(p, 'line'); await typePoints(p, [[n[0], n[1]], [n[2], n[3]]]); }
    else if (w[0] === 'čára') {
      const pts = [];
      for (let i = 1; i < w.length; i++) {
        if (w[i] === 'uzavřít') continue;
        if (w[i] === 'r') { pts[pts.length - 1].r = Number(w[++i]); continue; }
        pts.push({ at: [Number(w[i]), Number(w[++i])] });
      }
      await L.ribbon(p, 'polyline');
      await typePoints(p, [...pts, pts[0]].map((q) => q.at));
      await p.keyboard.press('Escape');
      const round = pts.filter((q) => q.r);
      if (round.length) {
        const v = await L.sketchView(p);
        await L.ribbon(p, 'fillet');
        // první roh rozloží čáru jedním kliknutím, další rohy = dvě sousední úsečky
        for (const [i, q] of round.entries()) {
          if (!i) await L.sk(p, v, q.at);
          else {
            const k = pts.indexOf(q);
            const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            await L.sk(p, v, mid(pts[(k + pts.length - 1) % pts.length].at, q.at));
            await L.sk(p, v, mid(q.at, pts[(k + 1) % pts.length].at));
          }
          await p.keyboard.press('Control+a');
          await p.keyboard.type(num(q.r));
          await p.keyboard.press('Enter');
          await wait(p, 300);
        }
      }
    } else throw new Error(`skica: neznámý prvek ${w[0]}`);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await wait(p, 120);
  }
}
async function sketch(p, line) {
  const m = /^skica (XY|XZ|YZ)(?: odsazení (-?[\d.]+))?: (.*)$/.exec(line);
  await L.ribbon(p, 'sketch');
  if (m[2]) { await L.menuItem(p, `${m[1]} s odsazením…`); await wait(p, 200); await p.keyboard.type(num(m[2])); await p.keyboard.press('Enter'); } else await L.menuItem(p, new RegExp(`^Rovina ${m[1]}`));
  await p.locator('[data-sketch-canvas]').waitFor();
  await wait(p, 500);
  await drawing(p, m[3]);
  await L.button(p, 'Dokončit skicu');
  await L.idle(p);
}

// ── prvky dílu ──
async function axis(p, a) {
  if (a.length === 1) {
    const s = a[0].replace('-', '');
    if (!a[0].startsWith('-')) return L.button(p, s);
    a = { X: [-1, 0, 0], Y: [0, -1, 0], Z: [0, 0, -1] }[s];
  }
  await p.getByLabel(/^Osa libovolným směrem/).first().click();
  await p.locator('select:visible').filter({ hasText: 'Vektor (čísla)' }).first().selectOption({ label: 'Vektor (čísla)' });
  await wait(p);
  await setXyz(p, a.map(Number), 0);
  return 1;
}
async function feature(p, line) {
  const w = line.split(/\s+/);
  const at = (k) => w.indexOf(k);
  const op = ['odebrat', 'přidat', 'průnik'].find((x) => w.includes(x));
  await L.tab(p, 'Tvorba');
  if (w[0] === 'vysunout') {
    await L.ribbon(p, 'extrude');
    await L.pickSketches(p);
    await L.field(p, 'Vzdálenost', num(w[1]));
    await mode(p, op);
  } else if (w[0] === 'rotovat') {
    await L.ribbon(p, 'revolve');
    await L.pickSketches(p);
    await p.locator('select:visible').filter({ hasText: 'Osa X skici (vodorovná)' }).first().selectOption({ label: 'Osa X skici (vodorovná)' });
  } else if (w[0] === 'kvádr') {
    await L.ribbon(p, 'box');
    await p.getByLabel('Poloha = střed kvádru', { exact: true }).first().uncheck();
    await setXyz(p, w.slice(1, 4));
    await setXyz(p, w.slice(5, 8), 1);
    await mode(p, op);
  } else if (w[0] === 'válec') {
    await L.ribbon(p, 'cylinder');
    await setNumber(p, inForm(p, 'Průměr').first(), w[1]);
    await setNumber(p, inForm(p, 'Výška').first(), w[2]);
    const end = op ? at(op) : w.length;
    const set = await axis(p, w.slice(at('osa') + 1, end));
    await setXyz(p, w.slice(4, 7), set === 1 ? 1 : 0);
    await mode(p, op);
  } else if (w[0] === 'pole') {
    const prev = (await L.last(p))?.type === 'pattern' ? (await L.last(p)).name : null;
    await L.ribbon(p, 'pattern');
    if (prev) {
      // pole z pole: zdrojem je předchozí pole, ne původní prvek
const old = await p.evaluate(() => [...document.querySelectorAll('input[type=checkbox]:checked')].map((e) => e.labels?.[0]?.innerText.trim() ?? '').filter((t) => /^(Válec|Kvádr|Vysunutí|Rotace|Díra) \d+$/.test(t)));
      for (const t of old) await p.getByLabel(t, { exact: true }).last().uncheck();
      await p.getByLabel(prev, { exact: true }).last().check();
      await L.idle(p);
    }
    const round = w[1] === 'kruhové';
    await L.button(p, round ? 'Kruhové' : 'Lineární');
    await setNumber(p, inForm(p, 'Počet kusů').first(), round ? w[2] : w[1]);
    if (round) {
      await setNumber(p, inForm(p, /Celkový úhel/).first(), w[at('úhel') + 1]);
      await L.button(p, w[at('osa') + 1]);
      await setXyz(p, w.slice(at('v') + 1, at('v') + 4));
    } else {
      await setNumber(p, inForm(p, 'Rozteč').first(), w[at('rozteč') + 1]);
      await setXyz(p, { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[w[at('směr') + 1]]);
    }
  } else throw new Error(`neznámý řádek: ${line}`);
  await L.okBtn(p);
}

// ── dokumenty ──
async function rename(p, name) {
  const i = p.getByLabel('Název dokumentu').first();
  if (!(await i.isVisible().catch(() => false))) { await p.locator('[title^="Aktivní dokument"]').first().dblclick(); await wait(p, 200); }
  await i.fill(name);
  await i.press('Enter');
  await wait(p, 200);
}
async function insert(p, name, pos, rot) {
  await L.ribbon(p, 'ins');
  const origin = p.locator('[data-cad-menu]').getByText('Vkládat na počátek sestavy').first();
  const item = p.locator('[data-cad-menu] button').filter({ hasText: new RegExp(`: ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first();
  await origin.waitFor();
  await item.scrollIntoViewIfNeeded();
  await item.click();
  await L.idle(p);
  await setXyz(p, pos, 0);
  if (rot) await setXyz(p, rot, 1);
}

/** naklikat předpis; `log(řádek)` po každém řádku, `onPart(název)` po dokončení dokumentu */
async function klikni(p, text, o = {}) {
  let first = true;
  let asm = false;
  let name = null;
  const done = async () => { if (name && o.onPart) await o.onPart(name); name = null; };
  for (const line of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const q = /^(nový díl|nová sestava|vložit|materiál|číslo|normálie) ?"?([^"]*)"?(.*)$/.exec(line);
    try {
      if (!q) await (line.startsWith('skica') ? (async () => { await L.tab(p, 'Tvorba'); await sketch(p, line); })() : feature(p, line));
      else if (q[1] === 'nový díl' || q[1] === 'nová sestava') {
        await done();
        asm = q[1] === 'nová sestava';
        if (asm || !first) await p.locator(`button[title^="${asm ? 'Nová sestava' : 'Nový díl'}"], button[aria-label^="${asm ? 'Nová sestava' : 'Nový díl'}"]`).first().click();
        first = false;
        await wait(p, 600);
        await rename(p, q[2]);
        name = q[2];
      } else if (q[1] === 'materiál') {
        const [sel, mark] = o.materials[q[2]];
        await p.locator('select:visible').filter({ hasText: 'Ocel (7.85 g/cm³)' }).first().selectOption({ label: sel });
        if (mark) { const i = p.getByLabel(/^Označení materiálu/).first(); await i.fill(mark); await i.press('Enter'); }
        await L.idle(p);
      } else if (q[1] === 'normálie') {
        await done();
        await L.ribbon(p, 'library');
        await wait(p, 500);
        await p.keyboard.type(q[2].replace('podložka M5', 'podložka 5'));
        await wait(p, 700);
        await p.keyboard.press('Enter');
        await wait(p, 500);
        await L.idle(p);
      } else if (q[1] === 'vložit') {
        const n = q[3].match(/-?[\d.]+/g).map(Number);
        await insert(p, q[2], n.slice(0, 3), /otočení/.test(q[3]) ? n.slice(3, 6) : null);
      }
    } catch (e) { throw new Error(`${line.slice(0, 90)} → ${String((e && e.message) || e).slice(0, 400)}`); }
    if (o.log) await o.log(line);
  }
  await done();
}

module.exports = { klikni, drawing, sketch, feature, insert, rename, setXyz };
