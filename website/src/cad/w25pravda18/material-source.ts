/**
 * Vlna 25 kolo 18 (stopa pravda): ZDROJ MATERIÁLU V ZADÁNÍ.
 *
 * Materiál má zdroj, když ho zadání uvádí označením (S235, 1.4301, EN AW-6082, DC01 … – w25a21f/brief-material.ts),
 * druhem (ocel, nerez, hliník, steel, Stahl …) nebo jakýmkoli označením za slovem „materiál / material / Werkstoff /
 * jakost“ (12.9, VDSiCr, Hardox 450 – i taková, která MNCAD nezná). Slovo za „materiál“, které hodnotu odkládá
 * („dle dohody“, „bude upřesněn“, „TBD“, „folgt“), označení není. Čisté funkce.
 */
import { briefMaterialKind, briefMaterials, sameMaterial } from "../w25a21f/brief-material";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
/** „materiál S235“, „Material: 1.4301“, „Werkstoff VDSiCr“, „jakost 12.9“ → označení */
const AFTER_WORD = /(?<![\p{L}])(?:[Mm]ateri[aá]l\p{L}*|MATERI[AÁ]L\p{L}*|[Ww]erkstoff\p{L}*|[Jj]akost\p{L}*|[Gg]rade|[Pp]roperty\s+class|[Ff]estigkeitsklasse|[Pp]evnostn\p{L}*\s+t[rř][ií]d\p{L}*)\s*[:=]?\s*([\p{Lu}\d][\p{L}\d.+\-/]*(?:\s\d[\d.]*)?)/gu;
/** slova, která nejsou označením (odklad, předložky, slovesa) */
const NOT_DESIG = /^(?:dle|podle|bude|sdeli|doda|upresni|zatim|neni|neurcen\p{L}*|nezadan\p{L}*|neuveden\p{L}*|tbd|tbc|tba|to|will|per|as|from|by|is|not|unknown|open|folgt|wird|nach|laut|ist|noch|offen|unbekannt|vom|und|and|a|i|z|ze|the|der|die|das|des|je|jsou|viz|see|siehe|pro|for|fur|zakaznik\p{L}*|customer|kunde\p{L}*|vyber\p{L}*|libovoln\p{L}*|any|beliebig)$/u;
/** druh oceli (briefMaterialKind ocel nezná – ta je výchozí třída) */
const STEEL = /(?<![\p{L}])(?:ocel\p{L}*|steel|stahl\p{L}*|baustahl)(?![\p{L}])/u;

export type MaterialSource = {
  /** označení rozpoznaná MNCADem (MATERIAL_RES) */
  given: string[];
  /** označení za slovem „materiál“, které MNCAD jinak nezná (12.9, VDSiCr) */
  loose: string[];
  /** druh materiálu (id třídy) ze slov zadání */
  kind: string | null;
  /** označení modelu odpovídá volnému označení zadání */
  matches: (name: string | undefined) => boolean;
};

export function materialSource(briefs: readonly string[]): MaterialSource {
  const given = briefMaterials(briefs);
  const loose: string[] = [];
  for (const b of briefs)
    for (const m of b.matchAll(AFTER_WORD)) {
      const d = m[1].replace(/[.,;:]+$/, "").trim();
      if (!d || NOT_DESIG.test(fold(d.split(/\s/)[0]))) continue;
      if (given.some((g) => sameMaterial(g, d) || fold(d).startsWith(fold(g)))) continue;
      if (!/\d/.test(d) && d.length < 3) continue;
      // druh („Werkstoff Stahl“, „Material Aluminium“) není označení – zdrojem je jako druh (kind níž)
      if (!/\d/.test(d) && (STEEL.test(fold(d)) || briefMaterialKind([d]))) continue;
      if (!loose.some((x) => fold(x) === fold(d))) loose.push(d);
    }
  const folded = fold(briefs.join(" "));
  const kind = briefMaterialKind(briefs) ?? (STEEL.test(folded) ? "ocel" : null);
  const key = (s: string) => fold(s).replace(/[\s\-_.]/g, "");
  return { given, loose, kind: loose.length ? (kind ?? "loose") : kind, matches: (name) => !!name && loose.some((x) => key(x) === key(name) || key(name).startsWith(key(x))) };
}
