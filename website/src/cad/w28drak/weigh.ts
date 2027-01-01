/**
 * LT28-07 – hmotnost, těžiště a setrvačnost draku ze změřených těles. Každý díl má hmotnost buď ze svého objemu a hustoty,
 * nebo zadanou; duté díly nesou i hmotnost téhož tvaru bez dutin, aby bylo vidět, kolik dělá skořepina.
 */
import type { Leaf } from "../asm-flatten";
import { massSource, pieceMass } from "../mass-model";
import { HOLLOW } from "./solids";
import type { BuildResult, CadDoc, Vec3 } from "../types";

export type Row = { group: string; n: number; /** kg z modelu a kg zadané */ model: number; given: number; /** kg týchž dílů bez dutin; null = nezměřeno */ full: number | null };
export type Weight = { rows: Row[]; model: number; given: number; full: number | null; total: number; cog: Vec3; /** kg·m² k těžišti: xx, yy, zz, xy, xz, yz (deviační členy ∫xy) */ I: [number, number, number, number, number, number]; bad: string[]; /** změřené díly, u kterých jádro platnost tvaru nekontrolovalo (velmi mnoho ploch) */ loose?: string[]; parts: { id: string; name: string; /** celek */ group: string; kg: number; given: boolean; /** těžiště [m] */ at: Vec3 }[] };

type Get = (key: string) => BuildResult | undefined;
/** objem dílu bez dutin [mm³]: skutečný objem + co dutiny podle měření jádra odebraly; null = nezměřeno */
function fullVolume(r: BuildResult, d: CadDoc | undefined): number | null {
  let v = r.metrics!.volume;
  for (const f of d?.features ?? []) {
    if (!f.id.startsWith(HOLLOW) || f.suppressed) continue;
    const dV = r.status.find((s) => s.id === f.id)?.effect?.dV;
    if (dV === undefined) return null;
    v += Math.abs(dV);
  }
  return v;
}

export function weigh(leaves: readonly Leaf[], get: Get): Weight {
  const rows = new Map<string, Row>();
  const bad: string[] = [];
  const loose: string[] = [];
  const parts: Weight["parts"] = [];
  const pt: { m: number; c: Vec3; I: number[] }[] = [];
  for (const l of leaves) {
    const m = get(l.key)?.metrics;
    const d = l.comp.source.kind === "file" ? undefined : l.comp.source.doc;
    const own = massSource(l.comp); // i s označením slitiny (MO28-84), stejně jako v kusovníku
    const src = { ...own, massEach: l.comp.massEach ?? own.massEach };
    const kg = m ? pieceMass(src, m.volume) : undefined;
    if (!m || m.valid === false || !m.inertia || kg === undefined) {
      bad.push(l.comp.name);
      continue;
    }
    if (!m.valid) loose.push(l.comp.name);
    const given = !!src.massEach;
    const g = l.group ?? l.comp.group ?? "";
    const r = rows.get(g) ?? { group: g, n: 0, model: 0, given: 0, full: 0 };
    rows.set(g, r);
    r.n++;
    if (given) r.given += kg;
    else {
      r.model += kg;
      const f = fullVolume(get(l.key)!, d);
      if (f === null) r.full = null;
      else if (r.full !== null) r.full += (kg * f) / m.volume;
    }
    const R = l.matrix;
    const c: Vec3 = [0, 1, 2].map((i) => (R[i] * m.inertia!.com[0] + R[4 + i] * m.inertia!.com[1] + R[8 + i] * m.inertia!.com[2] + R[12 + i]) / 1000) as Vec3;
    const A = (i: number, j: number) => R[4 * j + i];
    const J = Array.from({ length: 9 }, (_, q) => {
      const [i, j] = [Math.floor(q / 3), q % 3];
      let v = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) v += A(i, a) * m.inertia!.I[3 * a + b] * A(j, b);
      return (v * kg) / 1e6;
    });
    pt.push({ m: kg, c, I: J });
    parts.push({ id: l.comp.id, name: l.comp.name, group: g, kg, given, at: c });
  }
  const total = pt.reduce((v, p) => v + p.m, 0);
  const cog = [0, 1, 2].map((k) => pt.reduce((v, p) => v + p.m * p.c[k], 0) / (total || 1)) as Vec3;
  const T = Array<number>(9).fill(0);
  for (const p of pt) {
    const d = p.c.map((v, k) => v - cog[k]);
    const s = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[3 * i + j] += p.I[3 * i + j] + p.m * ((i === j ? s : 0) - d[i] * d[j]);
  }
  const list = [...rows.values()];
  return {
    rows: list, bad, ...(loose.length ? { loose } : {}), parts, total,
    model: list.reduce((v, r) => v + r.model, 0),
    given: list.reduce((v, r) => v + r.given, 0),
    full: list.some((r) => r.full === null) ? null : list.reduce((v, r) => v + (r.full ?? 0), 0),
    cog: cog.map((v) => v * 1000) as Vec3,
    I: [T[0], T[4], T[8], -T[1], -T[2], -T[5]],
  };
}
