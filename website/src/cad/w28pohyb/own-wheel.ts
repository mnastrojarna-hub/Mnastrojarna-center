/**
 * KT28-18: kolo řetězu nebo řemenu, které nevzniklo z tabulky ozubení (vlastní model, STEP). Osa, střed a průměr se čtou z válcových
 * ploch dílu, zuby řetězového kola z lůžek válečků na roztečné kružnici; co z tvaru poznat nejde, zadá uživatel (d, z, mezera).
 */
import { apply3 } from "../assembly";
import { nf } from "../gears/common";
import { beltInfo, CHAINS } from "../gears/tables";
import { tr } from "../i18n";
import { vGroove } from "../library/gears";
import type { FaceRow } from "../mates";
import { dot, invertPose, poseOf, sub, unit } from "../mates-kin";
import type { AsmComponent, ChainWheel, Vec3 } from "../types";
import { backOf, beltLabel, type BeltType } from "./smooth-belt";

export type DriveType = { chain: string } | { belt: string } | BeltType;
export type OwnSpec = NonNullable<ChainWheel["own"]>;
export type Wheel = ChainWheel & { kind: "chain" | "belt"; label: string; pitch: number; rows: number; w: number; name: string; /** co se z tvaru odvodilo a nač dát pozor */ note?: string };

const TAU = 2 * Math.PI;
const DEG = 180 / Math.PI;
const mm = (v: number) => nf(v, 3);
const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

type Cyl = { face: number; o: Vec3; r: number; lo: number; hi: number };

