/**
 * Vlna 26, AU26-11 – kontrola vyrobitelnosti: fakta z jádra (`dfm-kernel.ts`) × meze technologie → nálezy. Čistá funkce.
 *
 * Co kontrola neumí určit (volná plocha, hloubka závitu bez hodnoty, tolerance bez rozměru), vrací jako `undetermined`
 * s důvodem – nikdy jako „nenašla“.
 */
import { threadByName } from "../defaults";
import { dimTolOf, type DimTol } from "../dim-tol";
import type { GCyl } from "../drawing-dims-geom";
import { FIT_MAX_SIZE, fitDeviations, itValue, parseFit } from "../drawing-fits";
import { holeTable } from "../engine/check";
import { sheetParamsAt } from "../ext/sheetmetal-flat";
import { holeDrillD } from "../hole-spec";
import { threadsOfFeatures } from "../thread-spec";
import type { CadDoc, Vec3 } from "../types";
import { CHECKS_OF, type DfmCheckId, type DfmCheckResult, type DfmFacts, type DfmFinding, type DfmLimits, type DfmReport, type DfmTech, type DfmWhy } from "./dfm-types";
import { noteBug } from "../w28hlaseni/quiet";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const at = (c: GCyl, t: number): Vec3 => [c.p[0] + c.dir[0] * t, c.p[1] + c.dir[1] * t, c.p[2] + c.dir[2] * t];
const r2 = (x: number) => Math.round(x * 100) / 100;
const par = (a: Vec3, b: Vec3) => Math.abs(dot(a, b)) > 0.9999;
const EPS = 1e-4;
const TAU = 2 * Math.PI;
/** drát umí mírný úkos (běžné stroje do 15°) */
const WIRE_TAPER = 15;

type Raw = Omit<DfmFinding, "n" | "count">;

/** plechový díl = v historii je prvek plechu */
export const isSheetDoc = (doc: Pick<CadDoc, "features">): boolean => doc.features.some((f) => !f.suppressed && f.type === "ext" && f.ext.startsWith("sheet."));
export const autoTech = (doc: Pick<CadDoc, "features">): DfmTech => (isSheetDoc(doc) ? "sheet" : "machining");

export function checkDfm(doc: CadDoc, facts: DfmFacts, tech: DfmTech | "auto", limits: DfmLimits): DfmReport {
  const t = tech === "auto" ? autoTech(doc) : tech;
  const checks: DfmCheckResult[] = [];
  const findings: DfmFinding[] = [];
  const ctx = new Ctx(doc, facts, t, limits);
  for (const id of CHECKS_OF[t]) {
    const res = ctx.run(id);
    const groups = new Map<string, Raw & { count: number }>();
    for (const f of res.found) {
      const k = JSON.stringify(f.v, (_k, v) => (typeof v === "number" ? r2(v) : v));
      const g = groups.get(k);
      if (g) {
        g.count++;
        g.faces = [...new Set([...g.faces, ...f.faces])];
      } else groups.set(k, { ...f, faces: [...new Set(f.faces)], count: 1 });
    }
    for (const g of groups.values()) findings.push({ ...g, n: findings.length + 1 });
    res.why = [...new Map(res.why.map((w) => [`${w.code}|${w.v ?? ""}`, w])).values()];
    checks.push({ id, state: res.found.length ? "found" : res.why.length ? "undetermined" : res.none ? "none" : "clean", n: res.found.length, ...(res.why.length ? { why: res.why } : {}) });
  }
  return { tech: t, auto: tech === "auto", limits, checks, findings };
}

type Out = { found: Raw[]; why: DfmWhy[]; none?: boolean };

class Ctx {
  readonly hole: Map<number, { d: number; i: number }> = new Map();
  readonly cyl: Map<number, GCyl>;
  readonly plane: Map<number, DfmFacts["geom"]["planes"][number]>;
  readonly free: number;
  /** kužely s jedinou kruhovou hranou (špička vrtáku, hrot): výtah geometrie je řadí mimo `cones`, druh plochy je ale známý */
  readonly tips: number[];
  constructor(
    readonly doc: CadDoc,
    readonly f: DfmFacts,
    readonly tech: DfmTech,
    readonly lim: DfmLimits,
  ) {
    f.holes.forEach((h, i) => {
      if (h.span > 340) for (const q of h.faces) this.hole.set(q - 1, { d: h.diameter, i });
    });
    this.cyl = new Map(f.geom.cyls.map((c) => [c.face, c]));
    this.plane = new Map(f.geom.planes.map((c) => [c.face, c]));
    this.tips = (f.geom.others ?? []).filter((x) => x.type === "CONE" && x.arcs.length === 1).map((x) => x.face);
    this.free = (f.geom.others?.length ?? 0) - this.tips.length;
  }

