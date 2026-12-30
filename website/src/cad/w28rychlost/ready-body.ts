/** Hotové přesné těleso dílu ze souboru (VE28-09) – údaje pro jádro; bez OCCT, smí do hlavního vlákna. */
import type { BuildResult, ComponentSource, Vec3 } from "../types";
import { BIG_FACES } from "../mesh-budget";

/** sbalené těleso a údaje stavby, které z něj samotného nejdou zjistit */
export type ReadyBody = Pick<BuildResult, "status" | "bodies" | "resolved"> & { exact: Uint8Array; faces: number };
/** díl oznámený jádru bez stavby: přesná vlastní obálka a hotové těleso, když jsou známé */
export type KnownPart = { key: string; source: ComponentSource; box?: [Vec3, Vec3]; ready?: ReadyBody };

/** samostatný díl nese v souboru hotový tvar, až když jeho stavba trvá aspoň tolik (ms) – u běžného dílu by soubor jen zvětšil */
export const HEAVY_MS = 1500;
/** přesná vlastní obálka z výsledku stavby; přibližná nebo bez těles = nic (mez ploch jako v `asmEnvelope`, díl z postupu) */
export function exactBox(r: BuildResult): [Vec3, Vec3] | undefined {
  const m = r.metrics;
  if (!m || (m.approx && !m.exactBox) || !m.solids || m.faces > 20 * BIG_FACES || !m.bbox?.flat().every(Number.isFinite)) return undefined;
  return m.bbox;
}

export const readyOf = (x: BuildResult): ReadyBody | undefined =>
  x.exact && x.metrics ? { exact: x.exact, faces: x.metrics.faces, status: x.status, bodies: x.bodies, resolved: x.resolved } : undefined;
