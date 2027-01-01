/**
 * LT28-15 – díly konstrukce trupu: pás potahu nebo přepážky mezi dvěma úhly, zaoblený výřez, úhelníky a desky v místní soustavě
 * povrchu. Každý tvar vznikne jednou (`Shop.part`) a vkládá se mnohokrát; na kruhovém trupu se jen otočí kolem osy X.
 */
import { tr } from "../i18n";
import { pieceMass } from "../mass-model";
import { emptyDoc, type AsmComponent, type CadDoc, type ComponentSource, type Feature, type SketchEntity, type SketchPlane, type Vec3 } from "../types";
import { drill, type Hole } from "./outfit";
import { RAD, type V2, type V3 } from "./craft";

/** vůle mezi díly na tmel [mm] */
export const GLUE = 0.2;
const TAU = 2 * Math.PI;

/** průřez trupu: poloosy Y a Z; úhel `f` se měří od +Y nahoru (u elipsy je to její parametr) */
export class Oval {
  readonly round: boolean;
  readonly girth: number;
  private readonly table: number[] = [0];
  constructor(readonly a: number, readonly b: number) {
    this.round = Math.abs(a - b) < 1e-6;
    const n = 720;
    for (let i = 1; i <= n; i++) this.table.push(this.table[i - 1] + (this.speed(((i - 0.5) * TAU) / n) * TAU) / n);
    this.girth = this.round ? TAU * a : this.table[n];
  }
  /** délka oblouku na jednotku úhlu */
  speed(f: number): number {
    return Math.hypot(this.a * Math.sin(f), this.b * Math.cos(f));
  }
  radius(f: number): number {
    return this.speed(f) ** 3 / (this.a * this.b);
  }
  normal(f: number): V2 {
    const [y, z] = [Math.cos(f) / this.a, Math.sin(f) / this.b];
    const l = Math.hypot(y, z);
    return [y / l, z / l];
  }
  /** bod v hloubce `d` pod povrchem */
  at(f: number, d = 0): V2 {
    const n = this.normal(f);
    return [this.a * Math.cos(f) - d * n[0], this.b * Math.sin(f) - d * n[1]];
  }
  /** úhel v podílu obvodu `u` od +Y */
  angle(u: number): number {
    if (this.round) return u * TAU;
    const k = Math.floor(u);
    const want = (u - k) * this.girth;
    let i = 1;
    while (i < 720 && this.table[i] < want) i++;
    return ((i - 1 + (want - this.table[i - 1]) / (this.table[i] - this.table[i - 1])) * TAU) / 720 + k * TAU;
  }
  /** úhel posunutý po povrchu o `t` mm */
  shift(f: number, t: number): number {
    if (this.round) return f + t / this.a;
    let g = f;
    for (let i = 0; i < 8; i++) g += t / 8 / this.speed(g + t / 16 / this.speed(g));
    return g;
  }
  /** úhel bodu povrchu ve výšce `z` na pravé straně */
  rise(z: number): number {
    return Math.asin(Math.max(-1, Math.min(1, z / this.b)));
  }
  /** polovina šířky ve výšce `z` a hloubce `d` */
  half(z: number, d: number): number {
    return (this.a - d) * Math.sqrt(Math.max(0, 1 - (z / (this.b - d)) ** 2));
  }
}

/** opakovaný díl: jeden zdroj pro všechny výskyty a jeho hmotnost spočtená z rozměrů */
export type Made = { name: string; source: ComponentSource; color: string; kg: number };
export type Put = { pos?: V3; rot?: V3 };
type Draw = { f: Feature[]; vol: number };

