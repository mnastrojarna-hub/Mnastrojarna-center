/**
 * VER6-PRUZINA-MATERIAL (vlna 24, kolo 10): pružina z tabulky v dílu, který už má jiné prvky, si materiál dílu nepřevezme
 * (to platí jen pro prázdný díl – springDocMaterial, RPL-SPRING-01). Je-li materiál pružiny jiné třídy než materiál dílu
 * (`pružina … materiál 1.4310` v dílu z oceli), hmotnost i razítko dílu počítají s materiálem dílu – dřív bez jediné hlášky.
 * Jedno pravidlo pro text (⚠ spring.material-mismatch u řádku, engine/ops/feature.ts), průvodce pružin (hláška po vložení)
 * i formulář prvku (řádek ⚠ pod tabulkou).
 */
import { tr } from "../i18n";
import { materialClassLabel } from "../bom-model";
import type { CadDoc, Feature } from "../types";
import { materialLabel, springMaterial, springPartMaterial, type SpringMaterialId } from "./materials";
import { isSpringExt, kindOfExt } from "./registry";

export type SpringMaterialMismatch = {
  /** materiál pružiny (id tabulky) */
  spring: SpringMaterialId;
  /** třída materiálu dílu, kterou by pružina potřebovala (nerez / ocel) */
  springClass: string;
  /** třída materiálu dílu (id z MATERIALS) */
  part: string;
};

/** třída materiálu dílu: označení oceli z nabídky (1.2311 …) = ocel, 1.4xxx = nerez */
const partClass = (m: string | undefined): string => (m === undefined || m === "" ? "ocel" : /^1\.4\d{3}$/.test(m) ? "nerez" : /^1\.\d{4}$/.test(m) ? "ocel" : m);

/** nesoulad materiálu pružiny a dílu, nebo null (prázdný díl převezme materiál pružiny – pravidlo RPL-SPRING-01) */
export function springMaterialMismatch(doc: CadDoc, f: Feature): SpringMaterialMismatch | null {
  const ext = String((f as { ext?: string }).ext ?? "");
  if (f.type !== "ext" || !isSpringExt(ext) || doc.kind === "assembly" || doc.kind === "draft") return null;
  if (!doc.features.some((x) => x.type !== "datum" && x.id !== f.id)) return null;
  const k = kindOfExt(ext);
  if (!k) return null;
  const data = ((f as { data?: Record<string, unknown> }).data ?? {}) as Record<string, unknown>;
  const m = springMaterial(data.material ?? (k.defaults() as Record<string, unknown>).material);
  const springClass = springPartMaterial(m.id).material;
  const part = doc.material ?? "ocel";
  return springClass === partClass(part) ? null : { spring: m.id, springClass, part };
}

/** text hlášky s návrhem (⚠ spring.material-mismatch; tentýž text v průvodci i ve formuláři) */
export function springMaterialNote(doc: CadDoc, f: Feature): string | null {
  const x = springMaterialMismatch(doc, f);
  if (!x) return null;
  return tr(
    "pružina „{0}“ je z materiálu {1}, díl má materiál {2} – hmotnost i razítko dílu počítají s materiálem {2}; návrh: pružinu jako samostatný díl (nový díl + pružina …, materiál převezme), nebo celý díl: materiál {3}",
    f.name,
    materialLabel(x.spring),
    materialClassLabel(x.part),
    x.springClass,
  );
}
