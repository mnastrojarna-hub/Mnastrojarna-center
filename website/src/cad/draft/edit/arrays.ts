/**
 * BALÍK 1 (edit) – POLE (obdélníkové, polární i po dráze – kopie nebo asociativní vložení, QA3-U77), ROZDĚLIT (DIVIDE) a ROZMĚŘIT (MEASURE):
 * body nebo bloky v rovnoměrných délkových odstupech po objektu.
 */
import { tr } from "../../i18n";
import { kw, registerCommand, type CmdCtx, type CmdGen, type Input, type Prompt } from "../commands";
import { add, angleOf, boxUnion, deg, emptyBox, isEmptyBox, mul, rad, xfMove, xfRotate, type Affine } from "../geom";
import { entityBox, kindOf } from "../kinds";
import type { DraftBlock, DraftEntity, NewEntity, Vec2 } from "../model";
import type { DInsert, DInsertArr } from "../layout/types";
import { attribsFor, blockAttDefs, findBlock } from "../layout/blocks";
import { nearEnd } from "./cut";
import { editCurve, type EC } from "./param";
import { arrItem, pathStations, pathXfs, polarItems, polarXfs } from "../layout/insert-arr";
import { doneSel, editState, EK, entityAfterSelect, kc, nothing, pickObjects, transformIds, unlocked, askKw } from "./shared";

/** obálka výběru */
function selBox(c: CmdCtx, ids: string[]) {
  let b = emptyBox();
  for (const id of ids) {
    const e = c.tx.get(id);
    const eb = e && entityBox(e, kc(c));
    if (eb) b = boxUnion(b, eb);
  }
  return isEmptyBox(b) ? null : b;
}

/** kopie výběru pro každou transformaci (vynechá identitu) */
function copies(c: CmdCtx, ids: string[], xfs: Affine[]): number {
  let n = 0;
  for (const m of xfs) n += transformIds(c, ids, m, true).length;
  return n;
}

// ---------------------------------------------------------------- obdélníkové

/** transformace obdélníkového pole (bez položky 0,0) */
export function rectXfs(cols: number, rows: number, dx: number, dy: number, angDeg = 0): Affine[] {
  const out: Affine[] = [];
  const a = rad(angDeg);
  const u: Vec2 = [Math.cos(a), Math.sin(a)];
  const v: Vec2 = [-Math.sin(a), Math.cos(a)];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (!i && !j) continue;
      const d = add(mul(u, i * dx), mul(v, j * dy));
      out.push(xfMove(d[0], d[1]));
    }
  return out;
}

/** obrysy položek pole pro náhled (obdélník výběru posunutý každou transformací; nejvýš 400 položek) */
function arrayPreview(b: { x0: number; y0: number; x1: number; y1: number } | null, xfs: Affine[]): NewEntity[] {
  if (!b) return [];
  const pts: Vec2[] = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  return xfs.slice(0, 400).map((m) => ({ type: "polyline", pts: pts.map((p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]] as Vec2), closed: true }) as NewEntity);
}

const ARR_KW = {
  ok: kw("ok", "Vytvořit", "Create", "Erstellen"),
  edit: kw("edit", "Upravit-parametry", "Edit-parameters", "Parameter-ändern"),
  assoc: kw("associative", "Asociativní", "Associative", "Assoziativ"),
};

/**
 * QA3-U77: asociativní obdélníkové pole = blok „POLE-n“ se zdrojovými objekty + JEDNO vložení s poli sloupců a řádků
 * (MINSERT – DXF ho zná, uloží i načte). Sloupce, řádky a rozteče se pak mění v panelu vlastností vložení, obsah příkazem
 * „upravit-blok“, na samostatné kopie ho rozloží „rozložit“. Natočené pole: obsah bloku se uloží natočený zpět o úhel
 * pole a vložení má natočení = úhel pole (položky leží přesně jako u kopií).
 */
