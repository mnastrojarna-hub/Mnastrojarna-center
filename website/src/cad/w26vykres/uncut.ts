/**
 * Vlna 26, nález A1: součásti, které se v podélném řezu sestavy neřežou (ISO 128-50): plné hřídele a čepy, kolíky, šrouby,
 * matice, podložky, klíny a pera, nýty a kuličky. V řezu zůstanou celé, bez šraf. Pozná se z normalizovaného dílu (název a
 * druh položky) nebo z geometrie (plné rotační těleso, řez jde jeho osou nebo podél ní); příčný řez se šrafuje jako dřív.
 * Ruční volba na komponentě (`AsmComponent.section`, `sestava komponenta "Čep" řez ano|ne|auto`, panel komponenty) má přednost.
 */
import type { Vec3 } from "../types";

export type SectionRule = "cut" | "whole";
type Box3 = [Vec3, Vec3];
type Cyl = { a: Vec3; base: Vec3; r: number; tmin: number; tmax: number; inner?: boolean };
export type UncutComponent = { name: string; bbox: Box3; boxes?: Box3[]; /** ruční volba */ section?: SectionRule };
/** rovina řezu; `inside` = leží bod (promítnutý na rovinu) v úseku, který rameno řezu pokrývá */
export type CutPlane = { n: Vec3; at: number; inside?: (p: Vec3) => boolean };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mid = (b: Box3): Vec3 => [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2];

/** šroub, matice, podložka, kolík, čep, klín, pero, nýt, závlačka, kulička (česky, anglicky, německy) */
const FASTENER = /šroub(?!u|ů|ov|en)|matice|podložk|kolík(?!u|ů|ov)|(^|\s)čep(?!u|ů|ov|ič)|klín(?!u|ů|ov)|(^|\s)pero(\s|$)|nýt|závlačk|kuličk|screw|bolt|(^|\s)nut|washer|dowel|(^|\s)pin(\s|$)|(^|\s)key(\s|$)|rivet|(^|\s)balls?(\s|$)|schraube|mutter|scheibe|stift|bolzen|passfeder|keil|niet|splint|kugel(?!lager|buchse|führung)/i;
/** LT28-19: rozhoduje hlavní slovo názvu – „válec s čepy“ ani „podstavec pro šroub“ spojovací součást není */
const WITH = /\s(s|se|pro|na|do|k|ke|pod|u|with|for|on|mit|für|zum|zur)\s.*$/iu;
export const isFastener = (full: string) => ((name) => FASTENER.test(name) && !/ložisk|pouzdr|bearing|bush|lager|buchse/i.test(name))(full.replace(WITH, ""));

/** komponenta tělesa: nejmenší obálka výskytu, která těleso obsahuje */
export function componentOf(sb: Box3, comps: readonly UncutComponent[]): UncutComponent | null {
  const tol = Math.max(0.05, 0.01 * Math.hypot(...([0, 1, 2].map((k) => sb[1][k] - sb[0][k]) as Vec3)));
  let best: { c: UncutComponent; v: number } | null = null;
  for (const c of comps)
    for (const b of c.boxes?.length ? c.boxes : [c.bbox]) {
      if (![0, 1, 2].every((k) => sb[0][k] >= b[0][k] - tol && sb[1][k] <= b[1][k] + tol)) continue;
      const v = (b[1][0] - b[0][0]) * (b[1][1] - b[0][1]) * (b[1][2] - b[0][2]);
      if (!best || v < best.v) best = { c, v };
    }
  return best?.c ?? null;
}

const same = (p: Cyl, q: Cyl) => Math.abs(dot(p.a, q.a)) > 0.99999 && Math.hypot(p.base[0] - q.base[0], p.base[1] - q.base[1], p.base[2] - q.base[2]) < 0.02;
const span = (l: Cyl[]): number => {
  let n = 0;
  let end = -Infinity;
  for (const c of [...l].sort((x, y) => x.tmin - y.tmin)) {
    n += Math.max(0, c.tmax - Math.max(c.tmin, end));
    end = Math.max(end, c.tmax);
  }
  return n;
};

/** plné rotační těleso protáhlé podél osy (hřídel, čep, střižník s hlavou): osa a poloměr, jinak null */
export function solidShaft(box: Box3, cyls: readonly Cyl[]): { a: Vec3; base: Vec3; r: number; cyls: Cyl[] } | null {
  const outer = cyls.filter((c) => !c.inner);
  let best: Cyl[] = [];
  for (const c of outer) {
    const g = outer.filter((q) => same(c, q));
    if (span(g) > span(best)) best = g;
  }
  if (!best.length) return null;
  const { a, base } = best[0];
  const r = Math.max(...best.map((c) => c.r));
  const len = span(best);
  // délka a šířka tělesa z obálky (osa rovnoběžná s osou modelu), jinak z válců samotných
  const k = a.findIndex((v) => Math.abs(v) > 0.99999);
  const L = k >= 0 ? box[1][k] - box[0][k] : Math.max(...best.map((c) => c.tmax)) - Math.min(...best.map((c) => c.tmin));
  if (k >= 0 && [0, 1, 2].some((j) => j !== k && box[1][j] - box[0][j] > 2.6 * r)) return null; // válec je jen nálitek jiného tělesa
  const eff = best.reduce((n, c) => n + c.r * (c.tmax - c.tmin), 0) / Math.max(1e-9, best.reduce((n, c) => n + (c.tmax - c.tmin), 0));
  if (len < 0.6 * L || L < 2 * eff) return null; // kotouč / víko se řeže
  const bore = cyls.filter((c) => c.inner && same(c, best[0]) && c.r > 0.25 * eff);
  if (span(bore) > 0.3 * L) return null; // dutý díl (pouzdro) se řeže; středicí důlek nevadí
  return { a, base, r, cyls: best };
}

