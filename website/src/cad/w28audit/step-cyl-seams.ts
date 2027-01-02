/**
 * KT28-24: šev válce mimo tečné průsečnice při zápisu STEP.
 *
 * Šev válcové plochy (přímka u = 0) leží vždy ve směru souřadné osy. Kolmá díra, jejíž stěna nebo osa prochází právě krajem
 * jiné díry, má s ní průsečnici, která se švu dotkne tečně. V okolí dotyku vede křivka tisíciny milimetru dlouho blíž než
 * 1e-7 mm u švu a přesná kontrola načteného souboru to bere jako křížení okrajů: plocha vadná, ač model je platný
 * (ze 2 800 náhodně vyvrtaných bloků 28). Plocha proto dostane šev jinde – uprostřed největší mezery, kterou žádný otvor
 * nezasahuje. Dlouhá díra, kterou protíná víc děr, takové místo často nemá (bloky 412 × 172 × 283 se 40 děrami: 8 vadných
 * souborů z 36): šev tam vede přes otvory, ale jen tam, kde je protíná příčně – co nejdál od vrcholů a od krajních bodů otvorů.
 * Okraje se v místě nového švu rozdělí, geometrie se nemění. Výsledek se použije, jen když projde přesnou kontrolou a objem
 * sedí; jinak se zapíše původní tvar.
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
/** kolik míst pro šev přes otvory se zkusí */
const MAX_SPOTS = 8;
/**
 * posun nového švu od středu mezery (podíl její šířky) – v mezeře bez otvorů a přes otvory. Ne přesně uprostřed: střed mezery
 * bývá zase ve směru osy, kde se dotýkají další plochy; přes otvory jen kousek vedle, dál od středu už je protíná moc šikmo a
 * čtečka hranu u švu posune. První dvojice je výchozí, další se zkusí, když se soubor po načtení ukáže vadný.
 */
const SHIFTS = [[0.137, 0.05], [-0.05, -0.05], [0.25, 0.12], [-0.3, -0.12], [0.4, 0.2]] as const;
/** kolik pokusů umí `reseamCylinders` nabídnout: polohy nového švu a nakonec výchozí poloha bez ploch se sdílenou hranou švu */
export const SEAM_TRIES = SHIFTS.length + 1;

type Use = { o: string; ed: Rec; rep: PRep };
type Flat = { c2: number; f: number; l: number };
/** místo, kde nový šev protne okraj: `dir` = smysl obcházení okraje (+1 směrem rostoucího u) */
type Cut = { use: Use; t: number; v: number; dir: number; loop: number; vert: Rec };
type Plan = { u0: number; cuts: Cut[]; column: Cut[]; after: (c: Cut) => Cut; path: Cut[] };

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

/** Tvar se švy válců mimo tečné průsečnice, nebo null (není co měnit / nejde to bezpečně). Výsledek patří volajícímu. `attempt` = kolikátý pokus (`SEAM_TRIES`) */
export function reseamCylinders(shape: r.AnyShape, dbg?: (m: string) => void, attempt = 0): r.AnyShape | null {
  // plocha s hranou švu sdílenou s jinou plochou výsledek pokazila: ostatní válce se přesunou bez ní
  if (attempt >= SHIFTS.length) return reseam(shape, dbg, 0, false).shape;
  const all = reseam(shape, dbg, attempt, true);
  return all.shape ?? (all.shared ? reseam(shape, dbg, attempt, false).shape : null);
}