export function assocRectArray(c: CmdCtx, ids: string[], cols: number, rows: number, dx: number, dy: number, ang: number, base: Vec2): { insert: string; block: string } {
  const src = ids.map((id) => c.tx.get(id)).filter((e): e is DraftEntity => !!e && e.type !== "viewport");
  if (!src.length) throw new Error(tr("pole: nic k vložení do asociativního pole"));
  const back = Math.abs(ang) > 1e-12 ? xfRotate(-rad(ang), base) : null;
  const content: DraftEntity[] = [];
  for (const e of src) {
    const t = back ? kindOf(e)?.transform(e, back, kc(c)) : e;
    if (!t) throw new Error(tr("pole: objekt {0} nejde natočit do bloku – použijte pole kopií (Vytvořit)", e.id));
    content.push({ ...t, id: c.tx.newId() } as DraftEntity);
  }
  let k = 1;
  while (findBlock(c.tx.model, `POLE-${k}`)) k++;
  const blk: DraftBlock = { name: `POLE-${k}`, base, entities: content, desc: tr("asociativní pole") } as DraftBlock;
  for (const e of src) c.tx.remove(e.id);
  c.tx.setModel((m) => ({ ...m, blocks: [...(m.blocks ?? []), blk] }));
  const ins: Omit<DInsert, "id" | "layer"> = { type: "insert", block: blk.name, p: base, sx: 1, sy: 1, rot: ang, cols, rows, colSpacing: dx, rowSpacing: dy };
  const id = c.tx.add({ ...ins, layer: src[0].layer } as unknown as NewEntity);
  return { insert: id, block: blk.name };
}

function* rectArray(c: CmdCtx, ids: string[]): Generator<Prompt, void, Input> {
  const st = editState(c);
  const b = selBox(c, ids);
  const w = b ? b.x1 - b.x0 : 10;
  const h = b ? b.y1 - b.y0 : 10;
  let dx0 = Math.round(w * 1.5 * 1e6) / 1e6 || 10;
  let dy0 = Math.round(h * 1.5 * 1e6) / 1e6 || 10;
  let ang0 = 0;
  // náhled položek u každého parametru a potvrzení Vytvořit / Upravit-parametry před vytvořením (U76);
  // nulové rozteče, po kterých se kopie přesně překryjí, se ohlásí ještě před potvrzením (U80)
  for (;;) {
    const cols = yield { k: "int", msg: tr("Zadejte počet sloupců"), def: st.arrCols, min: 1, max: 100000 };
    if (cols.k !== "num") return;
    const rows = yield { k: "int", msg: tr("Zadejte počet řádků"), def: st.arrRows, min: 1, max: 100000 };
    if (rows.k !== "num") return;
    if (cols.v * rows.v > 100000) throw new Error(tr("pole by mělo víc než 100 000 položek"));
    st.arrCols = cols.v;
    st.arrRows = rows.v;
    const dx = yield { k: "dist", msg: tr("Zadejte vzdálenost sloupců"), def: dx0, preview: () => arrayPreview(b, rectXfs(cols.v, rows.v, dx0, dy0, ang0)) };
    if (dx.k !== "num") return;
    const dy = yield { k: "dist", msg: tr("Zadejte vzdálenost řádků"), def: dy0, preview: () => arrayPreview(b, rectXfs(cols.v, rows.v, dx.v, dy0, ang0)) };
    if (dy.k !== "num") return;
    const an = yield { k: "angle", msg: tr("Zadejte úhel pole"), def: ang0, ...(b ? { base: [b.x0, b.y0] as Vec2 } : {}), preview: (q) => arrayPreview(b, rectXfs(cols.v, rows.v, dx.v, dy.v, b && (q[0] !== b.x0 || q[1] !== b.y0) ? deg(angleOf([q[0] - b.x0, q[1] - b.y0])) : ang0)) };
    const ang = an.k === "num" ? an.v : 0;
    [dx0, dy0, ang0] = [dx.v, dy.v, ang];
    const xfs = rectXfs(cols.v, rows.v, dx.v, dy.v, ang);
    const zeroX = Math.abs(dx.v) < 1e-12 && cols.v > 1;
    const zeroY = Math.abs(dy.v) < 1e-12 && rows.v > 1;
    const dup = xfs.filter((m) => Math.abs(m[4]) < 1e-12 && Math.abs(m[5]) < 1e-12).length;
    const items = cols.v * rows.v;
    const warn = dup ? tr(" – ⚠ {0} položek leží přesně na sobě (nulová {1}); opravte volbou Upravit-parametry", dup, zeroX && zeroY ? tr("rozteč sloupců i řádků") : zeroX ? tr("rozteč sloupců") : tr("rozteč řádků")) : "";
    const ok = yield { k: "kw", msg: tr("Pole {0} × {1} = {2} položek{3}", cols.v, rows.v, items, warn), kw: [ARR_KW.ok, ARR_KW.assoc, ARR_KW.edit], def: "ok" };
    if (ok.k === "kw" && ok.id === "edit") continue;
    if (ok.k !== "kw") return;
    if (dup) c.log(tr("⚠ {0} kopií přesně překrývá zdroj (nulové rozteče)", dup * ids.length));
    if (ok.id === "associative") {
      const r = assocRectArray(c, ids, cols.v, rows.v, dx.v, dy.v, ang, b ? [b.x0, b.y0] : [0, 0]);
      c.out("items", items);
      c.out("insert", r.insert);
      c.out("block", r.block);
      c.log(tr("✓ asociativní obdélníkové pole {0} × {1}: vložení {2} bloku „{3}“ (sloupce, řádky a rozteče v panelu vlastností; „rozložit {2}“ = samostatné kopie)", cols.v, rows.v, r.insert, r.block));
      return;
    }
    const n = copies(c, ids, xfs);
    c.out("items", items);
    c.log(tr("✓ obdélníkové pole {0} × {1}: {2} nových entit", cols.v, rows.v, n));
    return;
  }
}

