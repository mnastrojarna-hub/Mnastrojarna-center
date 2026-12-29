/**
 * TR28-08 – údaje trubky na výkrese: průřez, délka, konce, díry, tabulka ohybů a souřadnice bodů osy. Tatáž čísla jako okno a
 * `trubka stav`; kreslí se nad razítko stejnými čarami jako tabulka pružin.
 */
import { fmt } from "../agent-asm";
import { threadLabel } from "../defaults";
import { placementOf } from "../placements";
import { threadOfFeature, withThreadClass } from "../thread-spec";
import type { DText, Poly } from "../drawing";
import { tr } from "../i18n";
import { circleFrom3 } from "../sketch";
import { sample } from "./section";
import { noteBug } from "../w28hlaseni/quiet";
import type { CadDoc, Vec3 } from "../types";
import { benderOf } from "./bender";
import { dirAt, endText, formedWall } from "./ends";
import { endFrame } from "./end-frame";
import { at3, segFrames, spin } from "./path";
import { bendRows, holeRows } from "./report";
import { sectionText, sketchIn, tubesOf, tubeSpec, type TubeSpec } from "./spec";

export type TubeDrawTable = { title: string; /** dvojice veličina – hodnota (dvě na řádek) */ pairs: [string, string][]; /** řádky přes celou šířku */ wide: [string, string][]; bends: string[][]; points: string[][]; notes: string[]; /** osa ohybů (body modelu) */ axes: Vec3[][] };
const ROW = 4.6;
const f2 = (v: number) => fmt(Math.round(v * 100) / 100 + 0);