  run(id: DfmCheckId): Out {
    const o: Out = { found: [], why: [] };
    // bez hran, tlouštěk a přístupnosti jde zkontrolovat jen to, co je v historii
    if (this.f.why && id !== "tolerance" && !(this.f.why !== "empty" && this.f.holes.length && (id === "hole.deep" || id === "hole.small" || id === "print.hole"))) {
      o.why.push({ code: this.f.why === "faces" ? "faces" : "mesh", v: this.f.geom.faces });
      return o;
    }
    switch (id) {
      case "hole.deep":
        for (const h of this.f.holes)
          if (h.span > 340 && h.length > this.lim.holeDepth * h.diameter + EPS) o.found.push({ check: id, faces: h.faces.map((x) => x - 1), at: h.entry ?? h.from, v: { d: h.diameter, l: h.length, x: h.length / h.diameter, through: h.through ? 1 : 0 } });
        o.none = !this.hole.size;
        return o;
      case "hole.small":
      case "print.hole": {
        const m = id === "hole.small" ? this.lim.holeMin : this.lim.printHole;
        for (const h of this.f.holes) if (h.span > 340 && h.diameter < m - EPS) o.found.push({ check: id, faces: h.faces.map((x) => x - 1), at: h.entry ?? h.from, v: { d: h.diameter } });
        o.none = !this.hole.size;
        return o;
      }
      case "hole.edge":
        this.edges(id, o, (d) => Math.max(this.lim.wallMin, Math.min(3, this.lim.holeEdge * d)));
        return o;
      case "wall.thin":
      case "print.wall":
        this.walls(id, o, id === "wall.thin" ? this.lim.wallMin : this.lim.printWall);
        return o;
      case "corner.sharp":
        this.corners(o);
        return o;
      case "corner.deep":
        for (const i of this.f.axial) {
          const c = this.cyl.get(i)!;
          const l = c.t1 - c.t0;
          if (l > this.lim.cornerDepth * 2 * c.r + EPS) o.found.push({ check: id, faces: [i], at: this.f.at[i], v: { r: c.r, l, x: l / (2 * c.r), need: up(l / (2 * this.lim.cornerDepth)) } });
        }
        this.freeform(o);
        return o;
      case "thread.runout":
      case "thread.deep":
        this.threads(id, o);
        return o;
      case "face.hidden":
        this.hidden(o);
        return o;
      case "wire.shape":
      case "laser.shape":
        this.shape(id, o);
        return o;
      case "wire.corner":
        this.wireCorner(o);
        return o;
      case "wire.start":
        for (const h of this.f.holes) if (h.span > 340 && h.diameter < this.lim.wireStart - EPS) o.found.push({ check: id, faces: h.faces.map((x) => x - 1), at: h.entry ?? h.from, v: { d: h.diameter } });
        o.none = !this.hole.size;
        return o;
      case "laser.thick": {
        const t = this.thickness();
        if (t === null) o.why.push({ code: "sheet-t" });
        else if (t > this.lim.laserThick + EPS) o.found.push({ check: id, faces: this.big() ? [this.big()!.face] : [], at: this.big() ? this.f.at[this.big()!.face] : null, v: { t } });
        return o;
      }
      case "laser.hole": {
        const t = this.thickness();
        if (t === null) o.why.push({ code: "sheet-t" });
        else for (const h of this.f.holes) if (h.span > 340 && !this.threadAt(h) && h.diameter < this.lim.laserHole * t - EPS) o.found.push({ check: id, faces: h.faces.map((x) => x - 1), at: h.entry ?? h.from, v: { d: h.diameter, t, need: this.lim.laserHole * t } });
        o.none = !this.hole.size;
        return o;
      }
      case "laser.edge": {
        const t = this.thickness();
        if (t === null) o.why.push({ code: "sheet-t" });
        else this.edges(id, o, () => this.lim.laserEdge * t);
        return o;
      }
      case "bend.radius":
      case "bend.hole":
      case "bend.flange":
        this.bends(id, o);
        return o;
      case "print.overhang":
        this.overhang(o);
        return o;
      case "tolerance":
        this.tolerances(o);
        return o;
    }
  }

