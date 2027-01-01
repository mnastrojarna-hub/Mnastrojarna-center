/**
 * PN28 – přípojky pneumatických dílů. Přípojka je souřadný systém v dílu: počátek na dosedací ploše, osa Z ven z dílu.
 * `join` říká, co se spojuje (G1/4, hadice 8, ISO 15552-50 …), `sex` vnitřní (f), vnější (m), nebo oboje stejné (b).
 */
import { tr } from "../i18n";
import { PIPE_THREADS } from "../pipe-thread";
import { CORE } from "./pneu-tables";
import { cyl } from "./util";
import { uid, type CadDoc, type Feature, type Vec3 } from "../types";

export type PortSex = "f" | "m" | "b";
export type Port = { id: string; label: string; join: string; sex: PortSex; /** délka závitu, když jde o závit pístnice nebo na ni */ len?: number; at: Vec3; z: Vec3; x: Vec3 };

/** závity ISO 228-1 a M5: vnější průměr a průměr jádra [mm] */
export const THREADS: Record<string, { major: number; minor: number }> = {
  M5: { major: 5, minor: 4.2 }, ...PIPE_THREADS,
};
export const sexWord = (s: PortSex): string => (s === "f" ? tr("vnitřní") : s === "m" ? tr("vnější") : tr("oboustranný"));

/** co se spojuje, slovy */
export function joinWord(join: string): string {
  const [k, n] = join.split(" ");
  return k === "pin" ? tr("čep Ø{0}", n) : k === "tube" ? tr("hadice Ø{0}", n) : k === "slot" ? tr("drážka {0}", n) : k === "plane" ? tr("rovná plocha") : k === "air" ? tr("modul {0}", n) : join;
}
/** prvek přípojky; `id` je krátké označení, kterým se na ni odkazuje příkaz */
export function port(id: string, join: string, sex: PortSex, at: Vec3, z: Vec3, x?: Vec3, length?: number): Feature {
  const side: Vec3 = x ?? (Math.abs(z[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]);
  return { id: uid(), name: `${id} · ${joinWord(join)}`, type: "csys", origin: { kind: "xyz", p: at }, zDir: { kind: "vector", v: z }, xDir: { kind: "vector", v: side }, size: 8, port: { join, sex, ...(length ? { len: length } : {}) } };
}
/** přípojky dílu v jeho vlastních souřadnicích */
export function portsOf(doc: CadDoc): Port[] {
  const out: Port[] = [];
  for (const f of doc.features) {
    if (f.type !== "csys" || !f.port || f.suppressed || f.origin.kind !== "xyz" || f.zDir.kind !== "vector" || f.xDir.kind !== "vector") continue;
    out.push({ id: f.name.split(" · ")[0].trim(), label: f.name, ...f.port, at: f.origin.p, z: f.zDir.v, x: f.xDir.v });
  }
  return out;
}

/** závitová díra: navrtání a závit značkou (kontrola kolizí pozná šroub v závitu, výkres závit popíše); `out` = ven z dílu po ose X, Y nebo Z */
export function tapHole(name: string, th: string, at: Vec3, out: Vec3, depth: number): Feature[] {
  const k = Math.abs(out[0]) > 0.5 ? 0 : Math.abs(out[1]) > 0.5 ? 1 : 2;
  const from = out[k] > 0 ? at[k] - depth : at[k] - 1;
  const inward: Vec3 = [-out[0] || 0, -out[1] || 0, -out[2] || 0];
  return [
    cyl(name, THREADS[th]?.minor ?? CORE[th], depth + 1, from, "cut", (["X", "Y", "Z"] as const)[k], at.filter((_, i) => i !== k) as [number, number]),
    { id: uid(), name: tr("{0} – závit", name), type: "thread", designation: th.replace("×", "x").replace(",", "."), position: at, axis: (["X", "Y", "Z"] as const)[k], dirDef: { kind: "vector", v: inward }, length: depth, modeled: false, internal: true },
  ];
}
/** závitová přípojka na povrchu dílu */
export const tapPort = (id: string, th: string, at: Vec3, out: Vec3, depth: number): Feature[] => [...tapHole(tr("Přípoj {0} {1}", id, th), th, at, out, depth), port(id, th, "f", at, out)];
