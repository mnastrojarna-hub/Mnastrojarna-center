/**
 * Měření 2D výkresu jedním klepnutím (DD27-04): čára → délka, kružnice → průměr, oblouk → poloměr, dva body → vzdálenost,
 * bod a čára → kolmá vzdálenost, dvě čáry → rozteč nebo úhel, vnitřek obrysu → plocha. Čisté výpočty bez okna; výsledek
 * nese i zápis kóty (`dim`), kterou z něj jde rovnou udělat.
 */
import { getLang, tr } from "../../i18n";
import { boundaryAt, type Loop } from "../annot/boundary";
import { dimGeom, dimMeasuredText } from "../annot/kinds-annot";
import { loopArea } from "../annot/patterns";
import type { DDimension } from "../annot/types";
import { cClosest, cEnd, cLength, cStart, type Curve } from "../curves";
import { add, angleOf, bulgeArc, cross, deg, dist, dot, mid, sub, TAU, unit } from "../geom";
import { entityCurves, kindOf, type KindCtx } from "../kinds";
import type { DraftEntity, DraftModel, Vec2 } from "../model";
import { UNITS } from "../units";

export type MeasureKind = "length" | "diameter" | "radius" | "distance" | "gap" | "angle" | "area" | "mass" | "dimension";
export type Measurement = {
  kind: MeasureKind;
  /** hlavní hodnota v jednotkách výkresu (úhel ve stupních) */
  value: number;
  /** co je to za míru a hodnota s jednotkou, např. „Délka čáry“ a „120 mm“ */
  label: string;
  text: string;
  /** doplňující řádky [popisek, hodnota] */
  rows: [string, string][];
  /** kde se měřilo (místo výsledku ve výkresu) */
  at: Vec2;
  /** měřená čára ke zvýraznění */
  a?: Vec2;
  b?: Vec2;
  ids: string[];
  /** ručně přepsaný text kóty – neodpovídá geometrii */
  warn?: string;
  /** kóta z výsledku: příkaz a jeho zadání (umístění se doplní klepnutím) */
  dim?: { cmd: string; pre: string[] };
};

/** číslo pro člověka: nejvýš 3 desetinná místa (malé hodnoty 3 platné číslice), bez koncových nul, desetinná čárka podle jazyka */
export function shopNumber(v: number, max = 3): string {
  const a = Math.abs(v);
  const d = a > 0 && a < 0.01 ? Math.min(9, 2 - Math.floor(Math.log10(a))) : max;
  const s = d > 0 ? v.toFixed(d).replace(/\.?0+$/, "") : v.toFixed(0);
  const t = s === "-0" || s === "" ? "0" : s;
  return getLang() === "en" ? t : t.replace(".", ",");
}
const unitOf = (m: DraftModel) => (m.vars.units === "unitless" ? "" : ` ${UNITS[m.vars.units].label}`);
export const shopLen = (v: number, m: DraftModel) => `${shopNumber(v)}${unitOf(m)}`;
export const shopArea = (v: number, m: DraftModel) => `${shopNumber(v, 2)}${unitOf(m) ? `${unitOf(m)}²` : ""}`;
export const shopAngle = (v: number) => `${shopNumber(v, 2)}°`;

/** bod pro zápis příkazu (tečka, bez exponentu) */
export const ptText = (p: Vec2) => p.map((v) => String(+v.toFixed(9)).replace(/^(-?[\d.]+)e.*$/, (_, x: string) => (Math.abs(v) < 1e-6 ? "0" : x))).join(",");

/** úsek entity nejblíž bodu: celá úsečka, úsek křivky, oblouk nebo kružnice */
export function nearestCurve(e: DraftEntity, p: Vec2, ctx: KindCtx): Curve | null {
  let best: Curve | null = null;
  let bd = Infinity;
  for (const c of entityCurves(e, ctx)) {
    const d = cClosest(c, p).d;
    if (d < bd) (bd = d), (best = c);
  }
  return best;
}

const linear = (a: Vec2, b: Vec2): Measurement["dim"] => {
  const axis = Math.abs(a[0] - b[0]) < 1e-9 || Math.abs(a[1] - b[1]) < 1e-9;
  return axis ? { cmd: "DIM", pre: ["_points", ptText(a), ptText(b)] } : { cmd: "DIMALIGNED", pre: [ptText(a), ptText(b)] };
};

