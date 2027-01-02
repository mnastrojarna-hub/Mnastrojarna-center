/**
 * Kontroly listu nad rámec úplnosti kót dílu (vlna 24, kolo 3, stopa d) – čisté funkce bez jádra, stejné pro `výkres stav`,
 * vyhodnocení listu na konci bloku / běhu a panel „Co chybí“ v GUI:
 *
 * - **C1** `drawing.detail-without-dims` ⚠ – detail na listu nemá jedinou kótu ani popis (kóty listu v kruhu detailu);
 *   agent kótuje v detailu `výkres kóta vodorovně|svisle|šikmo pohled detail A x1 y1 x2 y2` (drawing-marks.ts › detailDim);
 * - **C4** `drawing.dia-concentric` ⚠ – dva a více průměrů téhož pohledu se společným středem (Ø na soustředných kružnicích
 *   v čelním pohledu); průměry rotačních ploch patří do podélného pohledu nebo řezu (`výkres dokótovat` je tam dává sám);
 * - **B08 / K1-7** `drawing.asm-incomplete` – list sestavy: celkové rozměry, kusovník, pozice (balónky) a výkres každého
 *   vyráběného dílu; list agenta ✗ a export odmítnut, list člověka ⚠ a výstup PRACOVNÍ (R22 – jeden verdikt pro `výkres
 *   stav`, export i `výkres ověřit výstup`; vlna 24 kolo 4, INT2-R22-ASM). Samočinné vyhodnocení listu na konci bloku
 *   posuzuje jen obsah listu (sestava se kreslí dřív než výkresy dílů).
 *
 * Svařenec kreslený jedním listem je díl (svary jsou prvky dílu) – kontroluje ho kontrola kót dílu z výsledného tělesa.
 */
import { subAssemblies } from "./w26podsestavy/bom-level";
import { offSheetIssues } from "./drawing-outcheck";
import { annRef } from "./w25e/ann-ids";
import { docSupply } from "./bom-model";
import { composePlacement, MAX_DEPTH, sourceKey, transformPoint } from "./assembly";
import { presentDims, type DimKind } from "./dim-check";
import { requirements, viewsBbox } from "./dim-complete";
import { annToSheet, bindDetailDims, type DrawingOptions, type DrawingResult } from "./drawing";
import type { DrawingIssue } from "./drawing-issues";
import { CodedError } from "./engine/codes";
import { gearTablesOf } from "./gears/data";
import { threadByName, threadLabel } from "./defaults";
import { tr } from "./i18n";
import type { AsmComponent, CadDoc, DrawingAnnotation, DrawingDoc, Vec2, Vec3 } from "./types";

type Res = Pick<DrawingResult, "views" | "texts" | "details" | "balloons" | "tables" | "bomLayout"> & Pick<Partial<DrawingResult>, "outerRing" | "profile">;

/** body poznámky v mm listu (kóta / popis) – kde na listu leží */
function annPoints(res: Res, a: DrawingAnnotation): Vec2[] {
  const S = (q: Vec2) => annToSheet(res.views, a.view, q);
  if (a.type === "dim") {
    if ("c" in a && a.c) return [S(a.c)];
    const out: Vec2[] = [];
    for (const k of ["a", "b", "a2", "b2"] as const) {
      const q = (a as unknown as Record<string, Vec2 | undefined>)[k];
      if (q) out.push(S(q));
    }
    return out;
  }
  if (a.type === "callout") return [S(a.tip)];
  return [];
}

