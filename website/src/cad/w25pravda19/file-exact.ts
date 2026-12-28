/**
 * Vlna 25 kolo 19 (stopa pravda, N19-14): přesná kontrola SOUBORU nad 400 ploch.
 *
 * Automatická kontrola exportu STEP ověří soubor přesně jen do `EXACT_AUTO_FACES` (400) ploch; větší díl dostal
 * ℹ „PŘESNĚ NEOVĚŘENO“, J `export=unchecked` – a řádek P přesto radil `předat`. Rada teď vede na `kontrola přesně step`,
 * proto ten příkaz musí soubor nad 400 ploch skutečně přesně ověřit:
 *
 *  - `kontrola přesně step` kontroluje znovu načtený soubor přesně až do `EXACT_MAX_FACES` (5000) ploch;
 *  - výsledek ✓ (věrná kopie, přesná kontrola souboru) si MNCAD zapamatuje k otisku geometrie (jako `kontrola přesně` těleso –
 *    validity-store.ts); následný `export step` TÉŽE geometrie převezme výsledek místo ℹ PŘESNĚ NEOVĚŘENO (zápis STEP je
 *    deterministický – stejný model, stejné entity souboru) a `předat step` ho bere jako ověřený soubor;
 *  - změna geometrie výsledek zneplatní (jiný otisk).
 */
import { tr } from "../i18n";
import type { ExportCheck } from "../agent-out";
import type { CadDoc } from "../types";
import { geometrySig, modelRev } from "../engine/result-key";
import type { Workspace } from "../engine/workspace";
import { EXACT_AUTO_FACES } from "../validity";
import { quiet } from "../w28hlaseni/quiet";

type Entry = { sig: string; rev: string; format: "step" | "brep" };
const stores = new WeakMap<object, Map<string, Entry>>();

/** zapamatuje ✓ přesné kontroly souboru (`kontrola přesně step`) k otisku geometrie dokumentu */
export function noteFileExact(ws: Workspace, key: string, doc: CadDoc, c: ExportCheck, format: "step" | "brep" = "step"): void {
  let m = stores.get(ws.asm);
  if (!m) stores.set(ws.asm, (m = new Map()));
  if (c.ok && c.level !== "note" && c.validCheck === "exact") m.set(`${format}|${key}`, { sig: geometrySig(doc), rev: modelRev(doc), format });
  else m.delete(`${format}|${key}`);
}

/** revize modelu, pro kterou soubor prošel přesnou kontrolou (jen pro NYNĚJŠÍ geometrii), jinak null */
export function fileExactRev(ws: Workspace, key: string, doc: CadDoc, format: "step" | "brep" = "step"): string | null {
  const e = stores.get(ws.asm)?.get(`${format}|${key}`);
  return e && e.sig === geometrySig(doc) ? e.rev : null;
}

/**
 * Kontrola exportu: ℹ „PŘESNĚ NEOVĚŘENO“ (soubor odpovídá modelu, přesná platnost souboru neproběhla) se stane ✓, když
 * `kontrola přesně step` téže geometrie soubor přesně ověřila. Jiné výsledky (✗, ⚠, ✓) beze změny.
 */
export function withFileExact(ws: Workspace, key: string, doc: CadDoc, c: ExportCheck, format: "step" | "brep"): ExportCheck {
  if (!(c.ok && c.level === "note")) return c;
  const rev = fileExactRev(ws, key, doc, format);
  if (!rev) return c;
  const head = c.line.replace(/^[✓⚠✗ℹ]\s*/, "").replace(/;\s*[^;]*$/, "");
  return { ...c, level: "ok", validCheck: "exact", line: `✓ ${head}; ${tr("přesná kontrola souboru: věrná kopie (kontrola přesně step téže revize {0})", rev)}` };
}

/**
 * `předat step` (N19-14, „předání nepotvrdí neprověřený soubor“): díl s jedním tělesem nad `EXACT_AUTO_FACES` ploch, jehož
 * soubor pro nynější geometrii neprošel `kontrola přesně step`, je otevřený bod předání (stav BLOKOVÁNO, STEP se nevydá).
 * Díl do 400 ploch ověří export sám; sestava / více těles se kontroluje po tělesech (exactSkipped → řádek P a rada).
 */
export async function stepHandoverOpen(kernel: { validity: (d: CadDoc, maxFaces?: number) => Promise<{ faces: number; solids: number }> }, ws: Workspace, key: string, doc: CadDoc): Promise<string[]> {
  if ((doc.kind ?? "part") !== "part" || !doc.features.length) return [];
  if (fileExactRev(ws, key, doc)) return [];
  const v = await kernel.validity(doc, 0).catch((bug0) => quiet(bug0, "file-exact.v", null)); // jen počet ploch a těles (mez 0 = přesná kontrola neběží)
  if (!v || v.solids > 1 || v.faces <= EXACT_AUTO_FACES) return [];
  return [tr("STEP: přesná kontrola souboru pro tuto revizi neproběhla ({0} ploch > {1}) – spusť kontrola přesně step, pak předat znovu; do té doby soubor NEOVĚŘENO", v.faces, EXACT_AUTO_FACES)];
}
