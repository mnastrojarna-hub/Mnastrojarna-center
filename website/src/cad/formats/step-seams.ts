/**
 * Šev koule mimo otvory při zápisu STEP (vlna 24 kolo 9, xc – RES8-XA-POL).
 *
 * Proč: šev koule (poledník u = 0) vede od pólu k pólu. Když ho protne otvor (koule − válec mimo osu, otvor přes šev),
 * rozdělí se šev na kusy a drát plochy jde od otvoru po švu k pólu a hned zpět („výběžek k pólu“), pak po okraji otvoru
 * dál. Zapisovač STEP degenerované hrany v pólech nezapisuje (STEP je nezná) a čtečka OCCT (STEPControl_Reader i
 * occt-import-js) je má doplnit – u takového drátu to nesvede: výběžky k pólům zahodí a z plochy zbude jen pruh mezi
 * otvory (koule Ø30 s průchozím otvorem Ø6 mimo osu: objem 790 místo 13 347 mm³, plocha vadná; se dvěma otvory platné,
 * ale 1 580 místo 12 557 mm³). Model je přitom přesně platný – vadí jen tvar drátu v souboru.
 *
 * Co se dělá: v textu BREP tvaru, který jde do zapisovače, dostane taková plocha koule šev jinde – na poledníku, který
 * žádnou její hranu neprotíná (uprostřed největší volné mezery v úhlu u). Plocha se odkazuje na novou kouli téže geometrie
 * s otočeným počátkem úhlu (osy X, Y kolem Z o u0); p-křivky jejích hran se jen posunou o −u0 (+ 2πk), staré kusy švu
 * vypadnou, okraje otvorů se spojí do samostatných vnitřních drátů a vnější drát je jako u celé koule: nový šev (přesná
 * kružnice poledníku) a obě degenerované hrany v pólech. Geometrie (plochy, 3D křivky, vrcholy) ani hrany sdílené s
 * jinými plochami se nemění, mění se jen parametrizace té jedné plochy. Výsledek se ověří přesnou kontrolou a objemem;
 * při čemkoli nečekaném (umístění, text se nenačte, kontrola neprojde) se vrátí null a zapíše se původní tvar.
 *
 * W27: když šev nemá kam (pól leží na okraji plochy, okraj obíhá osu), natočí se celá osa koule mimo okraj, viz step-poles.ts.
 */
import * as r from "replicad";
import { exactCheck, solidsVolume } from "../check";
import { splitCurve2ds } from "./step-pcurves";
import { frameOf, sphereFrame, spherePcurve, type Curve3, type V3 } from "./step-poles";
import { splitSurfaces } from "./step-surfaces";
import { noteBug } from "../w28hlaseni/quiet";

export type Rec = { kind: string; body: string[]; refs: { o: string; to: Rec; l: string }[] };

const KINDS = new Set(["Ve", "Ed", "Wi", "Fa", "Sh", "So", "CS", "Co"]);
const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;
/** nejmenší volná mezera v úhlu u pro nový šev (rad) */
const MIN_GAP = 1e-3;

