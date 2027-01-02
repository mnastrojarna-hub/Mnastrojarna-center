/**
 * Těleso řemene s neměnným průřezem (klínový, násobný, Poly-V, plochý, kruhový): průřez [u, v] – `u` ven od vztažné čáry, `v` po šířce –
 * tažený po dráze kolem dvou řemenic, u otevřeného řemene rovně. Řemenice leží v rovině XY, střed šířky řemene v z = 0.
 */
import { tr } from "../i18n";
import type { CadDoc, Feature, SketchEntity, Vec2 } from "../types";
import { uid } from "../types";
import { arc, at, beltPath, between, line, loop, round, walk, type BeltPath } from "./belt-path";
import { fmt, num, part, sketch, XY, XZ } from "./util";
import type { Values } from "./types";

/** pryž / PU – hustota 1,2 g/cm³ (materiál „pryz“ knihovny materiálů) */
export const BELT_MATERIAL = "pryz";
export const BELT_COLOR = "#2f3338";
const TAN = (deg: number) => Math.tan((deg * Math.PI) / 180);

/** nejmenší vhodná řemenice, která se ještě vejde do délky (0 = automaticky) */
export function wheelD(v: Values, i: 1 | 2, L: number, dmin: number): number {
  const d = num(v[`d${i}`]);
  return d > 0 ? d : Math.min(dmin, Math.max(1, Math.floor(0.17 * L)));
}
/** osová vzdálenost do popisu; nevyjde-li, řekne to (popis nikdy nespadne, těleso ohlásí důvod) */
export function axisText(f: () => BeltPath): string {
  try {
    return tr("osová vzdálenost {0}", fmt(f().C));
  } catch (e) {
    return tr("osová vzdálenost nevychází: {0}", e instanceof Error ? e.message : String(e));
  }
}

/** lichoběžník klínového řemene: horní hrana ve výšce `to` nad výpočtovou čarou */
export const vSection = (b: number, h: number, u: number, to: number, v0 = 0): Vec2[] => [[to, v0 - b / 2], [to, v0 + b / 2], [to - h, v0 + u / 2], [to - h, v0 - u / 2]];
/**
 * Výška hřbetu nad výpočtovou čarou: řemen sedí v drážce 34° horní šířkou (drážka má v d_d šířku bd). Vychází to shodně s převodem
 * La − Ld = 2π·to z katalogů (rozdíl do 6 mm na délce); bez bd je vztažnou čarou hřbet (palcové profily, délka La).
 */
export const topOffset = (b: number, bd: number, dl: number): number => (bd ? Math.max((b - bd) / (2 * TAN(17)), dl / (2 * Math.PI)) : 0);

/** násobný řemen: n klínů na společném hřbetu tloušťky t */
export function bandedSection(b: number, h: number, u: number, e: number, H: number, n: number, to: number): Vec2[] {
  const t = H - h;
  const half = ((n - 1) * e + b) / 2;
  const pts: Vec2[] = [[to + t, -half], [to + t, half]];
  for (let i = n - 1; i >= 0; i--) {
    const [left, ...rest] = vSection(b, h, u, to, (i - (n - 1) / 2) * e);
    pts.push(...rest, left);
  }
  return pts;
}
/** Poly-V: vztažná čára = vnější průměr řemenice; hřbet hladký, žebra 40° dovnitř, šířka n·e */
export function polySection(p: { e: number; H: number; hr: number; rt: number }, n: number): Vec2[] {
  const v = 0.02 * p.e; // dno mezi žebry těsně nad vrcholem drážky řemenice
  const flat = p.rt * (1 / Math.sin(Math.PI / 9) - 1) * TAN(20); // polovina plošky po zaoblení vrcholu drážky
  const tip = Math.max(0.02, p.e / 2 - flat - p.hr * TAN(20));
  const pts: Vec2[] = [[v + p.H - p.hr, (-n * p.e) / 2], [v + p.H - p.hr, (n * p.e) / 2], [v, (n * p.e) / 2]];
  for (let i = n - 1; i >= 0; i--) {
    const c = (i - (n - 1) / 2) * p.e;
    pts.push([v, c + p.e / 2 - flat], [v - p.hr, c + tip], [v - p.hr, c - tip], [v, c - p.e / 2 + flat]);
  }
  pts.push([v, (-n * p.e) / 2]);
  return pts;
}