  /** volné plochy: hrany a válce na nich kontrola nevidí */
  freeform(o: Out, n = this.free): void {
    if (n) o.why.push({ code: "freeform", v: n });
  }

  /** stěna mezi dírou a okrajem dílu / sousední dírou */
  edges(id: "hole.edge" | "laser.edge", o: Out, min: (d: number) => number): void {
    o.none = !this.hole.size;
    const best = new Map<string, Raw>();
    for (const p of this.f.thin) {
      const [ha, hb] = [this.hole.get(p.a), this.hole.get(p.b)];
      if (!ha && !hb) continue;
      if (this.coax(p.a, p.b)) continue;
      const d = Math.min(ha?.d ?? Infinity, hb?.d ?? Infinity);
      const need = min(d);
      if (p.t < 0.01 || p.t >= need - EPS) continue;
      const k = ha && hb ? `h${Math.min(ha.i, hb.i)}|h${Math.max(ha.i, hb.i)}` : `h${(ha ?? hb)!.i}|${ha ? p.b : p.a}`;
      const old = best.get(k);
      if (!old || (old.v.t as number) > p.t) best.set(k, { check: id, faces: [p.a, p.b], at: p.at, v: { t: p.t, d, need, other: ha && hb ? "hole" : "edge" } });
    }
    o.found.push(...best.values());
  }
  coax(a: number, b: number): boolean {
    const [x, y] = [this.cyl.get(a), this.cyl.get(b)];
    if (!x || !y || x.ext === y.ext || !par(x.dir, y.dir)) return false;
    return len(cross(sub(y.p, x.p), x.dir)) < 1e-3;
  }

  walls(id: "wall.thin" | "print.wall", o: Out, min: number): void {
    for (const p of this.f.thin) {
      if (p.t < 0.01 || p.t >= min - EPS) continue;
      const holey = this.hole.has(p.a) || this.hole.has(p.b);
      // stěna u díry je vlastní nález (díra blízko hrany); tady jen u technologií bez něj
      if (holey && !this.coax(p.a, p.b) && CHECKS_OF[this.tech].includes("hole.edge")) continue;
      o.found.push({ check: id, faces: [p.a, p.b], at: p.at, v: { t: p.t } });
    }
  }

  welded(): boolean {
    return this.doc.features.some((f) => !f.suppressed && f.type === "ext" && f.ext.startsWith("weld."));
  }

  corners(o: Out): void {
    this.freeform(o);
    if (this.welded()) return void o.why.push({ code: "weld" });
    const conc = this.f.edges.filter((e) => e.conv === -1);
    const bad = new Set<number>();
    for (const e of conc)
      if (e.open === false && !e.broach) {
        bad.add(e.i);
        o.found.push({ check: "corner.sharp", faces: [...e.faces], at: mid(e.a, e.b), v: { kind: "edge", l: e.len, need: Math.max(1, up(e.len / (2 * this.lim.cornerDepth))) } });
      }
    // trojhran: tři vyduté hrany v jednom bodě – každá zvlášť jde, kout mezi nimi ne
    const ends = new Map<string, { e: (typeof conc)[number]; p: Vec3; d: Vec3 }[]>();
    for (const e of conc)
      for (const [p, q] of [[e.a, e.b], [e.b, e.a]] as const) {
        const k = p.map((x) => Math.round(x * 100)).join(",");
        ends.set(k, [...(ends.get(k) ?? []), { e, p, d: sub(q, p) }]);
      }
    for (const l of ends.values()) {
      if (l.length < 3 || l.some((x) => bad.has(x.e.i) || x.e.broach)) continue;
      const [a, b, c] = l.map((x) => x.d.map((v) => v / (len(x.d) || 1)) as Vec3);
      if (Math.abs(dot(cross(a, b), c)) < 0.1) continue;
      o.found.push({ check: "corner.sharp", faces: [...new Set(l.flatMap((x) => x.e.faces))], at: l[0].p, v: { kind: "vertex" } });
    }
  }

