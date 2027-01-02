/**
 * AU28-09: kóta, které změna modelu vzala geometrii – kam ji nejspíš připojit. Navrhne nejbližší kružnici / vrcholy / hrany téhož
 * pohledu a hotový příkaz `výkres kóta … místo aN`; totéž nabízí okno výkresu tlačítkem. Samo se nic nepřepojí a číslo se
 * nikdy nezmění na text: hodnota nové kóty je z nynějšího modelu.
 */
import type { ManualDim } from "../agent-drawing";
import type { DimAnn, PlacedView, ViewEnt } from "../drawing";
import { dimLabel } from "../drawing";
import { tr } from "../i18n";
import type { Vec2 } from "../types";

export type Reattach = { dim: ManualDim; /** hodnota po připojení */ value: number; cmd: string; label: string };
type Line = Extract<ViewEnt, { t: "line" }>;
type Arc = Extract<ViewEnt, { t: "arc" }>;

/** příkazy se píší česky jako všude v radách (čtečka příkazů je zná v každém jazyce okna) */
const ORTHO: Record<string, string> = { front: "přední", top: "horní", left: "levý", right: "pravý", back: "zadní", bottom: "spodní", section: "řez" };
const TOL = 0.01;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const num = (x: number) => String(Math.round(x * 1000) / 1000 || 0);
/** bod pro příkaz (y nahoru) */
const pt = (p: Vec2): string => `${num(p[0])} ${num(-p[1])}`;
const up = (p: Vec2): Vec2 => [p[0], -p[1]];

/** název pohledu v příkazu; null = pohled, který příkaz kóty takhle neurčí (model, izometrie) */
function viewArg(key: string): string | null {
  const m = /^(aux|cut):([B-Z])$/.exec(key);
  return ORTHO[key] ?? (m ? `${m[1] === "aux" ? "pomocný" : "řez"} ${m[2]}` : null);
}

const uniq = (l: Vec2[]) => l.filter((p, i) => l.findIndex((q) => dist(p, q) < TOL) === i);

