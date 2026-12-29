/**
 * OP28: místa, kde obrys náčrtu není uzavřený, a jejich automatické dopojení. Červená kolečka ve skice i v modelu, tlačítko
 * „Dopojit“ a text `dopojit` berou totéž odsud. Hledání dělá profile-check.ts, tady se k místu přidá, jak se dá opravit.
 *
 * Dopojení (od nejšetrnějšího): konce, které spolu mají rohem sousedit, se protáhnou nebo zkrátí do průsečíku; jinak se spojí
 * v jednom bodě; když by to rozbilo kótu nebo vazbu, a u velkých mezer, se mezera uzavře krátkou úsečkou. Kóty se nikdy nemění.
 */
import { tr } from "../i18n";
import { checkProfile, issueText, type ProfileIssue } from "../profile-check";
import { arcGeom, prims } from "../sketch";
import { solveSketch } from "../sketch-solver";
import { uid, type SketchConstraint, type SketchDim, type SketchEntity, type Vec2 } from "../types";
import { chosenEntities } from "./chosen";

export type SketchGeo = { entities: SketchEntity[]; constraints?: SketchConstraint[]; dims?: SketchDim[] };
type End = { id: string; at: Vec2 };
export type ProfileSpot = {
  /** klíč místa (druh a poloha) – drží vybrané místo i po přepočtu */
  key: string;
  at: Vec2;
  /** druhý konec mezery */
  to?: Vec2;
  text: string;
  ids: string[];
  /** co s tím umí program: dopojit dva konce, zkrátit přesah, smazat dvojí čáru */
  fix?: { kind: "join"; a: End; b: End } | { kind: "trim"; ends: End[]; at: Vec2 } | { kind: "drop"; id: string };
};
export type ProfileState = {
  /** je v náčrtu aspoň jeden uzavřený obrys? */
  loops: number;
  curves: number;
  spots: ProfileSpot[];
};

/** do téhle vzdálenosti se konce spojí v jednom bodě; větší mezera se protáhne do rohu, nebo doplní úsečkou */
const SNAP = 0.2;
const TOL = 1e-3;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const same = (a: Vec2, b: Vec2, tol = TOL) => dist(a, b) <= tol;

const isCurve = (e: SketchEntity) => !e.construction && e.type !== "point";

function endOf(e: SketchEntity | undefined, at: Vec2): "a" | "b" | null {
  const p = e && endsOf(e);
  if (!p) return null;
  return same(p[0], at) ? "a" : same(p[1], at) ? "b" : null;
}
function endsOf(e: SketchEntity): [Vec2, Vec2] | null {
  if (e.type === "line") return [e.a, e.b];
  if (e.type === "arc") return [e.a, e.c];
  if ((e.type === "polyline" || e.type === "spline") && !e.closed && e.points.length >= 2) return [e.points[0], e.points[e.points.length - 1]];
  return null;
}

