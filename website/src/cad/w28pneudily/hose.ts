/** PN28-04 – hadice mezi dvěma přípojkami: dráha vyjde kolmo ze šroubení a nikde se neohne pod nejmenší poloměr. Díl je ohýbaná trubka. */
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { tr } from "../i18n";
import { hoseIn, HOSES } from "../library/pneu-tables";
import { port, type Port } from "../library/pneu-ports";
import { fmt, part } from "../library/util";
import { add, cross, dot, len, scale, sub, unit } from "../mates-kin";
import { uid, type AsmComponent, type CadDoc, type Feature, type Vec3 } from "../types";
import { pathText, tubePath, type TubePath } from "../w28trubky/path";
import { compPorts, inWorld, type WorldPort } from "./join";

export type HoseDef = NonNullable<AsmComponent["hose"]>;
export type Route = { pts: Vec3[]; path: TubePath; radius: number };

const clean = (pts: Vec3[]): Vec3[] => {
  const out: Vec3[] = [];
  for (const p of pts) {
    if (out.length && len(sub(p, out[out.length - 1])) < 1e-6) continue;
    // bod na přímce mezi sousedy vynech – dráha je pak čitelná i v tabulce ohybů
    if (out.length > 1 && len(cross(unit(sub(out[out.length - 1], out[out.length - 2])), unit(sub(p, out[out.length - 1])))) < 1e-9 && dot(sub(out[out.length - 1], out[out.length - 2]), sub(p, out[out.length - 1])) > 0) out.pop();
    out.push(p);
  }
  return out;
};
/** Nejkratší z možných drah s poloměrem aspoň `R`; null = mezi přípojky se hadice s tímto poloměrem nevejde. */
export function routeHose(a: { at: Vec3; z: Vec3 }, b: { at: Vec3; z: Vec3 }, d: number, R: number, via: Vec3[] = []): Route | null {
  const into = hoseIn(d);
  const [s, e] = [add(a.at, scale(a.z, -into)), add(b.at, scale(b.z, -into))];
  const gap = len(sub(b.at, a.at));
  let best: Route | null = null;
  const attempt = (mid: Vec3[], r: number) => {
    const pts = clean([s, ...mid, e]);
    try {
      const path = tubePath(pts.map((p) => ({ p })), r, d);
      // rovný kus v šroubení: první i poslední ohyb smí začít až za ústím
      const [f, l] = [path.segs[0], path.segs[path.segs.length - 1]];
      if (path.bends && (f.kind !== "line" || l.kind !== "line" || f.len < into || l.len < into)) return;
      if (!best || path.length < best.path.length - 1e-6) best = { pts, path, radius: r };
    } catch (e) {
      return noteBug(e, "hose.route"); // ohyby se na tuto dráhu nevejdou (tubePath to hlásí chybou) – zkusí se další
    }
  };
  const straight = dot(a.z, b.z) < -1 + 1e-9 && len(cross(a.z, sub(b.at, a.at))) < 1e-6 * Math.max(1, gap) && dot(a.z, sub(b.at, a.at)) >= 0;
  if (straight && !via.length) attempt([], R);
  // volnější ohyb vypadá i vede líp: nejdřív větší poloměr, nejmenší až když se jinam nevejde
  for (const r of best ? [] : [3 * R, 2 * R, 1.5 * R, R]) {
    const leads = [1, 1.5, 2.5, 4, 6].map((k) => k * r).concat(gap / 2).filter((x) => x >= r);
    for (const la of leads) for (const lb of leads) {
      const [A, B] = [add(a.at, scale(a.z, la)), add(b.at, scale(b.z, lb))];
      attempt([A, ...via, B], r);
      if (via.length) continue;
      // konce míří stejným směrem: vytáhnout do stejné výšky
      if (dot(a.z, b.z) > 0.999) {
        const h = dot(sub(b.at, a.at), a.z);
        attempt([add(a.at, scale(a.z, Math.max(la, la + h))), add(b.at, scale(b.z, Math.max(la, la - h)))], r);
      }
      // jeden roh v průsečíku os
      const n = cross(a.z, b.z);
      const q = dot(n, n);
      if (q > 1e-9 && la === leads[0] && lb === leads[0]) {
        const w = sub(b.at, a.at);
        const ta = dot(cross(w, b.z), n) / q;
        const tb = dot(cross(w, a.z), n) / q;
        const X = add(a.at, scale(a.z, ta));
        if (ta > 0 && tb > 0 && len(sub(X, add(b.at, scale(b.z, tb)))) < 1e-6) attempt([X], r);
      }
      // smyčka stranou, když jsou přípojky blízko sebe
      const side = unit(len(cross(a.z, sub(b.at, a.at))) > 1e-6 ? cross(a.z, sub(b.at, a.at)) : Math.abs(a.z[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]);
      for (const k of [2.2 * r, -2.2 * r]) attempt([A, add(A, scale(side, k)), add(B, scale(side, k)), B], r);
    }
    if (best) break;
  }
  return best;
}

export const minRadius = (d: number): number => HOSES[d]?.R ?? 2.5 * d;
export const hoseName = (d: number, l: number): string => tr("Hadice {0}×{1} PU, {2} mm", d, fmt(HOSES[d]?.ID ?? 0), fmt(Math.ceil(l)));
/** díl hadice; souřadnice dílu = souřadnice sestavy posunuté do přípojky A */
function hoseDoc(a: WorldPort, b: WorldPort, d: number, r: Route): CadDoc {
  const name = hoseName(d, r.path.length);
  const rel = (p: Vec3): Vec3 => sub(p, a.at);
  const bent: Feature = { id: uid(), name: tr("Hadice"), type: "ext", ext: "tube.bent", data: { shape: "round", outer: d, inner: HOSES[d].ID, radius: r.radius, path: pathText(r.pts.map((p) => ({ p: rel(p) })), 6), mode: "new" } } as Feature;
  const doc = part(name, "plast", [bent, port("1", `tube ${d}`, "m", rel(a.at), scale(a.z, -1)), port("2", `tube ${d}`, "m", rel(b.at), scale(b.z, -1))], name, "#2f6fb0");
  return { ...doc, supply: { kind: "buy" } };
}
/** Hadice podle předpisu z nynějších poloh dílů. */
export function layHose(a: WorldPort, b: WorldPort, d: number, radius: number, via: Vec3[]): { doc: CadDoc; at: Vec3; route: Route } {
  const join = `tube ${d}`;
  for (const p of [a, b]) if (p.join !== join || p.sex !== "f") throw new Error(tr("do přípojky „{0}“ dílu „{1}“ hadice Ø{2} nepatří", p.label, p.comp.name, d));
  const route = routeHose(a, b, d, radius, via);
  if (!route) throw new Error(tr("s poloměrem ohybu {0} mm se hadice mezi přípojky nevejde – oddalte díly, natočte šroubení, nebo ji veďte přes bod", fmt(radius)));
  return { doc: hoseDoc(a, b, d, route), at: a.at, route };
}
const portById = (doc: CadDoc, s: { comp: string; port: string }): WorldPort | null => {
  const c = (doc.components ?? []).find((x) => x.id === s.comp);
  const p: Port | undefined = c && compPorts(c).find((x) => x.id === s.port);
  return c && p ? inWorld(c, p) : null;
};
/** jak daleko je konec hadice od přípojky, ke které patří [mm]; null = díl v sestavě už není */
export function hoseGap(doc: CadDoc, c: AsmComponent): number | null {
  const h = c.hose;
  const [a, b] = h ? [portById(doc, h.a), portById(doc, h.b)] : [null, null];
  if (!a || !b) return null;
  const [p, q] = compPorts(c).map((x) => inWorld(c, x));
  const off = (x: WorldPort, y: WorldPort) => len(sub(x.at, y.at)) + 10 * len(add(x.z, y.z));
  return Math.max(off(p, a), off(q, b));
}
/** Všechny hadice znovu podle nynějších poloh dílů; co se nevejde, zůstane a řekne proč. */
export function rerouteHoses(doc: CadDoc): { doc: CadDoc; done: string[]; failed: { name: string; why: string }[] } {
  const done: string[] = [];
  const failed: { name: string; why: string }[] = [];
  const components = (doc.components ?? []).map((c) => {
    const gap = c.hose ? hoseGap(doc, c) : 0;
    if (!c.hose || gap === 0 || (gap !== null && gap < 1e-4)) return c;
    const [a, b] = [portById(doc, c.hose.a), portById(doc, c.hose.b)];
    if (!a || !b) {
      failed.push({ name: c.name, why: tr("díl, ke kterému vedla, v sestavě není") });
      return c;
    }
    try {
      const n = layHose(a, b, c.hose.d, c.hose.radius, c.hose.via);
      done.push(n.doc.name);
      return { ...c, name: n.doc.name, number: n.doc.props?.number, source: { kind: "part" as const, doc: n.doc }, placement: { position: n.at, rotation: [0, 0, 0] as Vec3 } };
    } catch (e) {
      failed.push({ name: c.name, why: (e as Error).message });
      return c;
    }
  });
  return { doc: { ...doc, components }, done, failed };
}
