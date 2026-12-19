/**
 * Vlna 25 integrace kola 17 (souhra shdx S17-12 × protokol předlohy): popisky materiálů jsou od kola 17 v jazyce
 * v okamžiku čtení (getter MATERIALS.label) – kontrolní výkres v EN má v razítku „Steel“, předloha z českého listu
 * „Ocel“. Protokol 1 : 1 porovnával pole razítka jen textem → NESHODA jen kvůli jazyku rozhraní (CLI16-10: cs ≠ en).
 * Tady: stejný materiál knihovny (týž id) v libovolném jazyce rozhraní (cs / en / de) = stejná hodnota.
 */
import { CAD_LANGS, dictOf, getLang } from "../i18n";
import { MATERIALS } from "@/lib/mesh-metrics";

const norm = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

/** všechna jazyková znění popisku materiálu knihovny (zdrojový český klíč + překlady) */
function variants(label: string): string[] {
  const lang = getLang();
  const keys = lang === "cs" ? [label] : [label, ...Object.entries(dictOf(lang)).filter(([, v]) => v === label).map(([k]) => k)];
  const out = new Set<string>();
  for (const k of keys) {
    out.add(norm(k));
    for (const l of CAD_LANGS) if (l.id !== "cs") { const v = dictOf(l.id)[k]; if (v) out.add(norm(v)); }
  }
  return [...out];
}

/** id materiálu knihovny, jehož popisek v některém jazyce rozhraní je přesně `text`; jinak undefined */
export function libraryMaterialId(text: string | undefined): string | undefined {
  const t = norm(text ?? "");
  if (!t) return undefined;
  return MATERIALS.find((m) => variants(m.label).includes(t))?.id;
}

/** stejný materiál knihovny pod jiným jazykovým zněním (Ocel = Steel = Stahl) */
export function sameLibraryMaterial(a: string | undefined, b: string | undefined): boolean {
  const x = libraryMaterialId(a);
  return x !== undefined && x === libraryMaterialId(b);
}
