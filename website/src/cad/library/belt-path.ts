/**
 * Dráha řemene kolem dvou řemenic: kolo 1 má střed v počátku, kolo 2 na ose +X ve vzdálenosti C. Délka se měří na vztažné čáře řemene
 * (výpočtová / roztečná), osová vzdálenost se z ní dopočítá. Posunutá čára (hřbet, dno zubů) má stejné úhly opásání, jen jiný poloměr.
 */
import { tr } from "../i18n";
import { uid, type SketchEntity, type Vec2 } from "../types";
import { fmt, rnd } from "./util";

export type BeltPath = { r1: number; r2: number; C: number; /** polovina opásání kola 2 [rad] */ th: number; L: number; /** konce úseků na vztažné čáře: kolo 1 (půl), rovný, kolo 2, rovný, kolo 1 (půl) */ ends: number[] };

const lengthAt = (r1: number, r2: number, C: number) => {
  const th = Math.acos((r1 - r2) / C);
  return 2 * r1 * (Math.PI - th) + 2 * r2 * th + 2 * C * Math.sin(th);
};

/** nejkratší délka, při které se řemenice nedotýkají (`gap` = o kolik jejich obvody přečnívají vztažnou čáru, obě dohromady) */
export const minLength = (r1: number, r2: number, gap = 0) => lengthAt(r1, r2, r1 + r2 + gap + 0.5);

/** osová vzdálenost z délky; moc krátký řemen = srozumitelná chyba, nikdy jiný rozměr */
export function beltPath(L: number, d1: number, d2: number, gap = 0): BeltPath {
  const r1 = d1 / 2;
  const r2 = d2 / 2;
  if (!(L > 0 && r1 > 0 && r2 > 0)) throw new Error(tr("Délka řemene a průměry řemenic musí být kladné."));
  const need = minLength(r1, r2, gap);
  if (L < need) throw new Error(tr("Řemen délky {0} mm je na řemenice {1} a {2} mm krátký – řemenice by se překrývaly. Potřebná délka je aspoň {3} mm, nebo zadejte menší řemenice.", fmt(L), fmt(d1), fmt(d2), fmt(Math.ceil(need))));
  let lo = r1 + r2;
  let hi = L;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (lengthAt(r1, r2, m) < L) lo = m;
    else hi = m;
  }
  const C = (lo + hi) / 2;
  const th = Math.acos((r1 - r2) / C);
  const a = r1 * (Math.PI - th);
  const s = C * Math.sin(th);
  return { r1, r2, C, th, L, ends: [a, a + s, a + s + 2 * r2 * th, a + 2 * s + 2 * r2 * th, L] };
}

const polar = (cx: number, r: number, a: number): Vec2 => [cx + r * Math.cos(a), r * Math.sin(a)];
const line = (a: Vec2, b: Vec2): SketchEntity => ({ id: uid(), type: "line", a, b });
const arc = (a: Vec2, b: Vec2, c: Vec2): SketchEntity => ({ id: uid(), type: "arc", a, b, c });
export const round = (p: Vec2): Vec2 => [rnd(p[0], 6), rnd(p[1], 6)];

/** bod dráhy ve vzdálenosti `s` od levého bodu kola 1 (proti směru hodin), posunutý o `u` ven; `n` = směr ven, `d` = směr pohybu */
export function at(P: BeltPath, s: number, u = 0): { p: Vec2; n: Vec2; d: Vec2 } {
  const x = ((s % P.L) + P.L) % P.L;
  const k = seg(P, x);
  const from = k ? P.ends[k - 1] : 0;
  const onArc = (cx: number, r: number, a: number) => ({ p: polar(cx, r + u, a), n: [Math.cos(a), Math.sin(a)] as Vec2, d: [-Math.sin(a), Math.cos(a)] as Vec2 });
  if (k === 0) return onArc(0, P.r1, Math.PI + x / P.r1);
  if (k === 2) return onArc(P.C, P.r2, -P.th + (x - from) / P.r2);
  if (k === 4) return onArc(0, P.r1, P.th + (x - from) / P.r1);
  // rovné úseky: dolní běží od kola 1 ke kolu 2, horní zpět
  const a = k === 1 ? -P.th : P.th;
  const n: Vec2 = [Math.cos(a), Math.sin(a)];
  const d: Vec2 = [-n[1], n[0]];
  const c = k === 1 ? polar(0, P.r1 + u, a) : polar(P.C, P.r2 + u, a);
  return { p: [c[0] + d[0] * (x - from), c[1] + d[1] * (x - from)], n, d };
}
const seg = (P: BeltPath, x: number) => Math.max(0, P.ends.findIndex((e) => x < e));
const radius = (P: BeltPath, k: number) => (k === 2 ? P.r2 : k === 1 || k === 3 ? 0 : P.r1);

/** posun po čáře odsazené o `u` o délku `w` → nová poloha na vztažné čáře (přes tečné body) */
export function walk(P: BeltPath, s: number, w: number, u: number): number {
  let x = s;
  let left = Math.abs(w);
  const sg = Math.sign(w);
  for (let i = 0; i < 12 && left > 1e-9; i++) {
    const m = ((x + sg * 1e-7) % P.L + P.L) % P.L;
    const k = seg(P, m);
    const r = radius(P, k);
    const q = r ? (r + u) / r : 1; // délka na odsazené čáře na 1 mm vztažné
    const room = Math.max(1e-7, (sg > 0 ? P.ends[k] - m : m - (k ? P.ends[k - 1] : 0)) + 1e-7);
    const step = Math.min(room, left / q);
    x += sg * step;
    left -= step * q;
  }
  return x;
}

/** úsek odsazené čáry od `sa` do `sb` (sb ≥ sa) jako úsečky a oblouky rozdělené v tečných bodech */
export function between(P: BeltPath, sa: number, sb: number, u: number, from?: Vec2, to?: Vec2): SketchEntity[] {
  const out: SketchEntity[] = [];
  let x = sa;
  let p = from ?? round(at(P, sa, u).p);
  for (let i = 0; i < 20 && sb - x > 1e-6; i++) {
    const m = ((x + 1e-7) % P.L + P.L) % P.L;
    const k = seg(P, m);
    let end = Math.min(sb, x + (P.ends[k] - m) + 1e-7);
    if (sb - end < 1e-5) end = sb;
    const q = end === sb && to ? to : round(at(P, end, u).p);
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-5) out.push(radius(P, k) ? arc(p, round(at(P, (x + end) / 2, u).p), q) : line(p, q));
    p = q;
    x = end;
  }
  return out;
}

/** celá uzavřená čára odsazená o `u`; začíná v levém bodě kola 1 (tam leží rovina profilu XZ) */
export const loop = (P: BeltPath, u = 0): SketchEntity[] => {
  const p0 = round(at(P, 0, u).p);
  return between(P, 0, P.L, u, p0, p0);
};
export { arc, line };
