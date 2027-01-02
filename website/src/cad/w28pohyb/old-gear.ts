/**
 * Ozubení uložené starší verzí (962244fd): natočení kol se měřilo od pevného směru ve světě, takže po otočení převodovky jako celku
 * vazba hlásila rozpor, který není. Sestava se při řešení převede sama, ale jen když rozpor do poslední číslice vysvětlí natočení
 * dílu, který kola nese: vrátí-li se celek o toto natočení zpět, původní zákon sedí. Kolo opravdu držené jinak tak rozporem zůstane.
 */
import type { GeoProvider } from "../mates";
import { composePose, initMate, invertPose, kinResidual, resNorm, type KinCtx, type Pose } from "../mates-kin";
import type { Mate } from "../types";

const WHEEL_MATES = new Set<Mate["type"]>(["gear", "rack", "fixed"]);
/** dovolený zbytek: sedící převod, a převod vrácený o natočení celku (uložené polohy i fáze jsou zaokrouhlené) */
const FITS = 1e-5;
const FITS_BACK = 2e-4;
const sameTurn = (a: Pose, b: Pose) => a.R.every((v, i) => Math.abs(v - b.R[i]) < 1e-6);

/** díly, které kola nesou: společné protikusy jejich vazeb; kola bez vazeb = ostatní díly, jsou-li všechny natočené stejně */
function carriers(m: Mate, mates: readonly Mate[], poses: ReadonlyMap<string, Pose>): Pose[] {
  const wheels = [m.a.compId, m.b.compId];
  const mateOf = (id: string) => new Set(mates.filter((x) => !WHEEL_MATES.has(x.type) && [x.a, x.b].some((r) => r.compId === id)).flatMap((x) => [x.a.compId, x.b.compId]).filter((x) => !wheels.includes(x)));
  const [a, b] = wheels.map(mateOf);
  const pick = (ids: Iterable<string>) => [...ids].map((id) => poses.get(id)).filter((p): p is Pose => !!p);
  const common = pick([...a].filter((id) => b.has(id)));
  if (common.length) return common;
  const rest = a.size || b.size ? pick(new Set([...a, ...b])) : pick([...poses.keys()].filter((id) => !wheels.includes(id)));
  return rest.length && rest.every((p) => sameTurn(p, rest[0])) ? [rest[0]] : [];
}

/** Převod ve starém tvaru, jehož rozpor je jen natočení celku: vrátí vazbu měřenou od spojnice os; jinak null. `mates` = účinné vazby */
export function modernGear(m: Mate, mates: readonly Mate[], poses: Map<string, Pose>, geo: GeoProvider, ctxOf: (poses: Map<string, Pose>, geo: GeoProvider) => KinCtx): Mate | null {
  if (m.type !== "gear" || m.phase?.length !== 2) return null;
  const rest = (back: Pose | null): number => {
    const at = new Map(poses);
    if (back) for (const id of [m.a.compId, m.b.compId]) if (at.has(id)) at.set(id, composePose(back, at.get(id)!));
    const r = kinResidual(m, ctxOf(at, geo));
    return r ? resNorm(r) : Infinity;
  };
  if (rest(null) > FITS && !carriers(m, mates, poses).some((p) => rest(invertPose({ R: p.R, p: [0, 0, 0] })) < FITS_BACK)) return null;
  const now = initMate({ ...m, phase: undefined }, ctxOf(poses, geo));
  return now.phase && now.phase.length > 2 ? now : null;
}