/** nejpravděpodobnější náhrady kóty `a` (nejbližší první, nejvýš `max`) */
export function reattachTo(v: PlacedView | undefined, a: DimAnn, ref: string, max = 2): Reattach[] {
  const view = v && viewArg(v.key);
  if (!v?.ents || !view) return [];
  const ents = v.ents.filter((e) => !e.hidden);
  const arcs = ents.filter((e): e is Arc => e.t === "arc" && e.r > TOL);
  const lines = ents.filter((e): e is Line => e.t === "line" && dist(e.a, e.b) > TOL);
  const reach = 0.35 * Math.hypot(v.w, v.h);
  const made = (dim: ManualDim, value: number, what: string): Reattach => ({ dim, value, cmd: `výkres kóta ${what} místo ${ref}`, label: dimLabel({ ...a, text: undefined, suffix: undefined } as DimAnn, value) });

  if ("r" in a) {
    const cost = (e: Arc) => dist(e.c, a.c) + 2 * Math.abs(e.r - a.r);
    const l = arcs.filter((e, i) => arcs.findIndex((x) => dist(x.c, e.c) < TOL && Math.abs(x.r - e.r) < TOL) === i && cost(e) < reach);
    return l.sort((p, q) => cost(p) - cost(q)).slice(0, max).map((e) => {
      const k = a.kind === "radius" ? ("radius" as const) : ("diameter" as const);
      return made({ kind: k, view: v.key as ManualDim["view"], c: up(e.c), r: e.r }, k === "radius" ? e.r : 2 * e.r, `${k === "radius" ? "poloměr" : "průměr"} pohled ${view} střed ${pt(e.c)} r ${num(e.r)}`);
    });
  }

  if (a.kind === "angle") {
    const near = (p: Vec2, q: Vec2): Line | null => {
      const cost = (e: Line) => {
        const d = Math.abs(Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) - Math.atan2(q[1] - p[1], q[0] - p[0])) % Math.PI;
        return Math.min(dist(e.a, p) + dist(e.b, q), dist(e.a, q) + dist(e.b, p)) / 2 + (Math.min(d, Math.PI - d) * dist(p, q)) / 2;
      };
      const best = [...lines].sort((x, y) => cost(x) - cost(y))[0];
      return best && cost(best) < reach ? best : null;
    };
    const [l1, l2] = [near(a.a, a.b), near(a.a2, a.b2)];
    if (!l1 || !l2 || l1 === l2) return [];
    const g = (l: Line) => Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]);
    const d = Math.abs(g(l1) - g(l2)) % Math.PI;
    const ang = (Math.min(d, Math.PI - d) * 180) / Math.PI;
    if (ang < 0.1) return [];
    return [made({ kind: "angle", view: v.key as ManualDim["view"], l1: [up(l1.a), up(l1.b)], l2: [up(l2.a), up(l2.b)] }, ang, `úhel pohled ${view} ${[l1.a, l1.b, l2.a, l2.b].map(pt).join(" ")}`)];
  }

  if (!("b" in a) || (a.kind !== "horizontal" && a.kind !== "vertical" && a.kind !== "aligned")) return [];
  const corners = uniq(lines.flatMap((e) => [e.a, e.b]));
  const centres = uniq(arcs.filter((e) => Math.abs(e.da) > Math.PI).map((e) => e.c));
  const fref = (a as DimAnn & { fref?: (unknown | null)[] }).fref;
  const ids = new Set(((v as PlacedView & { anchors?: { id: string }[] }).anchors ?? []).map((x) => x.id.split(":")[0]));
  const k = a.kind === "horizontal" ? 0 : a.kind === "vertical" ? 1 : null;
  /** kandidáti konce: platný konec zůstává; střed smazané díry hledá střed, roh hledá roh. Posun ve směru měření stojí víc. */
  const ends = (p: Vec2, i: number): Vec2[] => {
    const f = fref?.[i] as { f: string } | null | undefined;
    const pool = f && !ids.has(f.f.split(":")[0]) ? centres : f ? [p] : corners;
    const cost = (q: Vec2) => dist(p, q) + (k === null ? 0 : 2 * Math.abs(p[k] - q[k]));
    return pool.filter((q) => cost(q) < 3 * reach && dist(p, q) < reach).sort((x, y) => cost(x) - cost(y)).slice(0, max);
  };
  const [A, B] = [ends(a.a, 0), ends(a.b, 1)];
  const len = (p: Vec2, q: Vec2) => (k === null ? dist(p, q) : Math.abs(p[k] - q[k]));
  const pairs: [Vec2, Vec2][] = [[A[0], B[0]], [A[0], B[1]], [A[1], B[0]]];
  const word = a.kind === "horizontal" ? "vodorovně" : a.kind === "vertical" ? "svisle" : "šikmo";
  const out: Reattach[] = [];
  for (const [p, q] of pairs) {
    if (!p || !q || len(p, q) < TOL || out.length >= max || out.some((x) => Math.abs(x.value - len(p, q)) < TOL)) continue;
    out.push(made({ kind: a.kind, view: v.key as ManualDim["view"], p1: up(p), p2: up(q) }, len(p, q), `${word} pohled ${view} ${pt(p)} ${pt(q)}`));
  }
  return out;
}

/** dodatek hlášení: „nejspíš a4 → Ø14: výkres kóta průměr … místo a4“ (prázdný = není co nabídnout) */
export function reattachText(views: readonly PlacedView[], list: readonly { ann: DimAnn; ref: string }[], max = 4): string {
  const l = list.slice(0, max).flatMap((x) => {
    const r = reattachTo(views.find((v) => v.key === x.ann.view), x.ann, x.ref);
    return r.length ? [`${x.ref} → ${r.map((q) => `${q.label}: ${q.cmd}`).join(` ${tr("nebo")} `)}`] : [];
  });
  return l.length ? tr("nejspíš nová geometrie (ověřte a zadejte): {0}", l.join(" · ")) : "";
}
