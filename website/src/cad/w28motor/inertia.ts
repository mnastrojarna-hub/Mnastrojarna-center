/**
 * KT28 (D18): těžiště a setrvačnost dílu přesně z jádra. Dřív je dynamika brala ze zobrazovací sítě – a ta je v mezipaměti
 * hrubší než po stavbě, takže týž pohyb vyšel s mezipamětí jinak než bez ní. Hodnoty se počítají jednou při stavbě dílu
 * a ukládají se s ním (metrics.inertia), takže obě cesty počítají se stejnými čísly.
 */
import * as r from "replicad";
import { meshMassProps } from "../motion-mass";
import type { UnitInertia, Vec3 } from "../types";

type Del = { delete(): void };
type Gp = { Mass(): number; CentreOfMass(): Del & { X(): number; Y(): number; Z(): number }; MomentOfInertia(a: Del): number };
type OC = { gp_Pnt: new (x: number, y: number, z: number) => Del; gp_Dir: new (x: number, y: number, z: number) => Del; gp_Ax1: new (p: Del, d: Del) => Del };

const pack = (com: Vec3, d: Vec3, xy: number, xz: number, yz: number): UnitInertia | undefined => {
  const all = [...com, ...d, xy, xz, yz];
  return all.every(Number.isFinite) && d.every((v) => v > 0) ? { com, I: [d[0], xy, xz, xy, d[1], yz, xz, yz, d[2]] } : undefined;
};

/** z objemových vlastností jádra; tenzor k těžišti na jednotku hmotnosti [mm²] */
export function kernelInertia(props: unknown): UnitInertia | undefined {
  const gp = props as Gp;
  const oc = r.getOC() as unknown as OC;
  const m = gp.Mass();
  if (!(Math.abs(m) > 1e-12)) return undefined;
  const c = gp.CentreOfMass();
  const com: Vec3 = [c.X(), c.Y(), c.Z()];
  c.delete();
  // moment k ose n těžištěm: nᵀ·I·n – tři osy dají úhlopříčku, tři šikmé deviační členy (matici jádro do JS nepředá)
  const about = (x: number, y: number, z: number) => {
    const p = new oc.gp_Pnt(...com);
    const d = new oc.gp_Dir(x, y, z);
    const a = new oc.gp_Ax1(p, d);
    try {
      return gp.MomentOfInertia(a) / m;
    } finally {
      for (const q of [a, d, p]) q.delete();
    }
  };
  const [xx, yy, zz] = [about(1, 0, 0), about(0, 1, 0), about(0, 0, 1)];
  return pack(com, [xx, yy, zz], about(1, 1, 0) - (xx + yy) / 2, about(1, 0, 1) - (xx + zz) / 2, about(0, 1, 1) - (yy + zz) / 2);
}

/** díl měřený ze sítě (velký import, volné plochy): totéž ze sítě, ze které vznikl jeho objem */
export function meshInertia(vertices: ArrayLike<number>, triangles: ArrayLike<number>): UnitInertia | undefined {
  const p = meshMassProps(vertices, triangles);
  if (!p) return undefined;
  const k = p.I.map((v) => v / p.volume);
  return pack(p.com, [k[0], k[4], k[8]], k[1], k[2], k[5]);
}
