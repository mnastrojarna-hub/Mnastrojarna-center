/**
 * LT28-12 – výbava draku na celé letadlo: motory rozkreslené podle zadaného oběhu, dva hydraulické okruhy od rozvodu v trupu
 * k válcům kormidel, elektřina a pilotní kabina. Díly jsou zjednodušené tvary na místě; každý nese svou hmotnost.
 *
 * Kde vedení prochází potahem nebo žebrem, vrátí se i otvor pro ten díl (`holes`), takže se nic nekříží.
 */
import { tr } from "../i18n";
import { emptyDoc, type CadDoc, type Feature, type SketchEntity, type Vec3 } from "../types";
import { cutAt, nameOf, ringAt, spanOf, stations, type Body, type Craft, type Cut, type Pod, type Surf, type V3 } from "./craft";
import { DUCT, lerp, pieces, rearOf, rootReach } from "./solids";

export type Part = { name: string; f: Feature[]; group: "engine" | "sys" | "cabin"; kg: number; color: string; material?: string; at?: { position: Vec3; rotation?: Vec3 } };
/** kulatý otvor pro vedení */
export type Hole = { a: V3; b: V3; r: number; /** těleso dílu; bez něj to jediné */ body?: string };
export type Outfit = { parts: Part[]; holes: { body: Hole[]; surf: Record<string, Hole[]>; /** celé úseky vedení ploch: otvory si z nich udělá každé žebro kostry (osa, r = poloměr otvoru) */ runs: Record<string, Hole[]> }; /** co se nenakreslilo a proč */ notes: string[] };

const STEEL = 7.85e-6;
const OIL = 0.85e-6;
const no = (t: string): never => {
  throw new Error(tr("drak: {0}", t));
};
const len = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const on = (a: V3, b: V3, d: number): V3 => {
  const L = len(a, b) || 1;
  return a.map((v, i) => v + ((b[i] - v) * d) / L) as V3;
};

class Shape {
  f: Feature[] = [];
  private add(name: string, body: object): string {
    const id = `d${this.f.length + 1}`;
    this.f.push({ id, name, mode: this.f.some((x) => x.type !== "sketch") ? "add" : "new", ...body } as unknown as Feature);
    return id;
  }
  rod(name: string, a: V3, b: V3, r: number, cut = false): this {
    this.add(name, { type: "cylinder", radius: r, height: len(a, b), position: a, axis: "X", dirDef: { kind: "vector", v: b.map((v, i) => v - a[i]) }, ...(cut ? { mode: "cut" } : {}) });
    return this;
  }
  ball(name: string, p: V3, r: number): this {
    this.add(name, { type: "sphere", radius: r, position: p });
    return this;
  }
  box(name: string, p: V3, size: V3): this {
    this.add(name, { type: "box", size, position: p, centered: true });
    return this;
  }
  /** rotační těleso kolem osy X z bodů [x, r] */
  turn(name: string, points: [number, number][]): this {
    const s = this.sketch("XY", 0, points);
    this.add(name, { type: "revolve", sketchId: s, angle: 360, axis: "x" });
    return this;
  }
  sketch(plane: "XY", offset: number, points: [number, number][]): string {
    const e = [{ id: "e1", type: "polyline", points, closed: true }] as unknown as SketchEntity[];
    const id = `d${this.f.length + 1}`;
    this.f.push({ id, name: tr("Skica {0}", this.f.filter((x) => x.type === "sketch").length + 1), type: "sketch", plane: { kind: "base", name: plane, offset }, entities: e } as Feature);
    return id;
  }
  loft(name: string, ids: string[]): this {
    this.add(name, { type: "loft", sketchIds: ids, ruled: true });
    return this;
  }
}
/** otvory vyříznuté do hotového dílu */
export function drill(holes: readonly Hole[], name = tr("Průchod vedení")): Feature[] {
  return holes.map((h, i) => ({ id: `p${i + 1}`, name: `${name} ${i + 1}`, type: "cylinder", radius: h.r, height: len(h.a, h.b), position: h.a, axis: "X", dirDef: { kind: "vector", v: h.b.map((v, k) => v - h.a[k]) }, mode: "cut", ...(h.body ? { body: h.body } : {}) }) as unknown as Feature);
}
export const docOf = (p: Part, material: string): CadDoc => ({ ...emptyDoc(p.name), kind: "part", features: p.f, material: p.material ?? material, massEach: p.kg, color: p.color });

