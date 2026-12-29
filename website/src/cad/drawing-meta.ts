/**
 * Údaje listu, které výkres bere z dokumentu bez tělesa (poznámky, svary sestavy, technické podmínky, tabulky pružin a ozubení,
 * značky závitů). Stejně je doplní jádro (kernel-ops.ts) i list z hotových pohledů ukázky (w27ukazky/sheets.ts).
 */
import { asmWeldMarks } from "./asm-weld";
import type { DrawingMeta, DrawingOptions } from "./drawing";
import { formNotesOfDoc, springMarksOf } from "./drawing-doc";
import { springDrawTables } from "./drawing-springtable";
import { tubeArcs, tubeDrawTables } from "./w28trubky/table";
import { drawingGearTables } from "./gears/data";
import { pmiMarksOf } from "./pmi-marks";
import { isSpringExt } from "./springs/registry";
import type { CadDoc } from "./types";
import { techPmi, techRowsOf } from "./w26vyroba/tech-table";
import { threadMarksOf } from "./w26vykres/thread-marks";

/** `dd` = dokument pro výkres (`drawingDoc`); značky svarů dílu doplní jádro předem ze stavu stavby */
export function drawingMeta(doc: CadDoc, dd: CadDoc, meta0: DrawingMeta, opts?: Partial<DrawingOptions>): DrawingMeta {
  // poznámky k plechu (křížový zlom) do patičky – z dokumentu, pokud je volající nedodal
  let meta: DrawingMeta = meta0.formNotes ? meta0 : { ...meta0, formNotes: formNotesOfDoc(doc) };
  // značky svarů sestavy (U12, `sestava svar` – cad/asm-weld.ts): místo spoje v souřadnicích komponenty A → svět sestavy
  if (!meta.welds && doc.kind === "assembly" && doc.asmWelds?.length) meta = { ...meta, welds: asmWeldMarks(doc) };
  // popisy ploch a oblastní úpravy z modelu (vlna 23, R2 / R3) – výkres je bere z modelu, ne z poznámek listu
  if (!meta.pmi && doc.functional?.some((x) => x.kind === "note" || x.kind === "treatment")) meta = { ...meta, pmi: pmiMarksOf(doc) };
  // technické podmínky (vlna 26, N19-19a): tabulka na 1. listu výkresu (nebo podle volby), k plochám odkazy „TP n“
  if (!meta.tech && opts?.techTable !== false && (opts?.techTable || opts?.techOnly || opts?.techPlace || (meta.sheetIndex ?? 1) <= 1)) {
    const rows = techRowsOf(doc);
    if (rows.length) meta = { ...meta, tech: rows, ...(opts?.techOnly ? {} : { pmi: [...(meta.pmi ?? []), ...techPmi(doc)] }) };
  }
  // tabulka údajů pružin (EN ISO 2162-2) z prvků spring.* – drawing-springtable.ts; z dokumentu, ne z kopie pro výkres
  // (tam je tlačná pružina z tabulky nahrazená obalem vinutí ISO 2162-1)
  if (opts?.springTable && !meta.springData) meta = { ...meta, springData: springDrawTables(doc) };
  // tabulka ohýbané trubky (TR28-08) – výchozí zapnuto, určuje celý tvar trubky
  if (!meta.tubes && opts?.tubeTable !== false && dd.kind !== "assembly") {
    const tubes = tubeDrawTables(doc);
    if (tubes.length) meta = { ...meta, tubes, weldArcs: meta.weldArcs ?? tubeArcs(doc) }; // oblouky trubky určuje tabulka, ne značky středů
  }
  // díl s pružinou (REG4-2-2): očka / háky určuje tabulka pružiny – R16 je nekontroluje (drawing-centers); z dokumentu, ne z meta
  if (dd.kind !== "assembly" && doc.features.some((f) => !f.suppressed && f.type === "ext" && isSpringExt(f.ext))) meta = { ...meta, springPart: true };
  // tabulka ozubení kol dílu (čistá data z tabulek kol, bez jádra) – drawing-geartable.ts; R22: výchozí zapnuto
  if (!meta.gears && opts?.gearTable !== false && dd.kind !== "assembly") meta = { ...meta, gears: drawingGearTables(doc) }; // TG2-TABULKA-2X: polotovar + zuby = jedna tabulka
  // osy drátu zjednodušených pružin (poloha odkazem je známá ze stavby výše)
  if (!meta.springs && opts?.springs !== "full") {
    const marks = springMarksOf(dd);
    if (marks.length) meta = { ...meta, springs: marks };
  }
  // závity podle ISO 6410-1 (vlna 26, w26vykres/threads.ts): tenké čáry druhého průměru v pohledech i v řezu
  if (!meta.threadMarks) {
    const marks = threadMarksOf(doc);
    if (marks.length) meta = { ...meta, threadMarks: marks };
  }
  return meta;
}