/** vzdálenost dvou bodů s rozkladem na vodorovný a svislý směr */
export function measurePoints(m: DraftModel, a: Vec2, b: Vec2, ids: string[] = [], label = tr("Vzdálenost bodů")): Measurement {
  const d = sub(b, a);
  const v = Math.hypot(d[0], d[1]);
  const skew = Math.abs(d[0]) > 1e-9 && Math.abs(d[1]) > 1e-9;
  return {
    kind: "distance",
    value: v,
    label,
    text: shopLen(v, m),
    rows: skew ? [[tr("vodorovně"), shopLen(Math.abs(d[0]), m)], [tr("svisle"), shopLen(Math.abs(d[1]), m)], [tr("úhel"), shopAngle((deg(angleOf(d)) + 360) % 360)]] : [],
    at: b,
    a,
    b,
    ids,
    ...(v > 1e-12 ? { dim: linear(a, b) } : {}),
  };
}

/** plocha a obvod smyček (největší = obrys, ostatní = otvory uvnitř) */
export function loopsArea(loops: Loop[]): { area: number; perimeter: number; holes: number } {
  const r = loops
    .map((l) => {
      let p = 0;
      l.pts.forEach((A, i) => {
        const B = l.pts[(i + 1) % l.pts.length];
        const b = l.bulges?.[i] ?? 0;
        if (!b) return void (p += dist(A, B));
        const c = bulgeArc(A, B, b);
        p += c.r * c.sweep;
      });
      return { a: Math.abs(loopArea(l.pts, l.bulges)), p };
    })
    .sort((x, y) => y.a - x.a);
  return { area: r.reduce((s, x, i) => (i ? s - x.a : x.a), 0), perimeter: r[0]?.p ?? 0, holes: Math.max(0, r.length - 1) };
}

/** entita pod kurzorem → její míra */
export function measureEntity(m: DraftModel, e: DraftEntity, p: Vec2, ctx: KindCtx = { model: m }): Measurement | null {
  if (e.type === "dimension") {
    const d = e as DDimension;
    const g = dimGeom(d, ctx);
    const ang = d.kind === "angular" || d.kind === "angular3";
    const manual = !!d.text && !d.text.includes("<>");
    return {
      kind: "dimension",
      value: g.measured,
      label: tr("Kóta – skutečná míra ve výkresu"),
      text: ang ? shopAngle(g.measured) : shopLen(g.measured, m),
      rows: manual ? [[tr("napsaný text"), d.text!]] : [[tr("kóta ukazuje"), dimMeasuredText(d, ctx)]],
      at: p,
      ids: [e.id],
      ...(manual ? { warn: tr("Text kóty je přepsaný ručně, neřídí se výkresem.") } : {}),
    };
  }
  const c = nearestCurve(e, p, ctx);
  if (!c) return null;
  const whole = kindOf(e)?.measure?.(e, ctx);
  const rest: [string, string][] = [];
  if (whole?.closed && whole.area && entityCurves(e, ctx).length > 1) rest.push([tr("celý obrys"), shopLen(whole.length ?? 0, m)], [tr("plocha"), shopArea(whole.area, m)]);
  const pre = [`${e.id}@${ptText(p)}`];
  if (c.k === "line") {
    if (c.inf) return null;
    const r = measurePoints(m, c.a, c.b, [e.id], tr("Délka čáry"));
    return { ...r, kind: "length", at: p, rows: [...r.rows, ...rest] };
  }
  if (c.k === "arc") {
    if (c.sweep >= TAU - 1e-9)
      return { kind: "diameter", value: 2 * c.r, label: tr("Průměr"), text: `Ø ${shopLen(2 * c.r, m)}`, rows: [[tr("poloměr"), shopLen(c.r, m)], [tr("obvod"), shopLen(TAU * c.r, m)], [tr("střed"), `${shopNumber(c.c[0])}; ${shopNumber(c.c[1])}`]], at: p, a: [c.c[0] - c.r, c.c[1]], b: [c.c[0] + c.r, c.c[1]], ids: [e.id], dim: { cmd: "DIM", pre } };
    return { kind: "radius", value: c.r, label: tr("Poloměr oblouku"), text: `R ${shopLen(c.r, m)}`, rows: [[tr("průměr"), shopLen(2 * c.r, m)], [tr("délka oblouku"), shopLen(c.r * c.sweep, m)], [tr("úhel"), shopAngle(deg(c.sweep))], ...rest], at: p, a: c.c, b: cClosest(c, p).p, ids: [e.id], dim: { cmd: "DIM", pre } };
  }
  if (c.k === "ell") {
    const [u, v] = [Math.hypot(...c.u), Math.hypot(...c.v)].sort((x, y) => y - x);
    return { kind: "length", value: 2 * u, label: tr("Elipsa – delší průměr"), text: shopLen(2 * u, m), rows: [[tr("kratší průměr"), shopLen(2 * v, m)], [tr("délka čáry"), shopLen(cLength(c), m)]], at: p, a: sub(c.c, u === Math.hypot(...c.u) ? c.u : c.v), b: add(c.c, u === Math.hypot(...c.u) ? c.u : c.v), ids: [e.id] };
  }
  return { kind: "length", value: cLength(c), label: tr("Délka křivky"), text: shopLen(cLength(c), m), rows: [[tr("spojnice konců"), shopLen(dist(cStart(c), cEnd(c)), m)], ...rest], at: p, ids: [e.id] };
}

