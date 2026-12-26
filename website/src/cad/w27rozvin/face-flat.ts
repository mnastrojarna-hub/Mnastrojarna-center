/**
 * Vlna 27 (RZ27-04) – rozvin vybraných ploch modelu: rovina, válec a kužel přesně vzorcem (i s otvory), ostatní a spojené plochy
 * přibližně ze sítě s vypsaným natažením. Bez OCCT (data dodá face-kernel.ts).
 */
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";
import { box2, curvePoints, d2, fitCurve, fitsSheet, polyArea, v3, type Curve } from "./geom";
import type { Pattern } from "./draft";
import { components, flattenMesh, type FlatMesh, type Mesh } from "./mesh-flatten";
import { fmt } from "./spec";

export type FaceData = { face: number; type: string; reversed: boolean; area: number; loops: Vec2[][][]; radius?: number; semi?: number; direct?: boolean };
export type UnrollData = { size: number; faces: FaceData[]; mesh: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; groups: [number, number][] } };

export type FacePart = {
  faces: number[];
  name: string;
  /** přesný vzorec (rovina, válec, kužel) */
  exact: boolean;
  /** stočitelná plocha: přibližný výpočet vyšel prakticky bez natažení */
  developable: boolean;
  cut: Curve;
  holes: Curve[];
  w: number;
  h: number;
  area: number;
  /** poměrné natažení a stlačení plechu při tváření z rovného přístřihu */
  stretch: number;
  compress: number;
  info: string[];
  /** barevná mapa (jen přibližné plochy) */
  map?: { uv: Vec2[]; tri: [number, number, number][]; strain: Float64Array };
  fits: boolean;
};
export type FaceUnroll = { parts: FacePart[]; t: number; k: number; notes: string[]; warnings: string[] };

/** do této poměrné změny délky se plocha bere jako stočitelná (chyba sítě) */
export const DEVELOPABLE = 0.0015;

const typeName = (t: string) => ({ PLANE: tr("rovina"), CYLINDRE: tr("válec"), CONE: tr("kužel"), SPHERE: tr("koule"), TORUS: tr("anuloid"), EXTRUSION_SURFACE: tr("vytažená plocha"), REVOLUTION_SURFACE: tr("rotační plocha") })[t] ?? tr("obecná plocha");

/** spojí úseky obrysu do smyčky (úseky mohou jít v libovolném pořadí) */
function chain(segs: Vec2[][], tol: number): Vec2[] | null {
  const left = segs.filter((s) => s.length > 1).slice();
  if (!left.length) return null;
  const out = left.shift()!.slice();
  while (left.length) {
    const e = out[out.length - 1];
    let bi = -1;
    let rev = false;
    let bd = Infinity;
    left.forEach((s, i) => {
      for (const r of [false, true]) {
        const dd = d2(e, r ? s[s.length - 1] : s[0]) + (r ? 1e-6 : 0);
        if (dd < bd) (bd = dd), (bi = i), (rev = r);
      }
    });
    if (bd > tol) return null;
    const s = left.splice(bi, 1)[0];
    out.push(...(rev ? s.slice().reverse() : s).slice(1));
  }
  return d2(out[0], out[out.length - 1]) <= tol ? out : null;
}