/** Záznamy sekce TShapes (druh, tělo = geometrie + příznaky, odkazy na podtvary) a odkaz na kořen; null = nesedí formát. */
export function parseTShapes(lines: string[], iTS: number): { recs: Rec[]; end: number; root: { o: string; to: Rec; l: string } } | null {
  const count = Number(lines[iTS].trim().split(/\s+/)[1]);
  type Raw = { kind: string; body: string[]; refs: { o: string; i: number; l: string }[] };
  const raw: Raw[] = [];
  let i = iTS + 1;
  while (raw.length < count) {
    while (i < lines.length && !lines[i].trim()) i++;
    if (i >= lines.length || !KINDS.has(lines[i].trim())) return null;
    const kind = lines[i].trim();
    let fl = i + 1;
    while (fl < lines.length && !/^[01]{7}$/.test(lines[fl].trim())) fl++;
    let end = fl + 1;
    const tok: string[] = [];
    for (; end < lines.length; end++) {
      const t = lines[end].trim();
      if (t) tok.push(...t.split(/\s+/));
      if (t.endsWith("*")) break;
    }
    if (end >= lines.length || tok.pop() !== "*") return null;
    if (tok.length % 2) return null;
    const refs: Raw["refs"] = [];
    for (let k = 0; k < tok.length; k += 2) {
      const m = /^([+\-ie])(\d+)$/.exec(tok[k]);
      if (!m || !/^\d+$/.test(tok[k + 1])) return null;
      refs.push({ o: m[1], i: Number(m[2]), l: tok[k + 1] });
    }
    raw.push({ kind, body: lines.slice(i + 1, fl + 1), refs });
    i = end + 1;
  }
  // index N = záznam na pozici count − N (zapisuje se od nejvyššího indexu)
  const recs: Rec[] = raw.map((x) => ({ kind: x.kind, body: x.body, refs: [] }));
  const at = (n: number) => (n >= 1 && n <= count ? recs[count - n] : null);
  for (let k = 0; k < raw.length; k++)
    for (const x of raw[k].refs) {
      const to = at(x.i);
      if (!to || count - x.i >= k) return null; // odkaz jen na dřív zapsaný záznam
      recs[k].refs.push({ o: x.o, to, l: x.l });
    }
  let j = i;
  while (j < lines.length && !lines[j].trim()) j++;
  const m = j < lines.length ? /^([+\-ie])(\d+)\s+(\d+)\s*$/.exec(lines[j].trim()) : null;
  const rootTo = m ? at(Number(m[2])) : null;
  if (!m || !rootTo) return null;
  return { recs, end: j + 1, root: { o: m[1], to: rootTo, l: m[3] } };
}

export function writeTShapes(recs: Rec[], root: { o: string; to: Rec; l: string }): string[] {
  const n = recs.length;
  const idx = new Map<Rec, number>(recs.map((x, p) => [x, n - p]));
  const ref = (x: { o: string; to: Rec; l: string }) => `${x.o}${idx.get(x.to)} ${x.l}`;
  const out = [`TShapes ${n}`];
  for (const x of recs) out.push(x.kind, ...x.body, x.refs.length ? `${x.refs.map(ref).join(" ")} *` : "*");
  out.push("", `${ref(root)} `);
  return out;
}

/** reprezentace hrany (řádky těla záznamu Ed mezi hlavičkou a „0“) */
export const repLines = (ed: Rec): number[] => {
  const out: number[] = [];
  for (let k = 1; k < ed.body.length && ed.body[k].trim() !== "0"; k++) out.push(k);
  return out;
};
export type PRep = { kind: "2"; c2: number; f: string; l: string } | { kind: "3"; c2a: number; c2b: number; f: string; l: string };
/** p-křivka hrany na ploše `surf` (bez umístění) */
export function pcurveOn(ed: Rec, surf: string): PRep | null {
  for (const k of repLines(ed)) {
    const t = ed.body[k].trim().split(/\s+/);
    if (t[0] === "2" && t[2] === surf && t[3] === "0") return { kind: "2", c2: Number(t[1]), f: t[4], l: t[5] };
    if (t[0] === "3" && t[3] === surf && t[4] === "0") return { kind: "3", c2a: Number(t[1]), c2b: parseInt(t[2], 10), f: t[5], l: t[6] };
  }
  return null;
}
export const isDegenerated = (ed: Rec) => ed.body[0].trim().split(/\s+/)[3] === "1";
/** vrchol na začátku / konci hrany podle orientace použití */
export const ends = (ed: Rec, o: string): [Rec, Rec] | null => {
  const f = ed.refs.find((x) => x.o === "+")?.to;
  const l = ed.refs.find((x) => x.o === "-")?.to;
  if (!f || !l) return null;
  return o === "-" ? [l, f] : [f, l];
};
export const fmt = (v: number) => (Object.is(v, -0) ? "0" : String(v));

export type SeamFix = { shape: r.AnyShape; faces: number; /** plochy s natočenou osou koule */ turned: number };