/** bod a entita: nejkratší (kolmá) vzdálenost k čáře, u kružnice i vzdálenost ke středu */
export function measurePointEntity(m: DraftModel, a: Vec2, e: DraftEntity, p: Vec2, ctx: KindCtx = { model: m }): Measurement | null {
  const c = nearestCurve(e, p, ctx);
  if (!c) return null;
  // kolmice na čáru vede i mimo její konec (rozteč hran, které se nepřekrývají)
  const r = measurePoints(m, a, c.k === "line" ? foot(a, c.a, c.b) : cClosest(c, a).p, [e.id], tr("Kolmá vzdálenost"));
  if (c.k === "arc") r.rows.unshift([tr("ke středu"), shopLen(dist(a, c.c), m)]);
  return { ...r, at: p };
}
const foot = (p: Vec2, a: Vec2, b: Vec2): Vec2 => {
  const u = unit(sub(b, a));
  const t = dot(sub(p, a), u);
  return [a[0] + u[0] * t, a[1] + u[1] * t];
};

/** dvě čáry: rovnoběžné → rozteč, jinak úhel mezi nimi (menší z obou) */
export function measureLines(m: DraftModel, l1: { id: string; a: Vec2; b: Vec2; p: Vec2 }, l2: { id: string; a: Vec2; b: Vec2; p: Vec2 }): Measurement | null {
  const u = unit(sub(l1.b, l1.a));
  const v = unit(sub(l2.b, l2.a));
  const s = Math.abs(cross(u, v));
  if (s < 1e-6) {
    const c = mid(l2.a, l2.b);
    const q = foot(c, l1.a, l1.b);
    if (dist(c, q) < 1e-9) return null; // táž přímka
    return { ...measurePoints(m, q, c, [l1.id, l2.id], tr("Rozteč rovnoběžných čar")), kind: "gap", at: l2.p };
  }
  const a = deg(Math.atan2(s, Math.abs(dot(u, v))));
  return { kind: "angle", value: a, label: tr("Úhel mezi čarami"), text: shopAngle(a), rows: a < 90 - 1e-9 ? [[tr("doplněk"), shopAngle(180 - a)]] : [], at: l2.p, ids: [l1.id, l2.id], dim: { cmd: "DIMANGULAR", pre: [`${l1.id}@${ptText(l1.p)}`, `${l2.id}@${ptText(l2.p)}`] } };
}

/** osy a neviditelné hrany (podle typu čáry) obrys nedělí – plocha desky se měří celá, i když přes ni vede osa */
export const isAxis = (m: DraftModel, e: DraftEntity) => {
  const own = e.linetype && !/^by(layer|block)$/i.test(e.linetype) ? e.linetype : m.layers.find((l) => l.name === e.layer)?.linetype;
  return /center|dash|hidden|phantom|divide|border|dot|osa|mitte|verdeckt|strich/i.test(own ?? "");
};
/** plocha uzavřené oblasti kolem bodu, otvory uvnitř se odečtou */
export function measureArea(m: DraftModel, list: readonly DraftEntity[], p: Vec2): Measurement | null {
  const solid = list.filter((e) => !isAxis(m, e));
  const r = boundaryAt(m, solid, p, true) ?? boundaryAt(m, list, p, true);
  if (!r) return null;
  const x = loopsArea(r.loops);
  return { kind: "area", value: x.area, label: tr("Plocha"), text: shopArea(x.area, m), rows: [[tr("obvod"), shopLen(x.perimeter, m)], ...(x.holes ? ([[tr("odečtené otvory"), String(x.holes)]] as [string, string][]) : [])], at: p, ids: r.ids };
}
