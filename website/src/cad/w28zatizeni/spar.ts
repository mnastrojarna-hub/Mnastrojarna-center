/**
 * LT28-13 – předání do pevnosti: rovný kus nosníku z nejvíc namáhaného místa (pásnice s částí stojiny, nebo celý I profil) jako běžný díl a hotový řádek `pevnost …`.
 * Síly na konci dílu odpovídají napětí skříně: tah a ohyb z pásnic, posouvající síla ze smykového toku stojiny.
 */
import { capAt } from "../w28drak/box";
import { tr } from "../i18n";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { bendAt, shearFlow } from "./box";
import type { CaseOut, WingLoads } from "./wing";

export type SparCut = {
  front: boolean; /** pásnice s kusem stojiny, nebo celá výška nosníku */ whole: boolean; /** pásnice nahoře */ up: boolean; /** podíl délky od trupu % a poloha y [m] */ at: number; y: number; case: string;
  /** výška nosníku, pásnice, stojina, výška dílu a jeho délka [mm]; průřez */ H: number; w: number; h: number; web: number; tall: number; L: number; A: number; I: number;
  /** uprostřed dílu: N, N, N·mm */ N: number; V: number; M: number;
  /** krajní napětí uprostřed dílu a u vetknutí, nahoře a dole [MPa] */ top: number; bottom: number; root: [number, number];
  /** největší posun konce podle nosníku se smykem [mm] */ move: number;
  /** řádek pro výpočet pevnosti */ line: string;
};
/** velikost prvku proti nejtenčí stěně: hrubší síť už tenkou stěnu nevystihne, jemnější počítá dlouhé minuty */
const MESH = 1.5;

/** `at` v % délky od trupu, bez něj nejvíc namáhané místo; `whole` = celá výška nosníku i s posouvající silou */
export function sparCut(r: WingLoads, at?: number, whole = false): SparCut {
  const b = r.wing.box;
  if (!b) throw new Error(tr("zatížení: díl jde vyrobit jen z nosníku; přidej do draku část nosníky"));
  const ax = r.axis;
  const pos = (i: number) => (100 * (ax[i].s - ax[0].s)) / (ax[ax.length - 1].s - ax[0].s);
  let i = 0;
  if (at === undefined) r.worst.s.forEach((s, k) => k < ax.length - 1 && s.vm > r.worst.s[i].vm && (i = k));
  else ax.forEach((_, k) => Math.abs(pos(k) - at) < Math.abs(pos(i) - at) && k < ax.length - 1 && (i = k));
  const c: CaseOut = r.cases.reduce((p, q) => (q.s[i].vm > p.s[i].vm ? q : p));
  const [sec, q, f] = [r.secs[i], r.props[i], c.r[i]];
  const edge = (k: number) => bendAt(q, f.M * 1000, [sec.caps[k].at[0], sec.caps[k].edge]) + f.N / q.A;
  // pořadí pásnic: přední horní, zadní horní, zadní dolní, přední dolní
  const worst = [0, 1, 2, 3].reduce((p, k) => (Math.abs(edge(k)) > Math.abs(edge(p)) ? k : p));
  const front = worst === 0 || worst === 3;
  const up = worst < 2;
  const [u, d] = front ? [0, 3] : [1, 2];
  const [w, h] = capAt(r.wing, pos(i) / 100).map((v) => Math.round(v * 10) / 10);
  const H = Math.round(Math.abs(sec.caps[u].edge - sec.caps[d].edge));
  const web = b.web;
  const size = MESH * Math.min(web, h);
  // napětí po výšce nosníku je přímka mezi krajními vlákny
  const [S, B] = [(edge(u) + edge(d)) / 2, (edge(u) - edge(d)) / 2];
  const at0 = (z: number) => S + (B * z) / (H / 2);
  const tall = whole ? H : Math.round(Math.min(H / 2, h + Math.max(3 * h, 8 * web)));
  const A = whole ? 2 * w * h + web * (H - 2 * h) : w * h + web * (tall - h);
  // těžiště pásnice se stojinou od vnějšího vlákna
  const c0 = whole ? H / 2 : ((w * h * h) / 2 + (web * (tall * tall - h * h)) / 2) / A;
  const I = whole ? (w * H ** 3 - (w - web) * (H - 2 * h) ** 3) / 12 : (w * h ** 3 + web * (tall ** 3 - h ** 3)) / 3 - A * c0 * c0;
  const zc = whole ? 0 : (up ? 1 : -1) * (H / 2 - c0);
  const [zTop, zLow] = whole ? [H / 2, -H / 2] : up ? [H / 2, H / 2 - tall] : [-H / 2 + tall, -H / 2];
  const N = at0(zc) * A;
  const M = (-B / (H / 2)) * I;
  let V = 0;
  if (whole) {
    const mid = (sec.walls[0].pts[0][0] + sec.walls[1].pts[0][0]) / 2;
    let [Q, len] = [0, 0];
    for (const e of shearFlow(sec, q, f.V, mid, f.T * 1000).q) {
      if (e.wall !== (front ? 3 : 1)) continue;
      const dl = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      Q += Math.abs(e.q) * dl;
      len += dl;
    }
    V = Math.sign(f.V || 1) * (Q / len) * (H - h);
  }
  // délka: mezi žebry, rozumná k výšce dílu a k počtu uzlů sítě
  const L = Math.max(4, Math.round(Math.min(b.rib.pitch, 1.2 * Math.max(tall, w), (20_000 * size ** 3) / (16 * A))));
  const { E, nu } = r.mech;
  const Mr = M + (V * L) / 2;
  const [top, bottom] = [at0(zTop), at0(zLow)];
  // vetknutý nosník: konec nese V a M − V·L/2, smyk přenáší stojina; krajní vlákno se posune i podél osy
  const tip = ((M - (V * L) / 2) * L * L) / (2 * E * I) + (V * L ** 3) / (3 * E * I) + (V * L * 2 * (1 + nu)) / (E * web * (H - h));
  const move = Math.hypot(tip, (Math.max(Math.abs(top), Math.abs(bottom)) * L) / E);
  const n = (v: number) => String(Math.round(v));
  const mat = [`E=${n(E)}`, `nu=${nu}`, ...(r.mech.re ? [`Re=${n(r.mech.re)}`] : []), ...(r.mech.rm ? [`Rm=${n(r.mech.rm)}`] : [])];
  // kladný ohyb táhne spodek: moment kolem osy Y na čele +X je záporný
  const my = Number(((-M + (V * L) / 2) / 1000).toPrecision(5));
  const line = `pevnost podpora -X síla +X ${n(N)} 0 ${n(V)}${my ? ` moment +X 0 ${my} 0` : ""} ${mat.join(" ")} síť ${+size.toFixed(2)}`;
  return { front, whole, up, at: pos(i), y: ax[i].p[1], case: c.c.id, H, w, h, web, tall, L, A, I, N, V, M, top, bottom, root: [N / A - (Mr * (zTop - zc)) / I, N / A - (Mr * (zLow - zc)) / I], move, line };
}