/** C1: detaily listu bez jediné kóty / popisu → ⚠ drawing.detail-without-dims (jedno hlášení na list) */
export function detailIssues(res: Res, anns0: readonly DrawingAnnotation[], sheetId?: string): DrawingIssue[] {
  const anns = bindDetailDims(res, anns0); // B07b: kóty v detailu podle nynější polohy a měřítka detailu
  const empty: string[] = [];
  for (const d of res.details ?? []) {
    const inside = anns.some((a) => (a.type === "dim" || a.type === "callout") && annPoints(res, a).some((p) => p[0] >= d.x - 0.5 && p[0] <= d.x + d.w + 0.5 && p[1] >= d.y - 0.5 && p[1] <= d.y + d.h + 0.5));
    // rozměry prvku v detailu nese tabulka bodů obrysu (MO28-59)
    const listed = !!res.profile?.rows.some((r) => r.n.replace(/\d+[a-z]$/, "") === d.label);
    if (!inside && !listed && !d.show) empty.push(d.label);
  }
  if (!empty.length) return [];
  return [{ level: "warn", code: "drawing.detail-without-dims", kind: "detail-without-dims", text: tr("detail {0} nemá jedinou kótu – detail kreslí místo, které se má kótovat (zápich, sražení, rádius); kótujte v něm, nebo detail odeberte", empty.join(", ")), data: { details: empty }, ...(sheetId ? { sheetId } : {}) }];
}

/** C4: průměry na soustředných kružnicích téhož pohledu → ⚠ drawing.dia-concentric */
export function concentricIssues(res: Res, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, sheetId?: string, doc?: Pick<CadDoc, "features">): DrawingIssue[] {
  // díra se zahloubením / závitem (Ø díry + Ø zahloubení na společné ose) je obvyklé kótování – hlásí se jen skupina, kde aspoň
  // jeden průměr není průměrem díry (vnější rotační plocha – hřídel, čep)
  const holeR = new Set<number>();
  for (const f of doc?.features ?? []) {
    if (f.type !== "hole") continue;
    for (const d of [f.diameter, f.cbDiameter, f.csDiameter ?? 0, f.thread ? parseFloat(f.thread.replace(/^m/i, "")) : 0]) if (d > 0) holeR.add(Math.round((d / 2) * 1000) / 1000);
  }
  const groups = new Map<string, { view: string; r: Set<number> }>();
  for (const a of anns) {
    if (a.type !== "dim" || a.kind !== "diameter" || !("c" in a) || !a.c) continue;
    const key = `${a.view}:${a.c[0].toFixed(2)},${a.c[1].toFixed(2)}`;
    const g = groups.get(key) ?? { view: a.view, r: new Set<number>() };
    g.r.add(Math.round((a as { r: number }).r * 1000) / 1000);
    groups.set(key, g);
  }
  const bad = [...groups.values()].filter((g) => g.r.size >= 2 && [...g.r].some((r) => !holeR.has(r)));
  if (!bad.length) return [];
  void o;
  const list = bad.map((g) => `${[...g.r].sort((x, y) => y - x).map((r) => `Ø${(Math.round(r * 2 * 100) / 100).toString().replace(".", ",")}`).join(", ")} (${g.view})`).join("; ");
  return [{ level: "warn", code: "drawing.dia-concentric", kind: "dia-concentric", text: tr("průměry na soustředných kružnicích: {0} – průměry rotačních ploch kótujte v podélném pohledu nebo řezu (výkres dokótovat je tam dá sám)", list), data: { groups: bad.map((g) => ({ view: g.view, r: [...g.r] })) }, ...(sheetId ? { sheetId } : {}) }];
}

/** připojovací rozměr sestavy (kolo 4, stopa v – GUI-B08 / K1-7): hodnota (kterákoli z `values`) a popis pro výpis „chybí“ */
export type ConnDim = { kind: DimKind; values: number[]; label: string; /** kde kótu nakreslit (vlna 26, `výkres auto`): díra (střed, osa, počet), nebo rozteč dvou bodů po ose `k` */ at?: { c: Vec3; d: Vec3; r: number; n: number; /** závit: popis místo Ø vrtáku */ thread?: string } | { a: Vec3; b: Vec3; d: Vec3; k: 0 | 1 | 2 } };

