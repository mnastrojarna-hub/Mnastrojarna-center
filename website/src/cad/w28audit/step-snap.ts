/**
 * AU28-27: dvě plochy se dotýkají v jediném bodě (prstenec a náboj, koule a stěna) a v tom bodě se sbíhají čtyři průsečnice.
 * Jádro je ukončí až 1e-7 mm vedle společného vrcholu a rozdíl pojme tolerance vrcholu. Soubor STEP tolerance vrcholů nenese,
 * čtečka dá 1e-7 mm a drát plochy se pak v dotykovém bodě kříží: dva vadné listy vidlice, ač model je přesně platný.
 * Konce průsečnic (3D křivka i její obrazy na plochách) se proto před zápisem posadí přesně do vrcholu. Posun je menší než
 * tolerance, tvar se nemění; výsledek se použije, jen když projde přesnou kontrolou a objem sedí.
 */
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { edRecords, splitCurve2ds } from "../formats/step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";

/** tolik průsečnic se musí ve vrcholu sejít, aby šlo o dotykový bod */
const MEET = 4;
/** mezera, pod kterou se konec nechá být, a nejvyšší mezera, kterou jde ještě zavřít [mm] */
const GAP_MIN = 2e-9;
const GAP_MAX = 2e-6;
/** mezera, kterou čtečka STEP už nesnese (dává vrcholu 1e-7 mm): konec se posadí i tam, kde se průsečnic sešlo méně */
const GAP_READER = 1e-7;
/** poměrná přesnost, s jakou jádro objem počítá (jiný zápis téže křivky změní 9. místo) */
const VOLUME = 1e-7;

type XYZ = [number, number, number];
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toPrecision(17));
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * (1 + Math.abs(b));

/** B-splajn zapsaný v BREP s posunutým krajním pólem; `dim` = 2 (p-křivka) nebo 3; `null` = jiný druh křivky */
function movePole(text: string, dim: 2 | 3, atStart: boolean, from: readonly number[], to: readonly number[]): string | null {
  const t = text.trim().split(/\s+/);
  if (t[0] !== "7" || t[2] !== "0") return null;
  const step = dim + (t[1] === "1" ? 1 : 0);
  const at = 6 + (atStart ? 0 : (Number(t[4]) - 1) * step);
  if (!from.every((v, i) => near(Number(t[at + i]), v))) return null;
  to.forEach((v, i) => (t[at + i] = fmt(v)));
  return t.join(" ");
}

export type TouchPoint = { at: XYZ; gap: number };