/** Místa, kde se profil neuzavírá nebo si čáry překážejí. */
export function profileSpots(all: SketchEntity[], curves?: string[]): ProfileState {
  const entities = chosenEntities(all, curves);
  const r = checkProfile(entities);
  const map = new Map(entities.map((e) => [e.id, e]));
  const spots: ProfileSpot[] = [];
  const key = (kind: string, at: Vec2) => `${kind}:${at[0].toFixed(3)},${at[1].toFixed(3)}`;
  const add = (i: ProfileIssue, at: Vec2, ids: string[], rest: Partial<ProfileSpot> = {}) => spots.push({ key: key(i.kind, at), at, text: issueText(i), ids, ...rest });
  const opens = r.issues.filter((i): i is Extract<ProfileIssue, { kind: "open" }> => i.kind === "open");
  // volné konce daleko od sebe: spárují se konce téhož řetězu čar (chybí jedna strana obrysu)
  const mate = pairChains(entities, opens.map((o) => ({ id: o.id, at: o.at })));
  // konec, který obrys o kousek přesahuje, je jedno místo: přesah řeší mezera ve stejném rohu
  const gaps = r.issues.filter((i): i is Extract<ProfileIssue, { kind: "gap" }> => i.kind === "gap");
  for (const i of r.issues) {
    if (i.kind === "gap") add(i, i.pa, [i.a, i.b], { to: i.pb, fix: { kind: "join", a: { id: i.a, at: i.pa }, b: { id: i.b, at: i.pb } } });
    else if (i.kind === "open") {
      const m = mate.find((x) => (same(x[0].at, i.at) && x[0].id === i.id) || (same(x[1].at, i.at) && x[1].id === i.id));
      add(i, i.at, [i.id], m ? { fix: { kind: "join", a: m[0], b: m[1] } } : {});
    } else if (i.kind === "duplicate") {
      const e = map.get(i.b)!;
      add(i, endsOf(e)?.[0] ?? centerOf(e), [i.a, i.b], { fix: { kind: "drop", id: i.b } });
    } else if (i.kind === "cross" || i.kind === "touch") {
      if (gaps.some((g) => [g.a, g.b].includes(i.a) && [g.a, g.b].includes(i.b) && dist(g.pa, i.at) < 3 * g.dist + TOL)) continue;
      const near = [i.a, i.b].flatMap((id): End[] => {
        const en = endsOf(map.get(id)!);
        const p = en?.filter((q) => !same(q, i.at)).sort((x, y) => dist(x, i.at) - dist(y, i.at))[0];
        return p && dist(p, i.at) < 0.5 && dist(p, i.at) < 0.2 * dist(en![0], en![1]) ? [{ id, at: p }] : [];
      });
      add(i, i.at, [i.a, i.b], near.length ? { fix: { kind: "trim", ends: near, at: i.at } } : {});
    } else if (i.kind === "self") add(i, i.at, [i.id]);
    else if (i.kind === "overlap") add(i, i.from, [i.a, i.b], { to: i.to });
    else if (i.kind === "branch") add(i, i.at, i.ids);
    else add(i, i.at, [i.id, i.other]);
  }
  return { loops: r.loops.length, curves: r.curves, spots };
}

function centerOf(e: SketchEntity): Vec2 {
  if ("cx" in e) return [e.cx, e.cy];
  const p = prims(e)[0];
  return p?.kind === "line" ? p.a : p ? p.c : [0, 0];
}

/** Dvojice volných konců, které patří jednomu souvislému řetězu čar. */
function pairChains(entities: SketchEntity[], open: End[]): [End, End][] {
  const es = entities.filter((e) => isCurve(e) && endsOf(e));
  const parent = new Map(es.map((e) => [e.id, e.id]));
  const root = (id: string): string => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const at = new Map<string, string[]>();
  for (const e of es) {
    for (const p of endsOf(e)!) {
      const k = `${Math.round(p[0] / TOL)},${Math.round(p[1] / TOL)}`;
      const l = at.get(k);
      if (l) l.push(e.id);
      else at.set(k, [e.id]);
    }
  }
  for (const l of at.values()) for (const id of l.slice(1)) parent.set(root(id), root(l[0]));
  const by = new Map<string, End[]>();
  for (const o of open) if (parent.has(o.id)) by.set(root(o.id), [...(by.get(root(o.id)) ?? []), o]);
  // jedna rovná čára se sama uzavřít nedá
  return [...by.entries()].flatMap(([k, l]): [End, End][] => (l.length === 2 && !(es.filter((e) => root(e.id) === k).every((e) => e.type === "line") && es.filter((e) => root(e.id) === k).length < 2) ? [[l[0], l[1]]] : []));
}