export function tubeSpecs(doc: CadDoc): { name: string; id: string; spec: TubeSpec }[] {
  return tubesOf(doc).flatMap((f) => {
    // odebraný nebo proniknutý tvar trubky není trubka (kanál v bloku)
    if (f.data?.mode === "cut" || f.data?.mode === "intersect") return [];
    try {
      return [{ name: f.name, id: f.id, spec: tubeSpec(f.data ?? {}, sketchIn(doc)) }];
    } catch (e) {
      noteBug(e, "tube.table"); // vadné zadání hlásí prvek sám
      return [];
    }
  });
}
export function tubeDrawTables(doc: CadDoc): TubeDrawTable[] {
  return tubeSpecs(doc).map(({ name, spec }) => {
    const b = benderOf(spec, doc);
    const R = [...new Set(b.lra.rows.map((r) => f2(r.R)))];
    const over = spec.mach.allowA + spec.mach.allowB;
    return {
      title: tr("Trubka „{0}“", name),
      pairs: [
        [tr("průřez"), sectionText(spec.sec)],
        [tr("rozvinutá délka"), `${f2(b.part - b.grow)} mm`],
        [tr("polotovar"), `${f2(b.blank)} mm${over ? ` (${tr("přídavky {0} + {1}", f2(spec.mach.allowA), f2(spec.mach.allowB))})` : ""}`],
        [tr("ohyby"), b.lra.rows.length ? `${b.lra.rows.length}× ${R.map((r) => `R${r}`).join(", ")}` : tr("bez ohybů")],
      ],
      wide: [
        ...(["a", "b"] as const).map((e): [string, string] => [e === "a" ? tr("začátek") : tr("konec"), [endText(spec, e), ...endThreads(doc, spec).filter((t) => t.side === e).map((t) => t.text)].join("; ")]),
        ...(spec.roll && spec.sec.kind !== "round" ? [[tr("natočení průřezu"), `${f2(spec.roll)}°`] as [string, string]] : []),
        ...holeRows(spec).map((h, i): [string, string] => [tr("díra {0}", i + 1), `Ø${f2(h.d)}${h.through ? ` ${tr("skrz")}` : ""}, ${tr("po ose {0}", f2(h.at))}, ${f2(h.phi)}°; X ${f2(h.p[0])} Y ${f2(h.p[1])} Z ${f2(h.p[2])}${h.bend ? ` – ${tr("vrtat po ohnutí")}` : ""}`]),
      ],
      bends: b.lra.rows.length ? [[tr("ohyb"), tr("posuv"), tr("natočení"), tr("úhel"), tr("nastavit"), tr("poloměr"), tr("oblouk")], ...bendRows(b).map((r) => [String(r.n), r.l, `${r.r}°`, `${r.a}°`, r.set === "?" ? "–" : `${r.set}°`, `R${r.R}`, r.arc]), [tr("konec"), f2(b.feed.last), "", "", "", "", ""]] : [],
      points: [[tr("bod osy"), "X", "Y", "Z"], ...spec.pts.map((p, i) => [String(i + 1), ...p.p.map(f2)])],
      axes: spec.path.segs.flatMap((s) => (s.kind === "line" ? [] : [Array.from({ length: 25 }, (_, i) => spin(s.at.map((x, k) => x - s.center[k]) as Vec3, s.axis, (s.angle * i) / 24).map((x, k) => x + s.center[k]) as Vec3)])),
      notes: b.lra.rows.length ? [b.spring.by === "test" ? tr("Nastavit = podle zkoušky odpružení.") : b.spring.by === "material" ? tr("Nastavit = odhad odpružení, rozhoduje zkušební kus.") : tr("Odpružení určit zkušebním kusem."), tr("Úhel 0° je na vnější straně prvního ohybu.")] : [],
    };
  });
}
/** závity (prvek Závit) v ose na konci trubky – patří do tabulky ke svému konci */
function endThreads(doc: CadDoc, spec: TubeSpec): { id: string; side: "a" | "b"; text: string }[] {
  return doc.features.flatMap((f) => {
    if (f.suppressed || f.type !== "thread") return [];
    const th = threadOfFeature(f);
    const pl = placementOf(f);
    if (!th || !pl) return [];
    const side = (["a", "b"] as const).find((e) => {
      const { p, d } = endFrame(spec.path, spec.roll, e);
      const v = pl.position.map((x, k) => x - p[k]) as Vec3;
      const along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      const off = Math.hypot(...v.map((x, k) => x - along * d[k]));
      return off < 1e-3 && Math.abs(along) < th.length + 1 && Math.abs(Math.abs(pl.dir[0] * d[0] + pl.dir[1] * d[1] + pl.dir[2] * d[2]) - 1) < 1e-6;
    });
    return side ? [{ id: f.id, side, text: tr("závit {0}, délka {1}", withThreadClass(threadLabel(th.designation), th.cls), f2(th.length)) }] : [];
  });
}
/** díl pro kontrolu kót: závity na koncích trubky určuje tabulka na listu, zvlášť se nekótují */
export function withoutEndThreads(doc: CadDoc, on: boolean): CadDoc {
  if (!on || !doc.features.some((f) => f.type === "thread")) return doc;
  const ids = new Set(tubeSpecs(doc).flatMap(({ spec }) => endThreads(doc, spec).map((t) => t.id)));
  return ids.size ? { ...doc, features: doc.features.filter((f) => !ids.has(f.id)) } : doc;
}
/** oblouky trubky v pohledech (střed, osa, poloměr): určuje je tabulka, značka středu ani kontrola R16 je nebere */
export function tubeArcs(doc: CadDoc): { p: Vec3; dir: Vec3; r: number }[] {
  return tubeSpecs(doc).flatMap(({ spec }) => {
    const { sec, path, roll } = spec;
    const out: { p: Vec3; dir: Vec3; r: number }[] = [];
    const arcs = [sec.outer, ...sec.inner].flatMap((g) => g.flatMap((s) => (s.kind === "arc" ? [circleFrom3(s.a, s.m, s.b)] : []))).filter((c) => !!c);
    const fr = segFrames(path, roll);
    path.segs.forEach((s, i) => {
      if (s.kind === "line") return void out.push(...arcs.map((c) => ({ p: at3(fr[i], c!.c[0], c!.c[1]), dir: s.dir, r: c!.r })));
      // poloměry hran a obrysu ohybu: vzdálenosti bodů průřezu od osy ohybu
      const f = fr[i];
      const n = s.at.map((x, k) => (x - s.center[k]) / s.r) as Vec3;
      const rs = [sec.outer, ...sec.inner].flatMap((g) => sample(g, 2).map((q) => at3(f, q.p[0], q.p[1]))).map((p) => p.reduce((a, x, k) => a + (x - s.center[k]) * n[k], 0));
      out.push(...[...new Set(rs.map((r) => Math.round(r * 1e6) / 1e6))].map((r) => ({ p: s.center, dir: s.axis, r })));
    });
    for (const side of ["a", "b"] as const) {
      const e = spec.ends[side];
      const f = endFrame(path, roll, side);
      const q0 = { ...f, p: [0, 0, 0] as Vec3 };
      const wall = sec.kind === "round" ? formedWall(e, sec.w / 2, sec.t) : null;
      for (const w of wall ? [...wall.outer, ...wall.inner] : []) out.push({ p: f.p, dir: f.d, r: w.r });
      const [x, y] = dirAt(e.rot);
      if (e.kind === "cope") {
        const A = (e.ax * Math.PI) / 180;
        const [p, b] = [at3(q0, x, y), at3(q0, -y, x)];
        out.push({ p: f.p.map((v, k) => v + b[k] * e.off) as Vec3, dir: p.map((v, k) => Math.sin(A) * v + Math.cos(A) * f.d[k]) as Vec3, r: e.d / 2 + e.gap });
      }
      if (e.kind === "press") {
        const half = (Math.PI * (sec.w - e.t)) / 4;
        const [c, s] = [Math.cos((e.rot * Math.PI) / 180), Math.sin((e.rot * Math.PI) / 180)];
        for (const k of [-1, 1]) for (const r of [e.t / 2, e.t / 2 - sec.t]) if (r > 0) out.push({ p: at3(f, k * half * c, k * half * s), dir: f.d, r });
      }
    }
    for (const h of holeRows(spec)) out.push({ p: h.p, dir: h.dir, r: h.d / 2 });
    return out;
  });
}
const gridRows = (t: TubeDrawTable) => Math.max(t.bends.length, t.points.length);
const heightOf = (t: TubeDrawTable) => (1 + Math.ceil(t.pairs.length / 2) + t.wide.length + gridRows(t) + t.notes.length) * ROW;
export const tubeTableHeight = (l: TubeDrawTable[] | undefined): number => (l ?? []).reduce((h, t) => h + heightOf(t) + 3, 0);