/** Zůstane těleso v řezu celé? `ball` = těleso je jen z kulových ploch. */
export function staysWhole(box: Box3, cyls: readonly Cyl[], ball: boolean, c: UncutComponent | null, planes: readonly CutPlane[], manual = true): boolean {
  if (manual && c?.section) return c.section === "whole";
  if (ball) return true;
  const along = (a: Vec3, base: Vec3, r: number) => planes.some((p) => Math.abs(dot(a, p.n)) < 1e-3 && Math.abs(dot(base, p.n) - p.at) < r - 1e-6 && (!p.inside || p.inside(mid(box))));
  const sh = solidShaft(box, cyls);
  if (sh) return along(sh.a, sh.base, sh.r);
  if (!c || !isFastener(c.name)) return false;
  const main = [...cyls].sort((x, y) => y.r * (y.tmax - y.tmin) - x.r * (x.tmax - x.tmin))[0];
  if (main) return along(main.a, main.base, main.r);
  // klín / pero: řez podél nejdelšího rozměru
  const d = [0, 1, 2].map((k) => box[1][k] - box[0][k]);
  const j = d.indexOf(Math.max(...d));
  return planes.some((p) => Math.abs(p.n[j]) < 1e-3 && (!p.inside || p.inside(mid(box))));
}

/** obrys podélně neřezaného tělesa v rovině řezu (obdélníky válců kolmo k normále) – pro kontrolu šraf ze souboru */
export function wholeOutline(cyls: readonly Cyl[], n: Vec3): Vec3[][] {
  return cyls.filter((c) => !c.inner && Math.abs(dot(c.a, n)) < 1e-3).map((c) => {
    const s: Vec3 = [c.a[1] * n[2] - c.a[2] * n[1], c.a[2] * n[0] - c.a[0] * n[2], c.a[0] * n[1] - c.a[1] * n[0]];
    const p = (t: number, k: number): Vec3 => [0, 1, 2].map((i) => c.base[i] + c.a[i] * t + s[i] * k * c.r) as Vec3;
    return [p(c.tmin, -1), p(c.tmax, -1), p(c.tmax, 1), p(c.tmin, 1)];
  });
}

/** Součásti sestavy, které se podélně neřežou, pro jeden tvar: tělesa podle pořadí `shape.solids`. */
export type Uncut = { /** otisk ruční volby a komponent do klíčů mezipaměti řezu */ sig: string; /** zůstane těleso i celé? */ keep: (i: number, planes: readonly CutPlane[]) => boolean; /** obrysy součástí, které se podle normy řezat nemají (bez ručně zvolených k řezu) */ outlines: (planes: readonly CutPlane[]) => { name: string; polys: Vec3[][] }[] };
type SolidLike = { boundingBox: { bounds: unknown }; faces: { geomType: string }[] };
export function uncutOf(solids: () => readonly SolidLike[], cylsOf: (i: number) => Cyl[], comps: readonly UncutComponent[] | undefined): Uncut | undefined {
  if (!comps?.length) return undefined;
  let list: { box: Box3; cyls: Cyl[]; ball: boolean; c: UncutComponent | null }[] | null = null;
  const all = () =>
    (list ??= solids().map((s, i) => {
      const box = s.boundingBox.bounds as Box3;
      const g = s.faces.map((f) => f.geomType);
      return { box, cyls: cylsOf(i), ball: g.length > 0 && g.every((t) => t === "SPHERE"), c: componentOf(box, comps) };
    }));
  const why = (i: number, planes: readonly CutPlane[]) => {
    const s = all()[i];
    return !!s && staysWhole(s.box, s.cyls, s.ball, s.c, planes);
  };
  return {
    sig: comps.map((c) => `${c.name}:${c.section ?? ""}`).join("|"),
    keep: why,
    outlines: (planes) =>
      all().flatMap((s) => {
        if (s.c?.section === "cut" || !staysWhole(s.box, s.cyls, s.ball, s.c, planes)) return [];
        const polys = planes.flatMap((p) => wholeOutline(s.cyls, p.n));
        return polys.length ? [{ name: s.c?.name ?? "", polys }] : [];
      }),
  };
}

/** ruční volba řezu řádku kusovníku (všechny výskyty stejného dílu sdílejí pozici – platí první zadaná) */
export const sectionRule = (doc: { components?: { id: string; section?: SectionRule }[] }, ids: readonly string[]): { section?: SectionRule } => {
  const own = doc.components?.some((c) => c.section) ? new Set(ids) : null; // řádek s tisíci výskyty (VE28-02)
  const s = own && doc.components!.find((c) => c.section && own.has(c.id))?.section;
  return s ? { section: s } : {};
};
