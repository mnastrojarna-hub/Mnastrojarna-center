/**
 * Co po změně modelu, tolerancí nebo výkresu neodpovídá (BD28-15 až 18) – lehký seznam bez výpočtu listu pro pruh souborů,
 * předání, sdílení a hlášení na konci běhu. Přesný náhled hodnot dělá plan.ts, provedení apply.ts. Nic se tu nemění.
 */
import { formatName, modelId, sameModel, type ModelId } from "../doc-outputs";
import { modelRev } from "../engine/result-key";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { sheetBehind } from "../w28bezvykresu/sheet-state";
import { outdatedSheets } from "../w28start/sheet-outdated";
import { behindIn, latestRecords, recordState, updatePlan, type UpdateItem } from "../w26rodina/family";
import { modelPrint } from "./model-print";

/** údaje u ploch označené na starší revizi modelu */
export function staleFaces(doc: CadDoc): number {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.functional?.length) return 0;
  const rev = modelRev(doc);
  return doc.functional.filter((m) => m.face && !m.feature && m.rev && m.rev !== rev).length;
}

export type ForeignState = { file: string; format: string; /** unchecked = ještě neporovnáno · older = model se od porovnání změnil · differs = kóty nesedí · same */ state: "unchecked" | "older" | "differs" | "same"; bad: number };
/** cizí DXF / DWG připojené k dílu jako předloha: program ho nikdy nepřepíše, jen ukáže rozdíl */
export function foreignFile(doc: CadDoc): ForeignState | null {
  const r = doc.reference;
  if (!r || doc.kind === "draft" || !/^(?:dxf|dwg)$/i.test(r.format)) return null;
  const d = r.checks?.dims;
  const state = !d?.model ? "unchecked" : d.model !== modelPrint(doc) ? "older" : d.bad ? "differs" : "same";
  return { file: r.name, format: r.format.toUpperCase(), state, bad: d?.bad ?? 0 };
}
export const foreignText = (f: ForeignState): string =>
  f.state === "older" ? tr("cizí {0} „{1}“: model se od posledního porovnání změnil", f.format, f.file)
  : f.state === "unchecked" ? tr("cizí {0} „{1}“ zatím není s modelem porovnaný", f.format, f.file)
  : f.state === "differs" ? tr("cizí {0} „{1}“: {2} kót nesedí s modelem", f.format, f.file, f.bad)
  : tr("cizí {0} „{1}“ s modelem sedí", f.format, f.file);

export type Outdated = { kind: "faces" | "sheet" | "file" | "foreign"; /** id listu / záznamu exportu */ ref?: string; text: string; /** vydaná revize: nepřepíše se, vznikne nová */ issued?: true };

const fileText = (x: UpdateItem, doc: CadDoc, id: ModelId): string =>
  x.rec.what === "drawing" && sameModel(x.rec, id) ? tr("{0} „{1}“ je starší než výkres", formatName(x.rec.format), x.rec.file) : tr("{0} „{1}“ je starší než model", formatName(x.rec.format), x.rec.file);

/** vše, co neodpovídá nynějšímu modelu a tolerancím; prázdné = není co nabízet */
export function outdated(doc: CadDoc): Outdated[] {
  if (doc.kind === "draft") return [];
  const id = modelId(doc);
  const out: Outdated[] = [];
  const n = staleFaces(doc);
  if (n) out.push({ kind: "faces", text: tr("údaje u ploch jsou ze starší revize modelu ({0})", n) });
  const old = new Set(outdatedSheets(doc, id).map((x) => x.sheet.id));
  for (const s of doc.drawings ?? []) {
    const issued = s.issued ? { issued: true as const } : {};
    if (old.has(s.id)) out.push({ kind: "sheet", ref: s.id, text: tr("výkres {0} je starší než model", s.name), ...issued });
    else if (sheetBehind(doc, s)) out.push({ kind: "sheet", ref: s.id, text: tr("výkres {0} má jiné tolerance než model", s.name), ...issued });
  }
  const p = updatePlan(doc);
  const listed = new Set([...p.files, ...p.blocked].map((x) => x.rec.id));
  for (const x of p.files) out.push({ kind: "file", ref: x.rec.id, text: fileText(x, doc, id) });
  for (const x of p.blocked) out.push({ kind: "file", ref: x.rec.id, text: fileText(x, doc, id), issued: true });
  // soubor odpovídá listu, ale list má jiné tolerance než model
  for (const r of latestRecords(doc)) if (!listed.has(r.id) && behindIn(doc, r).length) out.push({ kind: "file", ref: r.id, text: tr("{0} „{1}“ má jiné tolerance než model", formatName(r.format), r.file), ...(recordState(doc, r, id) === "revision" ? { issued: true as const } : {}) });
  const f = foreignFile(doc);
  if (f?.state === "older") out.push({ kind: "foreign", text: foreignText(f) });
  return out;
}

/** krátká věta pro sdílení, předání a protokol: „výkres List 1 je starší než model, PDF „x.pdf“ je starší než výkres“ */
export const outdatedText = (l: readonly Outdated[], max = 4): string => l.slice(0, max).map((x) => x.text).join(", ") + (l.length > max ? tr(" a další ({0})", l.length - max) : "");

/** řádek předání: co se před odesláním neaktualizovalo (BD28-16) */
export function outdatedLines(doc: CadDoc): string[] {
  const l = doc.kind === "draft" ? [] : outdated(doc);
  return l.length ? [tr("⚠ Neaktuální: {0} – aktualizovat výstupy", outdatedText(l))] : [];
}