export class Pen {
  f: Feature[] = [];
  vol = 0;
  private id(): string {
    return `d${this.f.length + 1}`;
  }
  private add(name: string, body: object): string {
    const id = this.id();
    this.f.push({ id, name, ...body } as Feature);
    return id;
  }
  sketch(plane: SketchPlane, e: object[]): string {
    return this.add(tr("Skica {0}", this.f.filter((x) => x.type === "sketch").length + 1), { type: "sketch", plane, entities: e.map((x, i) => ({ id: `e${i + 1}`, ...x })) as SketchEntity[] });
  }
  extrude(name: string, sketchId: string, distance: number, mode: "new" | "add" | "cut" | "intersect"): this {
    this.add(name, { type: "extrude", sketchId, distance, symmetric: false, reverse: false, mode });
    return this;
  }
  /** přímkové tažení přes řezy; `vol` spočte volající z ploch řezů */
  loft(name: string, ids: string[], vol: number): this {
    this.add(name, { type: "loft", sketchIds: ids, ruled: true, mode: "new" });
    this.vol += vol;
    return this;
  }
  /** obrys v rovině X vytažený o tloušťku `t` */
  slab(name: string, x: number, s: { e: object[]; area: number }, t: number): this {
    const first = !this.f.some((v) => v.type === "extrude");
    this.extrude(name, this.sketch({ kind: "base", name: "YZ", offset: x }, s.e), t, first ? "new" : "add");
    this.vol += s.area * t;
    return this;
  }
  /** kvádr od rohu k rohu */
  box(name: string, a: V3, b: V3): this {
    const lo = a.map((v, i) => Math.min(v, b[i])) as Vec3;
    const size = a.map((v, i) => Math.abs(v - b[i])) as Vec3;
    this.add(name, { type: "box", size, position: lo, centered: false, mode: this.f.length ? "add" : "new" });
    this.vol += size[0] * size[1] * size[2];
    return this;
  }
  /** otvory pro vedení */
  bore(h: Hole[]): this {
    this.f.push(...drill(h));
    return this;
  }
  /** pás průřezu mezi hloubkami `d0` < `d1` a úhly `f0` < `f1`, vytažený po X */
  band(name: string, o: Oval, d: V2, f: V2, x: V2): this {
    const arc = (dep: number, from: number, to: number): object => {
      if (o.round) return { type: "arc", a: o.at(from, dep), b: o.at((from + to) / 2, dep), c: o.at(to, dep) };
      const n = Math.max(6, Math.ceil(Math.abs(to - from) / 0.12));
      return { type: "spline", points: Array.from({ length: n + 1 }, (_, i) => o.at(from + ((to - from) * i) / n, dep)), closed: false, smooth: true };
    };
    const s = this.sketch({ kind: "base", name: "YZ", offset: x[0] }, [
      arc(d[0], f[0], f[1]),
      { type: "line", a: o.at(f[1], d[0]), b: o.at(f[1], d[1]) },
      arc(d[1], f[1], f[0]),
      { type: "line", a: o.at(f[0], d[1]), b: o.at(f[0], d[0]) },
    ]);
    const mid = (d[0] + d[1]) / 2;
    const len = o.round ? (o.a - mid) * (f[1] - f[0]) : Array.from({ length: 40 }, (_, i) => f[0] + ((i + 0.5) * (f[1] - f[0])) / 40).reduce((v, g) => v + (o.speed(g) * (1 - mid / o.radius(g)) * (f[1] - f[0])) / 40, 0);
    this.extrude(name, s, x[1] - x[0], this.f.length > 1 ? "add" : "new");
    this.vol += len * (d[1] - d[0]) * (x[1] - x[0]);
    return this;
  }
  /** zaoblené obdélníky kolmo k povrchu v úhlu `f`: `cut` je odečte, `intersect` z dílu nechá jen je; střed x, šířka po X, výška po obvodu */
  windows(name: string, o: Oval, f: number, r: readonly { x: number; w: number; h: number; r: number }[], mode: "cut" | "intersect", thick: number, deep = 200): this {
    const n = o.normal(f);
    const p = o.at(f, -60);
    const e = r.flatMap(({ x, w, h, r: q }) => round(x, w, h, q));
    const s = this.sketch({ kind: "custom", origin: [0, p[0], p[1]], normal: [0, -n[0], -n[1]], xDir: [1, 0, 0] }, e);
    this.extrude(name, s, deep, mode);
    const area = r.reduce((v, q) => v + q.w * q.h - (4 - Math.PI) * q.r ** 2, 0);
    this.vol = mode === "cut" ? this.vol - area * thick : area * thick;
    return this;
  }
  profile(name: string, pts: V2[], x: V2): this {
    const s = this.sketch({ kind: "base", name: "YZ", offset: x[0] }, [{ type: "polyline", points: pts, closed: true }]);
    this.extrude(name, s, x[1] - x[0], "new");
    this.vol += Math.abs(pts.reduce((v, q, i) => { const w = pts[(i + 1) % pts.length]; return v + q[0] * w[1] - w[0] * q[1]; }, 0) / 2) * (x[1] - x[0]);
    return this;
  }
}

