/**
 * KT28-18: klínový a plochý řemen po dráze. Řemen je jeden díl (u vícedrážkové řemenice N kusů vedle sebe) tažený po celé dráze kolem
 * kol a napínáků. Vztažná čára: klínový = výpočtový průměr dp (délka Lw), plochý = vnitřní strana řemene (délka Li).
 * Průřezy klínových řemenů a řady délek jsou tytéž jako u normálií (library/belt-tables.ts – zdroje v jejím záhlaví).
 */
import { tr } from "../i18n";
import { arc, line } from "../library/belt-path";
import { BELT_COLOR, BELT_MATERIAL, topOffset, vSection } from "../library/belt-shape";
import { V_CLASSIC, V_NARROW, type VProfile } from "../library/belt-tables";
import { vName } from "../library/belts";
import { vGroove } from "../library/gears";
import { fmt, part, sketch, XY } from "../library/util";
import { uid, type CadDoc, type SketchEntity, type SmoothBelt, type Vec2 } from "../types";
import type { ChainPath } from "./chain-path";

/** druh řemene zadaný příkazem: profil klínového, nebo šířka × tloušťka plochého */
export type BeltType = { v: string } | { b: number; t: number };
export const vProfile = (k: string): VProfile | undefined => V_NARROW[k] ?? V_CLASSIC[k];
export const V_NAMES = [...Object.keys(V_NARROW), ...Object.keys(V_CLASSIC)];

/** hřbet nad vztažnou čárou [mm] – o tolik dál běží napínák, který tlačí zvenku na hřbet */
export const backOf = (x: BeltType): number => ("v" in x ? topOffset(vProfile(x.v)!.b, vProfile(x.v)!.bd, vProfile(x.v)!.dl) : x.t);
/** neutrální vlákno nad vztažnou čárou: klínový na dp, plochý v půli tloušťky (stejnorodý průřez) – rozhoduje o převodu */
export const neutralOf = (x: BeltType): number => ("v" in x ? 0 : x.t / 2);
export const beltTypeOf = (b: SmoothBelt): BeltType => (b.v ? { v: b.v } : { b: b.b, t: b.t });
export const beltLabel = (x: BeltType) => ("v" in x ? x.v : `${fmt(x.b)}×${fmt(x.t)}`);
/** rozteč drážek vícedrážkové řemenice; 0 = profil ji v tabulce nemá */
export const grooveStep = (x: BeltType): number => ("v" in x ? (vGroove(x.v)?.e ?? 0) : 0);

/** nejbližší delší délka běžné řady; null = řada není v tabulce nebo je řemen delší */
export function seriesLength(x: BeltType, L: number): number | null {
  const lens = "v" in x ? vProfile(x.v)?.lens : undefined;
  return lens?.split(" ").map(Number).find((v) => v >= L - 0.05) ?? null;
}

const section = (x: BeltType): Vec2[] => {
  if ("v" in x) {
    const p = vProfile(x.v)!;
    return vSection(p.b, p.h, p.u, topOffset(p.b, p.bd, p.dl));
  }
  return [[0, -x.b / 2], [x.t, -x.b / 2], [x.t, x.b / 2], [0, x.b / 2]];
};

/** těleso řemene v rovině dráhy (počátek = střed prvního kola); `L` jen do označení, tvar jde po dráze */
export function smoothBeltDoc(x: BeltType, path: ChainPath, L: number): CadDoc {
  const len = path.segs.map((s) => s.len);
  const straight = path.segs.map((s, i) => (s.wheel === undefined ? i : -1)).filter((i) => i >= 0);
  const k0 = straight.reduce((a, b) => (len[b] > len[a] ? b : a));
  const start = path.segs[k0].at(len[k0] / 2);
  const ents: SketchEntity[] = [];
  let p = start.p;
  const to = (q: Vec2, mid?: Vec2) => {
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) ents.push(mid ? arc(p, mid, q) : line(p, q));
    p = q;
  };
  const n = path.segs.length;
  to(path.segs[k0].at(len[k0]).p);
  for (let i = 1; i < n; i++) {
    const s = path.segs[(k0 + i) % n];
    to(s.at(s.len).p, s.wheel === undefined ? undefined : s.at(s.len / 2).p);
  }
  to(start.p);
  const sk = sketch(tr("Dráha řemene"), XY(0), ents);
  // průřez kolmo na dráhu uprostřed nejdelšího rovného úseku; osa X průřezu míří ven (vpravo od směru pohybu)
  const sec = sketch(tr("Průřez řemene"), { kind: "custom", origin: [start.p[0], start.p[1], 0], normal: [start.d[0], start.d[1], 0], xDir: [start.d[1], -start.d[0], 0] }, [{ id: uid(), type: "polyline", closed: true, points: section(x) }]);
  const f = [sk, sec, { id: uid(), name: tr("Řemen"), type: "sweep" as const, profileId: sec.id, pathId: sk.id, mode: "new" as const, frenet: false }];
  const r = Math.round(L * 10) / 10;
  const code = "v" in x ? vName(x.v, vProfile(x.v)!, { L: r, lk: vProfile(x.v)!.bd ? "Lw" : "La" }) : `${fmt(x.b)}×${fmt(x.t)}×${fmt(r)}`;
  const name = tr("v" in x ? "Klínový řemen {0}" : "Plochý řemen {0}", code);
  return part(name, BELT_MATERIAL, f, name, BELT_COLOR);
}