// ---------------------------------------------------------------- polární

export { pathXfs, polarXfs };

/**
 * QA3-U77: asociativní polární pole / pole po dráze = blok „POLE-n“ se zdrojovými objekty (základní bod bloku = referenční
 * bod výběru, resp. základní bod dráhy) a JEDNO vložení s parametry pole a položkami (layout/insert-arr.ts). Parametry se
 * mění v panelu vlastností vložení, „rozložit“ vrátí samostatné kopie ve stejných polohách jako pole kopií.
 */
function assocArray(c: CmdCtx, ids: string[], base: Vec2, arr: Omit<DInsertArr, "items">, items: (ins: DInsert) => DInsertArr["items"]): { insert: string; block: string; items: number } {
  const src = ids.map((id) => c.tx.get(id)).filter((e): e is DraftEntity => !!e && e.type !== "viewport");
  if (!src.length) throw new Error(tr("pole: nic k vložení do asociativního pole"));
  let k = 1;
  while (findBlock(c.tx.model, `POLE-${k}`)) k++;
  const blk: DraftBlock = { name: `POLE-${k}`, base, entities: src.map((e) => ({ ...e, id: c.tx.newId() }) as DraftEntity), desc: tr("asociativní pole") } as DraftBlock;
  const ins0 = { type: "insert", block: blk.name, p: base, sx: 1, sy: 1, rot: 0 } as DInsert;
  const full: DInsertArr = { ...arr, items: items(ins0) } as DInsertArr;
  for (const e of src) c.tx.remove(e.id);
  c.tx.setModel((m) => ({ ...m, blocks: [...(m.blocks ?? []), blk] }));
  const id = c.tx.add({ ...ins0, arr: full, layer: src[0].layer } as unknown as NewEntity);
  return { insert: id, block: blk.name, items: 1 + full.items.length };
}

/** potvrzení pole: Vytvořit (kopie) / Asociativní (jedno vložení s parametry v panelu vlastností) */
function* askAssoc(msg: string): Generator<Prompt, boolean | null, Input> {
  const ok = yield { k: "kw", msg, kw: [ARR_KW.ok, ARR_KW.assoc], def: "ok" };
  if (ok.k !== "kw") return null;
  return ok.id === "associative";
}