  threadAt(h: DfmFacts["holes"][number]): boolean {
    return this.threadHoles().some((x) => x.h.thread && x.faces.some((f) => h.faces.includes(f + 1)));
  }
  private th?: { h: ReturnType<typeof holeTable>["holes"][number]; faces: number[] }[];
  threadHoles() {
    return (this.th ??= holeTable(this.doc, this.f.holes, this.f.geom.bbox).holes.map((h) => {
      const hit = this.f.holes.filter((c) => Math.abs(c.diameter - h.d) < 1e-2 && par(c.axis, h.drill) && len(cross(sub(c.from, h.entry), h.drill)) < 0.05);
      return { h, faces: hit.flatMap((c) => c.faces.map((x) => x - 1)) };
    }));
  }

  threads(id: "thread.runout" | "thread.deep", o: Out): void {
    const list = this.threadHoles().filter((x) => x.h.thread);
    const all = threadsOfFeatures(this.doc.features);
    const ext = all.filter((x) => !x.internal);
    // závit, který se nespároval s dírou v tělese (poloha odkazem, díra odebraná později)
    const wanted = this.doc.features.filter((f) => !f.suppressed && ((f.type === "hole" && f.kind === "tapped") || (f.type === "thread" && f.internal))).length;
    if (wanted && !list.length) o.why.push({ code: "thread-pos" });
    o.none = !list.length && !ext.length && !wanted;
    for (const { h, faces } of list) {
      const t = threadByName(h.thread!);
      if (!t) {
        o.why.push({ code: "thread-pos", v: h.thread! });
        continue;
      }
      const cb = h.cbore?.[1] ?? 0;
      const drilled = (h.through ? len(sub(h.exit ?? h.entry, h.entry)) : (h.depth ?? 0)) - cb;
      const name = h.feature ?? h.thread!;
      if (id === "thread.deep") {
        const l = h.threadDepth ?? drilled;
        if (l > this.lim.threadDepth * t.d + EPS) o.found.push({ check: id, faces, at: h.entry, v: { thread: h.thread!, l, x: l / t.d, name } });
        continue;
      }
      if (h.through) continue;
      if (h.threadDepth === undefined) {
        o.why.push({ code: "thread-depth", v: name });
        continue;
      }
      const rest = drilled - h.threadDepth;
      const need = this.lim.threadRunout * t.pitch;
      if (rest < need - 1e-3) o.found.push({ check: id, faces, at: h.entry, v: { kind: "hole", thread: h.thread!, rest: Math.max(0, rest), need, name } });
    }
    for (const t of ext) {
      if (id === "thread.deep") continue;
      const dir = t.dirDef ? (t.dirDef.kind === "vector" ? t.dirDef.v : t.dirDef.kind === "axis" ? AX[t.dirDef.axis] : null) : AX[t.axis ?? "Z"];
      const c = dir && !t.positionRef ? this.f.geom.cyls.filter((g) => g.ext && par(g.dir, unit(dir)) && Math.abs(g.r - t.t.d / 2) < 0.3 * t.t.pitch + 0.05 && len(cross(sub(t.position, g.p), g.dir)) < 0.05) : [];
      const hit = c.find((g) => {
        const s = dot(sub(t.position, g.p), g.dir);
        const e = s + (dot(unit(dir!), g.dir) > 0 ? t.length : -t.length);
        return Math.min(s, e) > g.t0 - t.length - 1e-3 && Math.max(s, e) < g.t1 + t.length + 1e-3 && Math.min(s, e) < g.t1 && Math.max(s, e) > g.t0;
      });
      if (!hit) {
        o.why.push({ code: t.geometry === "cosmetic" ? "thread-pos" : "thread-model", v: t.name });
        continue;
      }
      const s = dot(sub(t.position, hit.p), hit.dir);
      const e = s + (dot(unit(dir!), hit.dir) > 0 ? t.length : -t.length);
      const need = this.lim.threadRunout * t.t.pitch;
      for (const [end, edge, out] of [[Math.min(s, e), hit.t0, 1], [Math.max(s, e), hit.t1, -1]] as const) {
        const rest = Math.abs(edge - end);
        if (rest >= need - 1e-3) continue;
        // osazení na konci válce: rovina kolmo na osu, která se dívá zpátky na závit a sahá za jeho průměr
        const shoulder = this.f.geom.planes.find((p) => dot(p.n, hit.dir) * out > 0.9999 && Math.abs(dot(sub(p.c, hit.p), hit.dir) - edge) < 0.02 && this.reachesPast(p, hit));
        if (shoulder) o.found.push({ check: id, faces: [hit.face, shoulder.face], at: at(hit, edge), v: { kind: "shaft", thread: t.designation, rest, need, name: t.name } });
      }
    }
  }
  reachesPast(p: DfmFacts["geom"]["planes"][number], c: GCyl): boolean {
    if (p.circles.some((q) => q.r > c.r + 1e-3 && len(cross(sub(q.c, c.p), c.dir)) < 0.05)) return true;
    return !!p.box && len(sub(p.box[1], p.box[0])) > 2 * c.r * 1.42;
  }

