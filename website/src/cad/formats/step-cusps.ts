/**
 * Hroty drátu před zápisem STEP (vlna 24 kolo 9, xc – RES8-XA-K9).
 *
 * Proč: kde ve vrcholu z téže plochy vycházejí dvě p-křivky stejným směrem (hrot – otvor tečný k okraji plochy, např.
 * válec Ø6 v ose x = 8 se dotýká horní kružnice kužele Ø10), je průsečík těch p-křivek špatně podmíněný: posun jedné
 * kolmo o δ posune jejich průsečík od vrcholu o ~√(2δ/κ). Soubor STEP čísla zaokrouhluje na 12 desetinných míst a čtečka
 * p-křivky na kuželu přepočítá podle zaokrouhleného polovrcholového úhlu (jiné hrany promítne znovu) – δ ≈ 4e-12 stačí,
 * aby se p-křivky protnuly 2e-6 mm od vrcholu (tolerance vrcholu po načtení 1e-7 mm) → drát se kříží sám se sebou a plocha
 * je vadná, ač model je platný a všechny hrany v toleranci.
 *
 * Co se dělá: v každém takovém hrotu se B-splajnová p-křivka těsně u vrcholu (úsek ~1e-4 mm) odkloní od druhé o úhel
 * 2e-3 rad – vložený uzel násobnosti stupně a posun pólu u vrcholu kolmo ke společné tečně směrem od druhé p-křivky; od
 * 3D křivky se p-křivka odchýlí nejvýš o 2e-8 mm. Průsečík po zaokrouhlení pak leží nejvýš ~δ/úhel (≈ 1e-8 mm) od
 * vrcholu, uvnitř jeho tolerance. Plochy, 3D křivky, vrcholy, tolerance ani topologie se nemění. Výsledek se ověří
 * přesnou kontrolou a objemem; při čemkoli nečekaném se vrátí null a zapíše se původní tvar.
 */
import * as r from "replicad";
import { xyzReader } from "../w28motor/fast-xyz";
import { exactCheck, solidsVolume } from "../check";
import { edRecords, splitCurve2ds } from "./step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";

type V3 = [number, number, number];
type UV = [number, number];

/** směry dvou p-křivek z vrcholu (ve 3D) blíž než toto = hrot (rad) */
const CUSP = 1e-3;
/** odklon p-křivky u vrcholu (rad, ve 3D) */
const THETA = 2e-3;
/** největší posun p-křivky (mm, ve 3D) */
const D_MAX = 2e-8;

export type CuspFix = { shape: r.AnyShape; cusps: number };

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Záznam 2D B-splajnu (GeomTools: 7 racionální periodický stupeň pólů uzlů; póly; uzly) → části, nebo null. */
function parseBspline2d(text: string): { rat: boolean; deg: number; poles: UV[]; w: number[]; knots: number[]; mults: number[] } | null {
  const t = text.trim().split(/\s+/).map(Number);
  if (t[0] !== 7 || t[2] !== 0) return null; // jen neperiodický
  const rat = t[1] === 1;
  const [deg, np, nk] = [t[3], t[4], t[5]];
  let i = 6;
  const poles: UV[] = [];
  const w: number[] = [];
  for (let k = 0; k < np; k++) {
    poles.push([t[i], t[i + 1]]);
    w.push(rat ? t[i + 2] : 1);
    i += rat ? 3 : 2;
  }
  const knots: number[] = [];
  const mults: number[] = [];
  for (let k = 0; k < nk; k++) {
    knots.push(t[i]);
    mults.push(t[i + 1]);
    i += 2;
  }
  if (i !== t.length || !t.every(Number.isFinite) || deg < 1) return null;
  return { rat, deg, poles, w, knots, mults };
}

/**
 * Nový tvar s odkloněnými p-křivkami v hrotech, nebo null (žádný hrot / nejde to bezpečně). Vstupní tvar se nemění;
 * vrácený tvar (`shape`) patří volajícímu (uvolnit `delete()`).
 */