// ── motory

const BLADES = 20;
const radii = (p: Pod) => {
  const tip = (lerp(DUCT, 0.2) * p.d) / 2 - 0.006 * p.d;
  return { R: p.d / 2, tip, hub: 0.3 * tip };
};
/** největší průtok, který projde dmychadlem gondoly na zemi [kg/s]: 215 kg/s na m² je axiální Mach asi 0,65 */
export const podFlow = (p: Pod): number => {
  const { tip, hub } = radii(p);
  return (215 * Math.PI * (tip ** 2 - hub ** 2)) / 1e6;
};
/** rozdělení zadané hmotnosti motoru na celky; odhad z běžného dvouproudového motoru, součet je 1 */
const SHARE = { disk: 0.08, blades: 0.1, low: 0.2, high: 0.2, burner: 0.07, core: 0.24, cone: 0.02, gear: 0.09 };

function engineParts(p: Pod, y: number): Part[] {
  const { R, tip, hub } = radii(p);
  const L = p.len;
  const at = { position: [p.at[0], y, p.at[2]] as Vec3 };
  const one = (name: string, f: Feature[], share: number, color: string, rotation?: Vec3): Part => ({ name, f, group: "engine", kg: p.engine * share, color, material: "ocel", at: rotation ? { ...at, rotation } : at });
  const rs = 0.1 * R;
  const g = 0.01 * R;
  const X = (pts: [number, number][]): [number, number][] => pts.map(([x, r]) => [x * L, r]);
  const blade = new Shape();
  const ids = [hub + 1, (hub + tip) / 2, tip].map((r) => {
    const k = (r - hub) / (tip - hub);
    const c = (0.115 + 0.05 * k) * tip;
    const a = Math.atan(1.35 * (r / tip));
    const t = (0.09 - 0.06 * k) * c;
    const flat: [number, number][] = [[-0.5, 0], [-0.2, 0.5], [0.15, 0.45], [0.5, 0], [0.15, -0.25], [-0.2, -0.3]];
    return blade.sketch("XY", r, flat.map(([u, v]) => [0.2 * L + u * c * Math.cos(a) - v * t * Math.sin(a), u * c * Math.sin(a) + v * t * Math.cos(a)]));
  });
  blade.loft(tr("List"), ids);
  return [
    one(tr("Motor {0}: kužel a disk dmychadla", p.id), new Shape().turn(tr("Kužel a disk"), X([[0.06, 0], [0.09, 0.45 * hub], [0.14, 0.92 * hub], [0.155, hub], [0.25, hub], [0.25, 0]])).f, SHARE.disk, "#3c4046"),
    ...Array.from({ length: BLADES }, (_, i) => one(tr("Motor {0}: lopatka dmychadla", p.id), blade.f, SHARE.blades / BLADES, "#aab4bf", [(360 * i) / BLADES, 0, 0])),
    one(tr("Motor {0}: nízkotlaký hřídel s turbínou", p.id), new Shape().turn(tr("Hřídel a disky"), X([[0.252, 0], [0.252, rs], [0.77, rs], [0.77, 0.3 * R], [0.795, 0.3 * R], [0.795, 0.15 * R], [0.805, 0.15 * R], [0.805, 0.31 * R], [0.83, 0.31 * R], [0.83, 0]])).f, SHARE.low, "#8796a5"),
    one(tr("Motor {0}: vysokotlaký rotor", p.id), new Shape().turn(tr("Kompresor a turbína"), X([[0.33, rs + g], [0.33, 0.3 * R], [0.52, 0.24 * R], [0.52, 0.15 * R], [0.67, 0.15 * R], [0.67, 0.31 * R], [0.71, 0.31 * R], [0.71, rs + g]])).f, SHARE.high, "#5f7186"),
    one(tr("Motor {0}: spalovací komora", p.id), new Shape().turn(tr("Prstenec"), X([[0.55, 0.19 * R], [0.55, 0.33 * R], [0.57, 0.36 * R], [0.64, 0.36 * R], [0.64, 0.19 * R]])).f, SHARE.burner, "#b5651d"),
    one(tr("Motor {0}: skříň jádra", p.id), new Shape().turn(tr("Plášť jádra"), X([[0.29, 0.37 * R], [0.29, 0.39 * R], [0.34, 0.42 * R], [0.72, 0.42 * R], [0.98, 0.34 * R], [0.98, 0.32 * R], [0.72, 0.4 * R], [0.34, 0.4 * R]])).f, SHARE.core, "#6c6d6f"),
    one(tr("Motor {0}: výstupní kužel", p.id), new Shape().turn(tr("Kužel"), X([[0.84, 0], [0.84, 0.24 * R], [0.9, 0.2 * R], [1.06, 0.03 * R], [1.06, 0]])).f, SHARE.cone, "#3c4046"),
    one(tr("Motor {0}: hydraulické čerpadlo a generátor", p.id), new Shape().box(tr("Skříň pohonů"), [0.5 * L, 0, -0.475 * R], [0.12 * L, 0.24 * R, 0.09 * R]).rod(tr("Čerpadlo"), [0.56 * L - 1, -0.06 * R, -0.475 * R], [0.61 * L, -0.06 * R, -0.475 * R], 0.04 * R).rod(tr("Generátor"), [0.56 * L - 1, 0.055 * R, -0.475 * R], [0.63 * L, 0.055 * R, -0.475 * R], 0.045 * R).f, SHARE.gear, "#c98a1b"),
  ];
}