const cfmt = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const AX = ["X", "Y", "Z"] as const;
/** osa komponenty ve světě (směr bez posunutí) */
const wdir = (c: Pick<AsmComponent, "placement">, d: Vec3): Vec3 => {
  const a = transformPoint(c.placement, d);
  const o = transformPoint(c.placement, [0, 0, 0]);
  return [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
};
/** bod p leží na přímce (o, d) – d jednotkový */
const onLine = (p: Vec3, o: Vec3, d: Vec3, eps = 0.05) => {
  const v: Vec3 = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  return Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]) < eps;
};
const unitV = (d: Vec3): Vec3 => {
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
};
const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
/** osy rotačních prvků komponenty ve světě (válec, trubka, kužel, díra se zadanou polohou) – čep / šroub v díře základu */
function compAxes(c: AsmComponent, depth = 0): { o: Vec3; d: Vec3 }[] {
  // LT28-19: šroub uvnitř vložené podsestavy drží základ stejně jako šroub vložený přímo – díra není volná
  if (c.source.kind === "asm")
    return depth > MAX_DEPTH ? [] : (c.source.doc.components ?? []).filter((x) => !x.hidden).flatMap((x) => compAxes({ ...x, placement: composePlacement(c.placement, x.placement) }, depth + 1));
  if (c.source.kind !== "part") return [];
  const out: { o: Vec3; d: Vec3 }[] = [];
  for (const f of c.source.doc.features) {
    if (f.suppressed || !("axis" in f) || typeof f.axis !== "string" || !AXV[f.axis] || !("position" in f) || ("dirDef" in f && f.dirDef) || ("positionRef" in f && f.positionRef)) continue;
    if (f.type !== "cylinder" && f.type !== "tube" && f.type !== "cone" && f.type !== "hole") continue;
    out.push({ o: transformPoint(c.placement, f.position as Vec3), d: unitV(wdir(c, AXV[f.axis])) });
  }
  return out;
}

/**
 * Připojovací rozměry sestavy (GUI-B08 / K1-7, kolo 4): volné díry ukotvené komponenty (základu) – průměr / závit skupiny děr,
 * rozteč (rozsah středů na osách kolmých k ose díry, u děr na kružnici roztečná kružnice Ø) a u jediné díry poloha od kraje
 * obálky sestavy. Díra obsazená jinou komponentou (souosá vazba s tímto poloměrem, nebo osa válce / trubky / díry jiné
 * komponenty v ose díry – čep, pouzdro, šroub) je vnitřní uložení, ne připojovací rozměr. null = sestava nemá ukotvený díl
 * s volnými děrami (nebo vazbu na základ nelze posoudit) – výpis pak říká „nezkontrolovány (určí konstruktér)“.
 */
