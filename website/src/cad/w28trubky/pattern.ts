/**
 * TR28-05 – rozvin pláště trubky: šablona konce na papír 1:1 a celá trubka pro laser. Jen popis tvaru; DXF, SVG, PDF i 2D výkres
 * dělá stávající rozvin plechu (w27rozvin/draft.ts). Díváme se zvenku, osa trubky míří vzhůru.
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { BendLine } from "../w27rozvin/develop";
import type { Curve } from "../w27rozvin/geom";
import type { Pattern, PatternPart } from "../w27rozvin/pattern";
import type { Vec2 } from "../types";
import { cutHeight, cutRange, endShift, endText } from "./ends";
import { sample } from "./section";
import { sectionText, type TubeSpec } from "./spec";

export type Which = "all" | "a" | "b" | "ends";
const curve = (pts: Vec2[]): Curve => ({ pts, bulges: pts.slice(1).map(() => 0) });
const cut = (spec: TubeSpec, s: "a" | "b") => spec.ends[s].kind === "miter" || spec.ends[s].kind === "cope";
export const cutEnds = (spec: TubeSpec): ("a" | "b")[] => (["a", "b"] as const).filter((s) => cut(spec, s));

/** poloha po ose → poloha na rovném polotovaru (oblouky kratší o prodloužení při ohýbání) */
export function devAt(spec: TubeSpec, at: number): number {
  let l = 0;
  let out = 0;
  for (const s of spec.path.segs) {
    const k = s.kind === "bend" ? 1 - spec.mach.stretch / 100 : 1;
    if (at <= l + s.len) return out + (at - l) * k;
    l += s.len;
    out += s.len * k;
  }
  return out + (at - l);
}

