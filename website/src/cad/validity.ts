/**
 * Která kontrola platnosti tělesa proběhla (vlna 22, bod 22a zprávy majitele): rychlá kontrola BRepCheck po stavbě (do limitu
 * ploch) nestačí na tvrzení „platné“ – v rychlé metodě se odchylka křivky hrany od plochy měří jen v několika bodech.
 * Přesná kontrola (`kontrola přesně` / `check exact` / `prüfen genau`, automaticky před exportem STEP / BREP do
 * `EXACT_AUTO_FACES` ploch, tlačítko „Přesná kontrola“ v aplikaci) ji počítá přesně. Výstup vždy říká, co proběhlo:
 * rychlá / přesná / nekontrolováno – řádek Geometrie (`stav`), řádek D (`vcheck=exact` po přesné kontrole), JSON
 * `docs[].validCheck`.
 *
 * Čistý modul (typy, meze, texty) – jádro je v `validity-kernel.ts`, paměť výsledků v `engine/validity-store.ts`.
 */
import { badIdsText } from "./check-ids";
import { getLang, tr } from "./i18n";

export type ValidityMethod = "exact" | "fast" | "none";
export type ValidityResult = {
  /** která kontrola proběhla: přesná, rychlá (přesná nad limitem ploch), žádná */
  method: ValidityMethod;
  /** výsledek; null = nezkontrolováno */
  valid: boolean | null;
  faces: number;
  solids: number;
  /** ploch s vadou podle přesné kontroly */
  badFaces: number;
  ms: number;
  /** proč přesná kontrola neproběhla: ploch nad limitem, prázdný model */
  why?: "faces" | "empty";
  /** čísla vadných ploch a hran (F / E od 1) – Q-B06 */
  badFaceIds?: number[];
  badEdgeIds?: number[];
  /** kontrola po tělesech (Q-B06): těles zkontrolovaných a přeskočených (nad limit ploch na těleso) */
  checked?: number;
  skipped?: number;
  /** N19-21: výsledek z mezipaměti – tatáž geometrie (otisk BREP), verze jádra a metoda už přesně zkontrolovaná */
  cached?: true;
};

/** do kolika ploch se přesná kontrola spustí sama před exportem objemového formátu (STEP, BREP) */
export const EXACT_AUTO_FACES = 400;
/** do kolika ploch proběhne přesná kontrola na vyžádání (`kontrola přesně`) */
export const EXACT_MAX_FACES = 5000;
/** nad kolik ploch se platnost souboru při kontrole exportu nekontroluje (drahé) – `valid: null`; přísný režim mez nemá */
export const EXPORT_VALID_FACES = 3000;

const secs = (ms: number) => {
  const s = (Math.round(ms / 10) / 100).toFixed(2);
  return getLang() === "en" ? s : s.replace(".", ",");
};

/** označení kontroly pro řádek Geometrie: „rychlá kontrola“ / „přesná kontrola“ */
export const checkLabel = (m: "fast" | "exact"): string => (m === "exact" ? tr("přesná kontrola") : tr("rychlá kontrola"));

/**
 * Řádek výsledku přesné kontroly (příkaz `kontrola přesně`, export): „Platnost: přesná kontrola (BRepCheck přesnou metodou) –
 * platné, 19 ploch, 0,15 s“ / „… – NEPLATNÉ: 14 z 19 ploch …“ / „… neprovedena (5200 ploch > 5000) – platí rychlá kontrola …“.
 */
export function validityText(v: ValidityResult, fast?: boolean | null, limit = EXACT_MAX_FACES): string {
  const ids = badIdsText(v);
  const bySolid = v.checked !== undefined && (v.checked > 1 || (v.skipped ?? 0) > 0) ? " " + tr("(po tělesech: zkontrolováno {0}, přeskočeno {1})", v.checked, v.skipped ?? 0) : "";
  if (v.method === "exact") {
    // N19-21: výsledek z mezipaměti – řádek to řekne (čas je čas načtení, ne výpočtu)
    const cached = v.cached ? " · " + tr("výsledek z mezipaměti (stejná geometrie, jádro i metoda)") : "";
    if (v.valid) return tr("přesná kontrola platnosti (BRepCheck přesnou metodou) – platné, ploch {0} · {1} s", v.faces, secs(v.ms)) + bySolid + cached;
    return tr("přesná kontrola platnosti (BRepCheck přesnou metodou) – NEPLATNÉ: {0} z {1} ploch má vadu (křivka hrany mimo plochu v toleranci, drát nebo orientace) – jiný CAD může těleso odmítnout; opravte prvek, po kterém vada vznikla", v.badFaces, v.faces) + bySolid + (ids ? ` [${ids}]` : "") + cached;
  }
  if (v.why === "empty") return tr("přesná kontrola platnosti neprovedena – model nemá těleso");
  // Q-B06: část těles přeskočena (nad limit ploch na těleso), zkontrolovaná platná → „přesně neověřeno“, ne ✓
  if (v.skipped) return tr("PŘESNĚ NEOVĚŘENO – přesná kontrola po tělesech: zkontrolováno {0} těles bez vady, přeskočeno {1} (nad {2} ploch na těleso)", v.checked ?? 0, v.skipped, limit);
  const fastText = fast === true ? tr("rychlá kontrola: platné") : fast === false ? tr("rychlá kontrola: NEPLATNÉ") : tr("rychlá kontrola neproběhla");
  return tr("přesná kontrola platnosti neprovedena ({0} ploch > {1}) – {2}", v.faces, limit, fastText);
}
