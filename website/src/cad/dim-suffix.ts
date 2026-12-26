/** Přípona vygenerované kóty rozložená na část Chytrých kót a úpravu uživatele – samostatně, ať ji smí číst i lehké moduly. */
/**
 * Přípona kóty rozdělená na část, kterou tvoří Chytré kóty samy (stoupání závitu „×1,5“ na začátku; „)“ pomocné kóty
 * a „ (=90)“ stejných roztečí na konci), a úpravu uživatele mezi nimi (tolerance „h6“, „±0,05“, „-6g“).
 */
export function splitSuffix(a: { prefix?: string; suffix?: string }): { head: string; user: string; tail: string } {
  const s = a.suffix ?? "";
  // závit: stoupání „×1,5“ a toleranční třída „-6g“ (R11, vlna 24 – Chytré kóty ji píší samy) jsou část vygenerovaná
  const head = a.prefix === "M" ? (/^(?:×\d+(?:[.,]\d+)?)?(?:-[3-9][A-Za-z](?:[3-9][A-Za-z])?)?/.exec(s)?.[0] ?? "") : "";
  const tail = a.prefix === "(" ? (s.endsWith(")") ? ")" : "") : a.prefix && /^\d+× $/.test(a.prefix) ? (/ \(=[^()]*\)$/.exec(s)?.[0] ?? "") : "";
  return { head, user: s.slice(head.length, s.length - tail.length), tail };
}
