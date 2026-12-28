/**
 * Vlna 27 (UK27-08): soubor hotových pohledů výkresu ukázky public/cad/ukazky/<název>.mnv.
 * "MNV1" | zabalený JSON { print, tapes }. `print` = otisk geometrie dokumentu: pohledy se použijí jen pro přesně tentýž model.
 */
import { docGeometryKey } from "../drawing-key";
import { drawingDoc } from "../drawing-doc";
import { makeDrawing, type DrawingMeta, type DrawingOptions, type DrawingResult } from "../drawing";
import { drawingMeta } from "../drawing-meta";
import { featureAnchors, withAnchors } from "../drawing-anchors";
import { deflate, inflate } from "../w26vykon/lite-codec";
import type { CadDoc } from "../types";
import { short, tapeMissed, tapeShape, type TapeData } from "./tape";
import { noteBug } from "../w28hlaseni/quiet";

const MAGIC = "MNV1";
export type SheetFile = { print: string; tapes: Record<string, TapeData> };

/** otisk modelu, ze kterého jsou pohledy (razítko, název ani poznámky listu do něj nepatří); z dokumentu samého – kopie pro výkres
 * dostává při každém spuštění nová id obalů pružin */
export const modelPrint = (doc: CadDoc): string => short(docGeometryKey(doc));

export async function packSheets(f: SheetFile): Promise<Uint8Array> {
  const z = await deflate(new TextEncoder().encode(JSON.stringify(f)));
  const out = new Uint8Array(4 + z.length);
  out.set(new TextEncoder().encode(MAGIC));
  out.set(z, 4);
  return out;
}
export async function openSheets(b: Uint8Array): Promise<SheetFile> {
  if (new TextDecoder().decode(b.subarray(0, 4)) !== MAGIC) throw new Error("bad sheet file");
  return JSON.parse(new TextDecoder().decode(await inflate(b.subarray(4)))) as SheetFile;
}

/** List z hotových pohledů; `null` = model je jiný nebo list chce geometrii, která v souboru není – počítá jádro. */
export function replaySheet(f: SheetFile, doc: CadDoc, meta: DrawingMeta, opts: Partial<DrawingOptions>): DrawingResult | null {
  if (doc.kind !== "assembly" || opts.springs === "full" || modelPrint(doc) !== f.print) return null;
  const body = tapeShape<Parameters<typeof makeDrawing>[0]>(f.tapes[""] ?? {});
  // osy pružin a závity zná v poloze zadané odkazem až stavba modelu – jsou v záznamu
  const marks = f.tapes[""]?.["meta.marks"] as Pick<DrawingMeta, "springs" | "threadMarks"> | undefined;
  const extra: Parameters<typeof makeDrawing>[3] = {};
  for (const m of opts.models ?? []) {
    if (!f.tapes[m.id]) return null;
    extra[m.id] = tapeShape(f.tapes[m.id]);
  }
  try {
    const out = makeDrawing(body, drawingMeta(doc, drawingDoc(doc, "simple"), { ...meta, ...marks }, opts), opts, extra);
    if ([body, ...Object.values(extra)].some((s) => tapeMissed(s).length)) return null;
    return { ...out, views: withAnchors(out.views, featureAnchors(doc)) };
  } catch (bug0) {
    noteBug(bug0, "sheets.replaySheet");
    return null;
  }
}
