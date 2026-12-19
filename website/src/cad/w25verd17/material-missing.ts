/**
 * Vlna 25 kolo 17 (stopa verd, AG17-02 – průzkum agenta kola 17): ZADÁNÍ ŘÍKÁ, ŽE MATERIÁL DODÁ ZÁKAZNÍK.
 *
 * „Příložka 60 × 40 × 8 … Materiál sdělí zákazník.“ s modelem bez `materiál …` skončilo HOTOVO, razítko „Ocel“, hmotnost
 * z oceli – výchozí materiál (předpoklad) vydaný za jistotu. Teď: věta zadání, která říká, že materiál chybí / dodá ho
 * zákazník / bude upřesněn (cs / en / de), je nález „doplněno agentem“ (K POTVRZENÍ, R23) – dokud pozdější zadání nebo
 * doplněk materiál neuvede označením. Platí i tehdy, když agent materiál zadal sám (`materiál S235`): i to je předpoklad.
 * Výchozí / zadaný materiál se ve zprávě jmenuje jako předpoklad (razítko a hmotnost z něj). Čisté funkce; napojení jedním
 * řádkem v w25a21f/brief-extra.ts.
 */
import { tr } from "../i18n";
import type { GeomFinding } from "../w25a21/brief-geom";
import { briefMaterials } from "../w25a21f/brief-material";
import { MATERIALS } from "@/lib/mesh-metrics";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const CLAUSE = /(?<!\d)[.;\n]|[.;\n](?!\d)/;
const MAT = /(?<![\p{L}])(?:materia\p{L}*|werkstoff\p{L}*|jakost\p{L}*)(?![\p{L}])/u;
/** materiál chybí / dodá ho zákazník / bude upřesněn (cs, en, de) */
const MISSING = /(?<![\p{L}])(?:(?:sdeli|doda|upresni|potvrdi|urci|zada|posle)\s+(?:\p{L}+\s+)?zakaznik\p{L}*|zakaznik\p{L}*\s+(?:\p{L}+\s+)?(?:sdeli|doda|upresni|potvrdi|urci|zada|posle)|chybi|neuveden\p{L}*|neni\s+(?:uveden|zadan|znam|dan)\p{L}*|nezadan\p{L}*|neznam\p{L}*|bude\s+(?:upresnen|dodan|sdelen|potvrzen)\p{L}*|dodatecne|upresnime|tbd|tba|to\s+be\s+(?:confirmed|defined|advised|specified|determined|agreed)|customer\s+(?:will\s+)?(?:specif\p{L}*|advis\p{L}*|confirm\p{L}*|provid\p{L}*|suppl\p{L}*|tell\p{L}*)|not\s+(?:given|specified|known|stated|defined)|unknown|unspecified|open|folgt|fehlt|nicht\s+(?:angegeben|bekannt|festgelegt)|wird\s+(?:noch\s+)?(?:mitgeteilt|nachgereicht|festgelegt|bestatigt)|kunde\s+(?:teilt|gibt|liefert|nennt)\p{L}*|vom\s+kunden|offen|unbekannt)(?![\p{L}])/u;
/** zápor: „materiál nechybí“, „nothing missing“ */
const NONE = /(?<![\p{L}])(?:nic|nothing|nichts)\s+(?:\p{L}+\s+){0,2}(?:chybi|missing|fehlt)/u;

/** úseky zadání, které říkají, že materiál dodá zákazník / chybí (doslova) a pořadí zadání */
export function materialDeclaredMissing(briefs: readonly string[]): { text: string; at: number }[] {
  const out: { text: string; at: number }[] = [];
  briefs.forEach((b, at) => {
    for (const raw of b.split(CLAUSE)) {
      const s = fold(raw);
      if (MAT.test(s) && MISSING.test(s) && !NONE.test(s) && !briefMaterials([raw]).length) out.push({ text: raw.trim(), at });
    }
  });
  return out;
}

/** materiál modelu pro text: označení (`materiál S235`), jinak výchozí třída („Ocel“) */
export function modelMaterialLabel(doc: { material?: string; materialName?: string }): string {
  return doc.materialName?.trim() || MATERIALS.find((m) => m.id === (doc.material ?? "ocel"))?.label || doc.material || "ocel";
}

/** nález K POTVRZENÍ: zadání říká, že materiál dodá zákazník, a pozdější zadání ho neuvádí označením */
export function materialMissingFindings(briefs: readonly string[], doc: { material?: string; materialName?: string }): GeomFinding[] {
  const open = materialDeclaredMissing(briefs).filter((m) => !briefs.slice(m.at + 1).some((b) => briefMaterials([b]).length > 0));
  if (!open.length) return [];
  const mat = modelMaterialLabel(doc);
  return open.slice(0, 1).map((m) => ({
    kind: "added" as const,
    text: tr("zadání říká, že materiál není dán („{0}“) – razítko a hmotnost počítají s materiálem „{1}“, který je jen předpoklad: zeptej se uživatele na materiál (R23), nebo ho zapiš do zadání, když ho uživatel zadal", m.text, mat),
  }));
}