  hidden(o: Out): void {
    // ve svařenci plochy zakryje až svar – přístupnost by se musela posoudit před svařením
    if (this.welded()) return void o.why.push({ code: "weld" });
    const modeled = threadsOfFeatures(this.doc.features).filter((t) => t.geometry !== "cosmetic");
    const skip = (i: number) => modeled.length > 0 && !this.plane.has(i) && !this.hole.has(i);
    if (modeled.length) o.why.push({ code: "thread-model", v: modeled[0].name });
    const cav = new Set(this.f.cavity);
    const closed: number[] = [];
    const under: number[] = [];
    let unknown = 0;
    this.f.sight.forEach((s, i) => {
      if (s === null) unknown++;
      else if (cav.has(i)) closed.push(i);
      else if (skip(i)) return;
      else if (s === 2) closed.push(i);
      else if (s === 1 && !this.turned(i)) under.push(i);
    });
    if (unknown) o.why.push({ code: "mesh", v: unknown });
    if (closed.length) o.found.push({ check: "face.hidden", faces: closed, at: this.f.at[closed[0]], v: { kind: cav.size ? "cavity" : "hidden", faces: closed.length } });
    if (under.length) o.found.push({ check: "face.hidden", faces: under, at: this.f.at[under[0]], v: { kind: "undercut", faces: under.length } });
  }
  /** plocha vnitřního zápichu souosého s otvorem, do kterého nůž projde (běžné soustružení / vyvrtávání) */
  turned(i: number): boolean {
    const g = this.f.geom;
    const bores = g.cyls.filter((c) => !c.ext && this.f.sight[c.face] === 0 && (c.sweep ?? 0) > Math.PI);
    const rot = this.cyl.get(i) ?? g.cones.find((c) => c.face === i) ?? g.tori.find((c) => c.face === i);
    if (rot) return bores.some((b) => par(b.dir, rot.dir) && len(cross(sub(rot.p, b.p), b.dir)) < 0.02);
    const p = this.plane.get(i);
    return !!p && bores.some((b) => par(b.dir, p.n) && p.circles.some((c) => len(cross(sub(c.c, b.p), b.dir)) < 0.02));
  }

  /** největší rovina dílu */
  big() {
    return this.f.geom.planes.reduce<DfmFacts["geom"]["planes"][number] | null>((m, p) => (!m || p.area > m.area ? p : m), null);
  }
  /** tloušťka plechu / desky */
  thickness(): number | null {
    if (isSheetDoc(this.doc)) return sheetParamsAt(this.doc, this.doc.features.length).t;
    const b = this.bendPairs();
    if (b.length) return b[0].t;
    const p = this.big();
    if (!p) return null;
    const ts = this.f.geom.planes.filter((q) => dot(q.n, p.n) < -0.9999).map((q) => Math.abs(dot(sub(q.c, p.c), p.n)));
    return ts.length ? Math.max(...ts) : null;
  }
  private bp?: { c: GCyl; o: GCyl; t: number }[];
  /** ohyby: vnitřní a vnější válec na společné ose, rozdíl poloměrů = tloušťka plechu */
  bendPairs() {
    if (this.bp) return this.bp;
    const part = this.f.geom.cyls.filter((c) => (c.sweep ?? TAU) < 0.95 * TAU);
    const known = isSheetDoc(this.doc) ? sheetParamsAt(this.doc, this.doc.features.length).t : null;
    const out: { c: GCyl; o: GCyl; t: number }[] = [];
    for (const c of part.filter((x) => !x.ext)) {
      const o = part.find((q) => q.ext && q.r > c.r + 0.05 && par(q.dir, c.dir) && len(cross(sub(q.p, c.p), c.dir)) < 0.02 && (known === null || Math.abs(q.r - c.r - known) < 0.02 * known + 0.01) && Math.abs((q.sweep ?? 0) - (c.sweep ?? 0)) < 0.2 && Math.min(q.t1, c.t1) > Math.max(q.t0, c.t0));
      if (o) out.push({ c, o, t: known ?? o.r - c.r });
    }
    return (this.bp = out);
  }