function* polarArray(c: CmdCtx, ids: string[]): Generator<Prompt, void, Input> {
  const st = editState(c);
  const ce = yield { k: "point", msg: tr("Zadejte střed pole") };
  if (ce.k !== "point") return;
  const C = ce.p;
  const cnt = yield { k: "int", msg: tr("Zadejte počet položek"), def: st.arrPolarN, min: 2, max: 100000 };
  if (cnt.k !== "num") return;
  st.arrPolarN = cnt.v;
  const f = yield { k: "angle", msg: tr("Zadejte úhel vyplnění (+ proti směru hodin, − po směru)"), def: st.arrFill };
  if (f.k !== "num") return;
  if (Math.abs(f.v) < 1e-9 || Math.abs(f.v) > 360 + 1e-9) throw new Error(tr("úhel vyplnění musí být v rozsahu −360° až 360° (ne 0)"));
  st.arrFill = f.v;
  const r = yield* askKw(tr("Otáčet položky pole?"), [EK.yes, EK.no], "yes");
  const rot = !(r.k === "kw" && r.id === "no");
  const b = selBox(c, ids);
  const ref: Vec2 = b ? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] : C;
  const full = Math.abs(Math.abs(f.v) - 360) < 1e-9;
  // U107: malý nenulový krok (100000 položek / 360°) se nesmí vypsat jako 0°
  const step = full ? f.v / cnt.v : f.v / (cnt.v - 1);
  const stepTxt = c.fmt.ang(step);
  const stepShown = step !== 0 && !/[1-9]/.test(stepTxt) ? `${+step.toPrecision(4)}°` : stepTxt;
  // QA3-U77: Vytvořit = kopie (výchozí, Enter), Asociativní = jedno vložení s parametry pole v panelu vlastností
  const assoc = yield* askAssoc(tr("Polární pole {0} položek po {1}", cnt.v, stepShown));
  if (assoc === null) return;
  c.out("items", cnt.v);
  c.out("step", step);
  if (assoc) {
    const r = assocArray(c, ids, ref, { kind: "polar", center: C, n: cnt.v, fill: f.v, rotate: rot }, (ins) => polarItems(ins, { center: C, n: cnt.v, fill: f.v, rotate: rot }));
    c.out("insert", r.insert);
    c.out("block", r.block);
    c.log(tr("✓ asociativní polární pole {0} položek po {1}: vložení {2} bloku „{3}“ (počet, úhel vyplnění, střed a otáčení v panelu vlastností; „rozložit {2}“ = samostatné kopie)", cnt.v, stepShown, r.insert, r.block));
    return;
  }
  const n = copies(c, ids, polarXfs(C, cnt.v, f.v, rot, ref));
  c.log(tr("✓ polární pole {0} položek po {1}: {2} nových entit", cnt.v, stepShown, n));
}

// ---------------------------------------------------------------- po dráze

const isPath = (c: CmdCtx) => (e: DraftEntity) => {
  const ec = editCurve(e, kc(c));
  return !!ec && Number.isFinite(ec.lo) && Number.isFinite(ec.hi);
};

