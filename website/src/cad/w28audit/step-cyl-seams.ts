/**
 * KT28-24: šev válce mimo tečné průsečnice při zápisu STEP.
 *
 * Šev válcové plochy (přímka u = 0) leží vždy ve směru souřadné osy. Kolmá díra, jejíž stěna nebo osa prochází právě krajem
 * jiné díry, má s ní průsečnici, která se švu dotkne tečně. V okolí dotyku vede křivka tisíciny milimetru dlouho blíž než
 * 1e-7 mm u švu a přesná kontrola načteného souboru to bere jako křížení okrajů: plocha vadná, ač model je platný
 * (ze 2 800 náhodně vyvrtaných bloků 28). Plocha proto dostane šev jinde – uprostřed největší mezery, kterou žádný otvor
 * nezasahuje. Okrajové kružnice se v místě nového švu rozdělí, geometrie se nemění. Výsledek se použije, jen když projde
 * přesnou kontrolou a objem sedí; jinak se zapíše původní tvar.
 */
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { ends, fmt, isDegenerated, parseTShapes, pcurveOn, repLines, writeTShapes, type PRep, type Rec } from "../formats/step-seams";
import { splitCurve2ds } from "../formats/step-pcurves";
import { splitSurfaces } from "../formats/step-surfaces";
import { noteBug } from "../w28hlaseni/quiet";

const TWO_PI = 2 * Math.PI;
/** kosinus úhlu průsečnice se švem, od kterého jde o tečný dotyk (asi 1°) */
const TANGENT = 0.9998;
/** nejmenší volná mezera pro nový šev [rad] */
const MIN_GAP = 0.02;
const SAMPLES = 256;

type Use = { o: string; ed: Rec; rep: PRep };
type Flat = { c2: number; f: number; l: number };

/** Dotýká se některá obecná křivka švu válce tečně? (síto bez zápisu textu BREP) */
function tangentAtSeam(shape: r.AnyShape): boolean {
  const o = r.getOC() as any;
  const SE = o.TopAbs_ShapeEnum;
  const trash: { delete(): void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete(): void }), x);
  const P = keep(new o.gp_Pnt(0, 0, 0));
  const T = keep(new o.gp_Vec(0, 0, 0));
  try {
    const fx = keep(new o.TopExp_Explorer());
    for (fx.Init(shape.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE); fx.More(); fx.Next()) {
      const face = keep(o.TopoDS.Face(fx.Current()));
      const surf = keep(new o.BRepAdaptor_Surface(face, false));
      if (surf.GetType() !== o.GeomAbs_SurfaceType.GeomAbs_Cylinder) continue;
      const seam: any[] = [];
      const free: any[] = [];
      const ex = keep(new o.TopExp_Explorer());
      for (ex.Init(face, SE.TopAbs_EDGE, SE.TopAbs_SHAPE); ex.More(); ex.Next()) {
        const e = keep(o.TopoDS.Edge(ex.Current()));
        (o.BRepTools.IsReallyClosed(e, face) ? seam : free).push(e);
      }
      if (!seam.length) continue;
      const vertices = (e: any): any[] => {
        const out: any[] = [];
        const vx = keep(new o.TopExp_Explorer());
        for (vx.Init(e, SE.TopAbs_VERTEX, SE.TopAbs_SHAPE); vx.More(); vx.Next()) out.push(keep(o.TopoDS.Vertex(vx.Current())));
        return out;
      };
      const on = seam.flatMap(vertices);
      // dotyk dvou otvorů přímo na švu: čtyři průsečnice v jednom jeho vrcholu
      const meet = on.map(() => 0);
      const axis = keep(keep(surf.Cylinder()).Axis()).Direction();
      keep(axis);
      for (const e of free) {
        const c = keep(new o.BRepAdaptor_Curve(e));
        if (c.GetType() !== o.GeomAbs_CurveType.GeomAbs_BSplineCurve) continue;
        if (!vertices(e).some((v) => on.some((w) => w.IsSame(v)))) continue;
        for (const t of [c.FirstParameter(), c.LastParameter()]) {
          c.D1(t, P, T);
          const k = on.findIndex((w) => keep(o.BRep_Tool.Pnt(w)).Distance(P) < 1e-5);
          if (k < 0) continue;
          if (++meet[k] >= 4) return true;
          const len = Math.hypot(T.X(), T.Y(), T.Z());
          if (len > 0 && Math.abs(T.X() * axis.X() + T.Y() * axis.Y() + T.Z() * axis.Z()) > TANGENT * len) return true;
        }
      }
    }
    return false;
  } finally {
    for (const x of trash) x.delete();
  }
}