  bends(id: "bend.radius" | "bend.hole" | "bend.flange", o: Out): void {
    const b = this.bendPairs();
    if (!b.length) {
      o.none = true;
      if (this.free && isSheetDoc(this.doc)) this.freeform(o);
      return;
    }
    for (const { c, o: outer, t } of b) {
      const deg = ((c.sweep ?? 0) * 180) / Math.PI;
      if (id === "bend.radius") {
        if (c.r < this.lim.bendRadius * t - EPS && deg < 170) o.found.push({ check: id, faces: [c.face, outer.face], at: this.f.at[c.face], v: { r: c.r, t, need: this.lim.bendRadius * t } });
        continue;
      }
      if (id === "bend.hole") {
        for (const h of this.f.holes) {
          if (h.span < 340 || Math.abs(dot(h.axis, c.dir)) > 0.01) continue;
          // díra leží v rameni ohybu: její osa kolmo na rameno, úsek osy v tloušťce plechu na poloměru R…R+t od osy ohybu
          const [z0, z1] = [h.from, h.to].map((p) => Math.abs(dot(sub(p, c.p), h.axis))).sort((x, y) => x - y);
          if (Math.abs(z0 - c.r) > 0.05 * t + 0.02 || Math.abs(z1 - c.r - t) > 0.05 * t + 0.02) continue;
          const u = dot(sub(h.from, c.p), c.dir);
          if (u < c.t0 - h.radius || u > c.t1 + h.radius) continue;
          const gap = Math.abs(dot(sub(h.from, c.p), cross(c.dir, h.axis))) - h.radius;
          if (gap < this.lim.bendHole * t - EPS) o.found.push({ check: id, faces: [...h.faces.map((x) => x - 1), c.face], at: h.entry ?? h.from, v: { d: h.diameter, gap: Math.max(0, gap), t, need: this.lim.bendHole * t } });
        }
        continue;
      }
      if (deg >= 170) continue; // lem se dohýbá naplocho, ne v matrici
      const set = (c.r + t) * Math.tan((Math.min(deg, 90) * Math.PI) / 360);
      for (const e of this.f.edges) {
        if (e.conv !== 0 || e.reach === undefined || !e.faces.includes(c.face)) continue;
        const l = e.reach + set;
        const need = this.lim.bendFlange * t + c.r;
        if (l < need - EPS) o.found.push({ check: id, faces: [e.faces.find((x) => x !== c.face) ?? c.face, c.face], at: mid(e.a, e.b), v: { l, t, need } });
      }
    }
    if (id === "bend.hole" && !this.hole.size) o.none = true;
  }