export function asmConnectionDims(doc: CadDoc, bbox: [Vec3, Vec3] | null): { base: string[]; dims: ConnDim[] } | null {
  const comps = doc.components ?? [];
  const bases = comps.filter((c) => c.fixed && !c.hidden && c.source.kind === "part");
  if (!bases.length) return null;
  const dims: ConnDim[] = [];
  const names: string[] = [];
  const CONC = new Set(["concentric", "hinge", "screw"]);
  for (const b of bases) {
    const mates = (doc.mates ?? []).filter((m) => !m.suppressed && CONC.has(m.type));
    const refs = mates.flatMap((m) => [m.a, m.b]);
    // souosá vazba na základ s komponentou bez rozpoznatelné osy (import, podsestava) a bez poloměru – obsazenost nelze posoudit
    const unknown = mates.some((m) => {
      const [own, other] = m.a.compId === b.id ? [m.a, m.b] : m.b.compId === b.id ? [m.b, m.a] : [null, null];
      if (!own || !other) return false;
      const oc = comps.find((c) => c.id === other.compId);
      return !(own.radius && own.radius > 0) && (!oc || !compAxes(oc).length);
    });
    if (unknown) return null;
    const radii = refs.filter((r) => r.compId === b.id && r.radius && r.radius > 0).map((r) => r.radius!);
    const axes = comps.filter((c) => c.id !== b.id && !c.hidden).flatMap((c) => compAxes(c));
    const pd = b.source.kind === "part" ? b.source.doc : null;
    if (!pd) continue;
    let own = 0;
    for (const q of requirements(pd, null).reqs) {
      if (!q.holes || q.kind !== "size" || q.dim === "lin" || !q.holes.exact || !q.holes.centers.length) continue;
      const h = q.holes;
      const d = unitV(wdir(b, h.dir));
      const W = h.centers.map((p) => transformPoint(b.placement, p));
      if (radii.some((r) => Math.abs(r - h.r) < 0.01 || Math.abs(2 * r - q.value) < 0.01)) continue;
      const free = W.filter((p) => !axes.some((a) => Math.abs(Math.abs(a.d[0] * d[0] + a.d[1] * d[1] + a.d[2] * d[2]) - 1) < 1e-3 && onLine(p, a.o, d)));
      if (!free.length) continue;
      own++;
      const cnt = free.length > 1 ? `${free.length}× ` : "";
      dims.push({ kind: q.dim, values: q.dim === "thread" ? [q.value, threadByName(h.spec?.thread)?.tap ?? 2 * h.r] : [q.value], label: `${cnt}${q.dim === "thread" ? `M${cfmt(q.value)}` : `Ø${cfmt(q.value)}`} (${b.name})`, at: { c: free[0], d, r: h.r, n: free.length, ...(q.dim === "thread" ? { thread: threadLabel(h.spec?.thread) || `M${cfmt(q.value)}` } : {}) } });
      const perp = ([0, 1, 2] as const).filter((k) => Math.abs(d[k]) < 1e-6);
      // díry na kružnici (ne v pravoúhlé mřížce – rohy obdélníku leží na kružnici také, kótují se roztečemi): roztečná kružnice
      const grid = perp.every((k) => new Set(free.map((p) => Math.round(p[k] * 100))).size <= 2);
      if (free.length >= 3 && !grid) {
        const m: Vec3 = [0, 1, 2].map((k) => free.reduce((s, p) => s + p[k], 0) / free.length) as Vec3;
        // poloměr kolmo k ose děr: skupiny na protilehlých stranách dílu daly Ø 682,3 místo Ø 56 (LT28-19)
        const rr = free.map((p) => Math.hypot(...perp.map((k) => p[k] - m[k])));
        if (Math.max(...rr) - Math.min(...rr) < 0.01 && rr[0] > 0.01) {
          dims.push({ kind: "dia", values: [2 * rr[0]], label: tr("roztečná kružnice Ø{0} ({1})", cfmt(2 * rr[0]), b.name) });
          continue;
        }
      }
      if (free.length >= 2) {
        for (const k of perp) {
          const lo = Math.min(...free.map((p) => p[k]));
          const hi = Math.max(...free.map((p) => p[k]));
          if (hi - lo > 0.01) dims.push({ kind: "lin", values: [hi - lo], label: tr("rozteč děr {0} ({1}, {2})", cfmt(hi - lo), AX[k], b.name), at: { a: free.find((p) => p[k] === lo)!, b: free.find((p) => p[k] === hi)!, d, k } });
        }
      } else if (bbox) {
        for (const k of perp) {
          const a = free[0][k] - bbox[0][k];
          const z = bbox[1][k] - free[0][k];
          if (a > 0.01 && z > 0.01) dims.push({ kind: "lin", values: [a, z], label: tr("poloha díry {0} od kraje ({1}, {2})", cfmt(Math.min(a, z)), AX[k], b.name), at: { a: free[0], b: free[0].map((v, i) => (i === k ? (a <= z ? bbox[0][k] : bbox[1][k]) : v)) as Vec3, d, k } });
        }
      }
    }
    if (own) names.push(b.name);
  }
  if (!dims.length) return null;
  // stejná hodnota a druh jednou (dvě skupiny se stejnou roztečí kótuje jedna kóta)
  const seen = new Set<string>();
  const uniq = dims.filter((x) => {
    const k = `${x.kind}:${x.values.map((v) => v.toFixed(3)).join("/")}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { base: names, dims: uniq };
}

/** připojovací rozměry na listu: které jsou (hodnotou, druhem jako celkové rozměry) a které chybí */
export function connDimCheck(dims: readonly ConnDim[], texts: { s: string; layer?: string }[]): { dim: ConnDim; present: boolean }[] {
  const have = presentDims(texts);
  const tol = (v: number) => Math.max(0.01, Math.abs(v) * 1e-4);
  const same = (e: ConnDim, h: { kind: DimKind }) => h.kind === e.kind || (e.kind === "dia" && h.kind === "thread") || (e.kind === "thread" && h.kind === "dia");
  return dims.map((e) => ({ dim: e, present: have.some((h) => same(e, h) && e.values.some((v) => Math.abs(h.value - v) <= tol(v))) }));
}

/** celkový rozměr sestavy v ose (kolo 6, R4O1-15): hodnota (null = osu žádný pravoúhlý pohled neukazuje), popis, je na listu */
export type AsmOverallItem = { axis: 0 | 1 | 2; value: number | null; label: string; present: boolean };

/**
 * Celkové rozměry listu sestavy PO OSÁCH (vlna 24 kolo 6, R4O1-15): délka X, šířka Y a výška Z. Rozsah osy dá pravoúhlý
 * pohled, který ji ukazuje (pohled podél osy, ne izometrie ani pomocný pohled); osa bez takového pohledu = chybí (rozměr na
 * list nejde dát – „0/0“ ani „2/2“ bez hloubky není zelená). Shodné hodnoty dvou os chtějí dvě kóty (jedna „60“ nekryje
 * výšku i hloubku); Ø opsané kružnice věnce konců (`ring`, MO28-50) nahradí šířku i výšku obálky; kóta průměru kryje obě osy kolmé na osu rotace (rotační sestava). Přerušený pohled rozsah nedá.
 */
export function asmOverallCheck(views: Res["views"], texts: Res["texts"], ring?: Res["outerRing"]): AsmOverallItem[] {
  const lo: (number | null)[] = [null, null, null];
  const hi: (number | null)[] = [null, null, null];
  const seen = [false, false, false];
  for (const v of views) {
    if (!v.cam) continue;
    const c = v.cam;
    const ax = axisOf3(c.x);
    const upv: Vec3 = [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];
    const up = axisOf3(upv);
    if (ax !== null) seen[ax] = true;
    if (up !== null) seen[up] = true;
    if (v.brk) continue;
    if (ax !== null && lo[ax] === null) {
      lo[ax] = v.x0;
      hi[ax] = v.x0 + v.w;
    }
    if (up !== null && lo[up] === null) {
      lo[up] = v.y0;
      hi[up] = v.y0 + v.h;
    }
  }
  const have = presentDims(texts).filter((h) => h.kind === "lin" || h.kind === "dia");
  const used = new Set<number>();
  const tol = (x: number) => Math.max(0.01, Math.abs(x) * 1e-4);
  const NAME = [tr("délka X"), tr("šířka Y"), tr("výška Z")];
  const out: AsmOverallItem[] = [];
  for (const k of [0, 1, 2] as const) {
    if (lo[k] === null) {
      // osa jen v přerušeném pohledu: rozsah z listu neznáme – nehlásí se (žádná falešná chyba)
      if (seen[k]) continue;
      out.push({ axis: k, value: null, label: tr("{0} – žádný pravoúhlý pohled ji neukazuje (přidejte pohled horní / levý / přední)", NAME[k]), present: false });
      continue;
    }
    const value = (hi[k] as number) - (lo[k] as number);
    if (!(value > 0.01)) continue;
    const i = have.findIndex((h, j) => (Math.abs(h.value - value) <= tol(value) && (h.kind === "dia" || !used.has(j))) || (!!ring && ring.axis !== k && h.kind === "dia" && Math.abs(h.value - ring.d) <= tol(ring.d)));
    if (i >= 0 && have[i].kind === "lin") used.add(i);
    out.push({ axis: k, value, label: `${cfmt(value)} (${NAME[k]})`, present: i >= 0 });
  }
  return out;
}
/** osa modelu, se kterou je směr rovnoběžný (0 X, 1 Y, 2 Z), jinak null */
function axisOf3(v: Vec3): 0 | 1 | 2 | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0) as 0 | 1 | 2;
  return Math.abs(v[k]) > 0.999 ? k : null;
}

/** výsledek kontroly listu sestavy (B08 / K1-7) */
export type AsmSheetCheck = { lines: string[]; issues: DrawingIssue[]; missing: string[] };

/** otevřený bod přehledového listu */
const overviewText = (missing: number, of: number) => (missing ? tr("přehledový list – pro výrobu dílů nestačí: bez výkresu {0} z {1} vyráběných dílů", missing, of) : tr("přehledový list – všechny vyráběné díly mají svůj výkres"));

/**
 * B08 / K1-7: list sestavy musí mít celkové rozměry, kusovník, pozice a každý vyráběný díl svůj výkres (úplnost kót dílů
 * kontrolují výkresy dílů). `partHasDrawing` = díl v záložce má výkres (kopie v sestavě bývá starší – hostitel ví víc).
 * List jen s kusovníkem kontroluje jen výkresy dílů. null = není list sestavy.
 */
export function asmSheetCheck(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, res: Res, o: Partial<DrawingOptions>, opt: { agent?: boolean; partHasDrawing?: (name: string) => boolean; parts?: boolean } = {}): AsmSheetCheck | null {
  // list jen s kusovníkem: kontroluje ho hlavní list sestavy (jedno hlášení na sestavu, ne na každý list)
  if (doc.kind !== "assembly" || (o.bomOnly && (doc.drawings ?? []).some((x) => !(x.options as Partial<DrawingOptions> | undefined)?.bomOnly))) return null;
  const missing: string[] = [];
  const lines: string[] = [];
  let connChecked = false;
  if (!o.bomOnly) {
    // celkové rozměry po osách X / Y / Z (R4O1-15): osa bez pravoúhlého pohledu chybí, shodné hodnoty dvou os = dvě kóty
    const chk = asmOverallCheck(res.views, res.texts, res.outerRing);
    const ok = chk.filter((x) => x.present).length;
    lines.push(tr("celkové rozměry {0}/{1}", ok, chk.length));
    if (ok < chk.length) missing.push(tr("celkové rozměry ({0}/{1}: {2})", ok, chk.length, chk.filter((x) => !x.present).map((x) => x.label).join(", ")));
    const sheets = doc.drawings ?? [];
    const bomHere = !!res.bomLayout || !!res.tables?.some((t) => t.kind === "bom");
    const bomElsewhere = sheets.some((x) => (x.options as Partial<DrawingOptions> | undefined)?.bomOnly && !(x.options as Partial<DrawingOptions>).techOnly);
    const bom = bomHere || bomElsewhere;
    lines.push(bom ? tr("kusovník ano") : tr("kusovník chybí"));
    if (!bom) missing.push(tr("kusovník (výkres kusovník ano)"));
    const comps = doc.components?.length ?? 0;
    const pos = res.balloons?.filter((b) => !b.lost).length ?? 0;
    lines.push(tr("pozice {0}", pos));
    if (comps > 0 && !pos) missing.push(tr("pozice komponent (výkres balónky ano)"));
    // GUI-B08 / K1-7 (kolo 4): připojovací rozměry = volné díry ukotvené komponenty (průměr, rozteč / poloha)
    const conn = asmConnectionDims(doc, viewsBbox(res.views));
    if (conn) {
      const cc = connDimCheck(conn.dims, res.texts);
      const okc = cc.filter((x) => x.present).length;
      connChecked = true;
      lines.push(tr("připojovací rozměry {0}/{1} (volné díry ukotvené komponenty {2})", okc, cc.length, conn.base.join(", ")));
      if (okc < cc.length) missing.push(tr("připojovací rozměry ({0}/{1}: {2})", okc, cc.length, cc.filter((x) => !x.present).map((x) => x.dim.label).join(", ")));
    }
  }
  const sup = docSupply(doc, (c) => sourceKey(c.source));
  const noDrw = sup.make.filter((m) => !m.drawing && !opt.partHasDrawing?.(m.name)).map((m) => m.name);
  lines.push(tr("výkresy vyráběných dílů {0}/{1}", sup.make.length - noDrw.length, sup.make.length));
  // výkresy dílů jsou samostatné dokumenty: hlásí je výslovná kontrola (výkres stav / kontrola kót / panel), ne samočinné
  // vyhodnocení listu na konci bloku (to posuzuje obsah listu – sestava se kreslí dřív než výkresy dílů)
  const sheetOnly = missing.length;
  if (noDrw.length && !o.overview) missing.push(tr("výkres dílu: {0} (výkresy dílů, pak sestava obnovit vše)", noDrw.slice(0, 6).join(", ") + (noDrw.length > 6 ? tr(" a dalších {0}", noDrw.length - 6) : "")));
  if (o.bomLevel === "subs") {
    // V26-11: kusovník po podsestavách odkazuje na výkresy podsestav – bez nich nejde podle listu sestavit
    const subs = subAssemblies(doc, (c) => sourceKey(c.source), true);
    const no = subs.filter((x) => !x.doc.drawings?.length).map((x) => x.name);
    if (subs.length) lines.push(tr("výkresy podsestav {0}/{1}", subs.length - no.length, subs.length));
    if (no.length && !o.overview) missing.push(tr("výkres podsestavy: {0} (výkresy dílů, pak výkres připojit díly)", no.slice(0, 6).join(", ") + (no.length > 6 ? tr(" a dalších {0}", no.length - 6) : "")));
  }
  const bad = opt.parts === false ? missing.slice(0, sheetOnly) : missing;
  const head = tr("Kontrola listu sestavy: {0}", lines.join(" · ")) + (connChecked ? tr("; úplnost kót dílů kontrolují výkresy dílů") : tr(" · připojovací rozměry nezkontrolovány (určí konstruktér); úplnost kót dílů kontrolují výkresy dílů"));
  const issues: DrawingIssue[] = bad.length ? [{ level: opt.agent ? "error" : "warn", code: "drawing.asm-incomplete", kind: "asm-incomplete", text: tr("list sestavy neúplný – chybí: {0}", bad.join("; ")), data: { missing: bad, agent: !!opt.agent }, ...(s?.id ? { sheetId: s.id } : {}) }] : [];
  // MG27-12: přehledový list – chybějící výkresy dílů export nezastaví, ale zůstanou vidět jako otevřený bod výstupu
  if (o.overview) issues.push({ level: "warn", code: "drawing.overview", kind: "other", text: overviewText(noDrw.length, sup.make.length), data: { missing: noDrw.length, of: sup.make.length }, ...(s?.id ? { sheetId: s.id } : {}) });
  return { lines: [head], issues, missing };
}

/**
 * R22a (vlna 24, kolo 4 – OPP1-12): díl s ozubeným kolem bez tabulky ozubení na listu (`výkres tabulka ozubení ne`). Profil
 * zubu určuje jen tabulka (kontrola kót i R16 ho proto vynechávají) – list agenta ✗ a export odmítnut, člověk ⚠.
 */
export function gearTableIssues(doc: CadDoc, s: Pick<DrawingDoc, "id"> | undefined, o: Partial<DrawingOptions>, opt: { agent?: boolean } = {}): DrawingIssue[] {
  if (doc.kind === "assembly" || o.gearTable !== false || o.bomOnly) return [];
  const gears = gearTablesOf(doc);
  if (!gears.length) return [];
  const text = tr("díl s ozubením bez tabulky ozubení (R22a): {0} – profil zubu určuje jen tabulka; zapněte ji: výkres tabulka ozubení ano", gears.map((g) => g.name).join(", "));
  return [{ level: opt.agent ? "error" : "warn", code: "drawing.gear-table-missing", kind: "other", text, data: { gears: gears.map((g) => g.name), agent: !!opt.agent }, ...(s?.id ? { sheetId: s.id } : {}) }];
}

/** Všechny kontroly listu stopy d (C1, C4, B08) a R22a pro vyhodnocení listu / `výkres stav`. */
export function sheetExtraIssues(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, res: Res, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, opt: { agent?: boolean; partHasDrawing?: (name: string) => boolean; parts?: boolean } = {}): DrawingIssue[] {
  return [...detailIssues(res, anns, s?.id), ...concentricIssues(res, anns, o, s?.id, doc), ...offSheetAnnIssues(res, anns, s?.id), ...(asmSheetCheck(doc, s, res, o, opt)?.issues ?? []), ...gearTableIssues(doc, s, o, opt)];
}

/**
 * Q26-08: kóta / popis / značka zčásti ZA HRANOU LISTU → ⚠ drawing.overlap se jménem (krátké id) a přesahem už ve
 * `výkres stav` a po vyhodnocení listu – dřív to řekl až export jako ✗ „chybí čáry 2, šipky 1“ bez příčiny (text kóty
 * uvnitř rámu kontrola překryvů nehlásí, i když její čáry a šipka list opustily).
 */
export function offSheetAnnIssues(res: Pick<DrawingResult, "texts"> & Partial<Pick<DrawingResult, "sheet" | "polys">>, anns: readonly DrawingAnnotation[], sheetId?: string): DrawingIssue[] {
  if (!res.sheet || !res.polys) return []; // list bez geometrie (dílčí výsledek) – není co měřit
  return offSheetIssues({ sheet: res.sheet, polys: res.polys, texts: res.texts, annRefs: Object.fromEntries(anns.map((a, i) => [a.id, annRef(anns, i)])) }).map((text) => ({ level: "warn" as const, code: "drawing.overlap", kind: "other" as const, text, ...(sheetId ? { sheetId } : {}) }));
}

/**
 * Brána exportu R22 (vlna 24, kolo 4 – OPP1-11, OPP1-12, INT2-R22-ASM): list agenta s ✗ úplnosti listu sestavy (kusovník,
 * pozice, celkové rozměry i výkres každého vyráběného dílu – stejné položky jako `výkres stav`) nebo bez tabulky ozubení se
 * nezapíše. Vrací nálezy pro varování exportu (člověk: otevřené body → PRACOVNÍ, soubor se zapíše).
 */
export function sheetTablesGate(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, sheetName: string, res: Res, o: Partial<DrawingOptions>, agent: boolean, gate: boolean, partHasDrawing?: (name: string) => boolean): DrawingIssue[] {
  const issues = [...(asmSheetCheck(doc, s, res, o, { agent, partHasDrawing })?.issues ?? []), ...gearTableIssues(doc, s, o, { agent })];
  const bad = gate ? issues.find((x) => x.level === "error") : undefined;
  if (bad) throw new CodedError(bad.code, [sheetName, tr("export odmítnut – {0}", bad.text)], undefined, "error");
  return issues;
}