export function conditionCusps(shape: r.AnyShape, dbg?: (m: string) => void): CuspFix | null {
  const o = r.getOC() as any;
  const trash: { delete: () => void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete: () => void }), x);
  try {
    const SE = o.TopAbs_ShapeEnum;
    const FWD = o.TopAbs_Orientation.TopAbs_FORWARD;
    const REV = o.TopAbs_Orientation.TopAbs_REVERSED;
    const identity = keep(new o.TopLoc_Location());
    const hashOf = (s: any): number => o.ReplicadShapeHasher.HashCode(s.Located(identity, false), 2147483647);
    const isId = (x: any): boolean => {
      try {
        return x.Location().IsIdentity() as boolean;
      } catch (bug0) {
        noteBug(bug0, "step-cusps.isId");
        return false;
      }
    };
    // unikátní hrany podle TShape v pořadí průzkumníka = pořadí záznamů Ed (jako refinePcurves)
    const edges: any[] = [];
    const edgeIdx = new Map<number, number[]>();
    const findEdge = (e: any): number => {
      for (const k of edgeIdx.get(hashOf(e)) ?? []) if (edges[k].IsPartner(e)) return k;
      return -1;
    };
    {
      const ex = keep(new o.TopExp_Explorer());
      ex.Init(shape.wrapped, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
      for (; ex.More(); ex.Next()) {
        const e = ex.Current();
        if (findEdge(e) >= 0) continue;
        const h = hashOf(e);
        edgeIdx.set(h, [...(edgeIdx.get(h) ?? []), edges.length]);
        edges.push(keep(o.TopoDS.Edge(e)));
      }
    }
    // vrcholy a plochy podle TShape (rozptylová tabulka – u dílů s tisíci ploch bez čtvercového hledání)
    const verts: any[] = [];
    const vertIdx = new Map<number, number[]>();
    const findVert = (v: any): number => {
      const h = hashOf(v);
      for (const i of vertIdx.get(h) ?? []) if (verts[i].IsSame(v)) return i;
      verts.push(v);
      vertIdx.set(h, [...(vertIdx.get(h) ?? []), verts.length - 1]);
      return verts.length - 1;
    };
    const P2 = keep(new o.gp_Pnt2d(0, 0));
    const V2 = keep(new o.gp_Vec2d(0, 0));
    const S = keep(new o.gp_Pnt(0, 0, 0));
    const Su = keep(new o.gp_Vec(0, 0, 0));
    const Sv = keep(new o.gp_Vec(0, 0, 0));
    const xyz = xyzReader() as (p: any) => V3;

    type End = { k: number; e: any; c2: any; sa: any; atStart: boolean; t: number; uv: UV; d: UV; v: number };
    type Fix = { k: number; at: number[]; uv: UV[]; text: string };
    const fixes: Fix[] = [];
    const fx = keep(new o.TopExp_Explorer());
    const seenF = new Map<number, any[]>();
    fx.Init(shape.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE);
    for (; fx.More(); fx.Next()) {
      const fc = fx.Current();
      const hf = hashOf(fc);
      if ((seenF.get(hf) ?? []).some((x) => x.IsPartner(fc))) continue;
      seenF.set(hf, [...(seenF.get(hf) ?? []), keep(o.TopoDS.Face(fc))]);
      const face = keep(o.TopoDS.Face(fc));
      if (!isId(face)) continue;
      const sa = keep(new o.BRepAdaptor_Surface(face, false));
      const ends: End[] = [];
      const ex = keep(new o.TopExp_Explorer());
      ex.Init(face, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
      const local = new Map<number, any[]>();
      for (; ex.More(); ex.Next()) {
        const e = o.TopoDS.Edge(ex.Current());
        const he = hashOf(e);
        if ((local.get(he) ?? []).some((x) => x.IsEqual(e))) continue;
        local.set(he, [...(local.get(he) ?? []), keep(e)]);
        const k = findEdge(e);
        if (k < 0 || o.BRep_Tool.Degenerated(e) || !isId(e)) continue;
        const c2 = keep(new o.BRepAdaptor_Curve2d(e, face));
        const a = c2.FirstParameter() as number;
        const b = c2.LastParameter() as number;
        if (!(b > a)) continue;
        // vrcholy hrany v orientaci FORWARD: FORWARD = začátek (a), REVERSED = konec (b)
        let va = -1;
        let vb = -1;
        const vx = keep(new o.TopExp_Explorer());
        vx.Init(e.Oriented(FWD), SE.TopAbs_VERTEX, SE.TopAbs_SHAPE);
        for (; vx.More(); vx.Next()) {
          const v = vx.Current();
          if (v.Orientation() === FWD) va = findVert(keep(o.TopoDS.Vertex(v)));
          else if (v.Orientation() === REV) vb = findVert(keep(o.TopoDS.Vertex(v)));
        }
        if (va < 0 || vb < 0) continue;
        for (const atStart of [true, false]) {
          const t = atStart ? a : b;
          c2.D1(t, P2, V2);
          const d: UV = atStart ? [V2.X(), V2.Y()] : [-V2.X(), -V2.Y()];
          ends.push({ k, e, c2, sa, atStart, t, uv: [P2.X(), P2.Y()], d, v: atStart ? va : vb });
        }
      }
      // hroty: dva konce ve stejném vrcholu a místě (u, v), směry z vrcholu do CUSP
      for (let i = 0; i < ends.length; i++)
        for (let j = i + 1; j < ends.length; j++) {
          const A = ends[i];
          const B = ends[j];
          if (A.v !== B.v || (A.k === B.k && A.c2 === B.c2)) continue;
          if (Math.hypot(A.uv[0] - B.uv[0], A.uv[1] - B.uv[1]) > 1e-9 * (1 + Math.hypot(...A.uv))) continue;
          sa.D1(A.uv[0], A.uv[1], S, Su, Sv);
          const su = xyz(Su);
          const sv = xyz(Sv);
          const to3 = (d: UV): V3 => [su[0] * d[0] + sv[0] * d[1], su[1] * d[0] + sv[1] * d[1], su[2] * d[0] + sv[2] * d[1]];
          const tA = to3(A.d);
          const tB = to3(B.d);
          if (!(Math.hypot(...tA) > 0) || !(Math.hypot(...tB) > 0)) continue;
          const ang = Math.acos(Math.max(-1, Math.min(1, dot(norm(tA), norm(tB)))));
          if (!(ang < CUSP)) continue;
          // odklání se B-splajn (raději ne přímka); kterou p-křivku najít v textu, rozhodne shoda v 5 bodech
          const cand = [B, A].filter((x) => x.c2.GetType() === o.GeomAbs_CurveType.GeomAbs_BSplineCurve);
          if (!cand.length) {
            dbg?.(`hrot e${A.k}×e${B.k}: žádná p-křivka není B-splajn`);
            continue;
          }
          const M = cand[0];
          const Oth = M === A ? B : A;
          const T = norm(to3(M.d));
          const N = norm(cross(su, sv));
          const n3 = norm(cross(N, T));
          // strana: kde leží odkláněná p-křivka vůči druhé kousek od vrcholu
          const probe = (x: End, frac: number): V3 => {
            const a2 = x.c2.FirstParameter() as number;
            const b2 = x.c2.LastParameter() as number;
            x.c2.D0(x.atStart ? a2 + (b2 - a2) * frac : b2 - (b2 - a2) * frac, P2);
            sa.D0(P2.X(), P2.Y(), S);
            return xyz(S);
          };
          let side = 0;
          for (const frac of [1e-3, 1e-2, 3e-2]) {
            const pm = probe(M, frac);
            const po = probe(Oth, frac);
            const s3 = dot([pm[0] - po[0], pm[1] - po[1], pm[2] - po[2]], n3);
            if (Math.abs(s3) > 1e-9) {
              side = Math.sign(s3);
              break;
            }
          }
          if (!side) {
            dbg?.(`hrot e${A.k}×e${B.k}: strana neurčena`);
            continue;
          }
          const fix = bend(M, side, n3, ang);
          if (fix) fixes.push(fix);
        }
    }

    /** p-křivka `x` s odkloněným koncem ve vrcholu: text nové křivky + body pro nalezení staré v záznamu hrany */
    function bend(x: End, side: number, n3: V3, ang: number): Fix | null {
      const a = x.c2.FirstParameter() as number;
      const b = x.c2.LastParameter() as number;
      const bs = keep(x.c2.BSpline());
      const text = o.GeomToolsWrapper.Write(bs) as string;
      const spec = parseBspline2d(text);
      if (!spec) {
        dbg?.(`hrot e${x.k}: p-křivka není neperiodický B-splajn`);
        return null;
      }
      const p = spec.deg;
      // rychlost 3D ve vrcholu, délka koncového úseku L3 tak, aby odklon THETA dal posun nejvýš D_MAX
      x.c2.D1(x.t, P2, V2);
      x.sa.D1(P2.X(), P2.Y(), S, Su, Sv);
      const su = xyz(Su);
      const sv = xyz(Sv);
      const speed = Math.hypot(...[0, 1, 2].map((i) => su[i] * V2.X() + sv[i] * V2.Y()));
      const cp = p > 1 ? ((p - 1) / p) ** (p - 1) : 1;
      const turn = THETA - ang; // chybějící úhel (ang < CUSP < THETA)
      const L3 = (D_MAX * p) / (cp * turn);
      const eps = L3 / speed;
      if (!(speed > 0) || !(eps < (b - a) / 8) || !(eps > 1e-11 * (1 + Math.abs(x.t)))) {
        dbg?.(`hrot e${x.k}: úsek u vrcholu nejde vložit (ε ${eps})`);
        return null;
      }
      const pa = keep(new o.NCollection_Array1_gp_Pnt2d(1, spec.poles.length));
      spec.poles.forEach(([u, v], i) => {
        const q = new o.gp_Pnt2d(u, v);
        pa.SetValue(i + 1, q);
        q.delete();
      });
      const ka = keep(new o.NCollection_Array1_double(1, spec.knots.length));
      spec.knots.forEach((k, i) => ka.SetValue(i + 1, k));
      const ma = keep(new o.NCollection_Array1_int(1, spec.mults.length));
      spec.mults.forEach((m, i) => ma.SetValue(i + 1, m));
      let nb: any;
      if (spec.rat) {
        const wa = keep(new o.NCollection_Array1_double(1, spec.w.length));
        spec.w.forEach((w, i) => wa.SetValue(i + 1, w));
        nb = keep(new o.Geom2d_BSplineCurve(pa, wa, ka, ma, p, false));
      } else nb = keep(new o.Geom2d_BSplineCurve(pa, ka, ma, p, false));
      if (Math.abs(nb.FirstParameter() - a) > 1e-12 * (1 + Math.abs(a)) || Math.abs(nb.LastParameter() - b) > 1e-12 * (1 + Math.abs(b))) return null;
      nb.InsertKnot(x.atStart ? a + eps : b - eps, p, 1e-15);
      const np = nb.NbPoles() as number;
      const idx = x.atStart ? 2 : np - 1;
      // posun pólu u vrcholu ve 3D: THETA·L3/p kolmo (n3·side) → (Δu, Δv) z 1. základní formy
      const d3 = (turn * L3) / p;
      const w3: V3 = [n3[0] * side * d3, n3[1] * side * d3, n3[2] * side * d3];
      const g11 = dot(su, su);
      const g12 = dot(su, sv);
      const g22 = dot(sv, sv);
      const det = g11 * g22 - g12 * g12;
      if (!(det > 1e-20 * g11 * g22)) return null;
      const b1 = dot(su, w3);
      const b2 = dot(sv, w3);
      const du = (g22 * b1 - g12 * b2) / det;
      const dv = (g11 * b2 - g12 * b1) / det;
      const old = nb.Pole(idx);
      const q = new o.gp_Pnt2d(old.X() + du, old.Y() + dv);
      if (spec.rat) nb.SetPole(idx, q, nb.Weight(idx));
      else nb.SetPole(idx, q);
      q.delete();
      // ověření: posun proti staré p-křivce na koncovém úseku ≤ 1,5·D_MAX (ve 3D), směr z vrcholu otočený aspoň o THETA/2
      const S2 = keep(new o.gp_Pnt(0, 0, 0));
      let mv = 0;
      for (let i = 0; i <= 64; i++) {
        const t = x.atStart ? a + (eps * i) / 64 : b - (eps * i) / 64;
        x.c2.D0(t, P2);
        x.sa.D0(P2.X(), P2.Y(), S);
        nb.D0(t, P2);
        x.sa.D0(P2.X(), P2.Y(), S2);
        mv = Math.max(mv, S.Distance(S2));
      }
      nb.D1(x.t, P2, V2);
      const dn: UV = x.atStart ? [V2.X(), V2.Y()] : [-V2.X(), -V2.Y()];
      const tn: V3 = [0, 1, 2].map((i) => su[i] * dn[0] + sv[i] * dn[1]) as V3;
      const t0: V3 = [0, 1, 2].map((i) => su[i] * x.d[0] + sv[i] * x.d[1]) as V3;
      const rot = Math.acos(Math.max(-1, Math.min(1, dot(norm(tn), norm(t0)))));
      if (!(mv <= 1.5 * D_MAX) || !(rot >= turn / 2)) {
        dbg?.(`hrot e${x.k}: odklon neověřen (posun ${mv.toExponential(2)} mm, úhel ${rot.toExponential(2)})`);
        return null;
      }
      dbg?.(`hrot e${x.k}: úsek ${L3.toExponential(2)} mm, odklon ${rot.toExponential(2)} rad, posun ${mv.toExponential(2)} mm`);
      const at = [0.13, 0.3, 0.5, 0.71, 0.89].map((f) => a + (b - a) * f);
      return { k: x.k, at, uv: at.map((t) => (x.c2.D0(t, P2), [P2.X(), P2.Y()] as UV)), text: o.GeomToolsWrapper.Write(nb) as string };
    }

    if (!fixes.length) return null;
    // --- úprava textu BREP: nová p-křivka do Curve2ds, odkaz v reprezentaci hrany (shoda v 5 bodech) ---
    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const iC2 = lines.findIndex((l) => /^Curve2ds \d+\s*$/.test(l));
    const iC3 = lines.findIndex((l) => /^Curves \d+\s*$/.test(l));
    const iTS = lines.findIndex((l) => /^TShapes \d+\s*$/.test(l));
    if (iC2 < 0 || iC3 < iC2 || iTS < iC3) return null;
    const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
    const entries = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const eds = entries && edRecords(lines, iTS + 1);
    if (!entries || !eds || eds.length !== edges.length) {
      dbg?.(`text BREP: záznamů hran ${eds?.length ?? "?"} × hran ${edges.length}`);
      return null;
    }
    const added: string[] = [];
    for (const f of fixes) {
      const hits: { line: number; slot: number }[] = [];
      for (const li of eds[f.k].reps) {
        const tk = lines[li].trim().split(/\s+/);
        for (const slot of tk[0] === "2" ? [1] : tk[0] === "3" ? [1, 2] : []) {
          const idx = parseInt(tk[slot], 10);
          if (!(idx >= 1 && idx <= n2 + added.length)) continue;
          const c = keep(o.GeomToolsWrapper.Read((idx <= n2 ? entries[idx - 1] : added[idx - n2 - 1]) + " \n"));
          const same = f.at.every((t, j) => {
            c.D0(t, P2);
            const [u, v] = f.uv[j];
            return Math.hypot(P2.X() - u, P2.Y() - v) <= 1e-9 * (1 + Math.hypot(u, v));
          });
          if (same) hits.push({ line: li, slot });
        }
      }
      if (hits.length !== 1) {
        dbg?.(`hrot e${f.k}: p-křivka v záznamu ${hits.length ? "nejednoznačná" : "nenalezena"}`);
        continue;
      }
      const idx = n2 + added.length + 1;
      added.push(f.text.trimEnd());
      const tk = lines[hits[0].line].trim().split(/\s+/);
      tk[hits[0].slot] = tk[hits[0].slot].replace(/^\d+/, String(idx));
      lines[hits[0].line] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
    }
    if (!added.length) return null;
    lines[iC2] = `Curve2ds ${n2 + added.length}`;
    let raw: any = null;
    try {
      raw = o.BRepToolsWrapper.Read([...lines.slice(0, iC3), ...added, ...lines.slice(iC3)].join("\n"));
    } catch {
      raw = null;
    }
    if (!raw || raw.IsNull()) return null;
    const out = r.cast(raw) as r.AnyShape;
    // pojistka: přesná kontrola nesmí zhoršit, objem beze změny
    const after = exactCheck(out);
    const before = after.valid ? after : exactCheck(shape); // vstup se kontroluje, jen když výsledek neprošel
    const v0 = solidsVolume(shape);
    const v1 = solidsVolume(out);
    if ((before.valid && !after.valid) || after.badFaces > before.badFaces || !(Math.abs(v1 - v0) <= 1e-9 * Math.max(1, Math.abs(v0)))) {
      dbg?.(`hrot: kontrola po úpravě ${after.valid ? "platná" : `vadná ${after.badFaces}`}, objem ${v0} → ${v1}`);
      out.delete();
      return null;
    }
    return { shape: out, cusps: added.length };
  } catch (e) {
    dbg?.(String(e));
    return null;
  } finally {
    for (const x of trash) {
      try {
        x.delete();
      } catch (bug0) {
        noteBug(bug0, "step-cusps.conditionCusps");
        /* už uvolněno */
      }
    }
  }
}