  /** směr řezu: ten, ve kterém zbývá nejméně ploch, které se vyříznout nedají */
  cut(taper: number): { d: Vec3; bad: number[]; free: number[] } | null {
    const g = this.f.geom;
    const dirs: Vec3[] = [];
    for (const p of [...g.planes].sort((a, b) => b.area - a.area)) if (dirs.length < 12 && !dirs.some((d) => par(d, p.n))) dirs.push(p.n);
    const area = (l: number[]) => l.reduce((s, i) => s + (this.plane.get(i)?.area ?? this.cyl.get(i)?.area ?? 0), 0);
    let best: { d: Vec3; bad: number[]; free: number[] } | null = null;
    for (const d of dirs) {
      const h = g.planes.filter((p) => par(p.n, d)).map((p) => dot(p.c, d));
      const [lo, hi] = [Math.min(...h), Math.max(...h)];
      const s = Math.sin((taper * Math.PI) / 180) + 1e-3;
      const bad = [
        ...g.planes.filter((p) => (par(p.n, d) ? Math.min(Math.abs(dot(p.c, d) - lo), Math.abs(dot(p.c, d) - hi)) > 0.01 : Math.abs(dot(p.n, d)) > s)).map((p) => p.face),
        ...g.cyls.filter((c) => !par(c.dir, d)).map((c) => c.face),
        ...g.cones.filter((c) => !(taper && par(c.dir, d) && Math.abs(c.r1 - c.r0) <= Math.tan((taper * Math.PI) / 180) * (c.t1 - c.t0) + 1e-6)).map((c) => c.face),
        ...g.tori.map((c) => c.face),
        ...this.tips,
      ];
      if (!best || bad.length < best.bad.length || (bad.length === best.bad.length && area(bad) < area(best.bad))) best = { d, bad, free: (g.others ?? []).map((x) => x.face) };
    }
    return best;
  }
  shape(id: "wire.shape" | "laser.shape", o: Out): void {
    if (id === "laser.shape" && this.bendPairs().length) {
      o.why.push({ code: "bends" });
      return;
    }
    const c = this.cut(id === "wire.shape" ? WIRE_TAPER : 0);
    this.freeform(o);
    if (!c) {
      if (!this.free) o.why.push({ code: "sheet-t" });
      return;
    }
    if (c.bad.length) o.found.push({ check: id, faces: c.bad, at: this.f.at[c.bad[0]], v: { faces: c.bad.length, dir: c.d.map((x) => r2(x) + 0).join(" ") } });
  }
  wireCorner(o: Out): void {
    this.freeform(o);
    const c = this.cut(WIRE_TAPER);
    if (!c) return void (o.none = true);
    for (const e of this.f.edges) if (e.conv === -1 && par(unit(sub(e.b, e.a)), c.d)) o.found.push({ check: "wire.corner", faces: [...e.faces], at: mid(e.a, e.b), v: { r: 0, need: this.lim.wireRadius } });
    for (const g of this.f.geom.cyls) if (!g.ext && (g.sweep ?? 0) < 0.95 * TAU && par(g.dir, c.d) && g.r < this.lim.wireRadius - EPS) o.found.push({ check: "wire.corner", faces: [g.face], at: this.f.at[g.face], v: { r: g.r, need: this.lim.wireRadius } });
  }

  /** 3D tisk: díl leží na desce svou nejnižší plochou, staví se po +Z */
  overhang(o: Out): void {
    this.freeform(o, this.free + this.tips.length); // sklon špičky z výtahu neznáme
    const g = this.f.geom;
    const z0 = g.bbox[0][2];
    const put = (face: number, a: number) => {
      if (a < this.lim.printAngle - 0.05) o.found.push({ check: "print.overhang", faces: [face], at: this.f.at[face], v: { a } });
    };
    for (const p of g.planes) if (p.n[2] < -1e-3 && !(p.n[2] < -0.9999 && p.c[2] < z0 + 0.02)) put(p.face, (Math.acos(Math.min(1, -p.n[2])) * 180) / Math.PI);
    for (const c of g.cones) {
      if (!par(c.dir, [0, 0, 1])) continue;
      const grow = c.r1 - c.r0; // osa míří vždy nahoru (větší složka kladná)
      if (c.ext ? grow > 1e-6 : grow < -1e-6) put(c.face, (Math.atan2(c.t1 - c.t0, Math.abs(grow)) * 180) / Math.PI);
    }
  }