/** `rows` = plochy komponenty ve světových souřadnicích (compFaces); výsledek v souřadnicích komponenty jako `chainWheel` */
export function ownWheel(c: AsmComponent, type: DriveType, own: OwnSpec | undefined, rows: readonly FaceRow[], idler?: { out: boolean }): Wheel {
  const inv = invertPose(poseOf(c.placement));
  const all = rows.filter((r) => r.kind === "cylinder" && !r.cone && !r.turned && r.radius).map((r) => ({ face: r.face, o: apply3(inv.R, r.origin).map((v, i) => v + inv.p[i]) as Vec3, n: unit(apply3(inv.R, r.normal)), r: r.radius!, h: (r.length ?? 0) / 2 }));
  if (!all.length) throw new Error(tr("kolo „{0}“ nemá válcovou plochu – není z čeho poznat osu kola; přidej věnec nebo díru", c.name));
  const big = all.reduce((a, b) => (b.r > a.r + 1e-6 || (Math.abs(b.r - a.r) < 1e-6 && b.h > a.h) ? b : a));
  const lead = big.n.reduce((k, v, i) => (Math.abs(v) > Math.abs(big.n[k]) + 1e-9 ? i : k), 0);
  const n: Vec3 = big.n[lead] < 0 ? [-big.n[0], -big.n[1], -big.n[2]] : big.n;
  const O = along(big.o, n, -dot(big.o, n));
  const par = all.filter((f) => Math.abs(Math.abs(dot(f.n, n)) - 1) < 1e-6).map((f): Cyl & { off: Vec3 } => {
    const s = dot(f.o, n);
    return { face: f.face, o: f.o, r: f.r, lo: s - f.h, hi: s + f.h, off: along(sub(f.o, O), n, -s) };
  });
  const dist = (f: { off: Vec3 }) => Math.hypot(...f.off);
  const coax = par.filter((f) => dist(f) < 1e-3);
  const rimOf = (r: number) => coax.filter((f) => Math.abs(f.r - r) < 1e-3);
  const mid = (l: readonly Cyl[]) => (Math.min(...l.map((f) => f.lo)) + Math.max(...l.map((f) => f.hi))) / 2;
  const top = rimOf(big.r);
  /** směr 0° pro mezeru zubů: osa X dílu v rovině kola (u kola s osou X osa Y) */
  const ref: Vec3 = Math.abs(n[0]) > 0.99 ? [0, 1, 0] : [1, 0, 0];
  const e1 = unit(along(ref, n, -dot(ref, n)));
  const e2 = cross(n, e1);
  const out = (o: { z: number; r: number; at: number; gap?: number; kind: Wheel["kind"]; label: string; pitch: number; w?: number; note?: string }): Wheel => {
    const g = (o.gap ?? 0) / DEG;
    const x = e1.map((v, i) => v * Math.cos(g) + e2[i] * Math.sin(g)) as Vec3;
    return { comp: c.id, c: along(O, n, o.at), n, x, r: o.r, z: o.z, ...(own && Object.keys(own).length ? { own } : {}), kind: o.kind, label: o.label, pitch: o.pitch, rows: 1, w: o.w ?? 0, name: c.name, ...(o.note ? { note: o.note } : {}) };
  };
  /** hladký válec, po kterém řemen běží: zadaný průměr, jinak válec mezi bočnicemi, jinak největší */
  const plain = (): { d: number; at: number; f: Cyl } => {
    const want = own?.d ? rimOf(own.d / 2) : [];
    const gap = [...top].sort((a, b) => a.lo - b.lo);
    const between = gap.length > 1 ? coax.filter((f) => f.r < big.r - 1e-3 && f.r > big.r / 2 && f.lo >= gap[0].hi - 1e-3 && f.hi <= gap[gap.length - 1].lo + 1e-3) : [];
    const l = want.length ? want : between.length && !own?.d ? [between.reduce((a, b) => (b.r > a.r ? b : a))] : top;
    return { d: own?.d ?? 2 * l[0].r, at: mid(l), f: l[0] };
  };

  if ("v" in type || "t" in type) {
    const label = beltLabel(type);
    const base = { z: 0, kind: "belt" as const, label, pitch: 0 };
    if (idler?.out) {
      const p = plain();
      return out({ ...base, r: p.d / 2 + backOf(type), at: p.at, note: tr("napínák „{0}“ tlačí na hřbet, průměr {1} mm", c.name, mm(p.d)) });
    }
    if ("t" in type) {
      const p = plain();
      return out({ ...base, r: p.d / 2, at: p.at, note: tr("kolo „{0}“: průměr {1} mm{2}", c.name, mm(p.d), own?.d ? "" : tr(" (válec F{0})", p.f.face + 1)) });
    }
    const g = vGroove(type.v);
    if (own?.d) {
      if (own.d / 2 > big.r + 1e-3) throw new Error(tr("kolo „{0}“: výpočtový průměr {1} mm je větší než celé kolo ({2} mm)", c.name, mm(own.d), mm(2 * big.r)));
      return out({ ...base, r: own.d / 2, at: mid(top), note: tr("kolo „{0}“: výpočtový průměr {1} mm (zadaný)", c.name, mm(own.d)) });
    }
    if (!g) throw new Error(tr("kolo „{0}“: u profilu {1} zadej výpočtový průměr – „{0}“ d 125", c.name, label));
    const d = 2 * (big.r - g.c);
    return out({ ...base, r: d / 2, at: mid(top), note: tr("kolo „{0}“: výpočtový průměr {1} mm odvozen z vnějšího {2} mm a výšky okraje {3} mm – NEOVĚŘENO, přesný zadej za kolem: d {1}", c.name, mm(d), mm(2 * big.r), mm(g.c)) });
  }

  if ("chain" in type) {
    const p = CHAINS[type.chain].p;
    const pitchR = (z: number) => p / (2 * Math.sin(Math.PI / z));
    // lůžka válečků: válce rovnoběžné s osou kola se středem na roztečné kružnici
    const byR = new Map<number, (Cyl & { off: Vec3 })[]>();
    for (const f of par) if (dist(f) > p && f.r < p) {
      const k = [...byR.keys()].find((q) => Math.abs(q - dist(f)) < 5e-3) ?? dist(f);
      byR.set(k, [...(byR.get(k) ?? []), f]);
    }
    const angle = (f: { off: Vec3 }) => Math.atan2(dot(f.off, e2), dot(f.off, e1));
    let found: { z: number; seats: Cyl[]; gap: number } | null = null;
    for (const [R, l] of byR) {
      const z = Math.round(Math.PI / Math.asin(Math.min(1, p / (2 * R))));
      if (z < 5 || Math.abs(pitchR(z) - R) > 0.01 * p || (own?.z && z !== own.z)) continue;
      const a0 = angle(l[0]);
      const slot = new Set(l.map((f) => ((angle(f) - a0) * z) / TAU).filter((v) => Math.abs(v - Math.round(v)) < 0.02).map((v) => ((Math.round(v) % z) + z) % z));
      if (slot.size > z / 2 && slot.size > (found?.seats.length ?? 0)) found = { z, seats: l, gap: a0 * DEG };
    }
    const z = own?.z ?? found?.z;
    if (!z) throw new Error(tr("kolo „{0}“: počet zubů pro řetěz {1} se z tvaru nepoznal (lůžka válečků na roztečné kružnici nejsou) – zadej ho za kolem: z 17", c.name, type.chain));
    const gap = own?.gap ?? found?.gap;
    const note = found ? tr("kolo „{0}“: {1} zubů přečteno z tvaru", c.name, z) : tr("kolo „{0}“: {1} zubů (zadaných){2}", c.name, z, gap === undefined ? tr(" – natočení mezery zubů NEOVĚŘENO, zadej ho: mezera 0") : "");
    return out({ z, r: pitchR(z), at: mid(found?.seats ?? top), gap, kind: "chain", label: type.chain, pitch: p, note });
  }

  const b = beltInfo(type.belt)!;
  if (!own?.z && idler) {
    // hladká kladka: zvenku na hřbetu, zevnitř na hlavách zubů
    const q = plain();
    return out({ z: 0, r: q.d / 2 + (idler.out ? b.p * 0.25 : b.u2 / 2), at: q.at, kind: "belt", label: type.belt, pitch: b.p, note: tr("napínák „{0}“ je hladký, průměr {1} mm", c.name, mm(q.d)) });
  }
  if (!own?.z) throw new Error(tr("kolo „{0}“: u ozubeného řemene {1} zadej počet zubů za kolem: z 24", c.name, type.belt));
  const r = (own.z * b.p) / TAU;
  const da = 2 * r - b.u2;
  const off = rows.length && big.r * 2 < da - 0.5 ? tr(" – kolo má průměr {0} mm, pro {1} zubů {2} má být {3} mm", mm(2 * big.r), own.z, type.belt, mm(da)) : "";
  return out({ z: own.z, r, at: mid(top), gap: own.gap, kind: "belt", label: type.belt, pitch: b.p, w: Math.max(...top.map((f) => f.hi)) - Math.min(...top.map((f) => f.lo)), note: tr("kolo „{0}“: {1} zubů (zadaných){2}", c.name, own.z, own.gap === undefined ? tr(" – natočení mezery zubů NEOVĚŘENO, zadej ho: mezera 0") : "") + off });
}
