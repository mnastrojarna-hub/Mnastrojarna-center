import type { CadDoc } from "../types";

/** QA3-U155: normálie, která není šroub (vedení, vyhazovač, kolík, pružina) – podle názvu a označení dílu */
export function notScrewDoc(d: CadDoc | null): boolean {
  if (!d) return false;
  const t = `${d.name ?? ""} ${d.props?.number ?? ""}`;
  return /vodicí sloupek|vodicí pouzdro|vyhazovač|kolík|pružina|ISO 8694|ISO 8734|guide pillar|guide bush|ejector|dowel|Führungs|Auswerfer|Zylinderstift/i.test(t);
}