function exactFace(f: FaceData, t: number, k: number, size: number): { loops: Vec2[][]; info: string[] } | null {
  const info: string[] = [];
  let map: (q: Vec2) => Vec2;
  // hloubka neutrální osy pod plochou: vnější plocha (1 − K)·t, vnitřní K·t
  const conv = !f.reversed === (f.direct !== false);
  const depth = conv ? (1 - k) * t : k * t;
  if (f.type === "PLANE") map = (q) => q;
  else if (f.type === "CYLINDRE") {
    const R = f.radius! + (conv ? -depth : depth);
    if (!(R > 0)) throw new Error(tr("Rozvin plochy: plech {0} mm je na válec o poloměru {1} mm moc tlustý.", fmt(t), fmt(f.radius!)));
    info.push(tr("zakružit na vnitřní poloměr {0} mm", fmt(conv ? f.radius! - t : f.radius!)));
    map = (q) => [q[0] * R, q[1]];
  } else if (f.type === "CONE") {
    const s = Math.sin(f.semi!);
    if (Math.abs(s) < 1e-9) return null;
    const sg = Math.sign(s);
    const shift = ((conv ? -1 : 1) * depth) / Math.tan(Math.abs(f.semi!));
    // vzdálenost od vrcholu po površce, kladná; posun na neutrální plochu
    map = (q) => {
      const rho = Math.max(0, sg * q[1] + f.radius! / Math.abs(s) + shift);
      const th = q[0] * Math.abs(s);
      return [rho * Math.sin(th), sg * rho * Math.cos(th)];
    };
    info.push(tr("zakružit kuželově, vrcholový úhel {0}°", fmt((Math.abs(f.semi!) * 360) / Math.PI)));
  } else return null;
  const mirror = f.reversed; // pohled z líce plochy (z materiálu ven)
  const loops: Vec2[][] = [];
  for (const segs of f.loops) {
    const l = chain(segs.map((s) => s.map(map).map((q): Vec2 => (mirror ? [-q[0], q[1]] : q))), Math.max(1e-3, size * 1e-5));
    if (!l) return null;
    loops.push(l);
  }
  return loops.length ? { loops, info } : null;
}

/** síť vybraných ploch se sešitými hranami, posunutá o `depth` pod povrch */
function weldMesh(d: UnrollData, use: number[], depth: number, seams = false): Mesh {
  const { vertices: P, normals: N, triangles: T, groups } = d.mesh;
  const tol = Math.max(1e-4, d.size * 1e-6);
  // vrcholy jedné plochy se mezi sebou nesešívají (šev uzavřené plochy zůstane řezem), jen s jinou plochou; `seams` = sešít i švy
  const owner = new Map<number, number>();
  for (const g of use) for (let i = groups[g][0]; i < groups[g][0] + groups[g][1]; i++) owner.set(T[i], g);
  const par = new Map<number, number>([...owner.keys()].map((i) => [i, i]));
  const find = (i: number): number => {
    while (par.get(i) !== i) i = par.get(i)!;
    return i;
  };
  const grid = new Map<string, number[]>();
  const at = (i: number): Vec3 => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  if (use.length > 1 || seams)
    for (const [i, g] of owner) {
      const p = at(i);
      const c = p.map((x) => Math.round(x / (4 * tol)));
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++)
        for (const j of grid.get(`${c[0] + a},${c[1] + b},${c[2] + e}`) ?? []) if ((seams || owner.get(j) !== g) && v3.dist(p, at(j)) < 2 * tol) par.set(find(i), find(j));
      const key = c.join(",");
      grid.set(key, [...(grid.get(key) ?? []), i]);
    }
  const ix = new Map<number, number>();
  const p: Vec3[] = [];
  const n: Vec3[] = [];
  const id = (i: number) => {
    const r = find(i);
    if (!ix.has(r)) (ix.set(r, p.length), p.push(at(r)), n.push([0, 0, 0]));
    return ix.get(r)!;
  };
  const t: Mesh["t"] = [];
  for (const g of use) for (let i = groups[g][0]; i < groups[g][0] + groups[g][1]; i += 3) {
    const q = [0, 1, 2].map((k) => {
      const a = id(T[i + k]);
      n[a] = v3.add(n[a], [N[3 * T[i + k]], N[3 * T[i + k] + 1], N[3 * T[i + k] + 2]]);
      return a;
    }) as [number, number, number];
    // zborcené trojúhelníky (pól koule) vynechat
    if (new Set(q).size === 3 && v3.len(v3.cross(v3.sub(p[q[1]], p[q[0]]), v3.sub(p[q[2]], p[q[0]]))) > 1e-9) t.push(q);
  }
  const used = new Map<number, number>();
  const P2: Vec3[] = [];
  const t2 = t.map((q) => q.map((v) => {
    if (!used.has(v)) (used.set(v, P2.length), P2.push(depth ? v3.sub(p[v], v3.mul(v3.unit(n[v]), depth)) : p[v]));
    return used.get(v)!;
  }) as [number, number, number]);
  return { p: P2, t: t2 };
}

function tryFlat(m: Mesh): { ok?: FlatMesh[]; error?: unknown } {
  try {
    return { ok: components(m).map((x) => flattenMesh(x)) };
  } catch (error) {
    return { error };
  }
}

