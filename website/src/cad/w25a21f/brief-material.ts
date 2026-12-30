/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nález V8-4 ověření kola 8): MATERIÁL ZE ZADÁNÍ proti materiálu modelu.
 *
 * Dřív se materiál nekontroloval: zadání „z hliníku EN AW-6082“ s modelem `materiál S235JR` prošlo jako HOTOVO a „6082“ se
 * navíc četlo jako rozměr. Teď:
 *  - označení materiálu v zadání (EN AW-6082, S235JR, S355J2, 1.4301, ČSN 11 523, C45, 42CrMo4, X5CrNi18-10, AISI 304…)
 *    se vyjme z čísel zadání (`MATERIAL_RES` – brief-facts.ts, brief-units.ts) a porovná s označením modelu
 *    (`materiál …` → materialName); stejné označení nebo známá shoda norem (S235JR = 1.0038 = ČSN 11 375 …) = SHODA,
 *    jiné = NESHODA (BLOKOVÁNO), model bez označení = K POTVRZENÍ (doplnit `materiál …`),
 *  - zadání jen s druhem („z hliníku“, „nerez“, „aluminium“, „Edelstahl“) bez označení: druh modelu (třída hustoty) jiný =
 *    NESHODA, stejný = SHODA.
 * Čisté funkce.
 */
import { tr } from "../i18n";
import { materialClass } from "../agent-strict";
import { materialFamily } from "../material-designation";
import { MATERIALS } from "@/lib/mesh-metrics";
import type { GeomFinding } from "../w25a21/brief-geom";
import { currentMaterials } from "../w25a21i/brief-material-change";
import { changedKind } from "../w26m1/zmena-druhu"; // vlna 26 (M1): „Materiál nově hliník“
import { materialIsChange } from "../w25a21j/material-change";

/** označení materiálu v textu – čísla uvnitř nejsou rozměry */
export const MATERIAL_RES: RegExp[] = [
  /\b(?:EN\s*)?AW[\s-]*\d{4}(?:[\s-]*T\d+)?\b/giu,
  /(?<![\p{L}\d])S\s?\d{3}(?:\s?(?:J[R0-2]|MC|NL|ML|N|M))?(?:\+[A-Z]{1,2})?(?![\p{L}\d])/gu,
  /(?<![\p{L}\d.,])[1-3]\.\d{4}(?![\d])/gu,
  /(?<![\p{L}\d])(?:C\d{2}E?|\d{2,3}(?:CrMo|MnCrV|MnCrWV|MnCr|MnV|CrNiMo|NiCrMo|NiCr|SiCr|CrV|Cr|SMnPb|SMn)\d{1,2}|X\d{1,3}Cr\w*\d+(?:-\d+){0,3}|AlMgSi\d?|AlMg\d|AlSi\d\w*|CuZn\d+\w*|CuSn\d+\w*|E\d{3}|DC0\d|Hardox\s?\d{3})(?![\p{L}\d])/gu,
  // „hliník 6061“, „aluminium 7075-T6“ (vlna 28)
  /(?<=(?<!\p{L})(?:hliník\p{L}*|alumin(?:i)?um|alu)\s+)[1-8]\d{3}(?:-T\d+)?(?![\d.,]*\d|\s*(?:mm|[×x*]))/giu,
  // litina a plasty (vlna 28)
  /(?<![\p{L}\d])EN[\s-]?GJ[LSM][\s-]?\d{3}(?:-\d+)?(?![\p{L}\d])/gu,
  /(?<![\p{L}\d-])(?:POM(?:-[CH])?|PTFE|PEEK|PA\s?6(?:[.,]?6)?)(?![\p{L}\d])/gu,
  /\bAISI\s?\d{3}L?\b/giu,
  /(?<![\p{L}])(?:ČSN|CSN)\s*\d{2}\s?\d{3}(?:\.\d{1,2})?/giu,
  /(?<![\p{L}])(?:ocel\w*|steel|stahl)\s+(?:ČSN\s*)?1\d\s?\d{3}(?:\.\d{1,2})?(?![\d])/giu,
];

