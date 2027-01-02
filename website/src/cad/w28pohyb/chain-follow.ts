/**
 * KT28-18: články řetězu a řemenu jdou po dráze s koly. Počet i poloha článků vychází z poloh kol: posuv = natočení prvního kola,
 * články leží v mezerách jeho zubů. Volá se po vyřešení vazeb (mates.ts) i v každém kroku studie (motion.ts, motion-dynamic.ts).
 */
import { apply3 } from "../assembly";
import { cross, dot, placementOf, poseOf, sub, unit } from "../mates-kin";
import type { CadDoc, ChainDrive, Placement, Vec2, Vec3 } from "../types";
import { beltTypeOf, grooveStep } from "./smooth-belt";
import { chainPath, pathAt, type ChainPath } from "./chain-path";

const TAU = 2 * Math.PI;
const wrapPi = (a: number) => a - TAU * Math.round(a / TAU);
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export type ChainFrame = {
  O: Vec3; N: Vec3; U: Vec3; V: Vec3;
  path: ChainPath;
  /** natočení mezery každého kola v rovině dráhy (rad) */
  gap: number[];
  centers: Vec2[];
  /** největší odchylka kola od roviny prvního kola [mm] */
  plane: number;
};
/** rovina, dráha a natočení kol pro polohy `place`; null = kolo chybí nebo dráha nejde */
export function chainFrame(ch: ChainDrive, place: (id: string) => Placement | undefined): ChainFrame | null {
  const w = ch.wheels.map((x) => {
    const pl = place(x.comp);
    if (!pl) return null;
    const P = poseOf(pl);
    return { c: add(apply3(P.R, x.c), P.p), n: apply3(P.R, x.n), x: apply3(P.R, x.x) };
  });
  if (w.length < 2 || w.some((x) => !x)) return null;
  const O = w[0]!.c;
  const N = unit(w[0]!.n);
  // osa U míří na další hnané kolo, ne na napínák – jeho posuv by jinak natočil celou rovinu (posuv řetězu, tvar řemene)
  const j = ch.wheels.findIndex((x, i) => i > 0 && !ch.idlers?.includes(x.comp));
  const d = sub(w[j > 0 ? j : 1]!.c, O);
  const U0 = add(d, N, -dot(d, N));
  if (Math.hypot(...U0) < 1e-9) return null;
  const U = unit(U0);
  const V = cross(N, U);
  const centers = w.map((x): Vec2 => [dot(sub(x!.c, O), U), dot(sub(x!.c, O), V)]);
  const path = chainPath(ch.wheels.map((x, i) => ({ c: centers[i], r: x.r, z: x.z, ...(x.out ? { out: true } : {}) })), ch.pitch);
  if (!path) return null;
  return { O, N, U, V, path, centers, gap: w.map((x) => Math.atan2(dot(x!.x, V), dot(x!.x, U))), plane: Math.max(...w.map((x) => Math.abs(dot(sub(x!.c, O), N)))) };
}

/** body čepů (rozteč t · T/X od mezery prvního kola); `a` = rozbalené natočení prvního kola */
export function chainPins(ch: ChainDrive, F: ChainFrame, a: number): { p: Vec2; d: Vec2 }[] {
  const t0 = ((a - F.path.start) * ch.wheels[0].z) / TAU;
  const step = F.path.total / ch.links.length;
  return ch.links.map((_, k) => pathAt(F.path, t0 + k * step));
}
/** délka řetězu / řemene [mm]; u hladkého řemene je to přímo `pitch` */
export const beltLength = (ch: ChainDrive) => (ch.smooth ? 1 : ch.links.length) * ch.pitch;
function linkPlacements(ch: ChainDrive, F: ChainFrame, a: number): Placement[] {
  if (ch.smooth) {
    // hladký řemen: těleso v rovině dráhy s počátkem ve středu prvního kola, kusy vedle sebe po rozteči drážek
    const { O, U, V, N } = F;
    const e = grooveStep(beltTypeOf(ch.smooth));
    return ch.links.map((_, k) => placementOf({ R: [U[0], V[0], N[0], U[1], V[1], N[1], U[2], V[2], N[2]], p: add(O, N, (k - (ch.links.length - 1) / 2) * e) }));
  }
  const pins = chainPins(ch, F, a);
  return pins.map((q, k) => {
    // článek řetězu míří na další čep, zub řemenu leží na tečně dráhy
    const nx = pins[(k + 1) % pins.length].p;
    const d: Vec2 = ch.kind === "chain" ? [nx[0] - q.p[0], nx[1] - q.p[1]] : q.d;
    const X = unit([F.U[0] * d[0] + F.V[0] * d[1], F.U[1] * d[0] + F.V[1] * d[1], F.U[2] * d[0] + F.V[2] * d[1]]);
    const Y = cross(F.N, X);
    return placementOf({ R: [X[0], Y[0], F.N[0], X[1], Y[1], F.N[1], X[2], Y[2], F.N[2]], p: add(add(F.O, F.U, q.p[0]), F.V, q.p[1]) });
  });
}

export type Follow = (place: Record<string, Placement>, keep?: boolean) => void;
/** doplní polohy článků podle poloh kol; natočení se počítá spojitě od minulého volání (`keep` = mezipoloha, stav nemění) */
export function chainFollower(doc: Pick<CadDoc, "chains" | "components">): Follow {
  const list = (doc.chains ?? []).filter((c) => c.links.length);
  if (!list.length) return () => undefined;
  const base = new Map((doc.components ?? []).map((c) => [c.id, c.placement]));
  const last = new Map(list.map((c) => [c.id, c.a0]));
  return (place, keep) => {
    for (const ch of list) {
      const F = chainFrame(ch, (id) => place[id] ?? base.get(id));
      if (!F) continue;
      const a = last.get(ch.id)! + wrapPi(F.gap[0] - last.get(ch.id)!);
      if (!keep) last.set(ch.id, a);
      linkPlacements(ch, F, a).forEach((pl, i) => {
        if (base.has(ch.links[i])) place[ch.links[i]] = pl;
      });
    }
  };
}

/** články po statickém vyřešení vazeb (na místě); vrací posunuté */
export function followChains<C extends { id: string; placement: Placement }>(doc: Pick<CadDoc, "chains" | "components">, comps: C[]): string[] {
  if (!doc.chains?.length) return [];
  const place = Object.fromEntries(comps.map((c) => [c.id, c.placement]));
  chainFollower(doc)(place);
  const moved = comps.filter((c) => JSON.stringify(place[c.id]) !== JSON.stringify(c.placement));
  for (const c of moved) c.placement = place[c.id];
  return moved.map((c) => c.id);
}
/** dvojice uvnitř jednoho řetězu: dva články, nebo článek a kolo, kolem kterého běží */
export function ownChain(doc: Pick<CadDoc, "chains">): ((a: string, b: string) => boolean) | null {
  if (!doc.chains?.length) return null;
  const list = doc.chains.map((c) => ({ links: new Set(c.links), wheels: new Set(c.wheels.map((w) => w.comp)) }));
  return (a, b) => list.some((c) => (c.links.has(a) && (c.links.has(b) || c.wheels.has(b))) || (c.links.has(b) && c.wheels.has(a)));
}
export const chainLinks = (doc: Pick<CadDoc, "chains">): Set<string> => new Set((doc.chains ?? []).flatMap((c) => c.links));