/** Tvar se švy válců mimo tečné průsečnice, nebo null (není co měnit / nejde to bezpečně). Výsledek patří volajícímu. */
export function reseamCylinders(shape: r.AnyShape, dbg?: (m: string) => void): r.AnyShape | null {
  const o = r.getOC() as any;
  const trash: { delete(): void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete(): void }), x);
  try {
    if (!tangentAtSeam(shape)) return null;
    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const head = (name: string) => lines.findIndex((l) => new RegExp(`^${name} \\d+\\s*$`).test(l));
    const [iC2, iC3, iP3, iS, iTr, iTS] = ["Curve2ds", "Curves", "Polygon3D", "Surfaces", "Triangulations", "TShapes"].map(head);
    if (!(iC2 >= 0 && iC3 > iC2 && iP3 > iC3 && iS > iP3 && iTr > iS && iTS > iTr)) return null;
    const count = (i: number) => Number(lines[i].trim().split(/\s+/)[1]);
    const [n2, n3, nS] = [iC2, iC3, iS].map(count);
    const c2s = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const surfs = splitSurfaces(lines.slice(iS + 1, iTr).join(" ").split(/\s+/).filter(Boolean), nS);
    const ts = parseTShapes(lines, iTS);
    if (!c2s || !surfs || !ts) return null;
    const { recs } = ts;
    const added2: string[] = [];
    const added3: string[] = [];
    const addedS: string[] = [];
    const newC2 = (txt: string) => n2 + added2.push(txt.trimEnd());
    const P2 = keep(new o.gp_Pnt2d(0, 0));
    const cache = new Map<number, any>();
    const textOf = (k: number) => (k <= n2 ? c2s[k - 1] : added2[k - n2 - 1]);
    const curve = (k: number) => cache.get(k) ?? (cache.set(k, keep(o.GeomToolsWrapper.Read(textOf(k) + " \n"))), cache.get(k));
    const at = (k: number, t: number): [number, number] => (curve(k).D0(t, P2), [P2.X(), P2.Y()]);
    const flat = (u: Use): Flat => ({ c2: (u.rep as { c2: number }).c2, f: Number(u.rep.f), l: Number(u.rep.l) });
    const uOf = (c: Flat, n = SAMPLES) => Array.from({ length: n + 1 }, (_, k) => at(c.c2, c.f + ((c.l - c.f) * k) / n)[0]);
    let fixed = 0;

    const move = (face: Rec): string | null => {
      const g = face.body[0].trim().split(/\s+/);
      const sTok = g[3] === "0" ? surfs[Number(g[2]) - 1] : undefined;
      if (!sTok || sTok[0] !== "2" || sTok.length !== 14) return null;
      if (face.refs.some((w) => w.l !== "0" || w.to.kind !== "Wi" || w.to.refs.some((e) => e.l !== "0" || e.to.kind !== "Ed" || !"+-".includes(e.o)))) return null;
      const uses: Use[] = [];
      for (const w of face.refs)
        for (const e of w.to.refs) {
          const rep = pcurveOn(e.to, g[2]);
          if (!rep || isDegenerated(e.to)) return null;
          uses.push({ o: w.o === "-" ? (e.o === "+" ? "-" : "+") : e.o, ed: e.to, rep });
        }
      const seams = uses.filter((u) => u.rep.kind === "3");
      const rest = uses.filter((u) => u.rep.kind === "2");
      if (!seams.length) return null;
      const n = sTok.slice(1).map(Number);
      const R = n[12];
      const seamV = new Set(seams.flatMap((u) => ends(u.ed, "+") ?? []));
      const meet = new Map<Rec, number>();
      for (const u of rest) for (const v of ends(u.ed, "+") ?? []) if (seamV.has(v)) meet.set(v, (meet.get(v) ?? 0) + 1);
      const tangent = [...meet.values()].some((k) => k >= 4) || rest.some((u) => {
        const e = ends(u.ed, "+");
        const c = flat(u);
        const h = (c.l - c.f) * 1e-4;
        return ([[0, c.f, h], [1, c.l, -h]] as const).some(([i, t, d]) => {
          if (!e || !seamV.has(e[i])) return false;
          const [a, b] = [at(c.c2, t), at(c.c2, t + d)];
          return Math.abs(b[1] - a[1]) > TANGENT * Math.hypot(R * (b[0] - a[0]), b[1] - a[1]);
        });
      });
      if (!tangent) return null;

      // okraje bez švu spojené podle vrcholů; kolikrát obíhají osu
      const left = new Set(rest);
      const loops: { uses: Use[]; turns: number; lo: number; hi: number }[] = [];
      while (left.size) {
        const list: Use[] = [];
        let u: Use | undefined = [...left][0];
        const start = ends(u.ed, u.o)?.[0];
        let [pos, lo, hi] = [0, 0, 0];
        const base = uOf(flat(u), 1)[u.o === "-" ? 1 : 0];
        while (u) {
          left.delete(u);
          list.push(u);
          const us = uOf(flat(u));
          if (u.o === "-") us.reverse();
          for (const x of us) {
            lo = Math.min(lo, pos + x - us[0]);
            hi = Math.max(hi, pos + x - us[0]);
          }
          pos += us[SAMPLES] - us[0];
          const end: Rec | undefined = ends(u.ed, u.o)?.[1];
          if (!start || !end) return "vrcholy";
          if (end === start && Math.abs(pos / TWO_PI - Math.round(pos / TWO_PI)) < 1e-6) break;
          const next: Use[] = [...left].filter((x) => ends(x.ed, x.o)?.[0] === end);
          // v dotykovém bodě dvou smyček pokračuje ta, která je v drátu další
          u = next.sort((a, b) => ((uses.indexOf(a) - uses.indexOf(list[list.length - 1]) + uses.length) % uses.length) - ((uses.indexOf(b) - uses.indexOf(list[list.length - 1]) + uses.length) % uses.length))[0];
          if (!u) return "smyčka";
        }
        loops.push({ uses: list, turns: Math.round(pos / TWO_PI), lo: base + lo, hi: base + hi });
      }
      const rims = loops.filter((l) => l.turns);
      const holes = loops.filter((l) => !l.turns);
      if (rims.length !== 2 || rims[0].turns * rims[1].turns !== -1) return `okrajů kolem osy ${rims.length}`;

      // největší mezera bez otvorů; starý šev se do ní nepočítá
      const wrap = (x: number) => x - TWO_PI * Math.floor(x / TWO_PI);
      const pad = 1e-3;
      const iv = [{ lo: -pad, hi: pad }, ...holes].map((h) => [wrap(h.lo - pad), wrap(h.lo - pad) + (h.hi - h.lo) + 2 * pad]).sort((a, b) => a[0] - b[0]);
      let best = { w: 0, mid: 0 };
      let reach = iv[0][1];
      for (let k = 1; k <= iv.length; k++) {
        const next = k < iv.length ? iv[k][0] : iv[0][0] + TWO_PI;
        if (next - reach > best.w) best = { w: next - reach, mid: (next + reach) / 2 };
        if (k < iv.length) reach = Math.max(reach, iv[k][1]);
      }
      if (best.w < MIN_GAP) return "šev nemá kam";
      // ne přesně uprostřed: střed mezery bývá zase ve směru osy, kde se dotýkají další plochy
      const u0 = wrap(best.mid + 0.137 * best.w);

      // kde nový šev protne okraje
      const cuts: { use: Use; t: number; v: number }[] = [];
      for (const rim of rims) {
        const hit: { use: Use; t: number }[] = [];
        for (const u of rim.uses) {
          const c = flat(u);
          const f = (t: number) => {
            const d = wrap(at(c.c2, t)[0] - u0);
            return d > Math.PI ? d - TWO_PI : d;
          };
          const ts = Array.from({ length: SAMPLES + 1 }, (_, k) => c.f + ((c.l - c.f) * k) / SAMPLES);
          for (let k = 0; k < SAMPLES; k++) {
            let [a, b] = [ts[k], ts[k + 1]];
            const [fa, fb] = [f(a), f(b)];
            if (fa * fb > 0 || Math.abs(fa) > 1 || Math.abs(fb) > 1) continue;
            for (let i = 0; i < 80; i++) {
              const m = (a + b) / 2;
              if (f(m) * fa > 0) a = m;
              else b = m;
            }
            hit.push({ use: u, t: (a + b) / 2 });
          }
        }
        if (hit.length !== 1) return `šev protne okraj ${hit.length}×`;
        const { use, t } = hit[0];
        const c = flat(use);
        if (Math.min(t - c.f, c.l - t) < 1e-4 * (c.l - c.f)) return "šev u vrcholu okraje";
        cuts.push({ use, t, v: at(c.c2, t)[1] });
      }

      // okraje se v místě švu rozdělí ve všech drátech
      const [O, Z, X, Y] = [0, 3, 6, 9].map((k) => n.slice(k, k + 3));
      const [cs, sn] = [Math.cos(u0), Math.sin(u0)];
      const X1 = X.map((x, k) => cs * x + sn * Y[k]);
      const Y1 = X.map((x, k) => -sn * x + cs * Y[k]);
      const verts: Rec[] = [];
      const halves = new Map<Rec, [Rec, Rec]>();
      for (const c of cuts) {
        const ed = c.use.ed;
        const e = ends(ed, "+");
        if (!e || ed.refs.length !== 2) return "vrcholy okraje";
        const p = O.map((x, k) => x + R * X1[k] + c.v * Z[k]);
        const v: Rec = { kind: "Ve", body: [" 1e-07", p.map(fmt).join(" "), "0 0", "", "0101101"], refs: [] };
        verts.push(v);
        const part = (f: string | null, l: string | null, a: Rec, b: Rec): Rec => {
          const body = ed.body.filter((x, k) => k === 0 || !/^\s*[5-7] /.test(x) || !repLines(ed).includes(k));
          const out: Rec = { kind: "Ed", body, refs: [{ o: "+", to: a, l: "0" }, { o: "-", to: b, l: "0" }] };
          for (const k of repLines(out)) {
            const t = body[k].trim().split(/\s+/);
            if (!"123".includes(t[0])) continue;
            if (f) t[t.length - 2] = f;
            if (l) t[t.length - 1] = l;
            body[k] = `${t[0]}  ${t.slice(1).join(" ")}`;
          }
          return out;
        };
        const m = fmt(c.t);
        halves.set(ed, [part(null, m, e[0], v), part(m, null, v, e[1])]);
      }
      for (const [ed, [a, b]] of halves) {
        for (const w of recs) {
          if (!w.refs.some((x) => x.to === ed)) continue;
          if (w.kind !== "Wi") return "okraj mimo drát";
          w.refs = w.refs.flatMap((x) => (x.to !== ed ? [x] : (x.o === "-" ? [b, a] : [a, b]).map((to) => ({ ...x, to }))));
        }
        recs.splice(recs.indexOf(ed), 1, verts[[...halves.keys()].indexOf(ed)], a, b);
      }

      // nový válec a p-křivky okrajů posunuté do [0, 2π]
      addedS.push(["2", ...[...O, ...Z, ...X1, ...Y1, R].map(fmt)].join(" "));
      const s1 = String(nS + addedS.length);
      const place = (ed: Rec) => {
        const rep = pcurveOn(ed, g[2]);
        if (!rep || rep.kind !== "2" || pcurveOn(ed, s1)) return;
        const c = { c2: rep.c2, f: Number(rep.f), l: Number(rep.l) };
        const us = uOf(c);
        const mid = (Math.min(...us) + Math.max(...us)) / 2 - u0;
        const cv = keep(o.GeomToolsWrapper.Read(textOf(rep.c2) + " \n"));
        cv.Translate(keep(new o.gp_Vec2d(-u0 - TWO_PI * Math.floor(mid / TWO_PI), 0)));
        const k = repLines(ed);
        ed.body.splice(k[k.length - 1] + 1, 0, `2  ${newC2(o.GeomToolsWrapper.Write(cv))} ${s1} 0 ${rep.f} ${rep.l}`);
      };
      const wire = (refs: { o: string; to: Rec }[]): Rec => ({ kind: "Wi", body: ["", "0101100"], refs: refs.map((x) => ({ ...x, l: "0" })) });
      const split = (l: Use[]) => l.flatMap((u) => {
        const h = halves.get(u.ed);
        return (h ? (u.o === "-" ? [h[1], h[0]] : h) : [u.ed]).map((to) => ({ o: u.o, to }));
      });
      // okraj od nového švu dokola zpět k němu
      const around = (i: number) => {
        const list = split(rims[i].uses);
        const k = list.findIndex((x) => ends(x.to, x.o)?.[0] === verts[i]);
        return [...list.slice(k), ...list.slice(0, k)];
      };
      for (const l of loops) for (const x of split(l.uses)) place(x.to);
      const [low, top] = rims[0].turns > 0 ? [0, 1] : [1, 0];
      if (!(cuts[low].v < cuts[top].v)) return "pořadí okrajů";
      added3.push(["1", ...O.map((x, k) => x + R * X1[k]).map(fmt), ...Z.map(fmt)].join(" "));
      const seam: Rec = {
        kind: "Ed",
        body: [" 1e-07 1 1 0", `1  ${n3 + added3.length} 0 ${fmt(cuts[low].v)} ${fmt(cuts[top].v)}`, `3  ${newC2(`1 ${TWO_PI} 0 0 1`)} ${newC2("1 0 0 0 1")}CN ${s1} 0 ${fmt(cuts[low].v)} ${fmt(cuts[top].v)}`, "0", "", "0101000"],
        refs: [{ o: "+", to: verts[low], l: "0" }, { o: "-", to: verts[top], l: "0" }],
      };
      const outer = wire([...around(low), { o: "+", to: seam }, ...around(top), { o: "-", to: seam }]);
      const inner = holes.map((h) => wire(split(h.uses)));
      recs.splice(recs.indexOf(face), 0, seam, outer, ...inner);
      face.body[0] = `${g[0]}  ${g[1]} ${s1} ${g.slice(3).join(" ")}`;
      face.refs = [outer, ...inner].map((to) => ({ o: "+", to, l: "0" }));
      fixed++;
      dbg?.(`válec: šev přesunut o ${u0.toFixed(4)} rad, otvorů ${inner.length}`);
      return null;
    };
    for (const face of [...recs]) {
      const why = face.kind === "Fa" ? move(face) : null;
      if (why) dbg?.(`válec: ${why}`);
      if (why === "okraj mimo drát" || why === "pořadí okrajů") return null; // text už je rozdělaný
    }
    if (!fixed) return null;
    // záznam smí odkazovat jen na dřív zapsaný
    const order: Rec[] = [];
    const seen = new Set<Rec>();
    const visit = (x: Rec) => {
      if (seen.has(x)) return;
      seen.add(x);
      x.refs.forEach((y) => visit(y.to));
      order.push(x);
    };
    visit(ts.root.to);
    const text = [
      ...lines.slice(0, iC2),
      `Curve2ds ${n2 + added2.length}`,
      ...lines.slice(iC2 + 1, iC3),
      ...added2,
      `Curves ${n3 + added3.length}`,
      ...lines.slice(iC3 + 1, iP3),
      ...added3,
      ...lines.slice(iP3, iS),
      `Surfaces ${nS + addedS.length}`,
      ...lines.slice(iS + 1, iTr),
      ...addedS,
      ...lines.slice(iTr, iTS),
      ...writeTShapes(order, ts.root),
      ...lines.slice(ts.end),
    ];
    const raw = o.BRepToolsWrapper.Read(text.join("\n"));
    if (raw.IsNull()) return null;
    const out = r.cast(raw) as r.AnyShape;
    const [v0, v1] = [solidsVolume(shape), solidsVolume(out)];
    const ok = exactCheck(out);
    if (!ok.valid || Math.abs(v1 - v0) > 1e-7 * Math.max(1, Math.abs(v0))) {
      dbg?.(`válec: po přesunu švu ${ok.valid ? "jiný objem" : "neplatné"} (${v0} → ${v1})`);
      out.delete();
      return null;
    }
    return out;
  } catch (bug) {
    dbg?.(String(bug));
    noteBug(bug, "step-cyl-seams.reseam");
    return null;
  } finally {
    for (const x of trash) x.delete();
  }
}