function* pathArray(c: CmdCtx, ids: string[]): Generator<Prompt, void, Input> {
  const p = yield* entityAfterSelect(c, tr("Vyberte dráhu"), isPath(c));
  if (p.k !== "ent") return;
  const path = c.tx.get(p.id)!;
  if (ids.includes(path.id)) throw new Error(tr("dráha nesmí být mezi kopírovanými objekty"));
  const ec = editCurve(path, kc(c))!;
  const L = ec.len(ec.lo, ec.hi);
  let B = ec.at(ec.lo);
  let method = "divide";
  for (;;) {
    // výchozí základní bod je vidět ve výzvě (U79): kopie posunou tento bod zdroje na dráhu
    const isStart = B[0] === ec.at(ec.lo)[0] && B[1] === ec.at(ec.lo)[1];
    const m = yield* askKw(isStart ? tr("Metoda rozmístění (základní bod = začátek dráhy {0}: zdroj si zachová odsazení od dráhy; jiný bod volbou Základní-bod)", c.fmt.pt(B)) : tr("Metoda rozmístění (základní bod {0} se položí na dráhu)", c.fmt.pt(B)), [EK.divide, EK.measure, EK.base], method);
    if (m.k !== "kw") return;
    if (m.id === "base") {
      const b = yield { k: "point", msg: tr("Klikněte na bod zdroje, který se má položit na dráhu (např. roh)") };
      if (b.k === "point") B = b.p;
      continue;
    }
    method = m.id;
    break;
  }
  let count = 6;
  let dist = L / 5;
  if (method === "divide") {
    const n = yield { k: "int", msg: tr("Zadejte počet položek po dráze"), def: 6, min: 2, max: 100000 };
    if (n.k !== "num") return;
    count = n.v;
  } else {
    const d = yield { k: "dist", msg: tr("Zadejte vzdálenost položek"), min: 1e-9, def: L / 5 };
    if (d.k !== "num") return;
    dist = d.v;
  }
  // stanice: rozdělit / měřit, uzavřená dráha bez zdvojení konce; základní bod mimo začátek dráhy → kopie i na stanici 0 (B79)
  const s = pathStations(ec, method === "measure" ? "measure" : "divide", count, dist, B);
  const P0 = ec.at(ec.lo);
  const offPath = Math.hypot(B[0] - P0[0], B[1] - P0[1]) > 1e-9 * Math.max(1, L);
  const a = yield* askKw(tr("Zarovnat položky s dráhou?"), [EK.yes, EK.no], "yes");
  const align = !(a.k === "kw" && a.id === "no");
  const items = offPath ? s.length : s.length + 1;
  // QA3-U77: Vytvořit = kopie (výchozí, Enter), Asociativní = jedno vložení svázané s dráhou (parametry v panelu vlastností)
  const assoc = yield* askAssoc(tr("Pole po dráze {0}: {1} položek", path.id, items));
  if (assoc === null) return;
  c.out("items", items);
  if (assoc) {
    const xfs = pathXfs(ec, s, B, align);
    // položky = obraz vložení (bod vložení = základní bod B) každou transformací pole kopií
    const r = assocArray(c, ids, B, { kind: "path", path: path.id, method: method === "measure" ? "measure" : "divide", count, dist, base: B, align }, (ins) => xfs.map((X) => arrItem(ins, X)));
    c.out("insert", r.insert);
    c.out("block", r.block);
    c.log(tr("✓ asociativní pole po dráze {0}: {1} položek, vložení {2} bloku „{3}“ (počet / vzdálenost položek a zarovnání v panelu vlastností, položky se přepočtou z aktuální dráhy; „rozložit {2}“ = samostatné kopie)", path.id, items, r.insert, r.block));
    return;
  }
  const n = copies(c, ids, pathXfs(ec, s, B, align));
  c.log(tr("✓ pole po dráze {0}: {1} položek, {2} nových entit", path.id, items, n));
}

// ---------------------------------------------------------------- příkazy

registerCommand({
  id: "ARRAY",
  names: { cs: ["pole"], en: ["array"], de: ["reihe"] },
  alias: ["AR"],
  group: "modify",
  desc: () => tr("pole kopií vybraných entit: obdélníkové (sloupce, řádky, vzdálenosti, úhel), polární (střed, počet, úhel vyplnění, otáčet) nebo po dráze (rozdělit / měřit, zarovnat); na konci volba Asociativní = jedno vložení bloku s parametry pole"),
  usage: () => tr("pole e1 obdélníkové 4 3 20 15 | pole e1 polární 0,0 6 360 ano | pole e1 dráha e5 rozdělit 8 ano"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte objekty pole")));
    if (!ids.length) return nothing(c);
    const t = yield* askKw(tr("Typ pole"), [EK.rect, EK.polar, EK.path], "rectangular");
    if (t.k !== "kw") return;
    if (t.id === "polar") yield* polarArray(c, ids);
    else if (t.id === "path") yield* pathArray(c, ids);
    else yield* rectArray(c, ids);
    doneSel(c);
  },
});

registerCommand({
  id: "ARRAYRECT",
  names: { cs: ["pole-obdélníkové", "pole-obdelnikove"], en: ["arrayrect"], de: ["reiherechteck", "reihe-rechteckig"] },
  group: "modify",
  desc: () => tr("obdélníkové pole: počet sloupců a řádků, vzdálenost sloupců a řádků (záporná = opačný směr), úhel pole; volba Asociativní = jedno vložení bloku s polem (parametry v panelu vlastností, rozložit = kopie)"),
  usage: () => tr("pole-obdélníkové e1 4 3 25 20 [úhel] [asociativní]"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte objekty pole")));
    if (!ids.length) return nothing(c);
    yield* rectArray(c, ids);
    doneSel(c);
  },
});

