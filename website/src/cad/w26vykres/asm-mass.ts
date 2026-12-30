/**
 * Vlna 26 (N20-11): hmotnost sestavy je potvrzená, jen když ji mají potvrzenou všechny její vyráběné díly – jeden díl
 * z předpokládané hustoty (označení bez třídy) nebo nepostavený díl stačí, aby shoda s předlohou nebyla důkaz.
 */
import type { BomRow } from "../assembly";
import { supplyOf } from "../bom-model";
import { densityConfirmed } from "../material-designation";
import { massSource, pieceMass } from "../mass-model";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";

/** součet kusovníku pro okna: známé hmotnosti, počet kusů bez hmotnosti a jejich názvy (MG27-04) */
export function bomMass(bom: readonly Pick<BomRow, "name" | "qty" | "massKg" | "level">[]): { kg: number; unknown: number; names: string[] } {
  const top = bom.filter((r) => !(r.level ?? 0));
  const none = top.filter((r) => r.massKg == null);
  return { kg: top.reduce((s, r) => s + (r.massKg ?? 0) * r.qty, 0), unknown: none.reduce((s, r) => s + r.qty, 0), names: none.map((r) => r.name) };
}

/** MG27-16: hmotnost dílu (listové komponenty) je jen z předpokládané hustoty – součet sestavy se tak musí označit */
export const massAssumed = (c: AsmComponent): boolean =>
  c.source.kind === "part" && supplyOf(c).kind !== "standard" && !densityConfirmed(c.source.doc) && pieceMass(massSource(c), 1) !== undefined;

/** názvy vyráběných dílů s předpokládanou hustotou (i v podsestavách), každý jednou */
export function assumedDensityParts(doc: CadDoc, out = new Set<string>(), depth = 0, sure = new Map<CadDoc, boolean>()): string[] {
  if (depth <= 12)
    for (const c of doc.components ?? []) {
      if (c.source.kind === "asm") assumedDensityParts(c.source.doc, out, depth + 1, sure);
      else if (c.source.kind === "part") {
        // opakovaný díl (stovky lopatek) se posoudí jednou
        const d = c.source.doc;
        if (out.has(d.name || c.name)) continue;
        let ok = sure.get(d);
        if (ok === undefined) sure.set(d, (ok = densityConfirmed(d)));
        if (!ok && massAssumed(c)) out.add(d.name || c.name);
      }
    }
  return [...out];
}

/** názvy do výpisu (nejvýš 5) */
export const assumedNames = (doc: CadDoc): string => {
  const n = assumedDensityParts(doc);
  return n.slice(0, 5).map((x) => `„${x}“`).join(", ") + (n.length > 5 ? ` + ${n.length - 5}` : "");
};

/** hmotnost sestavy do razítka a protokolu; `massAssumedKg` = nepotvrzená, `massOpen` = které díly a proč */
export function asmMass(doc: CadDoc, bom: readonly Pick<BomRow, "name" | "qty" | "massKg" | "level">[]): { massKg?: number; massAssumedKg?: number; massOpen?: string } {
  const kg = bom.reduce((sum, r) => sum + (r.massKg ?? 0) * r.qty, 0);
  const list = (n: string[]) => n.slice(0, 5).map((x) => `„${x}“`).join(", ") + (n.length > 5 ? ` + ${n.length - 5}` : "");
  const soft = assumedDensityParts(doc);
  const none = bom.filter((r) => r.massKg == null && !(r.level ?? 0)).map((r) => r.name);
  const why = [soft.length ? tr("předpokládaná hustota: {0}", list(soft)) : "", none.length ? tr("bez hmotnosti: {0}", list(none)) : ""].filter(Boolean).join("; ");
  // MG27-04: součet bez některého dílu není hmotnost sestavy – razítko ji neuvede (pomlčka) a otevřený bod řekne proč
  return { ...(none.length ? {} : { massKg: kg }), ...(why ? { massAssumedKg: kg, massOpen: why } : {}) };
}
