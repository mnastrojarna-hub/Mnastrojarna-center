/** Hotové přesné těleso dílu ze souboru (VE28-09) – údaje pro jádro; bez OCCT, smí do hlavního vlákna. */
import type { BuildResult, ComponentSource, Vec3 } from "../types";

/** sbalené těleso a údaje stavby, které z něj samotného nejdou zjistit */
export type ReadyBody = Pick<BuildResult, "status" | "bodies" | "resolved"> & { exact: Uint8Array; faces: number };
/** díl oznámený jádru bez stavby: přesná vlastní obálka a hotové těleso, když jsou známé */
export type KnownPart = { key: string; source: ComponentSource; box?: [Vec3, Vec3]; ready?: ReadyBody };

export const readyOf = (x: BuildResult): ReadyBody | undefined =>
  x.exact && x.metrics ? { exact: x.exact, faces: x.metrics.faces, status: x.status, bodies: x.bodies, resolved: x.resolved } : undefined;