/** natočí rozvin, aby delší strana ležela vodorovně a obrys začínal v nule */
function part(faces: number[], name: string, loops: Vec2[][], o: { exact: boolean; info: string[]; flat?: FlatMesh; sheet: [number, number]; tol: number }): FacePart {
  let uv = o.flat?.uv;
  let ls = loops;
  if (o.flat) {
    // hlavní směr z rozptylu bodů
    const pts = ls.flat();
    const c = pts.reduce((s, p): Vec2 => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0] as Vec2);
    let [xx, yy, xy] = [0, 0, 0];
    for (const p of pts) (xx += (p[0] - c[0]) ** 2), (yy += (p[1] - c[1]) ** 2), (xy += (p[0] - c[0]) * (p[1] - c[1]));
    const a = -Math.atan2(2 * xy, xx - yy) / 2;
    const rot = (p: Vec2): Vec2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    ls = ls.map((l) => l.map(rot));
    uv = uv!.map(rot);
  }
  const closed = ls.map((l) => (d2(l[0], l[l.length - 1]) > 1e-9 ? [...l, l[0]] : l));
  const order = closed.map((l) => ({ l, a: Math.abs(polyArea(l)) })).sort((x, y) => y.a - x.a);
  const ccw = (l: Vec2[]) => (polyArea(l) < 0 ? l.slice().reverse() : l);
  const cv = order.map((x) => fitCurve(ccw(x.l), o.tol));
  const poly = curvePoints(cv[0], 0.05);
  const [lo, hi] = box2(poly);
  const [st, cm] = o.flat ? [o.flat.max, o.flat.min] : [0, 0];
  const developable = !!o.flat && st < DEVELOPABLE && -cm < DEVELOPABLE;
  return {
    faces, name, exact: o.exact, developable, cut: cv[0], holes: cv.slice(1), w: hi[0] - lo[0], h: hi[1] - lo[1],
    area: order[0].a - order.slice(1).reduce((s, x) => s + x.a, 0), stretch: st, compress: -cm, info: o.info,
    ...(o.flat ? { map: { uv: uv!, tri: o.flat.mesh.t, strain: o.flat.strain } } : {}),
    fits: fitsSheet(poly, o.sheet[0], o.sheet[1]),
  };
}

