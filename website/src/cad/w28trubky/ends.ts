/**
 * TR28-05 – konce trubky čistým výpočtem: kde stěna trubky končí (šikmý řez, sedlový výřez), jaký profil má tvarovaný konec
 * a kolik materiálu spotřebuje. Tytéž vzorce řežou těleso (solid.ts) i kreslí rozvin (pattern.ts), takže spolu sedí.
 *
 * Místní souřadnice konce: x, y průřezu (viz section.ts), s = po ose VEN z trubky, s = 0 v koncovém bodu dráhy. U sedlového
 * výřezu koncový bod leží na ose hlavní trubky (posun mimo osu = vzdálenost os), dráhy v uzlu se tedy scházejí v jednom bodě.
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { Vec2 } from "../types";
import { sample } from "./section";
import type { EndSpec, TubeSpec } from "./spec";

const RAD = Math.PI / 180;
/** směr od osy pod úhlem φ: 0° = ven z prvního ohybu, kladně vpravo dokola podle směru osy trubky */
export const dirAt = (phi: number): Vec2 => [-Math.sin(phi * RAD), Math.cos(phi * RAD)];

/** výška řezu s(x, y); null = konec bez řezu (rovný nebo tvarovaný) */
export function cutHeight(e: EndSpec): ((x: number, y: number) => number) | null {
  const p = dirAt(e.rot);
  if (e.kind === "miter") return e.ang === 0 ? null : (x, y) => Math.tan(e.ang * RAD) * (x * p[0] + y * p[1]);
  if (e.kind !== "cope") return null;
  const R = e.d / 2 + e.gap;
  const [c, s] = [Math.cos(e.ax * RAD), Math.sin(e.ax * RAD)];
  // hlavní osa: směr m = sin(ax)·p + cos(ax)·ven, posunutá o off kolmo na obě osy; stěna leží na válci R
  return (x, y) => {
    const a = x * p[0] + y * p[1];
    const b = -x * p[1] + y * p[0] - e.off;
    return (a * c - Math.sqrt(Math.max(0, R * R - b * b))) / s;
  };
}
/** nejdelší a nejkratší místo řezu proti koncovému bodu (vnější i vnitřní hrana) */
export function cutRange(spec: Pick<TubeSpec, "sec" | "ends">, side: "a" | "b"): { max: number; min: number } {
  const e = spec.ends[side];
  const f = cutHeight(e);
  if (!f) return { max: 0, min: 0 };
  const outs = [spec.sec.outer, ...spec.sec.inner].map((g) => sample(g, 90, 90).map((q) => q.p));
  if (e.kind === "cope") {
    const p = dirAt(e.rot);
    const far = Math.max(...outs[0].map((q) => Math.abs(-q[0] * p[1] + q[1] * p[0] - e.off)));
    if (far > e.d / 2 + e.gap + 1e-6) throw new Error(tr("Sedlový výřez: trubka přečnívá přes hlavní trubku Ø{0} o {1} mm – zmenšete posun mimo osu, nebo zadejte větší hlavní trubku.", fmt(e.d), fmt(far - e.d / 2 - e.gap)));
  }
  const all = outs.flatMap((g) => g.map((q) => f(q[0], q[1])));
  return { max: Math.max(...all), min: Math.min(...all) };
}

/** vnější obrys tvarovaného konce kulaté trubky: body [s, ρ] od trubky ke konci; `mid` = prostřední bod oblouku */
export type Wall = { s: number; r: number; mid?: [number, number] }[];
export function formedWall(e: EndSpec, ro: number, t: number): { outer: Wall; inner: Wall; from: number } | null {
  if (e.kind === "swage") {
    const L = e.tr + e.len;
    const w = (r0: number, r1: number): Wall => [{ s: -L, r: r0 }, { s: -e.len, r: r1 }, { s: 0, r: r1 }];
    return { outer: w(ro, e.d / 2), inner: w(ro - t, e.d / 2 - t), from: L };
  }
  if (e.kind === "flange") {
    const L = 2 * t;
    return { outer: [{ s: -L, r: ro }, { s: -t, r: ro }, { s: -t, r: e.d / 2 }, { s: 0, r: e.d / 2 }], inner: [{ s: -L, r: ro - t }, { s: 0, r: ro - t }], from: L };
  }
  if (e.kind === "bead") {
    const w = 1.5 * e.t;
    if (e.len <= w) throw new Error(tr("Drážka vysoká {0} mm potřebuje střed aspoň {1} mm od konce.", fmt(e.t), fmt(w)));
    const L = e.len + w;
    const one = (r: number): Wall => [{ s: -L, r }, { s: -e.len + w, r, mid: [-e.len, r + e.t] }, { s: 0, r }];
    return { outer: [{ s: -L - t, r: ro }, ...one(ro)], inner: [{ s: -L - t, r: ro - t }, ...one(ro - t)], from: L + t };
  }
  return null;
}
/** délka oblouku o tětivě 2w a výšce h */
const arcLen = (w: number, h: number) => {
  const R = (w * w + h * h) / (2 * h);
  return 2 * R * Math.asin(Math.min(1, w / R));
};
/** o kolik je polotovar na tomto konci delší (+) nebo kratší (−) než dráha; tvarování = odhad podle střední čáry stěny */
export function endShift(spec: Pick<TubeSpec, "sec" | "ends">, side: "a" | "b"): number {
  const e = spec.ends[side];
  const { w, t } = spec.sec;
  if (e.kind === "miter" || e.kind === "cope") return cutRange(spec, side).max;
  if (e.kind === "cap") return -e.t;
  if (e.kind === "swage") return Math.hypot(e.tr, (e.d - w) / 2) - e.tr;
  if (e.kind === "flange") return (e.d - w) / 2;
  if (e.kind === "bead") return arcLen(1.5 * e.t, e.t) - 3 * e.t;
  return 0;
}
/** délka rovného konce, kterou úprava zabere (kontrola: nesmí zasáhnout do ohybu) */
export function endUse(spec: Pick<TubeSpec, "sec" | "ends">, side: "a" | "b"): number {
  const e = spec.ends[side];
  if (e.kind === "miter" || e.kind === "cope") return -cutRange(spec, side).min;
  if (e.kind === "press") return e.len + e.tr;
  if (e.kind === "cap") return e.t;
  return formedWall(e, spec.sec.w / 2, spec.sec.t)?.from ?? 0;
}
export function endText(spec: Pick<TubeSpec, "ends">, side: "a" | "b"): string {
  const e = spec.ends[side];
  const rot = e.rot ? `, ${tr("natočení {0}°", fmt(e.rot))}` : "";
  switch (e.kind) {
    case "flat": return tr("rovný řez");
    case "miter": return tr("šikmý řez {0}°", fmt(e.ang)) + rot;
    case "cope": return tr("sedlový výřez na Ø{0} pod {1}°", fmt(e.d), fmt(e.ax)) + (e.off ? `, ${tr("mimo osu {0}", fmt(e.off))}` : "") + rot + (e.gap ? `, ${tr("mezera {0}", fmt(e.gap))}` : "");
    case "swage": return tr("Ø{0} v délce {1}, náběh {2}", fmt(e.d), fmt(e.len), fmt(e.tr));
    case "flange": return tr("lem Ø{0}", fmt(e.d));
    case "bead": return tr("drážka výšky {0}, {1} od konce", fmt(e.t), fmt(e.len));
    case "press": return tr("zploštění na {0} v délce {1}, náběh {2}", fmt(e.t), fmt(e.len), fmt(e.tr)) + rot;
    case "cap": return tr("víčko {0} mm", fmt(e.t));
  }
}