registerCommand({
  id: "ARRAYPOLAR",
  names: { cs: ["pole-polární", "pole-polarni"], en: ["arraypolar"], de: ["reihepolar", "reihe-polar"] },
  group: "modify",
  desc: () => tr("polární pole kolem středu: počet položek, úhel vyplnění (360 = rovnoměrně po kruhu), otáčet položky; volba Asociativní = jedno vložení bloku s parametry pole v panelu vlastností (rozložit = kopie)"),
  usage: () => tr("pole-polární e1 0,0 6 [360] [ano | ne] [asociativní]"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte objekty pole")));
    if (!ids.length) return nothing(c);
    yield* polarArray(c, ids);
    doneSel(c);
  },
});

registerCommand({
  id: "ARRAYPATH",
  names: { cs: ["pole-po-dráze", "pole-po-draze"], en: ["arraypath"], de: ["reihepfad", "reihe-pfad"] },
  group: "modify",
  desc: () => tr("pole po dráze (úsečka, oblouk, křivka, spline, elipsa): Rozdělit = počet položek, Měřit = vzdálenost; základní bod = začátek dráhy; zarovnat s tečnou; volba Asociativní = jedno vložení svázané s dráhou (počet / vzdálenost a zarovnání v panelu vlastností)"),
  usage: () => tr("pole-po-dráze e1 \"\" e5 rozdělit 8 ano [asociativní] | pole-po-dráze e1 e5@0,0 měřit 25 ne"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte objekty pole")));
    if (!ids.length) return nothing(c);
    yield* pathArray(c, ids);
    doneSel(c);
  },
});

// ---------------------------------------------------------------- ROZDĚLIT / ROZMĚŘIT

/** body (+ směr) na objektu: n dílů (DIVIDE) nebo po délce d od konce u bodu výběru (MEASURE) */
export function divideMarks(ec: EC, n: number): { p: Vec2; t: Vec2 }[] {
  const L = ec.len(ec.lo, ec.hi);
  const out: { p: Vec2; t: Vec2 }[] = [];
  const k0 = ec.periodic ? 0 : 1;
  for (let k = k0; k < n; k++) {
    const u = ec.atLen(ec.lo, (L * k) / n);
    out.push({ p: ec.at(u), t: ec.tan(u) });
  }
  return out;
}
export function measureMarks(ec: EC, d: number, fromEnd: boolean): { p: Vec2; t: Vec2 }[] {
  const L = ec.len(ec.lo, ec.hi);
  const out: { p: Vec2; t: Vec2 }[] = [];
  for (let s = d; s < L - 1e-9 * Math.max(1, L) || (Math.abs(s - L) <= 1e-9 * Math.max(1, L) && !ec.periodic); s += d) {
    if (out.length > 100000) break;
    const u = ec.atLen(ec.lo, fromEnd ? L - s : s);
    out.push({ p: ec.at(u), t: ec.tan(u) });
  }
  return out;
}

const ATT_KW = { def: kw("def", "Výchozí", "Default", "Vorgabe"), series: kw("series", "Řada", "Series", "Reihe"), none: kw("none", "Žádné", "None", "Keine") };
/** U87: hodnota číslované řady – výchozí „A01“ → A01, A02…; bez čísla na konci „X“ → X1, X2… */
export function seriesValue(def: string, k: number): string {
  const m = /^(.*?)(\d+)$/.exec(def);
  if (!m) return `${def}${k + 1}`;
  return m[1] + String(Number(m[2]) + k).padStart(m[2].length, "0");
}