export function unrollFaces(d: UnrollData, o: { t?: number; k?: number; sheet?: [number, number] } = {}): FaceUnroll {
  const t = o.t ?? 0;
  const k = o.k ?? 0.5;
  const sheet = o.sheet ?? [2000, 1000];
  const parts: FacePart[] = [];
  const notes: string[] = [];
  // sousedící plochy patří do jednoho rozvinu
  const single = d.faces.length === 1;
  const groups: number[][] = [];
  if (single) groups.push([0]);
  else {
    const par = d.faces.map((_, i) => i);
    const f = (i: number): number => (par[i] === i ? i : (par[i] = f(par[i])));
    const own = new Map<string, number>();
    const key = (a: Vec3, b: Vec3) => [a, b].map((p) => p.map((x) => Math.round(x / Math.max(1e-3, d.size * 1e-5))).join(",")).sort().join("|");
    d.faces.forEach((_, g) => {
      const m = weldMesh(d, [g], 0);
      const cnt = new Map<string, number>();
      for (const [a, b, c] of m.t) for (const [i, j] of [[a, b], [b, c], [c, a]]) cnt.set(key(m.p[i], m.p[j]), (cnt.get(key(m.p[i], m.p[j])) ?? 0) + 1);
      for (const [e, n] of cnt) {
        if (n !== 1) continue;
        if (own.has(e)) par[f(g)] = f(own.get(e)!);
        else own.set(e, g);
      }
    });
    const by = new Map<number, number[]>();
    d.faces.forEach((_, i) => by.set(f(i), [...(by.get(f(i)) ?? []), i]));
    groups.push(...by.values());
  }
  for (const g of groups) {
    const label = g.map((i) => `F${d.faces[i].face + 1}`).join(" + ");
    const kind = [...new Set(g.map((i) => typeName(d.faces[i].type)))].join(", ");
    const name = `${label} (${kind})`;
    if (g.length === 1) {
      const e = exactFace(d.faces[g[0]], t, k, d.size);
      if (e) {
        parts.push(part([d.faces[g[0]].face], name, e.loops, { exact: true, info: e.info, sheet, tol: 0.01 }));
        continue;
      }
    }
    if (t > 0) notes.push(tr("{0}: neutrální osa se u obecné a spojené plochy bere ve středu tloušťky (K = 0,5).", label));
    // šev uzavřené plochy: spojený (kopule zůstane vcelku); řez ve švu jen tam, kde natažení aspoň o polovinu sníží
    const bad = (l: FlatMesh[]) => Math.max(...l.map((x) => Math.max(x.max, -x.min)));
    const open = weldMesh(d, g, t / 2);
    const shut = weldMesh(d, g, t / 2, true);
    let flats = tryFlat(open);
    if (shut.p.length < open.p.length && (!flats.ok || bad(flats.ok) > DEVELOPABLE)) {
      const b = tryFlat(shut);
      if (b.ok && (!flats.ok || bad(flats.ok) > 0.5 * bad(b.ok))) flats = b;
      else if (flats.ok) for (const x of flats.ok) x.cut = true;
    }
    if (!flats.ok) throw flats.error;
    for (const fl of flats.ok) {
      if (fl.cut) notes.push(tr("{0}: uzavřený pás je rozříznutý nejkratší cestou – tam vyjde šev.", label));
      parts.push(part(g.map((i) => d.faces[i].face), name, fl.loops.map((l) => l.map((i) => fl.uv[i])), { exact: false, info: [], flat: fl, sheet, tol: Math.max(0.02, d.size / 8000) }));
    }
  }
  const warnings: string[] = [];
  for (const p of parts) {
    if (Math.max(p.stretch, p.compress) > 0.03) warnings.push(tr("{0}: plech se musí natáhnout až o {1} % a stlačit až o {2} % – bez tváření (tažení, vyklepání) z jednoho kusu nevznikne. Zvažte dílky nebo pásy.", p.name, fmt(p.stretch * 100, 1), fmt(p.compress * 100, 1)));
    if (!p.fits) warnings.push(tr("Na tabuli {0} × {1} mm se nevejde: {2}. {3}", fmt(sheet[0]), fmt(sheet[1]), `${p.name} (${fmt(p.w, 0)} × ${fmt(p.h, 0)})`, tr("Zvolte větší tabuli nebo plochu rozdělte.")));
  }
  return { parts, t, k, notes, warnings };
}

export const facePrecision = (p: FacePart): string =>
  p.exact ? tr("Rozvin je přesný (plocha se stočí bez natažení)") : p.developable ? tr("Stočitelná plocha: rozvin vyšel prakticky bez natažení (nejvýš {0} %)", fmt(Math.max(p.stretch, p.compress) * 100, 2)) : tr("Rozvin je PŘIBLIŽNÝ: plech se natáhne až o {0} % a stlačí až o {1} %", fmt(p.stretch * 100, 1), fmt(p.compress * 100, 1));

export const facePattern = (u: FaceUnroll, title: string): Pattern => ({
  title,
  t: u.t,
  sub: u.t ? [tr("plech {0} mm, K = {1}", fmt(u.t), fmt(u.k))] : [tr("rozvin přímo plochy modelu (bez posunu na neutrální osu)")],
  parts: u.parts.map((p) => ({ name: p.name, count: 1, cut: p.cut, holes: p.holes, seams: [], lines: [], info: [tr("přístřih {0} × {1} mm", fmt(p.w, 1), fmt(p.h, 1)), facePrecision(p), ...p.info] })),
});
export const faceReport = (u: FaceUnroll): string[] => [
  ...u.parts.flatMap((p) => [`${p.name}: ${tr("přístřih {0} × {1} mm", fmt(p.w, 1), fmt(p.h, 1))}, ${tr("plocha {0} dm²", fmt(p.area / 10000, 2))}${p.holes.length ? `, ${tr("otvorů {0}", p.holes.length)}` : ""}`, `  ${facePrecision(p)}.`, ...p.info.map((s) => `  ${s}`)]),
  ...u.notes,
];