const key = (s: string) => {
  const k = s.trim().toUpperCase().replace(/^(?:OCEL\w*|STEEL|STAHL)\s+/u, "").replace(/^(?:ČSN|CSN)/, "").replace(/[\s-]+/g, "").replace(/^ENAW|^AW|^(?=[1-8]\d{3}(?:T\d+)?$)/, "AW").replace(/\+[A-Z]{1,2}$/, "");
  // ČSN 11 523 = „ocel 11 523“ = 11523
  return /^1\d{4}(?:\.\d+)?$/.test(k) ? `CSN${k}` : k;
};
/** známé shody označení (jedna skupina = jeden materiál) */
const SAME: string[][] = [
  ["S235JR", "1.0038", "CSN11375", "S235J0", "S235"],
  ["S355J2", "1.0577", "CSN11523", "S355J0", "S355JR", "S355"],
  ["C45", "C45E", "1.0503", "1.1191", "CSN12050"],
  ["1.4301", "X5CrNi1810", "AISI304", "CSN17240"],
  ["1.4404", "X2CrNiMo17122", "AISI316L", "CSN17349"],
  ["AW6082", "AlSi1MgMn", "3.2315", "AlMgSi1"],
  ["AW6060", "AlMgSi", "3.3206"],
  ["AW7075", "AlZn5.5MgCu", "3.4365"],
  ["42CrMo4", "1.7225", "CSN15142"],
  ["16MnCr5", "1.7131", "CSN14220"],
  ["E295", "1.0050", "CSN11500"],
].map((g) => g.map(key));
const group = (k: string) => SAME.find((g) => g.includes(k)) ?? [k];
export const sameMaterial = (a: string, b: string): boolean => {
  const ka = key(a);
  const kb = key(b);
  return ka === kb || group(ka).includes(kb);
};

/** označení materiálu v textech zadání (bez opakování) */
export function briefMaterials(texts: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of texts)
    for (const re of MATERIAL_RES)
      for (const m of t.matchAll(re)) {
        const v = m[0].replace(/^(?:ocel\w*|steel|stahl)\s+/iu, "").trim();
        if (!out.some((x) => sameMaterial(x, v))) out.push(v);
      }
  return out;
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const KIND: [string, RegExp][] = [
  ["hlinik", /\b(?:hlinik\w*|alumin\w*|alu)\b/],
  ["nerez", /\b(?:nerez\w*|stainless|edelstahl\w*|inox|rostfrei\w*)\b/],
  ["mosaz", /\b(?:mosaz\w*|brass|messing)\b/],
  ["med", /\b(?:med|medi|medeny\w*|copper|kupfer)\b/],
  ["titan", /\b(?:titan\w*)\b/],
];
/** druh materiálu ze slov zadání (bez označení) – id třídy hustoty, null = zadání druh neuvádí */
export function briefMaterialKind(texts: readonly string[]): string | null {
  const f = fold(texts.join(" "));
  const hits = KIND.filter(([, re]) => re.test(f)).map(([id]) => id);
  return hits.length === 1 ? hits[0] : null;
}

/** „Místo S235 použít hliník“ – označení za „místo / instead of / statt“ je starý materiál, nový je druh */
const withoutOld = (s: string): string =>
  MATERIAL_RES.reduce((t, re) => t.replace(new RegExp(`(?<![\\p{L}])(?:místo|namísto|misto|instead\\s+of|rather\\s+than|statt|anstatt|from|von)\\s+(?:materiálu\\s+|oceli\\s+|steel\\s+|stahl\\s+)?(?:${re.source})`, "giu"), " "), s);

/** nálezy materiálu: model `material` (třída) + `materialName` (označení) proti zadání */
export function materialFindings(texts: readonly string[], doc: { material?: string; materialName?: string }): GeomFinding[] {
  const newKind = changedKind(texts.flatMap((t) => t.split(/(?<=[.!?;])\s+|\n+/u)), KIND, fold, (s) => briefMaterials([withoutOld(s)]).length > 0);
  const want = newKind ? [] : (currentMaterials(texts) ?? briefMaterials(texts)); // kolo 12 (a21i): „Materiál nově AlMg3“ – platí nový materiál
  // třída hustoty nesoucí rovnou označení („1.2311“ z `materiál 1.2311`) je označení materiálu i bez `materialName`
  const name = doc.materialName?.trim() || (doc.material && briefMaterials([doc.material, doc.material.toUpperCase()]).length ? doc.material : undefined);
  const fam = materialFamily(doc.material ?? "ocel");
  if (want.length) {
    // kolo 13 (a21j, ver12 d11): zadání materiál výslovně MĚNÍ a model ho nemá = NESHODA (w25a21j/material-change.ts)
    if (!name) return [{ kind: materialIsChange(texts) ? "mismatch" : "added", text: tr("materiál ze zadání {0} – model ho nemá (materiál {1}); doplň: materiál {0}", want.join(" / "), doc.material ?? "ocel") }];
    if (want.some((w) => sameMaterial(w, name))) return [];
    return [{ kind: "mismatch", text: tr("materiál: zadání {0}, model {1}", want.join(" / "), name) }];
  }
  const kind = newKind ?? briefMaterialKind(texts);
  if (!kind) return [];
  const got = name ? (materialClass(name) ?? null) : fam;
  const label = (id: string) => MATERIALS.find((m) => m.id === id)?.label ?? id;
  if (got && materialFamily(got) !== kind) return [{ kind: "mismatch", text: tr("materiál: zadání {0}, model {1}", label(kind), name ?? label(doc.material ?? "ocel")) }];
  return [];
}
