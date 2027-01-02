/** Výpočty, které nepotřebují těleso: samotný výpočet (obvod, let, hydraulika…) není „prázdný dokument“ (AG28-10). */
import { parseAgentText } from "../agent";

export const BODYLESS = ["flow", "belt", "hydro", "pneu", "circuit", "system", "turbo", "flight", "cockpit", "aero", "wingload"] as const;
/** skript jen počítá a nic nemodeluje – STEP ani .mcad mu nechybí */
export function calcOnly(script: string): boolean {
  const ops = parseAgentText(script).ops;
  const calc = (k: string) => (BODYLESS as readonly string[]).includes(k);
  return ops.some((o) => calc(o.k)) && ops.every((o) => calc(o.k) || o.k === "job");
}
