/**
 * Nápis na dílu (prvek Text) na výkrese: tvar písmen určuje text, výška písma a hloubka – jeden popis, ne kóta každého tahu.
 * Dřív měl štítek s vyrytým „MNCAD 01“ 47 kót (polohy a sklony hran písmen) a výkres přesto neprošel.
 */
import * as r from "replicad";
import type { PartGeom } from "../drawing-dims-geom";
import { FONT_FAMILY, planeOf } from "../build";
import { noteBug } from "../w28hlaseni/quiet";
import type { CadDoc, Vec3 } from "../types";

const sizes = new Map<string, [number, number] | null>();
/** šířka a výška nápisu (bez natočení); null = písmo ještě není načtené */
function textSize(text: string, h: number): [number, number] | null {
  const key = `${h}|${text}`;
  const hit = sizes.get(key);
  if (hit) return hit;
  try {
    const b = r.drawText(text, { fontSize: h, fontFamily: FONT_FAMILY }).boundingBox;
    const s: [number, number] = [b.width, b.height];
    if (sizes.size > 200) sizes.clear();
    sizes.set(key, s);
    return s;
  } catch (bug0) {
    noteBug(bug0, "text-faces.textSize");
    return null;
  }
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
type Box = [Vec3, Vec3];

/** výtah tělesa bez ploch písmen; místo nich seznam nápisů (`texts`) */
export function textFaces<G extends PartGeom | undefined>(g: G, doc: Pick<CadDoc, "features">): G {
  if (!g) return g;
  const texts: NonNullable<PartGeom["texts"]> = [];
  const zones: ((b: Box) => boolean)[] = [];
  for (const f of doc.features) {
    if (f.type !== "text" || f.suppressed) continue;
    const s = textSize(f.text, f.height);
    if (!s) continue;
    const pl = planeOf(f.plane);
    const v = (x: { x: number; y: number; z: number }): Vec3 => [x.x, x.y, x.z];
    const [o, x, y, n] = [v(pl.origin), v(pl.xDir), v(pl.yDir), v(pl.zDir)];
    const a = (f.angle * Math.PI) / 180;
    const u = [0, 1, 2].map((k) => x[k] * Math.cos(a) + y[k] * Math.sin(a)) as Vec3;
    const w = [0, 1, 2].map((k) => -x[k] * Math.sin(a) + y[k] * Math.cos(a)) as Vec3;
    const c = [0, 1, 2].map((k) => o[k] + x[k] * f.position[0] + y[k] * f.position[1]) as Vec3;
    const d: [number, number] = f.mode === "cut" ? [-f.depth, 0] : [0, f.depth];
    const E = 0.02;
    // celá obálka plochy uvnitř kvádru nápisu; u natočeného písma je obálka v osách modelu větší – bere se střed a menší rozměr
    zones.push(([lo, hi]) => {
      const m = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2 - c[k]) as Vec3;
      const half = (e: Vec3) => [0, 1, 2].reduce((t, k) => t + (Math.abs(e[k]) * (hi[k] - lo[k])) / 2, 0);
      const skew = [u, w].some((e) => e.filter((q) => Math.abs(q) > 1e-6).length > 1);
      const inU = Math.abs(dot(m, u)) + (skew ? 0 : half(u)) <= s[0] / 2 + E;
      const inW = Math.abs(dot(m, w)) + (skew ? 0 : half(w)) <= s[1] / 2 + E;
      const t = dot(m, n);
      return inU && inW && t - half(n) >= d[0] - E && t + half(n) <= d[1] + E && (!skew || Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) <= Math.hypot(s[0], s[1], f.depth) + E);
    });
    texts.push({ id: f.id, name: f.name, text: f.text.trim(), height: f.height, depth: f.depth, cut: f.mode === "cut", c, n, u, half: [s[0] / 2, s[1] / 2] });
  }
  if (!zones.length) return g;
  const keep = <T extends { box?: Box }>(l: readonly T[]) => l.filter((x) => !x.box || !zones.some((z) => z(x.box!)));
  const others = g.others ? keep(g.others) : undefined;
  const gone = (g.others ?? []).reduce((t, o) => t + o.area, 0) - (others ?? []).reduce((t, o) => t + o.area, 0);
  return { ...g, texts, cyls: keep(g.cyls), cones: keep(g.cones), tori: keep(g.tori), planes: keep(g.planes), ...(others ? { others } : {}), otherArea: Math.max(0, g.otherArea - gone) } as G;
}
