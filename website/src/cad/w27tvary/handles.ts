/**
 * TV27-01: táhla rozměrů přímo v modelu pro všechna základní tělesa (kvádr, válec, trubka, kužel, koule, hranol, jehlan, klín,
 * prstenec). Čisté funkce: kde táhlo stojí, kam se táhne, jaký rozměr mění a průhledný náhled tvaru – kreslí je
 * components/cad/w27tvary/drag-handles.tsx.
 */
import { tr } from "../i18n";
import { placementOf } from "../placements";
import type { Feature, Vec3 } from "../types";
import { PRISM, PYRAMID, TORUS, WEDGE, circumR, isPrimExt, primPreview, type Data, type SizeBy, type Tri } from "./solids";
import { primAsNative } from "./script";
import { noteBug } from "../w28hlaseni/quiet";

export type Place = { at: Vec3; dir: Vec3 };
/** `gain` = o kolik se změní rozměr na 1 mm tahu; `key` = cesta k poli (vazba na proměnnou, zápis) */
export type Handle = { id: string; label: string; at: Vec3; dir: Vec3; value: number; gain: number; min: number; key: string; set: (v: number) => Partial<Feature>; round?: "Ø" };

/** otočení místní osy +Z do směru osy – stejné jako v jádře (alignZ / placeSpring) */
export function frameOf(p: Place): (v: Vec3, vec?: boolean) => Vec3 {
  const [x, y, z] = p.dir;
  const s = Math.hypot(x, y);
  const move = (v: Vec3, vec?: boolean): Vec3 => (vec ? v : [v[0] + p.at[0], v[1] + p.at[1], v[2] + p.at[2]]);
  if (s < 1e-6) return (v, vec) => move(z >= 0 ? v : [v[0], -v[1], -v[2]], vec);
  const k: Vec3 = [-y / s, x / s, 0];
  return (v, vec) => {
    const c = z;
    const kv = k[0] * v[0] + k[1] * v[1];
    const cr: Vec3 = [k[1] * v[2], -k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return move([0, 1, 2].map((i) => v[i] * c + cr[i] * s + k[i] * kv * (1 - c)) as Vec3, vec);
  };
}

/** kde prvek stojí: z čísel hned, odkazem až z hotové stavby (`status.data.place`) */
export function placeOf(f: Feature, data?: Record<string, unknown>): Place | null {
  if (f.type === "ext") {
    if (!isPrimExt(f.ext)) return null;
    const p = data?.place as Place | undefined;
    if (p) return p;
    const g = primAsNative(f as { data?: Data });
    if (g.positionRef) return null;
    const pl = placementOf({ id: f.id, ...g });
    if (!pl) return null;
    return { at: pl.position, dir: f.data?.axisFlip === true ? (pl.dir.map((v) => -v || 0) as Vec3) : pl.dir };
  }
  if (f.type !== "box" && f.type !== "cylinder" && f.type !== "tube" && f.type !== "cone" && f.type !== "sphere") return null;
  if (f.positionRef || ("dirDef" in f && f.dirDef && f.dirDef.kind !== "axis" && f.dirDef.kind !== "vector")) return null;
  const pl = placementOf(f as Parameters<typeof placementOf>[0]);
  return pl ? { at: pl.position, dir: pl.dir } : null;
}

type L = Omit<Handle, "at" | "dir"> & { at: Vec3; dir: Vec3 };
const h = (id: string, label: string, at: Vec3, dir: Vec3, value: number, key: string, set: Handle["set"], gain = 1, min = 0.01, round?: "Ø"): L => ({ id, label, at, dir, value, key, set, gain, min, round });
const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];