export const partName = (s: SparCut): string => (s.whole ? (s.front ? tr("Přední nosník") : tr("Zadní nosník")) : s.front ? (s.up ? tr("Přední horní pásnice") : tr("Přední dolní pásnice")) : s.up ? tr("Zadní horní pásnice") : tr("Zadní dolní pásnice"));

export function sparDoc(r: WingLoads, s: SparCut): CadDoc {
  const [H, w, h, t] = [s.H / 2, s.w / 2, s.h, s.web / 2];
  const all: [number, number][] = [[-w, -H], [w, -H], [w, -H + h], [t, -H + h], [t, H - h], [w, H - h], [w, H], [-w, H], [-w, H - h], [-t, H - h], [-t, -H + h], [-w, -H + h]];
  const [o, i] = s.up ? [H, H - h] : [-H, -H + h];
  const e = s.up ? H - s.tall : -H + s.tall;
  const pts: [number, number][] = s.whole ? all : [[-w, o], [w, o], [w, i], [t, i], [t, e], [-t, e], [-t, i], [-w, i]];
  const d = emptyDoc(tr("{0} {1} % – {2}", partName(s), Math.round(s.at), r.craft.name));
  const features = [
    { id: "s1", name: tr("Profil nosníku"), type: "sketch", plane: { kind: "base", name: "YZ", offset: 0 }, entities: [{ id: "e1", type: "polyline", points: pts, closed: true }] },
    { id: "x1", name: tr("Nosník"), type: "extrude", sketchId: "s1", distance: s.L, symmetric: false, reverse: false, mode: "new" },
  ] as unknown as Feature[];
  return { ...d, material: r.craft.material, ...(r.set.material ? { materialName: r.set.material } : {}), features };
}