/** entita s posunutým koncem (oblouk si nechá vyklenutí, lomená čára a křivka ostatní body) */
function moveEnd(e: SketchEntity, which: "a" | "b", to: Vec2): SketchEntity {
  if (e.type === "line") return { ...e, [which]: to };
  if (e.type === "arc") {
    const [p, q] = which === "a" ? [e.a, e.c] : [e.c, e.a];
    // střední bod se posune o polovinu – tvar oblouku se změní nejmíň
    const m: Vec2 = [e.b[0] + (to[0] - p[0]) / 2, e.b[1] + (to[1] - p[1]) / 2];
    return arcGeom(to, m, q) ? { ...e, [which === "a" ? "a" : "c"]: to, b: m } : { ...e, [which === "a" ? "a" : "c"]: to };
  }
  if (e.type === "polyline" || e.type === "spline") {
    const points = [...e.points];
    points[which === "a" ? 0 : points.length - 1] = to;
    return { ...e, points };
  }
  return e;
}
/** jméno konce ve vazbách skici */
const refKey = (e: SketchEntity, which: "a" | "b") => (e.type === "arc" ? (which === "a" ? "a" : "c") : e.type === "line" ? which : `p${which === "a" ? 0 : (e as { points: Vec2[] }).points.length - 1}`);

