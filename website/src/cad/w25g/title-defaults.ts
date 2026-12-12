/**
 * Vlna 25 kolo 7 (qr, cizí agent T01–T05): razítko nového listu dostane z Nastavení firmy obecnou drsnost („Ra 3,2“), hrany
 * („ISO 13715 -0,3“) a nepředepsané tolerance (R9a) – dřív bez jakéhokoli označení, takže agent nepoznal, že údaj zadání
 * nedává. Nový list si pamatuje, které buňky vyplnil sám z Nastavení (`meta.prefDefaults`); výslovná hodnota buňky
 * (`výkres drsnost` / `hrany` / `nepředepsané`, `výkres razítko k=…`, údaj z poznámky) klíč odebere. `výkres stav` a
 * protokol `předat` takovou hodnotu značí „výchozí z Nastavení firmy – k potvrzení“. Hodnota se dál tiskne (R9a ji vyžaduje),
 * výstupy ani stav předání se nemění.
 */
import { tr } from "../i18n";

export const PREF_KEYS = ["tolerance", "roughness", "edges"] as const;
type PrefKey = (typeof PREF_KEYS)[number];

/** klíče buněk, které nový list vyplnil z Nastavení firmy (do `meta.prefDefaults`) */
export function prefDefaultKeys(meta: Record<string, unknown>): PrefKey[] {
  return PREF_KEYS.filter((k) => typeof meta[k] === "string" && (meta[k] as string).trim());
}

/** výslovná hodnota buňky: klíč už není výchozí z Nastavení */
export function confirmTitleKeys(m: Record<string, unknown>, keys: readonly string[]): void {
  if (!Array.isArray(m.prefDefaults)) return;
  const left = (m.prefDefaults as string[]).filter((k) => !keys.includes(k));
  if (left.length) m.prefDefaults = left;
  else delete m.prefDefaults;
}

/** buňka nese výchozí hodnotu z Nastavení firmy, kterou nikdo nepotvrdil */
export function isUnconfirmedDefault(m: Record<string, unknown>, key: string): boolean {
  return Array.isArray(m.prefDefaults) && (m.prefDefaults as string[]).includes(key) && typeof m[key] === "string" && !!(m[key] as string).trim();
}

/** přípona hodnoty v řádku stavu razítka */
export const defaultMark = (m: Record<string, unknown>, key: string): string => (isUnconfirmedDefault(m, key) ? tr(" (výchozí z Nastavení firmy – k potvrzení)") : "");

const CMD: Record<PrefKey, string> = { tolerance: "výkres nepředepsané …", roughness: "výkres drsnost …", edges: "výkres hrany …" };
const LABEL = (k: PrefKey) => (k === "tolerance" ? tr("nepředepsané") : k === "roughness" ? tr("drsnost") : tr("hrany"));

/** řádek (bez ⚠ – není to hlášení protokolu, stav předání nemění) pro `výkres stav` a protokol předání; null, když list nemá nepotvrzený výchozí údaj */
export function defaultsLine(m: Record<string, unknown>): string | null {
  const keys = PREF_KEYS.filter((k) => isUnconfirmedDefault(m, k));
  if (!keys.length) return null;
  return tr(
    "Razítko – výchozí údaje z Nastavení firmy – k potvrzení (zadání je neuvádí): {0} – potvrďte nebo změňte výslovně ({1})",
    keys.map((k) => `${LABEL(k)} „${String(m[k]).trim()}“`).join(" · "),
    keys.map((k) => CMD[k]).join(", "),
  );
}

/** řádky protokolu `předat`: list po listu, jen listy s nepotvrzeným výchozím údajem */
export function sheetDefaultsLines(doc: { drawings?: { name: string; meta: Record<string, unknown> }[] }): string[] {
  const out: string[] = [];
  for (const s of doc.drawings ?? []) {
    const l = defaultsLine(s.meta ?? {});
    if (l) out.push((doc.drawings!.length > 1 ? `${tr("List „{0}“", s.name)}: ` : "") + l);
  }
  return out;
}