// ── hydraulika

/** bod uvnitř plochy v podílu tětivy `u`, v půli tloušťky; `m` = strana */
const mid = (f: Surf, c: Cut, u: number, m: 1 | -1): V3 => {
  const [a, b] = [c.p(u, true), c.p(u, false)];
  const [x, n] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return f.kind === "vtail" ? [c.le[0] + x, c.le[1] + n, c.le[2]] : [c.le[0] + x, m * c.le[1], c.le[2] + n];
};
const thick = (c: Cut, u: number) => c.p(u, true)[1] - c.p(u, false)[1];
/** je bod v trupu aspoň `gap` od potahu? */
const inside = (b: Body, p: V3, gap: number): boolean => {
  if (p[0] < b.rings[0].x + gap || p[0] > b.rings[b.rings.length - 1].x - gap) return false;
  const r = ringAt(b, p[0]);
  const [w, h] = [r.w / 2 - b.skin - gap, r.h / 2 - b.skin - gap];
  return w > 0 && h > 0 && (p[1] / w) ** 2 + ((p[2] - r.z) / h) ** 2 < 1;
};
type Line = { f: Surf; m: 1 | -1; id: 0 | 1; /** vstup do plochy a body dál */ pts: V3[] };

function hydraulics(c: Craft, out: Outfit): void {
  const b = c.body;
  const big = b ? Math.max(...b.rings.map((r) => r.w)) : 0;
  const d = Math.max(4, Math.min(40, big / 145));
  const r = d / 2;
  const a = 5.5 * d;
  const LET = ["A", "B"];
  const skip = (f: Surf, why: string) => void out.notes.push(tr("vedení do plochy „{0}“ se nenakreslilo: {1}", { wing: tr("Křídlo"), htail: tr("Vodorovná ocasní plocha"), vtail: tr("Svislá ocasní plocha") }[f.kind], why));
  const lines: Line[] = [];
  for (const f of c.surfs) {
    const sts = stations(c, f);
    const L = spanOf(f);
    const mine = c.ctrls.filter((x) => x.on === f.kind);
    if (!mine.length) continue;
    // válce: uprostřed pohyblivé části, těsně před její osou
    for (const x of mine) {
      const s = ((x.from + x.to) / 200) * L;
      const q = cutAt(sts, s);
      const u1 = rearOf(q, x.depth) - (2.5 * f.skin + 12) / q.chord - 0.012;
      const l = Math.min(0.075 * q.chord, 450);
      const u0 = u1 - l / q.chord;
      const R = Math.min(0.24 * Math.min(thick(q, u0), thick(q, u1)) - f.skin, 0.28 * l);
      if (R < 3) {
        out.notes.push(tr("válec pro „{0}“ se do tloušťky plochy nevejde", nameOf(x.id)));
        continue;
      }
      for (const m of (f.kind === "vtail" ? [1] : [1, -1]) as (1 | -1)[]) {
        const [p, e] = [mid(f, q, u0, m), mid(f, q, u1, m)];
        const nm = nameOf(x.id);
        out.parts.push({ name: tr("Hydraulický válec: {0}", f.kind === "vtail" ? nm : m > 0 ? tr("{0} – pravá strana", nm) : tr("{0} – levá strana", nm)), f: new Shape().rod(tr("Těleso válce"), p, on(p, e, 0.72 * l), R).rod(tr("Pístnice"), on(p, e, 0.72 * l - 1), e, 0.45 * R).f, group: "sys", kg: 0.62 * Math.PI * R * R * l * STEEL, color: "#2f6fb0", material: "ocel" });
      }
    }
    if (!b) {
      skip(f, tr("letadlo nemá trup, kde by byl rozvod"));
      continue;
    }
    const need = (s: number) => pieces(c, f).filter((p) => p.ctrl && s >= p.s0 - 1e-6 && s <= p.s1 + 1e-6).map((p) => rearOf(cutAt(sts, s, p.seg), p.ctrl!.depth));
    const back = Math.min(...mine.flatMap((x) => [x.from, (x.from + x.to) / 2, x.to].flatMap((t) => need((t / 100) * L))), 1);
    const end = Math.max(...mine.map((x) => ((x.from + x.to) / 200) * L));
    // vstup: za kořenem, kde už plocha není v trupu
    let s0 = 0;
    if (f.kind === "wing") while (s0 < 0.4 * L && inside(b, mid(f, cutAt(sts, s0), back - 0.2, 1), -5 * d)) s0 += L / 400;
    else s0 = (rootReach(c, f) + 0.03) * L;
    const made: Line[] = [];
    let why = "";
    for (const id of [0, 1] as const) {
      const u = back - (id ? 0.15 : 0.23);
      const marks = [s0, ...sts.slice(1, -1).map((s) => s.s).filter((s) => s > s0 + 1 && s < end - 1), end];
      for (const s of marks) {
        const t = thick(cutAt(sts, s), u);
        if (t < (f.kind === "vtail" ? 4.6 : 2) * d + 2 * f.skin) why = tr("plocha je na vedení tenká");
      }
      for (const m of (f.kind === "vtail" ? [1] : [1, -1]) as (1 | -1)[]) made.push({ f, m, id, pts: marks.map((s): V3 => {
        const p = mid(f, cutAt(sts, s), u, m);
        return f.kind === "vtail" ? [p[0], p[1] + (id ? -1.2 : 1.2) * d, p[2]] : p;
      }) });
    }
    if (why) skip(f, why);
    else lines.push(...made);
  }
  if (!b || !lines.length) return;

  // rozvodné kostky v trupu: u křídla a u ocasu, mezi nimi hlavní vedení; u svislé plochy odbočka
  const find = (k: Surf["kind"], id: 0 | 1) => lines.find((l) => l.f.kind === k && l.id === id);
  const drop = (k: Surf["kind"], why: string) => {
    const f = c.surfs.find((s) => s.kind === k)!;
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].f === f) lines.splice(i, 1);
    skip(f, why);
  };
  const box = (k: "wing" | "htail", id: 0 | 1): { p: V3; lo: number; hi: number } | null => {
    const q = find(k, id)?.pts[0];
    if (!q) return null;
    // vedení A běží nad vedením B; u ocasu přichází B pod kostkou A
    return { p: [q[0], 0, q[2]], lo: k === "htail" && id ? 0.9 * a : 0.3 * a, hi: id ? 0.3 * a : 0.9 * a };
  };
  const ok = (k: "wing" | "htail") => ([0, 1] as const).every((id) => {
    const q = box(k, id);
    return !q || [-1, 1].every((s) => [q.p[2] - q.lo, q.p[2] + q.hi].every((z) => inside(b, [q.p[0], s * a, z], 5)));
  });
  for (const k of ["wing", "htail"] as const) if (find(k, 0) && !ok(k)) drop(k, tr("rozvod se do trupu v tom místě nevejde"));
  const hole = (k: string, h: Hole) => void (out.holes.surf[k] ??= []).push(h);
  const pipe = (name: string, pts: V3[], id: 0 | 1, extra = 0) => {
    const s = new Shape();
    let L = 0;
    pts.slice(1).forEach((q, i) => {
      if (i) s.ball(tr("Koleno {0}", i), pts[i], 1.3 * r);
      s.rod(tr("Trubka {0}", i + 1), pts[i], q, r);
      L += len(pts[i], q);
    });
    // trubka se stěnou 6 % průměru plná oleje
    const t = 0.06 * d;
    out.parts.push({ name, f: s.f, group: "sys", kg: L * (Math.PI * (d - t) * t * STEEL + (Math.PI / 4) * (d - 2 * t) ** 2 * OIL) + extra, color: id ? "#1f8a4c" : "#2f6fb0", material: "ocel" });
  };
  const block = (name: string, p: V3, size: V3, id: 0 | 1, features?: Feature[]) => void out.parts.push({ name, f: features ?? new Shape().box(tr("Kostka"), p, size).f, group: "sys", kg: 0.35 * size[0] * size[1] * size[2] * 2.7e-6, color: id ? "#1f8a4c" : "#2f6fb0" });
  const where = (f: Surf, m: number) => (f.kind === "wing" ? (m > 0 ? tr("pravé křídlo") : tr("levé křídlo")) : f.kind === "htail" ? (m > 0 ? tr("pravá výškovka") : tr("levá výškovka")) : tr("směrovka"));
  const HOLE = r + Math.max(3, 0.5 * d);
  const fin = [0, 1].map((id) => find("vtail", id as 0 | 1));
  const main: [V3, V3][] = [];
  for (const id of [0, 1] as const) {
    const [w, t] = [box("wing", id), box("htail", id)];
    for (const [k, q] of [["wing", w], ["htail", t]] as const) {
      if (!q) continue;
      const size: V3 = [0.5 * a, 2 * a, q.lo + q.hi];
      block(tr("Rozvod okruhu {0}: {1}", LET[id], k === "wing" ? tr("křídlo") : tr("ocas")), [q.p[0], 0, q.p[2] + (q.hi - q.lo) / 2], size, id);
    }
    const side = id ? -0.65 * a : 0.65 * a;
    if (w && t) {
      const p: V3 = [w.p[0] + 0.25 * a, side, w.p[2] + (id ? 0 : 0.6 * a)];
      const q: V3 = [t.p[0] - 0.25 * a, side, t.p[2] + (id ? -0.6 * a : 0.6 * a)];
      if (q[0] - p[0] > 6 * a && [0, 0.25, 0.5, 0.75, 1].every((u) => inside(b, p.map((v, i) => v + (q[i] - v) * u) as V3, d))) main[id] = [p, q];
    }
  }
  if (find("htail", 0) && (!main[0] || !main[1])) {
    out.notes.push(tr("hlavní vedení od křídla k ocasu se nenakreslilo: v trupu pro něj není přímá cesta"));
    main.length = 0;
  }
  const slack = 1 + 0.15 * r;
  for (const id of [0, 1] as const) {
    const run = main[id];
    const v = fin[id];
    const name = tr("Hlavní vedení okruhu {0}", LET[id]);
    const gap = (x: number): V3 => {
      const [p, q] = run;
      return p.map((t, i) => t + ((q[i] - t) * (x - p[0])) / (q[0] - p[0])) as V3;
    };
    if (v && run && v.pts[0][0] > run[0][0] + a && v.pts[0][0] < run[1][0] - a) {
      const x = v.pts[0][0];
      const tee = gap(x);
      const y = v.pts[0][1];
      const size: V3 = [0.5 * a, 1.15 * a, 0.5 * a];
      block(tr("Odbočka okruhu {0}: směrovka", LET[id]), [x, Math.sign(tee[1]) * 0.7 * a, tee[2]], size, id);
      pipe(name, [gap(run[0][0] + slack), gap(x - 0.25 * a - slack)], id);
      pipe(name, [gap(x + 0.25 * a + slack), gap(run[1][0] - slack)], id);
      v.pts.unshift([x, y, tee[2] + 0.25 * a + slack]);
    } else {
      if (run) pipe(name, [gap(run[0][0] + slack), gap(run[1][0] - slack)], id);
      if (v) {
        if (!id) skip(v.f, tr("hlavní vedení pod ní neprochází"));
        lines.splice(lines.indexOf(v), 1);
      }
    }
  }
  for (const l of lines) {
    if (l.f.kind !== "vtail") l.pts.unshift([l.pts[0][0], l.m * (a + 1), l.pts[0][2]]);
    pipe(tr("Vedení okruhu {0}: {1}", LET[l.id], where(l.f, l.m)), l.pts, l.id);
    l.pts.slice(1).forEach((q, i) => {
      const p = l.pts[i];
      (out.holes.runs[`${l.f.kind}${l.m}`] ??= []).push({ a: p, b: q, r: HOLE });
      if (!i) {
        // potah trupu: jen krátký kus kolem místa, kde ho vedení protne
        let t = 0;
        while (t < 1 && inside(b, p.map((v, k) => v + (q[k] - v) * t) as V3, 0)) t += 0.002;
        const at = t * len(p, q);
        const w = 4 * HOLE + 2 * b.skin;
        if (t < 1) out.holes.body.push({ a: on(p, q, at - w), b: on(p, q, at + w), r: r + Math.max(3, 0.3 * d) });
      }
      // žebra: každý úsek plochy je samostatné těleso, otvor patří tomu, na jehož konci je
      const k = l.f.kind === "vtail" ? 2 : 1;
      const lo = Math.abs(p[k]) - l.f.at[k];
      const hi = Math.abs(q[k]) - l.f.at[k];
      const reach = rootReach(c, l.f) * spanOf(l.f) + HOLE + 4 * l.f.skin;
      pieces(c, l.f).forEach((e, j) => [e.s0, e.s1].forEach((s) => {
        // u kořene otvor sahá od trupu až za první stěnu; kořen křídla je odříznutý trupem a stěnu nemá
        const root = !j && s === e.s0;
        if (root && (i || l.f.kind === "wing")) return;
        // krátký první úsek: otvor od kořene prošel i jeho druhou stěnou
        if (!j && !root && l.f.kind !== "wing" && reach > e.s1 - l.f.skin) return;
        const at = ((root ? Math.max(s, lo + 0.5 * (hi - lo)) : s) - lo) / (hi - lo);
        if (at < (i ? 1e-6 : 0) || at > 1 + 1e-9) return;
        // kolmo na žebro: kruhové hrany projdou STEPem přesně, šikmé (elipsy) ne
        const c0 = on(p, q, at * len(p, q));
        const along = (d: number): V3 => c0.map((v, n) => v + (n === k ? (k === 1 ? l.m : 1) * d : 0)) as V3;
        const w = l.f.skin + 2;
        const past = root ? Math.min(hi, reach) - (lo + at * (hi - lo)) : w;
        hole(`${l.f.kind}${l.m}`, { a: along(root ? -0.5 * (hi - lo) : -w), b: along(past), r: HOLE, body: tr("Úsek {0}", j + 1) });
      }));
    });
  }
  // nádrže a akumulátory u rozvodu křídla
  for (const id of [0, 1] as const) {
    const w = box("wing", id);
    if (!w) continue;
    const R = 0.42 * a;
    const z = w.p[2] + w.hi + 1;
    const h = 1.9 * a;
    const y = id ? -0.5 * a : 0;
    if (inside(b, [w.p[0], Math.abs(y) + R, z + h], 5)) out.parts.push({ name: tr("Nádrž oleje okruhu {0}", LET[id]), f: new Shape().rod(tr("Nádrž"), [w.p[0], y, z], [w.p[0], y, z + h], R).f, group: "sys", kg: Math.PI * R * R * h * OIL * 0.8 + 2 * Math.PI * R * h * 1.5 * 2.7e-6, color: "#c9d1da" });
    const ax = w.p[0] + (id ? 1 : -1) * (0.25 * a + 1);
    const ay = id ? 0.5 * a : 0;
    const e: V3 = [ax + (id ? 1 : -1) * 2.6 * a, ay, w.p[2]];
    if (inside(b, [e[0], Math.abs(ay) + 0.28 * a, e[2] - 0.28 * a], 5)) out.parts.push({ name: tr("Akumulátor okruhu {0}", LET[id]), f: new Shape().rod(tr("Nádoba"), [ax, ay, w.p[2]], e, 0.28 * a).f, group: "sys", kg: 2 * Math.PI * 0.28 * a * 2.6 * a * 0.035 * a * STEEL, color: "#b3261e", material: "ocel" });
  }
}