function* marks(c: CmdCtx, measure: boolean): CmdGen {
  const s = yield { k: "entity", msg: measure ? tr("Vyberte objekt k rozměření") : tr("Vyberte objekt k rozdělení"), filter: isPath(c) };
  if (s.k !== "ent") return;
  const e = c.tx.get(s.id)!;
  const ec = editCurve(e, kc(c))!;
  let block: string | null = null;
  let align = true;
  let val: number | null = null;
  for (;;) {
    const v: Input = measure ? yield { k: "dist", msg: tr("Zadejte délku úseku nebo"), kw: [EK.block], min: 1e-9 } : yield { k: "int", msg: tr("Zadejte počet dílů nebo"), kw: [EK.block], min: 2, max: 32767 };
    if (v.k === "num") {
      val = v.v;
      break;
    }
    if (v.k !== "kw") return;
    // definice bloků kliknutím, nebo id vloženého bloku (e12) – název se nepíše z paměti (U74); chyba výzvu neukončí
    const named = (c.tx.model.blocks ?? []).filter((x) => !x.name.startsWith("*"));
    let b: (typeof named)[number] | undefined;
    for (;;) {
      const nm = yield { k: "text", msg: named.length ? tr("Vyberte blok ze seznamu (nebo id vloženého bloku, např. e12)") : tr("Zadejte název bloku (výkres zatím žádné bloky nemá)"), choices: named.map((x) => ({ v: x.name })) };
      if (nm.k !== "text" || !nm.s.trim()) return;
      const t = nm.s.trim();
      const ins = /^e\d+$/i.test(t) ? c.tx.get(t.toLowerCase()) : undefined;
      const name = ins?.type === "insert" ? (ins as { block: string }).block : t;
      b = (c.tx.model.blocks ?? []).find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (b) break;
      c.reject(ins ? tr("{0} není vložený blok", t) : tr("blok „{0}“ ve výkresu není – bloky: {1}", t, named.map((x) => x.name).join(", ") || "–"));
    }
    block = b.name;
    const a = yield* askKw(tr("Zarovnat blok s objektem?"), [EK.yes, EK.no], "yes");
    align = !(a.k === "kw" && a.id === "no");
  }
  // U87: blok s proměnnými atributy – hodnoty výslovně: Výchozí (z definice), Řada (první atribut číslovaný) nebo Žádné
  const blk = block ? findBlock(c.tx.model, block) : undefined;
  const varDefs = blockAttDefs(blk).filter((d) => !d.constant);
  let attMode = "none";
  if (blk && varDefs.length) {
    const a = yield* askKw(tr("Atributy vložených bloků ({0}): Výchozí = hodnoty z definice, Řada = {1} číslovaný 1, 2, 3…, Žádné = bez atributů", varDefs.map((d) => d.tag).join(", "), varDefs[0].tag), [ATT_KW.def, ATT_KW.series, ATT_KW.none], "def");
    attMode = a.k === "kw" ? a.id : "def";
  }
  const fromEnd = measure && !ec.periodic && nearEnd(ec, s.p) === 1;
  const pts = measure ? measureMarks(ec, val, fromEnd) : divideMarks(ec, val);
  pts.forEach((m, k) => {
    if (block) {
      const ins = { type: "insert", block, p: m.p, sx: 1, sy: 1, rot: align ? ((deg(angleOf(m.t)) % 360) + 360) % 360 : 0 } as const;
      const atts = blk && attMode !== "none" ? attribsFor(c.tx.model, blk, ins, attMode === "series" ? { [varDefs[0].tag]: seriesValue(varDefs[0].def, k) } : {}) : [];
      c.tx.add({ ...ins, ...(atts.length ? { attribs: atts } : {}) } as NewEntity);
    } else c.tx.add({ type: "point", p: m.p } as NewEntity);
  });
  c.out("points", pts.map((m) => m.p));
  c.log(tr("✓ {0}: {1} {2}", e.id, pts.length, block ? tr("bloků {0}", block) : tr("bodů")));
  if (blk && varDefs.length) c.log(attMode === "none" ? tr("bloky bez atributů (doplnit: Upravit atributy)") : attMode === "series" ? tr("atribut {0} očíslován řadou", varDefs[0].tag) : tr("atributy s výchozími hodnotami z definice"));
}

registerCommand({
  id: "DIVIDE",
  names: { cs: ["rozdělit", "rozdelit"], en: ["divide"], de: ["teilen"] },
  alias: ["DIV"],
  group: "modify",
  desc: () => tr("rozdělí objekt na N stejně dlouhých dílů: na hranice dílů vloží body (nebo bloky, zarovnané s objektem)"),
  usage: () => tr("rozdělit e1 5 | rozdělit e1 blok ŠROUB ano 8"),
  run: (c) => marks(c, false),
});

registerCommand({
  id: "MEASURE",
  names: { cs: ["rozměřit", "rozmerit"], en: ["measure"], de: ["messen"] },
  alias: ["ME"],
  group: "modify",
  desc: () => tr("rozměří objekt úseky dané délky od konce u bodu výběru: vloží body (nebo bloky)"),
  usage: () => tr("rozměřit e1@0,0 25 | rozměřit e1 blok ŠROUB ne 40"),
  run: (c) => marks(c, true),
});