/** přímka konce: bod a směr (úsečka, krajní úsek lomené čáry) */
function endLine(e: SketchEntity, which: "a" | "b"): [Vec2, Vec2] | null {
  if (e.type === "line") return which === "a" ? [e.b, e.a] : [e.a, e.b];
  if (e.type === "polyline") return which === "a" ? [e.points[1], e.points[0]] : [e.points[e.points.length - 2], e.points[e.points.length - 1]];
  return null;
}
/** roh dvou čar: průsečík jejich přímek poblíž obou konců */
function corner(a: [Vec2, Vec2], b: [Vec2, Vec2], gap: number): Vec2 | null {
  const [ux, uy] = [a[1][0] - a[0][0], a[1][1] - a[0][1]];
  const [vx, vy] = [b[1][0] - b[0][0], b[1][1] - b[0][1]];
  const den = ux * vy - uy * vx;
  if (Math.abs(den) < 0.05 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return null; // skoro rovnoběžné
  const t = ((b[0][0] - a[0][0]) * vy - (b[0][1] - a[0][1]) * vx) / den;
  const p: Vec2 = [a[0][0] + ux * t, a[0][1] + uy * t];
  const s = ((p[0] - b[0][0]) * vx + (p[1] - b[0][1]) * vy) / (vx * vx + vy * vy);
  return t > 0 && s > 0 && dist(p, a[1]) <= 1.5 * gap + TOL && dist(p, b[1]) <= 1.5 * gap + TOL ? p : null;
}

export type RepairResult = SketchGeo & {
  /** co se udělalo, po místech */
  done: string[];
  /** kolik míst zůstalo na ruční opravu */
  left: number;
};

/** Zkusí změnu usadit s kótami a vazbami skici; null = rozbila by je. */
function settle(g: SketchGeo, extra: SketchConstraint[]): SketchGeo | null {
  const cons = g.constraints ?? [];
  const dims = g.dims ?? [];
  const next = { ...g, constraints: [...cons, ...extra] };
  if (!cons.length && !dims.some((d) => d.driving)) return next;
  const r = solveSketch(g.entities, next.constraints, dims);
  return r.ok ? { ...next, entities: r.entities } : null;
}

/** Oprava jednoho místa; null = tohle místo program sám opravit neumí. */
function repairOne(g: SketchGeo, s: ProfileSpot): { g: SketchGeo; text: string } | null {
  if (!s.fix) return null;
  const find = (id: string) => g.entities.find((e) => e.id === id);
  if (s.fix.kind === "drop") {
    const { id } = s.fix;
    const uses = (x: { refs: { e: string }[] }) => x.refs.some((r) => r.e === id);
    return { g: { ...g, entities: g.entities.filter((e) => e.id !== id), constraints: g.constraints?.filter((c) => !uses(c)), dims: g.dims?.filter((d) => !uses(d)) }, text: tr("dvojí čára smazána") };
  }
  if (s.fix.kind === "trim") {
    let entities = g.entities;
    for (const end of s.fix.ends) {
      const e = find(end.id);
      const w = endOf(e, end.at);
      if (!e || !w) return null;
      entities = entities.map((x) => (x.id === e.id ? moveEnd(x, w, (s.fix as { at: Vec2 }).at) : x));
    }
    const r = settle({ ...g, entities }, []);
    return r && { g: r, text: tr("přesah zkrácen do rohu") };
  }
  const { a, b } = s.fix;
  const [ea, eb] = [find(a.id), find(b.id)];
  const [wa, wb] = [endOf(ea, a.at), ea === eb && ea ? (endOf(ea, a.at) === "a" ? "b" : "a") : endOf(eb, b.at)];
  if (!ea || !eb || !wa || !wb) return null;
  const gap = dist(a.at, b.at);
  const line: SketchEntity = { id: uid(), type: "line", a: a.at, b: b.at };
  const bridge = () => ({ g: { ...g, entities: [...g.entities, line], constraints: g.constraints }, text: tr("mezera {0} mm uzavřena úsečkou", fmt(gap)) });
  if (ea === eb && (ea.type === "polyline" || ea.type === "spline")) {
    // čára, která se nedotáhla do svého začátku
    if (gap > SNAP || ea.points.length < 4) return bridge();
    return { g: { ...g, entities: g.entities.map((e) => (e.id === ea.id ? { ...moveEnd(e, "b", a.at === endsOf(ea)![0] ? a.at : endsOf(ea)![0]) } : e)) }, text: tr("konce spojeny") };
  }
  if (ea === eb) return bridge();
  const [la, lb] = [endLine(ea, wa), endLine(eb, wb)];
  const p = la && lb ? corner(la, lb, gap) : null;
  if (p || gap <= SNAP) {
    // bez rohu: posune se úsečka ke konci oblouku / křivky, jinak oba konce doprostřed
    const curved = (e: SketchEntity) => e.type === "arc" || e.type === "spline";
    const to: Vec2 = p ?? (curved(ea) && !curved(eb) ? a.at : curved(eb) && !curved(ea) ? b.at : [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2]);
    const entities = g.entities.map((e) => (e.id === ea.id ? moveEnd(e, wa, to) : e.id === eb.id ? moveEnd(e, wb, to) : e));
    const link: SketchConstraint = { id: uid(), type: "coincident", refs: [{ e: ea.id, k: refKey(ea, wa) }, { e: eb.id, k: refKey(eb, wb) }] };
    const r = settle({ ...g, entities }, g.constraints?.length ? [link] : []);
    if (r) return { g: r, text: p ? tr("čáry dotaženy do rohu (mezera {0} mm)", fmt(gap)) : tr("konce spojeny (mezera {0} mm)", fmt(gap)) };
  }
  return bridge();
}

const fmt = (v: number) => (v < 0.01 ? v.toFixed(4) : String(Math.round(v * 1000) / 1000)).replace(".", ",");

/** Automatické dopojení: jedno místo (`key`), nebo všechna. Po každé opravě se místa hledají znovu. */
export function repairProfile(g: SketchGeo, o: { curves?: string[]; key?: string } = {}): RepairResult & { curves?: string[] } {
  let cur: SketchGeo = { entities: g.entities, constraints: g.constraints, dims: g.dims };
  let curves = o.curves?.length ? [...o.curves] : undefined;
  const done: string[] = [];
  const skip = new Set<string>();
  for (let round = 0; round < 500; round++) {
    const s = profileSpots(cur.entities, curves).spots.find((x) => x.fix && !skip.has(x.key) && (!o.key || x.key === o.key));
    if (!s) break;
    const r = repairOne(cur, s);
    if (!r) {
      skip.add(s.key);
      continue;
    }
    // doplněná úsečka patří k vybraným křivkám
    if (curves) {
      const had = new Set(cur.entities.map((e) => e.id));
      curves = [...curves, ...r.g.entities.filter((e) => !had.has(e.id)).map((e) => e.id)];
    }
    cur = r.g;
    done.push(r.text);
    if (o.key) break;
  }
  return { ...cur, done, left: profileSpots(cur.entities, curves).spots.length, ...(curves ? { curves } : {}) };
}