export type BeltSpec = { name: string; number: string; /** průřez [u, v]; kruh = poloměr a poloha středu */ section: Vec2[] | { r: number; u: number }; L: number; d1: number; d2: number; open: boolean; /** mezera mezi obvody řemenic navíc */ gap?: number; /** vroubky zespodu: dno řemene u, poloměr, rozteč */ notch?: { u: number; r: number; p: number; w: number } };

export function beltDoc(o: BeltSpec): CadDoc {
  const sec = (x: (u: number) => number): SketchEntity => (Array.isArray(o.section) ? { id: uid(), type: "polyline", closed: true, points: o.section.map(([u, v]) => round([x(u), v])) } : { id: uid(), type: "circle", cx: x(o.section.u), cy: 0, r: o.section.r });
  const features: Feature[] = [];
  if (o.open) {
    // rovný kus podél X, hřbet nahoru (+Y), šířka podél Z: průřez v rovině YZ
    const sk = sketch(tr("Průřez řemene"), { kind: "custom", origin: [0, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, [sec((u) => u)]);
    features.push(sk, { id: uid(), name: tr("Řemen"), type: "extrude", sketchId: sk.id, distance: o.L, symmetric: false, reverse: false, mode: "new" });
  } else {
    const P = beltPath(o.L, o.d1, o.d2, o.gap);
    const path = sketch(tr("Dráha řemene – osová vzdálenost {0}", fmt(P.C)), XY(0), loop(P));
    const sk = sketch(tr("Průřez řemene"), XZ(0), [sec((u) => -(P.r1 + u))]);
    features.push(path, sk, { id: uid(), name: tr("Řemen"), type: "sweep", profileId: sk.id, pathId: path.id, mode: "new", frenet: false });
  }
  if (o.notch) features.push(...notches(o, o.notch));
  return part(o.name, BELT_MATERIAL, features, o.number, BELT_COLOR);
}

/** vroubky napříč spodní stranou: průnik s pásem, jehož vnitřní hrana má půlkruhové vruby (jeden řez místo stovek) */
function notches(o: BeltSpec, k: { u: number; r: number; p: number; w: number }): Feature[] {
  const n = Math.max(8, Math.round(o.L / k.p));
  const P = o.open ? null : beltPath(o.L, o.d1, o.d2, o.gap);
  const step = o.L / n;
  const top = k.u + k.w; // daleko nad hřbetem
  const low = k.u - 1e-3;
  const e: SketchEntity[] = [];
  if (P) {
    const q = Array.from({ length: n }, (_, i) => {
      const c = (i + 0.5) * step;
      const [a, b] = [walk(P, c, -k.r, low), walk(P, c, k.r, low)];
      return { a, b, A: round(at(P, a, low).p), M: round(at(P, c, low + k.r).p), B: round(at(P, b, low).p) };
    });
    q.forEach((x, i) => {
      const y = q[(i + 1) % n];
      e.push(arc(x.A, x.M, x.B), ...between(P, x.b, y.a + (i + 1 === n ? P.L : 0), low, x.B, y.A));
    });
    e.push(...loop(P, top));
  } else {
    let prev: Vec2 = [-1, low];
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * step;
      const [A, B] = [round([c - k.r, low]), round([c + k.r, low])];
      e.push(line(prev, A), arc(A, round([c, low + k.r]), B));
      prev = B;
    }
    const x1 = o.L + 1;
    e.push(line(prev, [x1, low]), line([x1, low], [x1, top]), line([x1, top], [-1, top]), line([-1, top], [-1, low]));
  }
  const sk = sketch(tr("Vroubky"), XY(0), e);
  return [sk, { id: uid(), name: tr("Vroubkování"), type: "extrude", sketchId: sk.id, distance: k.w + 2, symmetric: true, reverse: false, mode: "intersect" }];
}