function local(f: Feature): L[] {
  switch (f.type) {
    case "box": {
      const [x, y, z] = f.size;
      const c = f.centered ? 1 : 0;
      const o: Vec3 = c ? [-x / 2, -y / 2, -z / 2] : [0, 0, 0];
      const set = (k: number) => (v: number) => ({ size: f.size.map((s, i) => (i === k ? v : s)) as Vec3 }) as Partial<Feature>;
      const g = c ? 2 : 1;
      return [
        h("x", tr("Délka X"), [o[0] + x, o[1] + y / 2, o[2] + z / 2], X, x, "size.0", set(0), g),
        h("y", tr("Šířka Y"), [o[0] + x / 2, o[1] + y, o[2] + z / 2], Y, y, "size.1", set(1), g),
        h("z", tr("Výška Z"), [o[0] + x / 2, o[1] + y / 2, o[2] + z], Z, z, "size.2", set(2), g),
      ];
    }
    case "cylinder":
      return [
        h("d", tr("Průměr"), [f.radius, 0, f.height / 2], X, 2 * f.radius, "radius", (v) => ({ radius: v / 2 }) as Partial<Feature>, 2, 0.01, "Ø"),
        h("h", tr("Výška"), [0, 0, f.height], Z, f.height, "height", (v) => ({ height: v }) as Partial<Feature>),
      ];
    case "tube":
      return [
        h("D", tr("Vnější průměr"), [f.outer / 2, 0, f.height / 2], X, f.outer, "outer", (v) => ({ outer: Math.max(v, f.inner + 0.1) }) as Partial<Feature>, 2, 0.01, "Ø"),
        h("d", tr("Vnitřní průměr"), [0, f.inner / 2, f.height], Y, f.inner, "inner", (v) => ({ inner: Math.min(v, f.outer - 0.1) }) as Partial<Feature>, 2, 0, "Ø"),
        h("h", tr("Výška"), [0, 0, f.height], Z, f.height, "height", (v) => ({ height: v }) as Partial<Feature>),
      ];
    case "cone":
      return [
        h("D1", tr("Průměr dole"), [f.radius1, 0, 0], X, 2 * f.radius1, "radius1", (v) => ({ radius1: v / 2 }) as Partial<Feature>, 2, 0, "Ø"),
        h("D2", tr("Průměr nahoře"), [f.radius2, 0, f.height], X, 2 * f.radius2, "radius2", (v) => ({ radius2: v / 2 }) as Partial<Feature>, 2, 0, "Ø"),
        h("h", tr("Výška"), [0, 0, f.height], Z, f.height, "height", (v) => ({ height: v }) as Partial<Feature>),
      ];
    case "sphere":
      return [h("d", tr("Průměr"), [f.radius, 0, 0], X, 2 * f.radius, "radius", (v) => ({ radius: v / 2 }) as Partial<Feature>, 2, 0.01, "Ø")];
    case "ext": {
      const d = (f.data ?? {}) as Data;
      const v = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : 0);
      const set = (k: string) => (x: number) => ({ data: { ...d, [k]: x } }) as Partial<Feature>;
      if (f.ext === WEDGE)
        return [
          h("x", tr("Délka dole"), [v("x"), v("y") / 2, 0], X, v("x"), "data.x", set("x")),
          h("y", tr("Šířka"), [Math.min(v("x"), v("top") || v("x")) / 2, v("y"), v("z") / 3], Y, v("y"), "data.y", set("y")),
          h("z", tr("Výška"), [0, v("y") / 2, v("z")], Z, v("z"), "data.z", set("z")),
          h("top", tr("Délka nahoře"), [v("top"), v("y") / 2, v("z")], X, v("top"), "data.top", set("top"), 1, 0),
        ];
      if (f.ext === TORUS)
        return [
          h("D", tr("Vnější průměr"), [v("outer") / 2, 0, 0], X, v("outer"), "data.outer", set("outer"), 2, 0.01, "Ø"),
          h("d", tr("Průměr průřezu"), [0, (v("outer") - v("section")) / 2, v("section") / 2], Z, v("section"), "data.section", set("section"), 2, 0.01, "Ø"),
        ];
      if (f.ext !== PRISM && f.ext !== PYRAMID) return [];
      const n = Math.max(3, Math.round(v("n")));
      const by = (d.sizeBy === "corners" || d.sizeBy === "side" ? d.sizeBy : "flats") as SizeBy;
      // přes plochy: táhlo stojí uprostřed boku, jinak v rohu
      const a = ((v("angle") + (by === "flats" ? 180 / n : 0)) * Math.PI) / 180;
      const dir: Vec3 = [Math.cos(a), Math.sin(a), 0];
      const reach = (size: number) => circumR(n, size, by) * (by === "flats" ? Math.cos(Math.PI / n) : 1);
      const gain = v("size") > 0 ? v("size") / reach(v("size")) : 2;
      const at = (r: number, z: number): Vec3 => [dir[0] * r, dir[1] * r, z];
      const nm = by === "flats" ? tr("Přes plochy (klíč)") : by === "corners" ? tr("Přes rohy") : tr("Délka strany");
      const H = v("height");
      const out = [h("size", nm, at(reach(v("size")), f.ext === PRISM ? H / 2 : 0), dir, v("size"), "data.size", set("size"), gain)];
      if (f.ext === PYRAMID) out.push(h("top", tr("Rozměr nahoře"), at(reach(v("top")), H), dir, v("top"), "data.top", set("top"), gain, 0));
      out.push(h("h", tr("Výška"), [0, 0, H], Z, H, "data.height", set("height")));
      return out;
    }
    default:
      return [];
  }
}

