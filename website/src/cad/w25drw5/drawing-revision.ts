/**
 * Vlna 25 kolo 14 (drw5, bod 4 – cizí agent kola 13 T05): výkres, který už odešel jako soubor (PDF / DXF …) z dřívější
 * revize modelu, se po změně modelu vydával znovu bez záznamu revize („Revize: žádné“) a řádek D hlásil `stale=export`,
 * i když řádky F hned pod ním zapsaly soubory nové revize.
 *
 *  - **Revize (plán 4d.1 – změna = ZÁMĚRNÁ ZMĚNA i v revizi výkresu):** nevydaný list, jehož soubor odešel z jiné revize
 *    modelu, dostane při novém výstupu ℹ `drawing.revision-suggested` s příkazem `výkres vydat A "popis změny"` (nabídka).
 *    Vydaný list ze starší revize hlásí dál ⚠ `drawing.stale` (vyžaduje novou revizi; přísný režim ✗) – tady se neopakuje.
 *  - **Řádek D:** záznam exportu, jehož soubor tento běh přepsal souborem nynější revize (řádek F se stejným názvem),
 *    už zastaralý výstup není – `stale=export` zůstane jen u souborů, které opravdu zůstaly ze starší revize.
 */
import { modelId, sameModel, staleExports } from "../doc-outputs";
import type { CadDoc, ExportRecord } from "../types";

const DRAWING_FMT = new Set(["pdf", "dxf", "dwg", "svg"]);

/** zastaralé záznamy výkresových souborů dokumentu (z jiné revize modelu) */
export function staleDrawingFiles(doc: CadDoc): ExportRecord[] {
  if (doc.kind === "draft") return [];
  const id = modelId(doc);
  return staleExports(doc, id).filter((r) => r.what === "drawing" && DRAWING_FMT.has(r.format) && !sameModel(r, id));
}

/**
 * ℹ nabídka revize: `prior` = zastaralé výkresové soubory PŘED novým výstupem; vrací argumenty hlášky, nebo null (nic
 * neodešlo dřív, nebo jsou listy vydané – to hlásí ⚠ drawing.stale)
 */
export function revisionHint(doc: CadDoc, prior: readonly ExportRecord[]): string[] | null {
  if (!prior.length || doc.kind === "draft") return null;
  const unissued = (doc.drawings ?? []).filter((s) => !s.issued && (!prior.some((r) => r.sheets?.length) || prior.some((r) => !r.sheets?.length || r.sheets.includes(s.id))));
  if (!unissued.length) return null;
  const r = prior[prior.length - 1];
  return [unissued.map((s) => `„${s.name}“`).join(", "), `${r.file} (${r.modelRev})`, modelId(doc).rev];
}

/** záznamy exportů přepsané tímto během souborem nynější revize (stejný formát a název souboru) */
export function rewrittenThisRun(doc: CadDoc, files: readonly { name: string; format: string; doc: string; modelRev?: string }[]): Set<string> {
  const id = modelId(doc);
  const out = new Set<string>();
  for (const r of staleExports(doc, id))
    if (files.some((f) => f.doc === doc.name && f.format.toLowerCase() === r.format && f.name === r.file && (!f.modelRev || f.modelRev === id.rev)) && !r.revStale) out.add(r.id);
  return out;
}

/** `stale=` řádku D po zápisu výstupů běhu: „export“ zmizí, když všechny zastaralé soubory tento běh přepsal */
export function staleAfterOutputs(stale: readonly string[] | undefined, doc: CadDoc, files: readonly { name: string; format: string; doc: string; modelRev?: string }[]): string[] | undefined {
  if (!stale?.includes("export")) return stale ? [...stale] : undefined;
  const left = staleExports(doc).filter((r) => !rewrittenThisRun(doc, files).has(r.id));
  const next = left.length ? [...stale] : stale.filter((k) => k !== "export");
  return next.length ? next : undefined;
}

type Summary = { name: string; stale?: string[] };
type Reporter = { entries: readonly { code?: string; doc?: string }[]; code(c: "drawing.revision-suggested", o: { doc: string; args: string[] }): unknown };

/**
 * závěr běhu CLI (cli/job.ts `finishRun`) po zápisu výstupů: opraví `stale=` řádků D a přidá ℹ nabídku revize pro dokument,
 * jehož výkresový soubor běh zapsal, zatímco záznam dřívějšího souboru výkresu je ze starší revize modelu
 */
export function afterOutputs(docs: Summary[], all: readonly CadDoc[], files: readonly { name: string; format: string; doc: string; modelRev?: string }[], rb: Reporter): void {
  for (const s of docs) {
    const doc = all.find((d) => d.name === s.name);
    if (!doc) continue;
    const fixed = staleAfterOutputs(s.stale, doc, files);
    if (fixed) s.stale = fixed;
    else delete s.stale;
    const drew = files.some((f) => f.doc === doc.name && DRAWING_FMT.has(f.format.toLowerCase()));
    const hint = drew ? revisionHint(doc, staleDrawingFiles(doc)) : null;
    if (hint && !rb.entries.some((x) => x.code === "drawing.revision-suggested" && x.doc === doc.name)) rb.code("drawing.revision-suggested", { doc: doc.name, args: hint });
  }
}