/** Má tvar aspoň jednu kulovou plochu? (rychlé předběžné síto) */
function hasSphere(o: any, shape: r.AnyShape): boolean {
  const SE = o.TopAbs_ShapeEnum;
  const ex = new o.TopExp_Explorer();
  try {
    for (ex.Init(shape.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const f = o.TopoDS.Face(ex.Current());
      const sa = new o.BRepAdaptor_Surface(f, false);
      const sphere = sa.GetType() === o.GeomAbs_SurfaceType.GeomAbs_Sphere;
      sa.delete();
      f.delete();
      if (sphere) return true;
    }
    return false;
  } finally {
    ex.delete();
  }
}

/**
 * Tvar, ve kterém má každá plocha koule s oběma póly a švem přerušeným jinými hranami šev na volném poledníku, nebo null
 * (není co měnit / nejde to bezpečně). `turn` = kde šev přesunout nejde, natočit osu koule. Vstupní tvar se nemění; vrácený patří volajícímu (uvolnit `delete()`).
 */
export function reseamSpheres(shape: r.AnyShape, dbg?: (m: string) => void, turn = true): SeamFix | null {
  const o = r.getOC() as any;
  if (!hasSphere(o, shape)) return null; // bez koule nic – bez zápisu textu BREP (u velkých dílů stovky ms)
  let text: string;
  try {
    text = o.BRepToolsWrapper.Write(shape.wrapped);
  } catch (bug0) {
    noteBug(bug0, "step-seams.reseamSpheres");
    return null;
  }
  if (!/^4 /m.test(text)) return null; // bez koule nic
  const lines = text.split("\n");
  const head = (re: RegExp) => lines.findIndex((l) => re.test(l));
  const iC2 = head(/^Curve2ds \d+\s*$/);
  const iC3 = head(/^Curves \d+\s*$/);
  const iP3 = head(/^Polygon3D \d+\s*$/);
  const iS = head(/^Surfaces \d+\s*$/);
  const iTr = head(/^Triangulations \d+\s*$/);
  const iTS = head(/^TShapes \d+\s*$/);
  if (!(iC2 >= 0 && iC3 > iC2 && iP3 > iC3 && iS > iP3 && iTr > iS && iTS > iTr)) {
    dbg?.("text BREP: sekce");
    return null;
  }
  const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
  const n3 = Number(lines[iC3].trim().split(/\s+/)[1]);
  const nS = Number(lines[iS].trim().split(/\s+/)[1]);
  const c2s = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
  const surfs = splitSurfaces(lines.slice(iS + 1, iTr).join(" ").split(/\s+/).filter(Boolean), nS);
  const ts = parseTShapes(lines, iTS);
  if (!c2s || !surfs || !ts) {
    dbg?.(`text BREP: Curve2ds ${!!c2s}, Surfaces ${!!surfs}, TShapes ${!!ts}`);
    return null;
  }
  const { recs } = ts;
  const trash: { delete: () => void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete: () => void }), x);
  const P2 = keep(new o.gp_Pnt2d(0, 0));
  const curves = new Map<number, any>();
  const c2 = (k: number) => {
    if (!curves.has(k)) curves.set(k, keep(o.GeomToolsWrapper.Read(c2s[k - 1] + " \n")));
    return curves.get(k);
  };
  const at = (k: number, t: number): [number, number] => (c2(k).D0(t, P2), [P2.X(), P2.Y()]);
  const added2: string[] = [];
  const added3: string[] = [];
  const addedS: string[] = [];
  const newC2 = (txt: string) => (added2.push(txt.trimEnd()), n2 + added2.length);
  const P3 = keep(new o.gp_Pnt(0, 0, 0));
  const V1 = keep(new o.gp_Vec(0, 0, 0));
  const V2 = keep(new o.gp_Vec(0, 0, 0));
  /** 3D křivky hran (samostatné hrany bez ploch načtené z téže sekce Curves); null = hrana s umístěním nebo bez křivky */
  const curves3 = (eds: Rec[]): { at: Curve3; f: number; l: number; breaks: number[] }[] | null => {
    const reps = eds.map((e) => repLines(e).map((k) => e.body[k].trim().split(/\s+/)).find((t) => t[0] === "1"));
    if (reps.some((t) => !t || t[2] !== "0")) return null;
    const recs3: Rec[] = reps.map((t) => ({ kind: "Ed", body: [" 1e-07 1 1 0", t!.join(" "), "0", "", "0101000"], refs: [] }));
    const root: Rec = { kind: "Co", body: ["", "1100000"], refs: recs3.map((to) => ({ o: "+", to, l: "0" })) };
    const txt = [...lines.slice(0, iC2), "Curve2ds 0", ...lines.slice(iC3, iP3), "Polygon3D 0", "PolygonOnTriangulations 0", "Surfaces 0", "Triangulations 0", "", ...writeTShapes([...recs3, root], { o: "+", to: root, l: "0" }), ""];
    const sh = keep(o.BRepToolsWrapper.Read(txt.join("\n")));
    const ex = keep(new o.TopExp_Explorer());
    const out: { at: Curve3; f: number; l: number; breaks: number[] }[] = [];
    for (ex.Init(sh, o.TopAbs_ShapeEnum.TopAbs_EDGE, o.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const c = keep(new o.BRepAdaptor_Curve(keep(o.TopoDS.Edge(ex.Current()))));
      const [f, l] = [c.FirstParameter() as number, c.LastParameter() as number];
      const n = c.NbIntervals(o.GeomAbs_Shape.GeomAbs_C2) as number;
      const mid: number[] = [];
      if (n > 1 && n < 2000) {
        const arr = keep(new o.NCollection_Array1_double(1, n + 1));
        c.Intervals(arr, o.GeomAbs_Shape.GeomAbs_C2);
        for (let i = 2; i <= n; i++) if (arr.Value(i) - f > 1e-9 * (l - f) && l - arr.Value(i) > 1e-9 * (l - f)) mid.push(arr.Value(i));
      } else mid.push(f + (l - f) / 3, f + (2 * (l - f)) / 3);
      out.push({
        at: (t) => (c.D2(t, P3, V1, V2), [[P3.X(), P3.Y(), P3.Z()], [V1.X(), V1.Y(), V1.Z()], [V2.X(), V2.Y(), V2.Z()]]),
        f,
        l,
        breaks: [f, ...mid, l],
      });
    }
    return out.length === eds.length ? out : null;
  };
  let fixed = 0;
  let turned = 0;
  try {
    for (const face of [...recs]) {
      if (face.kind !== "Fa") continue;
      const g = face.body[0].trim().split(/\s+/);
      if (g.length < 4 || g[3] !== "0") continue;
      const sIdx = g[2];
      const sTok = surfs[Number(sIdx) - 1];
      if (!sTok || sTok[0] !== "4" || sTok.length !== 14) continue;
      const wires = face.refs;
      if (wires.some((w) => w.l !== "0" || w.to.kind !== "Wi" || w.to.refs.some((e) => e.l !== "0" || e.to.kind !== "Ed"))) continue;
      type Use = { o: string; ed: Rec; rep: PRep };
      const uses: Use[][] = [];
      let ok = true;
      for (const w of wires) {
        const list: Use[] = [];
        for (const e of w.to.refs) {
          const rep = pcurveOn(e.to, sIdx);
          if (!rep) ok = false;
          else list.push({ o: e.o, ed: e.to, rep });
        }
        uses.push(list);
      }
      if (!ok) continue;
      const kindOf = (u: Use) => (u.rep.kind === "3" ? "seam" : isDegenerated(u.ed) ? "pole" : "other");
      const mixed = uses.some((l) => l.some((u) => kindOf(u) === "seam") && l.some((u) => kindOf(u) === "other"));
      if (!mixed) continue;
      /** okraj bez švu a pólů spojený podle vrcholů do uzavřených smyček (pořadí a orientace z drátu) */
      const loopsOf = (list: Use[]): Use[][] => {
        const rest = list.filter((u) => kindOf(u) === "other");
        const used = new Set<number>();
        const out: Use[][] = [];
        for (let s0 = 0; s0 < rest.length; s0++) {
          if (used.has(s0)) continue;
          const loop: Use[] = [];
          let cur = s0;
          const e0 = ends(rest[s0].ed, rest[s0].o);
          if (!e0) throw new Error("vrcholy");
          for (;;) {
            used.add(cur);
            loop.push(rest[cur]);
            const e = ends(rest[cur].ed, rest[cur].o);
            if (!e) throw new Error("vrcholy");
            if (e[1] === e0[0]) break;
            let nx = -1;
            for (let k = 1; k <= rest.length && nx < 0; k++) {
              const c = (cur + k) % rest.length;
              if (!used.has(c) && ends(rest[c].ed, rest[c].o)?.[0] === e[1]) nx = c;
            }
            if (nx < 0) throw new Error("smyčka");
            cur = nx;
          }
          out.push(loop);
        }
        return out;
      };
      const wire = (loop: { o: string; ed: Rec }[]): Rec => ({ kind: "Wi", body: ["", "0101100"], refs: loop.map((u) => ({ o: u.o, to: u.ed, l: "0" })) });
      /** W27: osa koule mimo okraj (šev přesunout nejde) */
      const turnAxis = (why: string) => {
        dbg?.(`plocha koule: ${why}`);
        if (!turn || wires.some((w) => w.o !== "+")) return;
        try {
          const n = sTok.slice(1).map(Number);
          const v3 = (k: number) => n.slice(k, k + 3) as V3;
          const from = frameOf(v3(3), v3(6));
          const R = n[12];
          const border = uses.flat().filter((u) => kindOf(u) === "other");
          if (border.some((u) => u.rep.kind !== "2")) return;
          // jen okraj s vrcholem v pólu; plocha s jediným pólem uvnitř se zapíše správně tak, jak je
          const inPole = (u: Use) => [u.rep.f, u.rep.l].some((t) => Math.abs(at((u.rep as { c2: number }).c2, Number(t))[1]) > HALF_PI - 1e-6);
          if (!border.some(inPole)) return;
          const O = v3(0);
          const c3 = curves3(border.map((u) => u.ed));
          if (!c3) return;
          const rims = c3.map((c) => Array.from({ length: 65 }, (_, k) => c.at(c.f + ((c.l - c.f) * k) / 64)[0].map((x, i) => (x - O[i]) / R) as V3));
          const ax = sphereFrame(rims);
          if (!ax) return;
          const to = frameOf(ax.z, ax.x);
          if (from.y.some((x, i) => Math.abs(x - n[9 + i]) > 1e-9)) return; // levotočivá soustava (zrcadlená koule)
          const news = new Map<Rec, { text: string; uv: [number, number][]; f: string; l: string }>();
          for (const [i, u] of border.entries()) {
            if (news.has(u.ed)) continue;
            const { at, f, l, breaks } = c3[i];
            if (Math.abs(Number(u.rep.f) - f) + Math.abs(Number(u.rep.l) - l) > 1e-9 * Math.max(1, l - f)) return;
            const c = spherePcurve(at, breaks, O, to, R);
            if (!c) return dbg?.("plocha koule: p-křivka na natočené kouli nejde proložit");
            news.set(u.ed, { ...c, f: u.rep.f, l: u.rep.l });
          }
          const loops = uses.flatMap(loopsOf);
          const area = (l: Use[]) => {
            const p = l.flatMap((u) => (u.o === "-" ? [...news.get(u.ed)!.uv].reverse() : news.get(u.ed)!.uv));
            return p.reduce((a, q, k) => a + (q[0] * p[(k + 1) % p.length][1] - p[(k + 1) % p.length][0] * q[1]) / 2, 0);
          };
          const order = loops.map((l) => ({ l, a: area(l) })).sort((x, y) => y.a - x.a);
          const whole = order.reduce((a, x) => a + x.a, 0) < 0; // jen otvory: nultý poledník a póly leží v ploše
          addedS.push(["4", ...n.slice(0, 3), ...to.z, ...to.x, ...to.y, R].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "));
          const s1 = String(nS + addedS.length);
          for (const [ed, c] of news) {
            const k = repLines(ed);
            ed.body.splice((k.length ? k[k.length - 1] : 0) + 1, 0, `2  ${newC2(c.text)} ${s1} 0 ${c.f} ${c.l}`);
          }
          const recsNew: Rec[] = [];
          const outer: Rec[] = [];
          if (whole) {
            const [tA, tB] = [fmt(-HALF_PI), fmt(HALF_PI)];
            const N = [0, 1, 2].map((i) => -to.y[i]);
            added3.push(["2", ...n.slice(0, 3), ...N, ...to.x, ...to.z, R].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "));
            const iSeam = n3 + added3.length;
            const [vS, vN] = [-1, 1].map((sg): Rec => ({ kind: "Ve", body: ["1e-07", [0, 1, 2].map((i) => fmt(n[i] + sg * R * to.z[i])).join(" "), "0 0", "", "0101101"], refs: [] }));
            const deg = (v: Rec, vv: string): Rec => ({ kind: "Ed", body: [" 1e-07 1 1 1", `2  ${newC2(`1 0 ${vv} 1 0`)} ${s1} 0 0 ${TWO_PI}`, "0", "", "0101000"], refs: [{ o: "+", to: v, l: "0" }, { o: "-", to: v, l: "0" }] });
            const [eS, eN] = [deg(vS, tA), deg(vN, tB)];
            const seam: Rec = {
              kind: "Ed",
              body: [" 1e-07 1 1 0", `1  ${iSeam} 0 ${tA} ${tB}`, `3  ${newC2(`1 ${TWO_PI} 0 0 1`)} ${newC2("1 0 0 0 1")}CN ${s1} 0 ${tA} ${tB}`, "0", "", "0101000"],
              refs: [{ o: "+", to: vS, l: "0" }, { o: "-", to: vN, l: "0" }],
            };
            const w = wire([{ o: "+", ed: eS }, { o: "+", ed: seam }, { o: "-", ed: eN }, { o: "-", ed: seam }]);
            recsNew.push(vS, vN, eS, eN, seam, w);
            outer.push(w);
          }
          const outRims = order.map((x) => wire(x.l));
          recs.splice(recs.indexOf(face), 0, ...recsNew, ...outRims);
          face.body[0] = `0  ${g[1]} ${s1} ${g.slice(3).join(" ")}`;
          face.refs = [...outer, ...outRims].map((w) => ({ o: "+", to: w, l: "0" }));
          fixed++;
          turned++;
          dbg?.(`plocha koule: osa natočena, okrajů ${outRims.length}${whole ? " + celá koule" : ""}`);
        } catch (e) {
          dbg?.(`plocha koule: osu natočit nejde (${e instanceof Error ? e.message : String(e)})`);
        }
      };
      // póly: dvě degenerované hrany na v = ±π/2 přes celou periodu u
      const poles = uses.flat().filter((u) => kindOf(u) === "pole");
      const pole = new Map<number, { u: Use; du: number; u0: number }>();
      for (const p of poles) {
        if (p.rep.kind !== "2") continue;
        const [ua, va] = at(p.rep.c2, Number(p.rep.f));
        const [ub, vb] = at(p.rep.c2, Number(p.rep.l));
        const sgn = Math.sign(va);
        if (Math.abs(Math.abs(va) - HALF_PI) > 1e-9 || Math.abs(vb - va) > 1e-9 || Math.abs(Math.abs(ub - ua) - TWO_PI) > 1e-9) continue;
        pole.set(sgn, { u: p, du: ub - ua, u0: Math.min(ua, ub) });
      }
      const north = pole.get(1);
      const south = pole.get(-1);
      if (poles.length !== 2 || !north || !south) {
        turnAxis("nejsou oba póly");
        continue;
      }
      // úhlové rozsahy ostatních hran (p-křivka je spojitá – interval v ℝ); hrana přes pól = nejde
      const others = uses.flat().filter((u) => kindOf(u) === "other");
      const spans: [number, number][] = [];
      for (const u of others) {
        if (u.rep.kind !== "2") {
          ok = false;
          break;
        }
        const f = Number(u.rep.f);
        const l = Number(u.rep.l);
        let lo = Infinity;
        let hi = -Infinity;
        for (let k = 0, n = 256; k <= n; k++) {
          const [uu, vv] = at(u.rep.c2, f + ((l - f) * k) / n);
          if (!(Math.abs(vv) < HALF_PI - 1e-6)) ok = false;
          lo = Math.min(lo, uu);
          hi = Math.max(hi, uu);
        }
        const pad = 1e-4 + (hi - lo) / 256;
        spans.push([lo - pad, hi + pad]);
      }
      if (!ok || !spans.length) {
        if (!ok) turnAxis("okraj přes pól");
        continue;
      }
      // největší volná mezera na kružnici úhlu u
      const iv = spans.map(([a, b]): [number, number] => {
        const a0 = a - TWO_PI * Math.floor(a / TWO_PI);
        return [a0, a0 + (b - a)];
      });
      if (iv.some(([a, b]) => b - a >= TWO_PI)) {
        turnAxis("okraj obíhá osu");
        continue;
      }
      iv.sort((x, y) => x[0] - y[0]);
      let best = { w: 0, mid: 0 };
      let reach = iv[0][1];
      for (let k = 1; k <= iv.length; k++) {
        const next = k < iv.length ? iv[k][0] : iv[0][0] + TWO_PI;
        if (next - reach > best.w) best = { w: next - reach, mid: (next + reach) / 2 };
        if (k < iv.length) reach = Math.max(reach, iv[k][1]);
      }
      if (best.w < MIN_GAP) {
        turnAxis(`šev nemá kam (mezera ${best.w})`);
        continue;
      }
      const u0 = best.mid - TWO_PI * Math.floor(best.mid / TWO_PI);
      // nová koule: osy X, Y otočené kolem Z o u0
      const n = sTok.slice(1).map(Number);
      const O = n.slice(0, 3);
      const Z = n.slice(3, 6);
      const X = n.slice(6, 9);
      const Y = n.slice(9, 12);
      const R = n[12];
      const [cs, sn] = [Math.cos(u0), Math.sin(u0)];
      const X1 = [0, 1, 2].map((k) => cs * X[k] + sn * Y[k]);
      const Y1 = [0, 1, 2].map((k) => -sn * X[k] + cs * Y[k]);
      addedS.push(["4", ...O, ...Z, ...X1, ...Y1, R].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "));
      const s1 = String(nS + addedS.length);
      // nový šev: přesná kružnice poledníku u' = 0 (t = v od −π/2 do π/2), p-křivky u' = 2π (FORWARD) a u' = 0
      const N = [X1[1] * Z[2] - X1[2] * Z[1], X1[2] * Z[0] - X1[0] * Z[2], X1[0] * Z[1] - X1[1] * Z[0]];
      added3.push(["2", ...O, ...N, ...X1, ...Z, R].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "));
      const c3 = n3 + added3.length;
      const pcA = newC2(`1 ${TWO_PI} 0 0 1`);
      const pcB = newC2("1 0 0 0 1");
      const tA = fmt(-HALF_PI);
      const tB = fmt(HALF_PI);
      const vS = ends(south.u.ed, "+");
      const vN = ends(north.u.ed, "+");
      if (!vS || !vN || vS[0] !== vS[1] || vN[0] !== vN[1]) continue;
      const seam: Rec = {
        kind: "Ed",
        body: [" 1e-07 1 1 0", `1  ${c3} 0 ${tA} ${tB}`, `3  ${pcA} ${pcB}CN ${s1} 0 ${tA} ${tB}`, "0", "", "0101000"],
        refs: [
          { o: "+", to: vS[0], l: "0" },
          { o: "-", to: vN[0], l: "0" },
        ],
      };
      // p-křivky hran na nové kouli: posun o −u0 (+2πk) do [0, 2π]; póly přes celou periodu od u' = 0
      const shifted = new Map<Rec, number>();
      const addRep = (ed: Rec, c: number, f: string, l: string) => {
        const k = repLines(ed);
        ed.body.splice((k.length ? k[k.length - 1] : 0) + 1, 0, `2  ${c} ${s1} 0 ${f} ${l}`);
      };
      const shift = (u: Use, du: number) => {
        const cv = keep(o.GeomToolsWrapper.Read(c2s[(u.rep as { c2: number }).c2 - 1] + " \n"));
        const v = keep(new o.gp_Vec2d(du, 0));
        cv.Translate(v);
        return newC2(o.GeomToolsWrapper.Write(cv));
      };
      const repsBefore = new Map<Rec, string[]>();
      for (const u of [...others, north.u, south.u]) if (!repsBefore.has(u.ed)) repsBefore.set(u.ed, [...u.ed.body]);
      try {
        others.forEach((u, k) => {
          if (shifted.has(u.ed)) return;
          const lo = spans[k][0];
          const du = -u0 + TWO_PI * Math.ceil((u0 - lo) / TWO_PI - 1e-12);
          if (!(spans[k][1] + du <= TWO_PI + 1e-9) || !(lo + du >= -1e-9)) throw new Error("rozsah");
          const c = shift(u, du);
          shifted.set(u.ed, c);
          addRep(u.ed, c, u.rep.f, u.rep.l);
        });
        for (const p of [north, south]) {
          const c = Math.abs(p.u0) < 1e-12 ? (p.u.rep as { c2: number }).c2 : shift(p.u, -p.u0);
          addRep(p.u.ed, c, p.u.rep.f, p.u.rep.l);
        }
        // otvory: zbytky drátů bez švu a pólů spojené podle vrcholů do uzavřených smyček (pořadí a orientace z drátu)
        const holes: Rec[] = [];
        const keepW: Rec["refs"] = [];
        uses.forEach((list, wi) => {
          if (!list.some((u) => kindOf(u) !== "other")) {
            keepW.push(wires[wi]);
            return;
          }
          for (const loop of loopsOf(list)) holes.push(wire(loop));
        });
        const oS = south.du > 0 ? "+" : "-";
        const oN = north.du > 0 ? "-" : "+";
        const outer: Rec = {
          kind: "Wi",
          body: ["", "0101100"],
          refs: [
            { o: oS, to: south.u.ed, l: "0" },
            { o: "+", to: seam, l: "0" },
            { o: oN, to: north.u.ed, l: "0" },
            { o: "-", to: seam, l: "0" },
          ],
        };
        const pos = recs.indexOf(face);
        recs.splice(pos, 0, seam, outer, ...holes);
        g[0] = "0";
        g[2] = s1;
        face.body[0] = `${g[0]}  ${g.slice(1).join(" ")}`;
        face.refs = [{ o: "+", to: outer, l: "0" }, ...holes.map((h) => ({ o: "+", to: h, l: "0" })), ...keepW];
        fixed++;
        dbg?.(`plocha koule: šev přesunut o ${u0.toFixed(4)} rad, otvorů ${holes.length}`);
      } catch (e) {
        for (const [ed, body] of repsBefore) ed.body = body;
        dbg?.(`plocha koule: ${e instanceof Error ? e.message : String(e)}`);
        added3.pop();
        addedS.pop();
        continue;
      }
    }
    if (!fixed) return null;
    const out = [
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
      ...writeTShapes(recs, ts.root),
      ...lines.slice(ts.end),
    ];
    let raw: any = null;
    try {
      raw = o.BRepToolsWrapper.Read(out.join("\n"));
    } catch {
      raw = null;
    }
    if (!raw || raw.IsNull()) return null;
    const res = r.cast(raw) as r.AnyShape;
    // pojistka: přesně platné a týž objem – jinak se zapíše původní tvar
    const v0 = solidsVolume(shape);
    const v1 = solidsVolume(res);
    // objem koule s okrajem u pólu jádro integruje jen na ~3e-5; záměna plochy za doplněk by ho změnila o desítky procent
    const ec = exactCheck(res);
    if (!ec.valid || !(Math.abs(v1 - v0) <= (turned ? 1e-4 : 1e-7) * Math.max(1, Math.abs(v0)))) {
      dbg?.(`plocha koule: po přesunu švu ${ec.valid ? "jiný objem" : "neplatné"} (${v0} → ${v1})`);
      (res as { delete?: () => void }).delete?.();
      return turned ? reseamSpheres(shape, dbg, false) : null; // přesuny švu bez natočených os
    }
    return { shape: res, faces: fixed, turned };
  } catch (e) {
    dbg?.(String(e));
    return null;
  } finally {
    for (const x of trash) {
      try {
        x.delete();
      } catch (bug0) {
        noteBug(bug0, "step-seams.reseamSpheres.2");
        /* už uvolněno */
      }
    }
  }
}
