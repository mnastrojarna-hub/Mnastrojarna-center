/** KT28-13: samostatný stav fyziky pohybu a kót v hlavičce J (vedle tělesa, původu a exportu) – lehký modul bez výpočtu studie. */
import { pendingDims } from "../dim-source";
import { shortHash } from "../engine/result-key";
import { tr } from "../i18n";
import { motionSig } from "../motion-cache";
import type { CadDoc } from "../types";

export type PhysicsVerdict = "ok" | "fail" | "unchecked" | "none";
export type DimsVerdict = "ok" | "missing" | "mismatch" | "unchecked" | "none";
export const proofSig = (d: CadDoc) => shortHash(motionSig(d));
/** fyzika pohybu: bez studie none; bez kritéria, bez ověření nebo po změně sestavy unchecked */
export function physicsOf(d: CadDoc | null): PhysicsVerdict {
  if (!d || d.kind !== "assembly" || !(d.motion?.motors.length || d.motion?.mode === "dynamic")) return "none";
  const p = d.motion.proof;
  return p && p.sig === proofSig(d) ? p.state : "unchecked";
}
/** kóty: porovnané s předlohou (protokol), chybějící, nesouhlasné; výkres bez předlohy = neověřeno; bez výkresu none */
export function dimsOf(d: CadDoc | null): DimsVerdict {
  if (!d) return "none";
  const c = d.refList?.protocol?.counts;
  if (c?.mismatch) return "mismatch";
  if (c?.missing || pendingDims(d).length) return "missing";
  if (c) return "ok";
  return d.drawings?.length ? "unchecked" : "none";
}
/**
 * Doplněk řádku J: fyzika jen u sestavy s pohybovou studií, kóty jen když nesouhlasí s předlohou (chybějící nese missing=,
 * plný stav `verdicts.dims`) – běžná zakázka má řádek J beze změny, čtou ho cizí agenti přesnými vzory.
 */
export const partsKv = (p: PhysicsVerdict, dims: DimsVerdict) => `${p === "none" ? "" : ` physics=${p}`}${dims === "mismatch" ? " dims=mismatch" : ""}`;
export const physicsReason = (p: string | undefined): string | null =>
  p === "fail" ? tr("pohyb nevyhovuje zadanému kritériu (J physics=fail) – pohyb kritérium ukáže, co nesedí") : p === "unchecked" ? tr("pohyb neověřen (J physics=unchecked) – pohyb kritérium \"díl\" zdvih … a pohyb ověřit") : null;
/** věta pod souhrnem studie */
export function physicsLine(d: CadDoc): string {
  const p = physicsOf(d);
  if (p === "ok") return tr("✓ Pohyb OVĚŘEN podle zadaného kritéria");
  if (p === "fail") return tr("⚠ Pohyb NEVYHOVUJE – pohyb kritérium ukáže, co nesedí");
  if (d.motion?.proof && d.motion.proof.sig !== proofSig(d)) return tr("Pohyb: NEOVĚŘENO – sestava nebo studie se od ověření změnila; pohyb ověřit");
  return d.motion?.check?.length ? tr("Pohyb: NEOVĚŘENO – pohyb ověřit") : tr("Pohyb: NEOVĚŘENO – zadej, co má vyjít: pohyb kritérium \"díl\" zdvih 30, pak pohyb ověřit");
}
