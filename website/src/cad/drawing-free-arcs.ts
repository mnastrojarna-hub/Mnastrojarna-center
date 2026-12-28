/**
 * Oblouky obrysu ploch volného tvaru (vlna 25, kolo 3 – A15-R16). Čisté funkce bez jádra.
 *
 * Projekce kreslí obecné křivky Bézierovými úseky; kus, který náhodou leží na kružnici (vzepětí nad 0,001 mm, aspoň 10°),
 * dostane v pohledu entitu „oblouk proložený obrysem“ (`fit`). U anuloidu (zaoblení rotační hrany) je to skutečný oblouk
 * dílu. U obrysu plochy volného tvaru (šablonovaná lopatka, tažení, spline) je to jen kousek obecné křivky – střed a poloměr
 * takového „oblouku“ na dílu neexistují, tvar určuje 3D model (poznámka „Tvar dle 3D modelu“, R21), ne značka středu (R16).
 *
 * Oblouk je skutečný, když ho vysvětlí analytická plocha výtahu tělesa: válec, kužel nebo anuloid s osou ve směru pohledu
 * (střed a poloměr), průřez anuloidu z boku, kruhová hrana roviny kolmé na pohled, kruhová hrana plochy volného tvaru
 * stejného poloměru, nebo koule (neznámý poloměr – pak se nic nevynechá). Jen proložený oblouk, který nic z toho
 * nevysvětlí, a jen na dílu s plochou volného tvaru, dostane `free` – R16 ho nekontroluje a hlásí ho jako „nezkontrolováno“.
 */
import type { PlacedView, ViewEnt } from "./drawing";
import type { PartGeom } from "./drawing-dims-geom";
import { isFreeform } from "./dim-freeform";
import type { Vec2, Vec3 } from "./types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const projQ = (c: { d: Vec3; x: Vec3 }, p: Vec3): Vec2 => [dot(p, c.x), -dot(p, cross(c.d, c.x))];
const near = (a: Vec2, b: Vec2, t: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;

type Arc = Extract<ViewEnt, { t: "arc" }>;

/** proložený oblouk pohledu vysvětlí analytická plocha tělesa (skutečný oblouk dílu) */
export function arcExplained(cam: { d: Vec3; x: Vec3 }, a: Pick<Arc, "c" | "r">, g: PartGeom): boolean {
  const tol = Math.max(0.02, 2e-3 * a.r);
  const along = (dir: Vec3) => Math.abs(Math.abs(dot(dir, cam.d)) - 1) < 1e-3;
  for (const c of g.cyls) if (along(c.dir) && Math.abs(c.r - a.r) <= tol && near(projQ(cam, c.p), a.c, tol)) return true;
  for (const c of g.cones) if (along(c.dir) && a.r >= Math.min(c.r0, c.r1) - tol && a.r <= Math.max(c.r0, c.r1) + tol && near(projQ(cam, c.p), a.c, tol)) return true;
  for (const t of g.tori) {
    if (along(t.dir)) {
      if (a.r >= t.R - t.r - tol && a.r <= t.R + t.r + tol && near(projQ(cam, t.p), a.c, tol)) return true;
      continue;
    }
    // průřez anuloidu z boku: oblouk poloměru r se středem na kružnici středů (osa ± R kolmo na osu, v rovině pohledu)
    if (Math.abs(t.r - a.r) > tol || Math.abs(dot(t.dir, cam.d)) > 1e-3) continue;
    const o = add(t.p, mul(t.dir, t.t));
    const side = cross(t.dir, cam.d);
    const l = Math.hypot(...side) || 1;
    for (const s of [1, -1]) if (near(projQ(cam, add(o, mul(side, (s * t.R) / l))), a.c, tol)) return true;
  }
  for (const p of g.planes) if (along(p.n) && p.circles.some((k) => Math.abs(k.r - a.r) <= tol && near(projQ(cam, k.c), a.c, tol))) return true;
  for (const o of g.others ?? []) {
    if (o.type === "SPHERE") return true;
    if (o.arcs.some((r) => Math.abs(r - a.r) <= tol)) return true;
  }
  return false;
}

/**
 * Označí proložené oblouky obrysu ploch volného tvaru (`free`). Díl bez plochy volného tvaru (nebo bez výtahu tělesa) se
 * nemění – pohledy zůstanou tytéž objekty.
 */
export function markFreeArcs(views: PlacedView[], g: PartGeom | undefined): PlacedView[] {
  if (!g || !(g.others ?? []).some(isFreeform)) return views;
  const curve: PartGeom | undefined = g.curve && { ...g, ...g.curve, cones: [], planes: [], others: [] };
  return views.map((v) => {
    if (!v.cam || !v.ents?.some((e) => e.t === "arc" && (e.fit || curve))) return v;
    let hit = false;
    const ents = v.ents.map((e) => {
      if (e.t !== "arc") return e;
      // vlna 27: i přesný oblouk, když ho nese jen plocha z křivky (spline se staví řetězcem oblouků) – hrana téhož poloměru na
      // sousední ploše volného tvaru ho skutečným nedělá
      const own = !!curve && arcExplained(v.cam!, e, curve);
      const side = own && !curve.tori.some((t) => Math.abs(dot(t.dir, v.cam!.d)) > 0.999);
      if (!(e.fit || own) || arcExplained(v.cam!, e, own ? { ...g, others: [], ...(side ? { planes: [] } : {}) } : g)) return e;
      hit = true;
      return { ...e, free: true as const };
    });
    return hit ? { ...v, ents } : v;
  });
}