  tolerances(o: Out): void {
    const lim = { machining: this.lim.itMachining, wire: this.lim.itWire, laser: this.lim.itLaser, sheet: this.lim.itSheet, print: this.lim.itPrint }[this.tech];
    const seen = new Set<string>();
    let any = false;
    const put = (size: number | null, tol: DimTol | null, text: string, faces: number[], where: string) => {
      any = true;
      const k = `${size === null ? "?" : r2(size)}|${text}`;
      if (seen.has(k)) return;
      seen.add(k);
      if (!tol) return void o.why.push({ code: "tol-size", v: text });
      let grade: number | null = null;
      let w: number | null = null;
      if (tol.kind === "fit") {
        const p = parseFit(tol.code);
        const zs = [p?.hole?.grade, p?.shaft?.grade].filter((x): x is number => x !== undefined);
        if (zs.length) grade = Math.min(...zs);
        if (size !== null && size <= FIT_MAX_SIZE && !tol.code.includes("/")) {
          const d = safe(() => fitDeviations(size, tol.code));
          if (d) w = Math.abs(d.upper - d.lower) / 1000;
        }
      } else {
        w = tol.kind === "sym" ? 2 * tol.v : tol.kind === "dev" ? tol.upper - tol.lower : tol.max - tol.min;
        if (size !== null && size > 0 && size <= FIT_MAX_SIZE) {
          grade = 1;
          for (let g = 1; g <= 18; g++) if (itValue(size, g) <= w * 1000 * 1.0001) grade = g;
          if (itValue(size, 1) > w * 1000) grade = 0;
        }
      }
      if (grade === null) return void o.why.push({ code: "tol-size", v: text });
      if (grade < lim) o.found.push({ check: "tolerance", faces, at: faces.length ? this.f.at[faces[0]] : null, v: { text, size: size ?? 0, it: grade, limit: lim, where, ...(w !== null ? { w } : {}) } });
    };
    for (const m of this.doc.functional ?? []) {
      if (m.kind !== "functional" || !m.tol) continue;
      const f = m.feature ? this.doc.features.find((x) => x.id === m.feature) : undefined;
      const cyl = m.face ? this.cyl.get(m.face.index) : undefined;
      const size = f?.type === "hole" ? holeDrillD(f) : f?.type === "cylinder" ? 2 * f.radius : m.geom?.t === "cyl" ? 2 * m.geom.r : cyl ? 2 * cyl.r : null;
      const faces = m.face ? [m.face.index] : size !== null ? this.f.geom.cyls.filter((c) => Math.abs(2 * c.r - size) < 1e-3 && (f?.type === "hole" ? !c.ext : true)).map((c) => c.face) : [];
      put(size, tolOf(m.tol), m.tol, faces, f?.name ?? (m.face ? `F${m.face.index + 1}` : ""));
    }
    for (const s of this.doc.drawings ?? [])
      for (const a of s.annotations ?? []) {
        const t = dimTolOf(a);
        if (!t || a.type !== "dim" || a.kind === "angle") continue;
        if (!("a" in a) && !("c" in a && "r" in a)) continue;
        const v = !("a" in a) ? (a.kind === "diameter" ? 2 : 1) * a.r : a.kind === "horizontal" ? Math.abs(a.b[0] - a.a[0]) : a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
        const dia = a.kind === "diameter" || /Ø/.test(a.prefix ?? "");
        put(v, t.tol, tolText(t.tol), dia ? this.f.geom.cyls.filter((c) => Math.abs(2 * c.r - v) < 1e-3).map((c) => c.face) : [], s.name ?? "");
      }
    o.none = !any;
  }
}

const AX: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const unit = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** zaokrouhlit nahoru na 0,5 */
const up = (x: number) => Math.ceil(x * 2 - 1e-6) / 2;
const safe = <T,>(f: () => T): T | null => {
  try {
    return f();
  } catch (bug0) {
    noteBug(bug0, "dfm-check.safe");
    return null;
  }
};
const n3 = (x: number) => String(Math.round(x * 1000) / 1000);
export const tolText = (t: DimTol): string => (t.kind === "fit" ? t.code : t.kind === "sym" ? `±${n3(t.v)}` : t.kind === "dev" ? `${t.upper >= 0 ? "+" : ""}${n3(t.upper)}/${t.lower >= 0 ? "+" : ""}${n3(t.lower)}` : `${n3(t.max)}/${n3(t.min)}`);
function tolOf(s: string): DimTol | null {
  if (parseFit(s)) return { kind: "fit", code: s };
  const m = /^±\s*(\d+(?:[.,]\d+)?)$/.exec(s.trim());
  if (m) return { kind: "sym", v: Number(m[1].replace(",", ".")) };
  const p = s.replace(/,/g, ".").match(/[+-−]?\s*\d+(?:\.\d+)?/g)?.map((x) => Number(x.replace("−", "-").replace(/\s/g, "")));
  return p?.length === 2 && p.every(Number.isFinite) ? { kind: "dev", upper: Math.max(...p), lower: Math.min(...p) } : null;
}