/** táhla prvku ve světových souřadnicích */
export function handlesOf(f: Feature, place: Place | null): Handle[] {
  if (!place) return [];
  const w = frameOf(place);
  return local(f).map((x) => ({ ...x, at: w(x.at), dir: w(x.dir, true) }));
}

/** válcový / kuželový náhled (průměr dole, nahoře) */
function turned(r0: number, r1: number, H: number): Tri {
  const U = 40;
  const s = { n: U, sizeBy: "corners", size: 2 * Math.max(r0, 1e-6), top: 2 * r1, height: H, angle: 0 };
  if (Math.abs(r0 - r1) < 1e-9) return primPreview(PRISM, s);
  return primPreview(PYRAMID, s);
}
/** průhledný náhled tvaru ve světových souřadnicích; null = rozměry zatím nedávají tvar */
export function previewOf(f: Feature, place: Place | null): Tri | null {
  if (!place) return null;
  let t: Tri;
  let off: Vec3 = [0, 0, 0];
  try {
    if (f.type === "box") {
      const [x, y, z] = f.size;
      const p = [0, 1].flatMap((k) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [a * x, b * y, k * z]));
      t = { positions: p.flat(), indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
      if (f.centered) off = [-x / 2, -y / 2, -z / 2];
    } else if (f.type === "cylinder") t = turned(f.radius, f.radius, f.height);
    else if (f.type === "tube") t = turned(f.outer / 2, f.outer / 2, f.height);
    else if (f.type === "cone") {
      // špička dole: tentýž tvar vzhůru nohama
      if (f.radius1 < 1e-6) {
        t = turned(f.radius2, 0, f.height);
        t = { positions: t.positions.map((v, i) => (i % 3 === 2 ? f.height - v : v)), indices: t.indices };
      } else t = turned(f.radius1, f.radius2, f.height);
    } else if (f.type === "sphere") {
      const [U, W, P, I] = [32, 16, [] as number[], [] as number[]];
      for (let i = 0; i <= W; i++) for (let j = 0; j < U; j++) {
        const [a, b] = [(Math.PI * i) / W, (2 * Math.PI * j) / U];
        P.push(f.radius * Math.sin(a) * Math.cos(b), f.radius * Math.sin(a) * Math.sin(b), f.radius * Math.cos(a));
      }
      for (let i = 0; i < W; i++) for (let j = 0; j < U; j++) {
        const [p, q] = [i * U + j, i * U + ((j + 1) % U)];
        I.push(p, p + U, q, q, p + U, q + U);
      }
      t = { positions: P, indices: I };
    } else if (f.type === "ext" && isPrimExt(f.ext)) t = primPreview(f.ext, f.data ?? {});
    else return null;
  } catch (bug0) {
    noteBug(bug0, "handles.previewOf");
    return null;
  }
  const w = frameOf(place);
  const out: number[] = [];
  for (let i = 0; i < t.positions.length; i += 3) out.push(...w([t.positions[i] + off[0], t.positions[i + 1] + off[1], t.positions[i + 2] + off[2]]));
  return { positions: out, indices: t.indices };
}

/** krok tažení podle přiblížení: na jeden krok připadnou aspoň 3 px */
export function dragStep(pxPerMm: number, fine = false): number {
  const s = [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 50, 100].find((x) => x * pxPerMm >= 3) ?? 100;
  return fine ? s / 10 : s;
}