/** `share` = přesouvat i plochy, jejichž hranu švu má z druhé strany jiná plocha; `shared` = taková plocha se opravdu přesunula */
function reseam(shape: r.AnyShape, dbg: ((m: string) => void) | undefined, attempt: number, share: boolean): { shape: r.AnyShape | null; shared: boolean } {
  const [free, over] = SHIFTS[attempt];
  const o = r.getOC() as any;
  const none = { shape: null, shared: false };
  let shared = false;
  const trash: { delete(): void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete(): void }), x);
  try {
    if (!tangentAtSeam(shape)) return none;
    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const head = (name: string) => lines.findIndex((l) => new RegExp(`^${name} \\d+\\s*$`).test(l));
    const [iC2, iC3, iP3, iS, iTr, iTS] = ["Curve2ds", "Curves", "Polygon3D", "Surfaces", "Triangulations", "TShapes"].map(head);
    if (!(iC2 >= 0 && iC3 > iC2 && iP3 > iC3 && iS > iP3 && iTr > iS && iTS > iTr)) return none;
    const count = (i: number) => Number(lines[i].trim().split(/\s+/)[1]);
    const [n2, n3, nS] = [iC2, iC3, iS].map(count);
    const c2s = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const surfs = splitSurfaces(lines.slice(iS + 1, iTr).join(" ").split(/\s+/).filter(Boolean), nS);
    const ts = parseTShapes(lines, iTS);
    if (!c2s || !surfs || !ts) return none;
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
    // prostorové křivky hran: záznamy Ed jdou v pořadí průzkumníka, rozdělené okraje křivku dědí
    const space = new Map<Rec, any>();
    {
      const list: any[] = [];
      const by = new Map<number, number[]>();
      const home = keep(new o.TopLoc_Location());
      const ex = keep(new o.TopExp_Explorer());
      for (ex.Init(shape.wrapped, o.TopAbs_ShapeEnum.TopAbs_EDGE, o.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
        const e = keep(o.TopoDS.Edge(keep(ex.Current().Located(home, false))));
        const h: number = o.ReplicadShapeHasher.HashCode(e, 2147483647);
        if ((by.get(h) ?? []).some((i) => list[i].IsPartner(e))) continue;
        by.set(h, [...(by.get(h) ?? []), list.push(e) - 1]);
      }
      const eds = recs.filter((x) => x.kind === "Ed");
      if (eds.length !== list.length) return none;
      eds.forEach((ed, i) => isDegenerated(ed) || space.set(ed, keep(new o.BRepAdaptor_Curve(list[i]))));
    }
    const P3 = keep(new o.gp_Pnt(0, 0, 0));
    let fixed = 0;

    const move = (face: Rec): string | null => {
      const g = face.body[0].trim().split(/\s+/);
      const sTok = g[3] === "0" ? surfs[Number(g[2]) - 1] : undefined;
      if (!sTok || sTok[0] !== "2" || sTok.length !== 14) return null;
      // jádro nechá v bodě dotyku volný vrchol uvnitř plochy; okraj to není a soubor STEP ho nenese
      face.refs = face.refs.filter((w) => w.to.kind !== "Ve" || w.o !== "i");
      if (face.refs.some((w) => w.l !== "0" || w.to.kind !== "Wi" || w.to.refs.some((e) => e.l !== "0" || e.to.kind !== "Ed" || !"+-".includes(e.o)))) return null;
      const uses: Use[] = [];
      for (const w of face.refs)
        for (const e of w.to.refs) {
          const rep = pcurveOn(e.to, g[2]);
          if (!rep || isDegenerated(e.to)) return null;
          uses.push({ o: w.o === "-" ? (e.o === "+" ? "-" : "+") : e.o, ed: e.to, rep });
        }
      const onSeam = uses.filter((u) => u.rep.kind === "3");
      const round = uses.filter((u) => u.rep.kind === "2");
      // hrana na švu, kterou má plocha jen jednou: druhou stranu drží jiná plocha téhož válce. Je to obyčejný okraj, ne šev
      const single = new Map<Rec, number>();
      for (const u of onSeam) {
        if (u.rep.kind !== "3" || onSeam.some((x) => x !== u && x.ed === u.ed)) continue;
        const { c2a, c2b, f, l } = u.rep;
        u.rep = { kind: "2", c2: u.o === "-" ? c2b : c2a, f, l };
        single.set(u.ed, u.rep.c2);
      }
      if (single.size && !share) return "hrana švu sdílená s jinou plochou";
      const seams = uses.filter((u) => u.rep.kind === "3");
      const rest = uses.filter((u) => u.rep.kind === "2");
      if (!seams.length) return null;
      const n = sTok.slice(1).map(Number);
      const R = n[12];
      const seamV = new Set(onSeam.flatMap((u) => ends(u.ed, "+") ?? []));
      const meet = new Map<Rec, number>();
      for (const u of round) for (const v of ends(u.ed, "+") ?? []) if (seamV.has(v)) meet.set(v, (meet.get(v) ?? 0) + 1);
      const tangent = [...meet.values()].some((k) => k >= 4) || round.some((u) => {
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
      const [O, Z, X, Y] = [0, 3, 6, 9].map((k) => n.slice(k, k + 3));
      /**
       * Průsečík švu s prostorovou křivkou okraje (od odhadu `t0` z p-křivky) a jeho výška na válci. P-křivka jde až o 3e-7 mm vedle;
       * před zápisem se zpřesní a hrana dostane toleranci 1e-7 mm – vrchol položený podle staré p-křivky by pak na hraně neležel.
       */
      const exact = (ed: Rec, t0: number, u0: number, range: number): [number, number] | null => {
        const c = space.get(ed);
        if (!c) return null;
        const q = (t: number): [number, number] => {
          c.D0(t, P3);
          const d = [P3.X() - O[0], P3.Y() - O[1], P3.Z() - O[2]];
          const along = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
          const u = wrap(Math.atan2(along(Y), along(X)) - u0);
          return [u > Math.PI ? u - TWO_PI : u, along(Z)];
        };
        let [a, b] = [t0 - 1e-6 * range, t0 + 1e-6 * range];
        let [fa, fb] = [q(a)[0], q(b)[0]];
        for (let i = 0; i < 20 && fa !== fb && Math.abs(fb) > 1e-15; i++) {
          const next = b - (fb * (b - a)) / (fb - fa);
          [a, fa, b] = [b, fb, next];
          fb = q(b)[0];
        }
        return Math.abs(b - t0) < 1e-5 * range && Math.abs(fb) < 1e-12 ? [b, q(b)[1]] : null;
      };
      function cross(spot: { w: number; mid: number }): Plan | string {
        const u0 = wrap(spot.mid + (spot === best ? free : over) * spot.w);

        // kde nový šev protne okraje
        const cuts: Cut[] = [];
        for (const [loop, l] of loops.entries()) {
          for (const u of l.uses) {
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
              const [t, v] = exact(u.ed, (a + b) / 2, u0, c.l - c.f) ?? [(a + b) / 2, at(c.c2, (a + b) / 2)[1]];
              if (Math.min(t - c.f, c.l - t) < 1e-4 * (c.l - c.f)) return "šev u vrcholu okraje";
              cuts.push({ use: u, t, v, dir: (fb > fa ? 1 : -1) * (u.o === "-" ? -1 : 1), loop, vert: { kind: "Ve", body: [], refs: [] } });
            }
          }
        }
        // pořadí průsečíků po okraji (v jeho smyslu) a podél švu; plocha leží vždy mezi lichým a následujícím sudým
        const nth = (c: Cut) => loops[c.loop].uses.indexOf(c.use);
        const along = (loop: number) => cuts.filter((c) => c.loop === loop).sort((a, b) => nth(a) - nth(b) || (a.use.o === "-" ? b.t - a.t : a.t - b.t));
        const column = [...cuts].sort((a, b) => a.v - b.v);
        const span = Math.abs(column[column.length - 1].v - column[0].v);
        if (column.length % 2 || column.some((c, k) => c.dir !== (k % 2 ? -1 : 1) || (k > 0 && c.v - column[k - 1].v < 1e-5 * Math.max(1, span)))) return `šev protne okraje ${column.length}× nevhodně`;
        const after = (c: Cut) => {
          const l = along(c.loop);
          return l[(l.indexOf(c) + 1) % l.length];
        };
        // obejití plochy rozříznuté švem: oblouk okraje → úsek švu (vpravo nahoru, vlevo dolů) → další oblouk
        const turn = (c: Cut) => column[column.indexOf(c) + (c.dir > 0 ? 1 : -1)];
        const path: Cut[] = [column[0]];
        for (let c = turn(after(column[0])); c !== column[0]; c = turn(after(c))) {
          if (path.length > column.length) return "obvod se neuzavřel";
          path.push(c);
        }
        if (path.length !== column.length) return "šev by plochu rozdělil";
        return { u0, cuts, column, after, path };
      }
      // přes otvory: mezery mezi vrcholy a krajními body okrajů (tam by se šev okraje dotkl tečně), od největší
      const crit = [0];
      for (const u of rest) {
        const us = uOf(flat(u));
        crit.push(wrap(us[0]), wrap(us[SAMPLES]));
        for (let k = 1; k < SAMPLES; k++) if ((us[k] - us[k - 1]) * (us[k + 1] - us[k]) <= 0) crit.push(wrap(us[k]));
      }
      crit.sort((a, b) => a - b);
      const gaps = crit.map((a, k) => ({ a, b: k + 1 < crit.length ? crit[k + 1] : TWO_PI })).map(({ a, b }) => ({ w: b - a, mid: (a + b) / 2 }));
      const spots = [best, ...gaps.sort((a, b) => b.w - a.w)].filter((q) => q.w >= MIN_GAP).slice(0, 1 + MAX_SPOTS);
      let plan: Plan | string = "šev nemá kam";
      for (const q of spots) {
        plan = cross(q);
        if (typeof plan !== "string") break;
      }
      if (typeof plan === "string") return plan;
      const { u0, cuts, column, after, path } = plan;

      // okraje se v místě švu rozdělí ve všech drátech
      const [cs, sn] = [Math.cos(u0), Math.sin(u0)];
      const X1 = X.map((x, k) => cs * x + sn * Y[k]);
      const Y1 = X.map((x, k) => -sn * x + cs * Y[k]);
      const halves = new Map<Rec, Rec[]>();
      for (const ed of new Set(cuts.map((c) => c.use.ed))) {
        const e = ends(ed, "+");
        if (!e || ed.refs.length !== 2) return "vrcholy okraje";
        const own = cuts.filter((c) => c.use.ed === ed).sort((a, b) => a.t - b.t);
        for (const c of own) {
          const p = O.map((x, k) => x + R * X1[k] + c.v * Z[k]);
          c.vert.body = [" 1e-07", p.map(fmt).join(" "), "0 0", "", "0101101"];
        }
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
          space.set(out, space.get(ed));
          return out;
        };
        const stops = [null, ...own, null];
        halves.set(ed, stops.slice(1).map((c, k) => part(stops[k] && fmt(stops[k]!.t), c && fmt(c.t), stops[k]?.vert ?? e[0], c?.vert ?? e[1])));
      }
      for (const [ed, parts] of halves) {
        for (const w of recs) {
          if (!w.refs.some((x) => x.to === ed)) continue;
          if (w.kind !== "Wi") return "okraj mimo drát";
          w.refs = w.refs.flatMap((x) => (x.to !== ed ? [x] : (x.o === "-" ? [...parts].reverse() : parts).map((to) => ({ ...x, to }))));
        }
        recs.splice(recs.indexOf(ed), 1, ...cuts.filter((c) => c.use.ed === ed).map((c) => c.vert), ...parts);
      }

      // nový válec a p-křivky okrajů posunuté do [0, 2π]
      addedS.push(["2", ...[...O, ...Z, ...X1, ...Y1, R].map(fmt)].join(" "));
      const s1 = String(nS + addedS.length);
      const place = (ed: Rec) => {
        const rep = pcurveOn(ed, g[2]);
        const c2 = rep?.kind === "2" ? rep.c2 : single.get(ed);
        if (!rep || !c2 || pcurveOn(ed, s1)) return;
        const c = { c2, f: Number(rep.f), l: Number(rep.l) };
        const us = uOf(c);
        const mid = (Math.min(...us) + Math.max(...us)) / 2 - u0;
        const cv = keep(o.GeomToolsWrapper.Read(textOf(c2) + " \n"));
        cv.Translate(keep(new o.gp_Vec2d(-u0 - TWO_PI * Math.floor(mid / TWO_PI), 0)));
        const k = repLines(ed);
        ed.body.splice(k[k.length - 1] + 1, 0, `2  ${newC2(o.GeomToolsWrapper.Write(cv))} ${s1} 0 ${rep.f} ${rep.l}`);
      };
      const wire = (refs: { o: string; to: Rec }[]): Rec => ({ kind: "Wi", body: ["", "0101100"], refs: refs.map((x) => ({ ...x, l: "0" })) });
      const split = (l: Use[]) => l.flatMap((u) => {
        const h = halves.get(u.ed);
        return (h ? (u.o === "-" ? [...h].reverse() : h) : [u.ed]).map((to) => ({ o: u.o, to }));
      });
      // okraj od jednoho průsečíku se švem k dalšímu
      const arc = (from: Cut) => {
        const list = split(loops[from.loop].uses);
        const k = list.findIndex((x) => ends(x.to, x.o)?.[0] === from.vert);
        const turned = [...list.slice(k), ...list.slice(0, k)];
        return turned.slice(0, turned.findIndex((x) => ends(x.to, x.o)?.[1] === after(from).vert) + 1);
      };
      for (const l of loops) for (const x of split(l.uses)) place(x.to);
      added3.push(["1", ...O.map((x, k) => x + R * X1[k]).map(fmt), ...Z.map(fmt)].join(" "));
      const line = n3 + added3.length;
      const [right, leftC] = [newC2(`1 ${TWO_PI} 0 0 1`), newC2("1 0 0 0 1")];
      const seamEdges = Array.from({ length: column.length / 2 }, (_, k): Rec => {
        const [a, b] = [column[2 * k], column[2 * k + 1]];
        return {
          kind: "Ed",
          body: [" 1e-07 1 1 0", `1  ${line} 0 ${fmt(a.v)} ${fmt(b.v)}`, `3  ${right} ${leftC}CN ${s1} 0 ${fmt(a.v)} ${fmt(b.v)}`, "0", "", "0101000"],
          refs: [{ o: "+", to: a.vert, l: "0" }, { o: "-", to: b.vert, l: "0" }],
        };
      });
      const outer = wire(path.flatMap((c) => {
        const end = after(c);
        return [...arc(c), { o: end.dir > 0 ? "+" : "-", to: seamEdges[Math.floor(column.indexOf(end) / 2)] }];
      }));
      const inner = loops.flatMap((l, k) => (cuts.some((c) => c.loop === k) ? [] : [wire(split(l.uses))]));
      recs.splice(recs.indexOf(face), 0, ...seamEdges, outer, ...inner);
      face.body[0] = `${g[0]}  ${g[1]} ${s1} ${g.slice(3).join(" ")}`;
      face.refs = [outer, ...inner].map((to) => ({ o: "+", to, l: "0" }));
      fixed++;
      shared ||= single.size > 0;
      dbg?.(`válec: šev přesunut o ${u0.toFixed(4)} rad, otvorů ${inner.length}${column.length > 2 ? `, přes okraje ${column.length}×` : ""}`);
      return null;
    };
    for (const face of [...recs]) {
      const why = face.kind === "Fa" ? move(face) : null;
      if (why) dbg?.(`válec: ${why}`);
      if (why === "okraj mimo drát") return { shape: null, shared }; // text už je rozdělaný
    }
    if (!fixed) return none;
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
    if (raw.IsNull()) return { shape: null, shared };
    const out = r.cast(raw) as r.AnyShape;
    const [v0, v1] = [solidsVolume(shape), solidsVolume(out)];
    const ok = exactCheck(out);
    if (!ok.valid || Math.abs(v1 - v0) > 1e-7 * Math.max(1, Math.abs(v0))) {
      dbg?.(`válec: po přesunu švu ${ok.valid ? "jiný objem" : "neplatné"} (${v0} → ${v1})`);
      out.delete();
      return { shape: null, shared };
    }
    return { shape: out, shared };
  } catch (bug) {
    dbg?.(String(bug));
    noteBug(bug, "step-cyl-seams.reseam");
    return { shape: null, shared };
  } finally {
    for (const x of trash) x.delete();
  }
}