function round(x: number, w: number, h: number, r: number): object[] {
  const [a, b] = [w / 2, h / 2];
  const q = r * (1 - Math.SQRT1_2);
  const P = (u: number, v: number): V2 => [x + u, v];
  return [
    { type: "line", a: P(-a + r, -b), b: P(a - r, -b) }, { type: "arc", a: P(a - r, -b), b: P(a - q, -b + q), c: P(a, -b + r) },
    { type: "line", a: P(a, -b + r), b: P(a, b - r) }, { type: "arc", a: P(a, b - r), b: P(a - q, b - q), c: P(a - r, b) },
    { type: "line", a: P(a - r, b), b: P(-a + r, b) }, { type: "arc", a: P(-a + r, b), b: P(-a + q, b - q), c: P(-a, b - r) },
    { type: "line", a: P(-a, b - r), b: P(-a, -b + r) }, { type: "arc", a: P(-a, -b + r), b: P(-a + q, -b + q), c: P(-a + r, -b) },
  ];
}

const key = (v: unknown): string => JSON.stringify(v, (_, x) => (typeof x === "number" ? Math.round(x * 1e4) / 1e4 : x));

/** dílna: stejné zadání vrátí týž díl, takže se v paměti, v kusovníku i v jádře opakuje jediný tvar */
export class Shop {
  private readonly made = new Map<string, Made>();
  constructor(readonly material: string, readonly group: string) {}
  part(name: string, spec: unknown, color: string, draw: () => Draw, o: { kg?: number; material?: string } = {}): Made {
    const k = `${name}|${key(spec)}`;
    let m = this.made.get(k);
    if (!m) {
      const { f, vol } = draw();
      const doc: CadDoc = { ...emptyDoc(name), kind: "part", features: f, material: o.material ?? this.material, color, ...(o.kg ? { massEach: o.kg } : {}) };
      m = { name, source: { kind: "part", doc }, color, kg: o.kg ?? pieceMass(doc, vol) ?? 0 };
      this.made.set(k, m);
    }
    return m;
  }
  get shapes(): number {
    return this.made.size;
  }
}

/** obsah podsestavy; stejná podsestava se vkládá jako jeden zdroj */
export class Rack {
  readonly list: AsmComponent[] = [];
  kg = 0;
  pieces = 0;
  constructor(readonly name: string, private readonly group: string) {}
  put(m: Made | Unit, at: Put = {}): void {
    this.list.push({ id: `k${this.list.length + 1}`, name: m.name, source: m.source, placement: { position: [...(at.pos ?? [0, 0, 0])] as Vec3, rotation: [...(at.rot ?? [0, 0, 0])] as Vec3 }, fixed: true, group: this.group, ...("pieces" in m ? {} : { color: m.color }) });
    this.kg += m.kg;
    this.pieces += "pieces" in m ? m.pieces : 1;
  }
  unit(): Unit {
    const doc: CadDoc = { ...emptyDoc(this.name), kind: "assembly", components: this.list };
    return { name: this.name, source: { kind: "asm", doc }, kg: this.kg, pieces: this.pieces };
  }
}
export type Unit = { name: string; source: ComponentSource; kg: number; pieces: number };
export const deg = (f: number): number => f / RAD;