export function tubePattern(spec: TubeSpec, name: string, which: Which = "all"): Pattern {
  const round = spec.sec.kind === "round";
  const r = spec.sec.w / 2;
  const base = sample(spec.sec.outer, 90, 30);
  const U = base[base.length - 1].at;
  // šev mimo díry
  const seam = !round ? 0 : ([0, 180, 90, 270, 45, 135, 225, 315].find((a) => spec.holes.every((h) => [0, ...(h.through ? [180] : [])].every((q) => (Math.abs((((h.phi + q - a) % 360) + 540) % 360 - 180) * Math.PI * r) / 180 > (Math.asin(h.d / 2 / r) * r) + 0.5))) ?? 0);
  const k0 = round ? Math.round((seam / 360) * (base.length - 1)) : 0;
  const ring = [...base.slice(k0), ...base.slice(1, k0 + 1)].map((q, i, all) => ({ p: q.p, at: i === all.length - 1 ? U : (q.at - base[k0].at + U) % U }));
  if (ring.length) ring[0].at = 0;
  /** horní / dolní hrana pláště po obvodu */
  const edge = (s: "a" | "b", y0: number): Vec2[] => {
    const f = cutHeight(spec.ends[s]);
    const flat = endShift(spec, s);
    const k = s === "a" ? -1 : 1;
    return ring.map((q): Vec2 => [q.at, y0 + k * (f ? f(q.p[0], q.p[1]) : flat)]).filter((q, i, all) => i === 0 || i === all.length - 1 || !!f);
  };
  // osové rysky: 1 = ven z prvního ohybu, dál po čtvrtinách
  const marks = [0, 1, 2, 3].map((k) => {
    const q = round ? ((((k * 90 - seam) % 360) + 360) % 360) / 360 * U : quarter(ring, k);
    return { n: k + 1, x: q, phi: k * 90 };
  }).sort((a, b) => a.x - b.x);
  const yAt = (e: Vec2[], x: number) => {
    const i = Math.max(1, e.findIndex((q) => q[0] >= x - 1e-9));
    const [p, q] = [e[i - 1], e[i]];
    return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0] || 1);
  };
  const part = (nm: string, lo: Vec2[], hi: Vec2[], info: string[], more: { lines?: BendLine[]; holes?: Curve[] } = {}): PatternPart => {
    const lines: BendLine[] = marks.map((m) => {
      const [a, b]: [Vec2, Vec2] = [[m.x, yAt(lo, m.x)], [m.x, yAt(hi, m.x)]];
      return { n: m.n, a, b, angle: m.phi, kind: "roll" as const, at: m.x, len: Math.abs(b[1] - a[1]) };
    }).filter((l) => l.at > 1e-6 && l.at < U - 1e-6);
    return { name: nm, count: 1, cut: curve([...lo, ...hi.slice().reverse(), lo[0]]), holes: more.holes ?? [], seams: [], lines: [...lines, ...(more.lines ?? [])], info };
  };
  const seamText = tr("okraj rozvinu (spoj) leží {0}° od rysky 1", fmt(seam));
  const read = [tr("ryska 1 = vnější strana prvního ohybu, 2–4 po čtvrtinách obvodu"), seamText];
  const parts: PatternPart[] = [];
  const sides = which === "ends" ? cutEnds(spec) : which === "a" || which === "b" ? [which] : [];
  for (const s of sides) {
    const { max, min } = cutRange(spec, s);
    const seg = spec.path.segs[s === "a" ? 0 : spec.path.segs.length - 1];
    const free = seg.kind === "line" ? seg.len : 0;
    if (-min > free + 1e-6) throw new Error(tr("Řez konce zasahuje {0} mm do trubky, ale rovný kus má jen {1} mm – prodlužte rovný konec.", fmt(-min), fmt(free)));
    const H = Math.min(free, -min + Math.max(20, 0.4 * spec.sec.w));
    const straight = [ring[0], ring[ring.length - 1]].map((q): Vec2 => [q.at, 0]);
    const e = edge(s, 0).map((q): Vec2 => [q[0], s === "b" ? q[1] + H : q[1] - H]);
    const info = [endText(spec, s), tr("rovná hrana šablony leží {0} mm od nejdelší špičky", fmt(H + max)), ...read];
    parts.push(s === "b" ? part(tr("Šablona – konec"), straight, e, info) : part(tr("Šablona – začátek"), e, straight, info));
  }
  if (!parts.length) {
    const L = devAt(spec, spec.path.length);
    const lines: BendLine[] = [];
    let at = 0;
    let n = 0;
    for (const s of spec.path.segs) {
      if (s.kind === "bend") {
        n++;
        for (const q of [at, at + s.len]) lines.push({ n, a: [0, devAt(spec, q)], b: [U, devAt(spec, q)], angle: 0, kind: "bend", at: devAt(spec, q), len: U });
      }
      at += s.len;
    }
    const holes = spec.holes.flatMap((h) => [h.phi, ...(h.through ? [h.phi + 180] : [])].map((phi): Curve => {
      const x0 = (((((phi - seam) % 360) + 360) % 360) / 360) * U;
      const y0 = devAt(spec, h.at);
      const m = 96;
      const pts = Array.from({ length: m }, (_, i): Vec2 => [x0 + r * Math.asin((h.d / 2 / r) * Math.sin((2 * Math.PI * i) / m)), y0 + (h.d / 2) * Math.cos((2 * Math.PI * i) / m)]);
      return curve([...pts, pts[0]]);
    }));
    parts.push(part(tr("Plášť trubky"), edge("a", 0), edge("b", L), [tr("obvod {0} mm, délka polotovaru {1} mm bez přídavků na upnutí", fmt(U), fmt(L + endShift(spec, "a") + endShift(spec, "b"))), ...(n ? [tr("vodorovné čáry = začátek a konec ohybu, číslo ohybu")] : []), ...read], { lines, holes }));
  }
  return { title: name, t: spec.sec.t, sub: [tr("trubka {0}, rozvin vnějšího povrchu – popisem ven", sectionText(spec.sec))], parts };
}
/** průsečík obrysu s osou průřezu: 0 = nahoře, 1 = vlevo, 2 = dole, 3 = vpravo */
function quarter(ring: { p: Vec2; at: number }[], k: number): number {
  const d: Vec2 = [[0, 1], [-1, 0], [0, -1], [1, 0]][k] as Vec2;
  if (k === 0 && Math.abs(ring[0].p[0]) < 1e-9 && ring[0].p[1] > 0) return 0;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    const [x, y] = [a.p, b.p].map((q) => q[0] * d[1] - q[1] * d[0]);
    if (x * y > 0 || x === y) continue;
    const t = x / (x - y);
    const q: Vec2 = [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t];
    if (q[0] * d[0] + q[1] * d[1] > 0) return a.at + (b.at - a.at) * t;
  }
  return 0;
}