/** Body, kde se sbíhají aspoň čtyři průsečnice, a tvar s konci křivek přesně v nich (`fix` = false jen hledá). */
export function snapTouchPoints(shape: r.AnyShape, fix = true): { points: TouchPoint[]; shape: r.AnyShape | null } {
  const o = r.getOC() as any;
  const trash: { delete(): void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete(): void }), x);
  const none = { points: [] as TouchPoint[], shape: null };
  try {
    const { TopAbs_EDGE: EDGE, TopAbs_VERTEX: VERTEX, TopAbs_FACE: FACE, TopAbs_SHAPE: SHAPE } = o.TopAbs_ShapeEnum;
    const { TopAbs_FORWARD: FWD, TopAbs_REVERSED: REV } = o.TopAbs_Orientation;
    const identity = keep(new o.TopLoc_Location());
    const hash = (s: any): number => o.ReplicadShapeHasher.HashCode(s.Located(identity, false), 2147483647);
    const index = () => {
      const list: any[] = [];
      const by = new Map<number, number[]>();
      return {
        list,
        find: (s: any) => (by.get(hash(s)) ?? []).find((i) => list[i].IsPartner(s)) ?? -1,
        add(s: any) {
          const h = hash(s);
          by.set(h, [...(by.get(h) ?? []), list.push(s) - 1]);
          return list.length - 1;
        },
      };
    };
    const walk = (s: any, kind: any, visit: (x: any) => void) => {
      const ex = keep(new o.TopExp_Explorer());
      for (ex.Init(s, kind, SHAPE); ex.More(); ex.Next()) visit(ex.Current());
    };
    const SPLINE = o.GeomAbs_CurveType.GeomAbs_BSplineCurve;
    const edges = index();
    const verts = index();
    type End = { edge: number; start: boolean; at: XYZ; t: number };
    const ends = new Map<number, End[]>();
    const xyz = (p: any): XYZ => [p.X(), p.Y(), p.Z()];
    walk(shape.wrapped, EDGE, (raw) => {
      if (edges.find(raw) >= 0) return;
      const e = keep(o.TopoDS.Edge(raw.Located(identity, false)));
      const k = edges.add(e);
      if (o.BRep_Tool.Degenerated(e)) return;
      const c = keep(new o.BRepAdaptor_Curve(e));
      if (c.GetType() !== SPLINE) return;
      walk(e.Oriented(FWD), VERTEX, (v0) => {
        const way = v0.Orientation();
        if (way !== FWD && way !== REV) return;
        const v = keep(o.TopoDS.Vertex(v0));
        let i = verts.find(v);
        if (i < 0) i = verts.add(v);
        const t = way === FWD ? c.FirstParameter() : c.LastParameter();
        ends.set(i, [...(ends.get(i) ?? []), { edge: k, start: way === FWD, at: xyz(keep(c.Value(t))), t }]);
      });
    });
    const points: TouchPoint[] = [];
    const jobs: (End & { to: XYZ })[] = [];
    for (const [i, list] of ends) {
      const touch = new Set(list.map((x) => x.edge)).size >= MEET;
      const to = xyz(keep(o.BRep_Tool.Pnt(verts.list[i])));
      const gaps = list.map((x) => Math.hypot(x.at[0] - to[0], x.at[1] - to[1], x.at[2] - to[2]));
      const gap = Math.max(...gaps);
      if (touch) points.push({ at: to, gap });
      // díra, která se zevnitř dotkne stěny jiné díry: dvě průsečnice přejely šev válce o 2e-7 mm a za ním se křížily
      else if (gap <= GAP_READER) continue;
      if (gap > GAP_MAX) continue;
      list.forEach((x, j) => gaps[j] > GAP_MIN && jobs.push({ ...x, to }));
    }
    if (!fix || !jobs.length) return { ...none, points };

    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const head = (name: string) => lines.findIndex((l) => new RegExp(`^${name} \\d+\\s*$`).test(l));
    const [i2, i3, iPoly, iTop] = [head("Curve2ds"), head("Curves"), head("Polygon3D"), head("TShapes")];
    if (i2 < 0 || i3 < i2 || iPoly < i3 || iTop < iPoly) return { ...none, points };
    const count = (i: number) => Number(lines[i].trim().split(/\s+/)[1]);
    const [n2, n3] = [count(i2), count(i3)];
    const flat = splitCurve2ds(lines.slice(i2 + 1, i3).join(" ").split(/\s+/).filter(Boolean), n2);
    const recs = flat && edRecords(lines, iTop + 1);
    if (!flat || !recs || recs.length !== edges.list.length) return  { ...none, points };

    // 3D křivka hrany: při druhém konci téže hrany se vychází z už posazené křivky
    const space = new Map<number, string>();
    for (const j of jobs) {
      // jádro umí zapsat samostatně jen rovinnou křivku, prostorová se vezme z textu hrany
      const text = space.get(j.edge) ?? (o.BRepToolsWrapper.Write(edges.list[j.edge]) as string).match(/\nCurves 1\s*\n([\s\S]*?)\nPolygon3D /)?.[1] ?? "";
      const moved = movePole(text, 3, j.start, j.at, j.to);
      if (!moved) return { ...none, points };
      space.set(j.edge, moved);
    }
    // obrazy na plochách: posun konce v (u, v) odpovídá posunu do vrcholu
    const added2: string[] = [];
    let broken = false;
    const S = keep(new o.gp_Pnt(0, 0, 0));
    const Su = keep(new o.gp_Vec(0, 0, 0));
    const Sv = keep(new o.gp_Vec(0, 0, 0));
    walk(shape.wrapped, FACE, (rawFace) => {
      const face = keep(o.TopoDS.Face(rawFace.Located(identity, false)));
      const surf = keep(new o.BRepAdaptor_Surface(face, false));
      walk(face, EDGE, (rawEdge) => {
        const k = edges.find(rawEdge);
        for (const j of jobs.filter((x) => x.edge === k)) {
          const c = keep(new o.BRepAdaptor_Curve2d(o.TopoDS.Edge(rawEdge), face));
          const q = keep(c.Value(j.t));
          const from = [q.X(), q.Y()];
          surf.D1(from[0], from[1], S, Su, Sv);
          const [p, du, dv] = [xyz(S), xyz(Su), xyz(Sv)];
          const d = j.to.map((v, i) => v - p[i]);
          const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
          const [g11, g12, g22, b1, b2] = [dot(du, du), dot(du, dv), dot(dv, dv), dot(du, d), dot(dv, d)];
          const det = g11 * g22 - g12 * g12;
          if (!(det > 1e-20 * g11 * g22)) return;
          const to = [from[0] + (g22 * b1 - g12 * b2) / det, from[1] + (g11 * b2 - g12 * b1) / det];
          for (const li of recs[k].reps) {
            const tk = lines[li].trim().split(/\s+/);
            if (tk[0] !== "2") continue;
            const id = parseInt(tk[1], 10);
            const moved = movePole(id <= n2 ? flat[id - 1] : added2[id - n2 - 1], 2, j.start, from, to);
            if (!moved) continue;
            tk[1] = String(n2 + added2.push(moved));
            lines[li] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
          }
        }
      });
    });
    const added3: string[] = [];
    for (const [k, text] of space) {
      const own = recs[k].reps.filter((li) => lines[li].trim().startsWith("1 "));
      const tk = own.length === 1 ? lines[own[0]].trim().split(/\s+/) : [];
      if (tk[2] !== "0") {
        broken = true;
        break;
      }
      tk[1] = String(n3 + added3.push(text));
      lines[own[0]] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
    }
    if (broken) return { ...none, points };
    lines[i2] = `Curve2ds ${n2 + added2.length}`;
    lines[i3] = `Curves ${n3 + added3.length}`;
    const raw = o.BRepToolsWrapper.Read([...lines.slice(0, i3), ...added2, ...lines.slice(i3, iPoly), ...added3, ...lines.slice(iPoly)].join("\n"));
    if (raw.IsNull()) return { ...none, points };
    const out = r.cast(raw) as r.AnyShape;
    const volume = solidsVolume(shape);
    if (!exactCheck(out).valid || Math.abs(solidsVolume(out) - volume) > VOLUME * Math.max(1, Math.abs(volume))) {
      out.delete();
      return { ...none, points };
    }
    return { points, shape: out };
  } catch (bug) {
    noteBug(bug, "step-snap.touch");
    return none;
  } finally {
    for (const x of trash) x.delete();
  }
}