/** nakreslí tabulky v šířce `w` od `x` tak, že končí na `yBottom` */
export function drawTubeTables(x: number, yBottom: number, w: number, list: TubeDrawTable[], polys: Poly[], texts: DText[]): void {
  let y = yBottom;
  for (const t of [...list].reverse()) {
    const h = heightOf(t);
    const y0 = y - 3 - h;
    const line = (a: [number, number], b: [number, number], width?: number) => polys.push({ layer: width ? "frame" : "title", ...(width ? { width } : {}), pts: [a, b] });
    polys.push({ layer: "frame", width: 0.7, pts: [[x, y0], [x + w, y0], [x + w, y0 + h], [x, y0 + h], [x, y0]] });
    const text = (s: string, tx: number, row: number, bold = false, anchor: "start" | "end" = "start") => texts.push({ x: tx, y: y0 + (row + 1) * ROW - 1.3, s, size: 2.4, ...(bold ? { bold } : {}), anchor, layer: "text" });
    text(t.title, x + 1.5, 0, true);
    let r = 1;
    const rule = (at = r, width?: number) => line([x, y0 + at * ROW], [x + w, y0 + at * ROW], width);
    rule(r, 0.5);
    const pw = [0.17, 0.33, 0.17, 0.33].map((k) => k * w);
    const pr = Math.ceil(t.pairs.length / 2);
    t.pairs.forEach(([k, v], i) => {
      const left = x + (i % 2 ? w / 2 : 0);
      text(k, left + 1.2, r + Math.floor(i / 2), true);
      text(v, left + pw[0] + 1.2, r + Math.floor(i / 2));
    });
    for (let i = 1; i <= pr; i++) rule(r + i);
    line([x + w / 2, y0 + r * ROW], [x + w / 2, y0 + (r + pr) * ROW]);
    line([x + w / 2 + pw[2], y0 + r * ROW], [x + w / 2 + pw[2], y0 + (r + pr) * ROW]);
    const top = r;
    r += pr;
    for (const [k, v] of t.wide) {
      text(k, x + 1.2, r, true);
      text(v, x + pw[0] + 1.2, r);
      rule(++r);
    }
    line([x + pw[0], y0 + top * ROW], [x + pw[0], y0 + r * ROW]);
    const n = gridRows(t);
    rule(r, 0.5);
    const grid = (g: string[][], gx: number, gw: number) => {
      if (!g.length) return;
      const c = gw / g[0].length;
      g.forEach((cells, i) => cells.forEach((s, k) => s && text(s, gx + (k + 1) * c - 1.2, r + i, i === 0, "end")));
      for (let i = 1; i < n; i++) line([gx, y0 + (r + i) * ROW], [gx + gw, y0 + (r + i) * ROW]);
      for (let k = 1; k < g[0].length; k++) line([gx + k * c, y0 + r * ROW], [gx + k * c, y0 + (r + n) * ROW]);
    };
    const bw = t.bends.length ? w * 0.63 : 0;
    grid(t.bends, x, bw);
    grid(t.points, x + bw, w - bw);
    if (bw) line([x + bw, y0 + r * ROW], [x + bw, y0 + (r + n) * ROW], 0.5);
    r += n;
    for (const s of t.notes) {
      rule(r, 0.5);
      text(s, x + 1.2, r++);
    }
    y = y0;
  }
}
