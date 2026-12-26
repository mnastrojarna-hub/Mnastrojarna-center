/**
 * Vlna 26 (N20-11): hmotnost sestavy je potvrzená, jen když ji mají potvrzenou všechny její vyráběné díly – jeden díl
 * z předpokládané hustoty (označení bez třídy) nebo nepostavený díl stačí, aby shoda s předlohou nebyla důkaz.
 */
import type { BomRow } from "../assembly";
import { supplyOf } from "../bom-model";
import { densityConfirmed } from "../material-designation";
import { tr } from "../i18n";
import type { CadDoc } from "../types";

/** názvy vyráběných dílů s předpokládanou hustotou (i v podsestavách), každý jednou */
export function assumedDensityParts(doc: CadDoc, out = new Set<string>(), depth = 0): string[] {
  if (depth <= 12)
    for (const c of doc.components ?? []) {
      if (c.source.kind === "asm") assumedDensityParts(c.source.doc, out, depth + 1);
      else if (c.source.kind === "part" && supplyOf(c).kind !== "standard" && !densityConfirmed(c.source.doc)) out.add(c.source.doc.name || c.name);
    }
  return [...out];
}

/** hmotnost sestavy do razítka a protokolu; `massAssumedKg` = nepotvrzená, `massOpen` = které díly a proč */
export function asmMass(doc: CadDoc, bom: readonly BomRow[]): { massKg: number; massAssumedKg?: number; massOpen?: string } {
  const kg = bom.reduce((sum, r) => sum + (r.massKg ?? 0) * r.qty, 0);
  const list = (n: string[]) => n.slice(0, 5).map((x) => `„${x}“`).join(", ") + (n.length > 5 ? ` + ${n.length - 5}` : "");
  const soft = assumedDensityParts(doc);
  const none = bom.filter((r) => r.massKg == null && !(r.level ?? 0)).map((r) => r.name);
  const why = [soft.length ? tr("předpokládaná hustota: {0}", list(soft)) : "", none.length ? tr("bez hmotnosti: {0}", list(none)) : ""].filter(Boolean).join("; ");
  return { massKg: kg, ...(why ? { massAssumedKg: kg, massOpen: why } : {}) };
}