// ── kabina a elektřina

const DECK = { len: 2500, thick: 40, side: 850, head: 1500 };
/** podlaha kabiny: nejblíž k přídi, kde se vejdou dva sedící lidé; null = trup je malý */
function deck(b: Body): { x0: number; z: number; w: number } | null {
  const end = b.rings[b.rings.length - 1].x;
  const H = Math.max(...b.rings.map((r) => r.h));
  for (const low of [0.12, 0.18, 0.24, 0.3]) for (let x0 = b.rings[0].x + 100; x0 + DECK.len + 400 < 0.5 * end; x0 += 50) {
    const z = ringAt(b, x0).z - low * H;
    if (![x0, x0 + DECK.len].every((x) => inside(b, [x, DECK.side, z - DECK.thick], 20) && inside(b, [x, 0.75 * DECK.side, z + DECK.head], 20))) continue;
    let w = DECK.side;
    while ([x0, x0 + DECK.len].every((x) => inside(b, [x, w + 20, z - DECK.thick], 20) && inside(b, [x, w + 20, z + 900], 20)) && w < 1500) w += 10;
    return { x0, z, w };
  }
  return null;
}
function cabin(c: Craft, out: Outfit): void {
  const q = c.body && deck(c.body);
  if (!q) return no(tr("pilotní kabina pro dva se do trupu nevejde; potřebuje asi {0} m na šířku a {1} m na výšku", "2,4", "2,4"));
  const { x0, z, w } = q;
  const put = (name: string, f: Feature[], kg: number, color: string) => void out.parts.push({ name, f, group: "cabin", kg, color });
  put(tr("Podlaha kabiny"), new Shape().box(tr("Deska"), [x0 + DECK.len / 2, 0, z - DECK.thick / 2], [DECK.len, 2 * w, DECK.thick]).f, (DECK.len * 2 * w * 1e-6) * 9, "#9aa3ad");
  const panel = new Shape().box(tr("Deska přístrojů"), [x0 + 130, 0, z + 620], [60, 2 * (w - 60), 420]).box(tr("Noha desky"), [x0 + 130, 0, z + 206], [60, 300, 410]);
  const step = (2 * (w - 60)) / 9;
  for (let i = 0; i < 8; i++) for (const h of [520, 720]) panel.rod(tr("Přístroj {0}", 2 * i + (h > 600 ? 1 : 2)), [x0 + 159, (i - 3.5) * step, z + h], [x0 + 172, (i - 3.5) * step, z + h], Math.min(80, 0.42 * step));
  put(tr("Přístrojová deska"), panel.f, 70, "#272425");
  put(tr("Střední panel s pákami motorů"), new Shape().box(tr("Skříň"), [x0 + 750, 0, z + 231], [900, 260, 460]).box(tr("Páka 1"), [x0 + 700, -40, z + 540], [25, 25, 160]).box(tr("Páka 2"), [x0 + 700, 40, z + 540], [25, 25, 160]).f, 55, "#3c4046");
  for (const m of [1, -1] as const) {
    const y = m * 520;
    const nm = m > 0 ? tr("vpravo") : tr("vlevo");
    put(tr("Sedadlo pilota {0}", nm), new Shape().box(tr("Podstavec"), [x0 + 1450, y, z + 151], [360, 300, 300]).box(tr("Sedák"), [x0 + 1420, y, z + 350], [520, 500, 100]).box(tr("Opěradlo"), [x0 + 1720, y, z + 750], [120, 500, 900]).f, 38, "#5b6776");
    put(tr("Řízení {0}", nm), new Shape().rod(tr("Sloupek"), [x0 + 760, y, z + 1], [x0 + 760, y, z + 620], 28).box(tr("Volant"), [x0 + 760, y, z + 640], [50, 340, 60]).f, 14, "#272425");
  }
  // elektřina pod podlahou
  const box = (name: string, x: number, y: number, s: V3, kg: number, color: string) => {
    const p: V3 = [x, y, z - DECK.thick - 2 - s[2] / 2];
    if (c.systems && [-1, 1].every((i) => inside(c.body!, [x + (i * s[0]) / 2, Math.abs(y) + s[1] / 2, p[2] - s[2] / 2], 10))) out.parts.push({ name, f: new Shape().box(tr("Skříň"), p, s).f, group: "sys", kg, color });
    else if (c.systems) out.notes.push(tr("„{0}“ se pod podlahu kabiny nevejde", name));
  };
  box(tr("Baterie 1"), x0 + 1000, 250, [400, 300, 260], 42, "#c98a1b");
  box(tr("Baterie 2"), x0 + 1000, -250, [400, 300, 260], 42, "#c98a1b");
  box(tr("Rozvaděč elektřiny"), x0 + 1650, 0, [500, 700, 350], 95, "#c98a1b");
  box(tr("Elektronika řízení"), x0 + 2200, 0, [450, 800, 380], 130, "#c98a1b");
}

export function outfit(c: Craft): Outfit {
  const out: Outfit = { parts: [], holes: { body: [], surf: {}, runs: {} }, notes: [] };
  if (c.engines) for (const p of c.pods.filter((q) => q.engine > 0 && !q.asm)) for (const y of p.at[1] ? [p.at[1], -p.at[1]] : [0]) out.parts.push(...engineParts(p, y));
  if (c.systems) hydraulics(c, out);
  if (c.cabin) cabin(c, out);
  return out;
}
