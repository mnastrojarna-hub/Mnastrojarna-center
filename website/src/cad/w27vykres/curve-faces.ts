/**
 * Plochy z křivky (spline) skici jsou plochy volného tvaru (vlna 27).
 *
 * Spline se v profilu staví řetězcem krátkých oblouků (sketch.ts `shapeSegs`), rotace z nich udělá anuloidy a vysunutí válce.
 * Jejich poloměry a středy jsou jen mezivýpočet – na výkresu nic neznamenají. Kontrola kót je přesto žádala („16× R123,103“),
 * R16 chtělo značky jejich středů a list oběžného kola s nábojem po křivce nešel dokótovat. Tady se takové plochy poznají podle
 * oblouků křivky v historii a ve výtahu přejdou mezi plochy volného tvaru: tvar určuje 3D model (poznámka „Tvar dle 3D
 * modelu“, R21). Čisté funkce bez jádra.
 */
import { toWorld } from "../defaults";
import type { GCyl, GOther, GTorus, PartGeom } from "../drawing-dims-geom";
import { shapeSegs } from "../sketch";
import type { CadDoc, Vec2, Vec3 } from "../types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

type CurveArc = { /** křivka, ke které patří */ id: string; c: Vec3; r: number; /** spoje s dalšími oblouky téže křivky */ ends: Vec3[]; /** bod uprostřed oblouku */ m: Vec3 };

function centre(a: Vec2, m: Vec2, b: Vec2): Vec2 | null {
  const [bx, by, cx, cy] = [m[0] - a[0], m[1] - a[1], b[0] - a[0], b[1] - a[1]];
  const d = 2 * (bx * cy - by * cx);
  if (Math.abs(d) < 1e-12) return null;
  const [p, q] = [bx * bx + by * by, cx * cx + cy * cy];
  return [a[0] + (cy * p - by * q) / d, a[1] + (bx * q - cx * p) / d];
}

/** oblouky, kterými se staví křivky (spline o třech a více bodech) nepotlačených skic dílu */
function curveArcs(doc: Pick<CadDoc, "features">): CurveArc[] {
  const out: CurveArc[] = [];
  for (const f of doc.features) {
    if (f.type !== "sketch" || f.suppressed) continue;
    for (const e of f.entities) {
      if (e.type !== "spline" || e.construction || e.points.length < 3) continue;
      const segs = shapeSegs(e) ?? [];
      if (segs[0]?.cv) continue; // hladká křivka je jedna plocha volného tvaru (MO28-13), oblouky v tělese nejsou
      segs.forEach((s, i) => {
        const c = s.kind === "arc" ? centre(s.a, s.m, s.b) : null;
        if (!c || s.kind !== "arc") return;
        const ends = [...(e.closed || i ? [s.a] : []), ...(e.closed || i < segs.length - 1 ? [s.b] : [])];
        out.push({ id: `${f.id}/${e.id}`, c: toWorld(f.plane, c), r: Math.hypot(s.a[0] - c[0], s.a[1] - c[1]), ends: ends.map((q) => toWorld(f.plane, q)), m: toWorld(f.plane, s.m) });
      });
    }
  }
  return out;
}

/** výtah tělesa, ve kterém anuloidy a válce z oblouků křivky leží mezi plochami volného tvaru (`others`); jinak týž objekt */
export function curveFaces<G extends PartGeom | undefined>(g: G, doc: Pick<CadDoc, "features">): G {
  if (!g?.others || (!g.tori.length && !g.cyls.length)) return g;
  const arcs = curveArcs(doc);
  if (!arcs.length) return g;
  const near = (a: number, b: number, r: number) => Math.abs(a - b) <= Math.max(1e-3, 1e-5 * r);
  /** poloha středu oblouku vůči ose plochy: podél osy a kolmo na ni */
  const at = (x: { p: Vec3; dir: Vec3 }, c: Vec3) => {
    const t = dot(c, x.dir);
    return { t, R: Math.hypot(...([0, 1, 2].map((k) => c[k] - x.p[k] - t * x.dir[k]) as Vec3)) };
  };
  const torus = (x: GTorus) => (a: CurveArc) => near(a.r, x.r, a.r) && near(at(x, a.c).t, x.t, a.r) && near(at(x, a.c).R, Math.abs(x.R), a.r);
  const cyl = (x: GCyl) => (a: CurveArc) => (x.sweep ?? 7) < 6.28 && near(a.r, x.r, a.r) && near(at(x, a.c).R, 0, a.r);
  /** osy, se kterými křivky na tělese leží (křivka + osa) */
  const used = new Map<string, { id: string; p: Vec3; dir: Vec3; spin: boolean }>();
  const own = <T extends GTorus | GCyl>(x: T, hit: (a: CurveArc) => boolean, spin: boolean) => {
    const a = arcs.find(hit);
    if (a) used.set([a.id, spin, ...x.dir, ...(spin ? x.p : [])].map((v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 + 0 : v)).join(), { id: a.id, p: x.p, dir: x.dir, spin });
    return !!a;
  };
  const tori = g.tori.filter((x) => own(x, torus(x), true));
  const cyls = g.cyls.filter((x) => own(x, cyl(x), false));
  if (!tori.length && !cyls.length) return g;
  // celá křivka: anuloid, který protíná svou osu (oblouk s r > R), jádro vede jako obecnou plochu – na výkrese je to týž oblouk
  const curve: NonNullable<PartGeom["curve"]> = { tori: [], cyls: [], seams: [] };
  for (const u of used.values()) {
    const own = arcs.filter((q) => q.id === u.id);
    for (const a of own) {
      const c = at(u, a.c);
      if (u.spin) curve.tori.push({ dir: u.dir, p: u.p, t: c.t, R: c.R, r: a.r, area: 0, face: 0 });
      else curve.cyls.push({ dir: u.dir, p: a.c.map((v, k) => v - c.t * u.dir[k]) as Vec3, r: a.r, t0: 0, t1: 0, ext: true, area: 0, face: 0 });
      for (const e of a.ends) {
        const q = at(u, e);
        const nb = own.filter((o) => o.ends.some((w) => Math.hypot(w[0] - e[0], w[1] - e[1], w[2] - e[2]) < 1e-6)).map((o) => o.m);
        curve.seams.push(u.spin ? { p: [0, 1, 2].map((k) => u.p[k] + q.t * u.dir[k]) as Vec3, dir: u.dir, r: q.R, nb } : { p: e, dir: u.dir, nb });
      }
    }
  }
  const moved = new Set([...tori, ...cyls].map((x) => x.face));
  const other = (x: GTorus | GCyl, type: string): GOther => ({ face: x.face, area: x.area, type, arcs: [], ...(x.box ? { box: x.box } : {}) });
  const others = [...g.others, ...tori.map((x) => other(x, "REVOLUTION_SURFACE")), ...cyls.map((x) => other(x, "EXTRUSION_SURFACE"))];
  return {
    ...g,
    tori: g.tori.filter((x) => !moved.has(x.face)),
    cyls: g.cyls.filter((x) => !moved.has(x.face)),
    others,
    otherArea: g.otherArea + [...tori, ...cyls].reduce((s, x) => s + x.area, 0),
    curve,
  };
}
