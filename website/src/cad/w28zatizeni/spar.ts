/**
 * LT28-13 – předání do pevnosti: rovný kus nosníku (I profil) z nejvíc namáhaného místa jako běžný díl a hotový řádek `pevnost …`.
 * Síly na konci dílu odpovídají napětí skříně: tah a ohyb z pásnic, posouvající síla ze smykového toku stojiny.
 */
import { capAt } from "../w28drak/box";
import { tr } from "../i18n";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { bendAt, shearFlow } from "./box";
import type { CaseOut, WingLoads } from "./wing";

export type SparCut = {
  front: boolean; /** podíl délky od trupu % a poloha y [m] */ at: number; y: number; case: string;
  /** mm */ H: number; w: number; h: number; web: number; L: number; A: number; I: number;
  /** uprostřed dílu: N, N, N·mm */ N: number; V: number; M: number;
  /** krajní napětí uprostřed dílu a u vetknutí [MPa], průhyb konce [mm] podle nosníku se smykem */ top: number; bottom: number; root: [number, number]; tip: number;
  /** řádek pro výpočet pevnosti */ line: string;
};

/** `at` v % délky od trupu; bez něj nejvíc namáhané místo */
export function sparCut(r: WingLoads, at?: number): SparCut {
  const b = r.wing.box;
  if (!b) throw new Error(tr("zatížení: díl jde vyrobit jen z nosníku; přidej do draku část nosníky"));
  const ax = r.axis;
  const pos = (i: number) => (100 * (ax[i].s - ax[0].s)) / (ax[ax.length - 1].s - ax[0].s);
  let i = 0;
  if (at === undefined) r.worst.s.forEach((s, k) => k < ax.length - 1 && s.vm > r.worst.s[i].vm && (i = k));
  else ax.forEach((_, k) => Math.abs(pos(k) - at) < Math.abs(pos(i) - at) && k < ax.length - 1 && (i = k));
  const c: CaseOut = r.cases.reduce((p, q) => (q.s[i].vm > p.s[i].vm ? q : p));
  const [sec, q, f] = [r.secs[i], r.props[i], c.r[i]];
  const [Mx, sN] = [f.M * 1000, f.N / q.A];
  const edge = (k: number) => bendAt(q, Mx, [sec.caps[k].at[0], sec.caps[k].edge]) + sN;
  // pořadí pásnic: přední horní, zadní horní, zadní dolní, přední dolní
  const pairs: [number, number][] = [[0, 3], [1, 2]];
  const big = (p: [number, number]) => Math.max(...p.map((k) => Math.abs(edge(k))));
  const front = big(pairs[0]) >= big(pairs[1]);
  const [u, d] = pairs[front ? 0 : 1];
  const [w, h] = capAt(r.wing, pos(i) / 100).map((v) => Math.round(v * 10) / 10);
  const H = Math.round(Math.abs(sec.caps[u].edge - sec.caps[d].edge));
  const web = b.web;
  const A = 2 * w * h + web * (H - 2 * h);
  const I = (w * H ** 3 - (w - web) * (H - 2 * h) ** 3) / 12;
  const [top, bottom] = [edge(u), edge(d)];
  const N = ((top + bottom) / 2) * A;
  const M = ((bottom - top) / 2) * (I / (H / 2));
  const mid = (sec.walls[0].pts[0][0] + sec.walls[1].pts[0][0]) / 2;
  const wall = front ? 3 : 1;
  let [Q, len] = [0, 0];
  for (const e of shearFlow(sec, q, f.V, mid, f.T * 1000).q) {
    if (e.wall !== wall) continue;
    const dl = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    Q += Math.abs(e.q) * dl;
    len += dl;
  }
  const V = Math.sign(f.V || 1) * (Q / len) * (H - h);
  const L = Math.round(Math.min(b.rib.pitch, 1.2 * H));
  const E = r.mech.E;
  const GG = E / (2 * (1 + r.mech.nu));
  const Mr = M + (V * L) / 2;
  // vetknutý nosník: konec nese V a M − V·L/2, smyk přenáší stojina
  const tip = ((M - (V * L) / 2) * L * L) / (2 * E * I) + (V * L ** 3) / (3 * E * I) + (V * L) / (GG * web * (H - h));
  const n = (v: number) => String(Math.round(v));
  const mat = [`E=${n(E)}`, `nu=${r.mech.nu}`, ...(r.mech.re ? [`Re=${n(r.mech.re)}`] : []), ...(r.mech.rm ? [`Rm=${n(r.mech.rm)}`] : [])];
  // kladný ohyb táhne spodek: moment kolem osy Y na čele +X je záporný
  const line = `pevnost podpora -X síla +X ${n(N)} 0 ${n(V)} moment +X 0 ${n((-M + (V * L) / 2) / 1000)} 0 ${mat.join(" ")}`;
  return { front, at: pos(i), y: ax[i].p[1], case: c.c.id, H, w, h, web, L, A, I, N, V, M, top, bottom, root: [N / A - (Mr * H) / 2 / I, N / A + (Mr * H) / 2 / I], tip, line };
}

export function sparDoc(r: WingLoads, s: SparCut): CadDoc {
  const [H, w, h, t] = [s.H / 2, s.w / 2, s.h, s.web / 2];
  const pts: [number, number][] = [[-w, -H], [w, -H], [w, -H + h], [t, -H + h], [t, H - h], [w, H - h], [w, H], [-w, H], [-w, H - h], [-t, H - h], [-t, -H + h], [-w, -H + h]];
  const d = emptyDoc(tr("{0} {1} % – {2}", s.front ? tr("Přední nosník") : tr("Zadní nosník"), Math.round(s.at), r.craft.name));
  const features = [
    { id: "s1", name: tr("Profil nosníku"), type: "sketch", plane: { kind: "base", name: "YZ", offset: 0 }, entities: [{ id: "e1", type: "polyline", points: pts, closed: true }] },
    { id: "x1", name: tr("Nosník"), type: "extrude", sketchId: "s1", distance: s.L, symmetric: false, reverse: false, mode: "new" },
  ] as unknown as Feature[];
  return { ...d, material: r.craft.material, ...(r.set.material ? { materialName: r.set.material } : {}), features };
}
