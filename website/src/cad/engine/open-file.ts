/**
 * Dokument ze vstupního souboru hostitele (CAD-HEADLESS-NAVRH.md kap. 2.5 „Předání dokumentů“): `otevřít "…"`, CLI `--open`,
 * HTTP `open`. Čte se přes `host.inputs` (FileSource); .mcad / .json = dokument (`internBlobs`), STEP / BREP / síťové
 * formáty přes `prepareImport` – sestava STEP se rozdělí na díly jádrem hostitele (`kernel.stepSplit`, ne přes klienta
 * prohlížeče), DWG a DXF jako 2D výkres (skica jen na výslovné přání, `as: "sketch"`). Výsledek je dokument pro novou záložku.
 */
import { paintDoc } from "../asm-color";
import { internBlobs } from "../blobs";
import { stampAgentNotes } from "../drawing-notes-rules";
import { BIG_STEP, prepareImportWith } from "../formats/import-core";
import { backParts } from "../w26vykon/read-slices";
import { tr } from "../i18n";
import { emptyDoc, uid, type CadDoc, type Feature } from "../types";
import type { EngineHost } from "./host";

export type OpenedDoc = { doc: CadDoc; file: string; note?: string };

import { parseCloudLink } from "../w26cloud/cloud";
import { ownExt } from "../w28jmeno/old-name";
import { stripModelRev } from "./project-json";
import { readProjectText } from "../w28rychlost/pack-file";

const isDocJson = (v: unknown): v is CadDoc => !!v && typeof v === "object" && typeof (v as CadDoc).name === "string" && Array.isArray((v as CadDoc).features);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** DWG → DXF pro skicu (stejný převod jako `importFile` se sketch v okně) */
async function dwgToDxf(name: string, data: Uint8Array): Promise<Uint8Array> {
  const { draftImport, draftExport } = await import("../draft/io");
  const r = await draftImport(name, data, { worker: false });
  const x = await draftExport(r.model, "dxf", { name: "skica" });
  return x.data;
}

/** Přečte `name` ze vstupů hostitele a vrátí dokument. Chybějící soubor = `MissingInputError` (✗ `file.missing`). */
export async function readDocument(host: Pick<EngineHost, "inputs" | "kernel" | "projectReports">, name: string, as?: "sketch"): Promise<OpenedDoc> {
  // vlna 26 (M26-01 doplněk): sdílený odkaz / kód, nebo obrázek s QR kódem odkazu (w26gui/open-share.ts)
  const sh = await import("../w26gui/open-share");
  const shared = async (link: string, file: string): Promise<OpenedDoc> => {
    const s = await sh.openSharedDoc(link);
    return { doc: stampAgentNotes(internBlobs(stripModelRev(s.doc)), "loaded"), file, note: sh.sharedNote(s) };
  };
  if (parseCloudLink(name)) throw new Error(tr("Sestavu z cloudu otevřete v okně programu: Soubor → Otevřít sdílený dokument."));
  if (sh.looksLikeLink(name)) return shared(name, tr("sdílený odkaz"));
  const step = /\.(step|stp)$/i.test(name) ? await host.inputs.open?.(name) : null;
  if (step && step.file.size > BIG_STEP) {
    // velký STEP po blocích z disku (A5) – celý se do paměti nečte
    const short = step.name.replace(/^.*[\\/]/, "");
    const res = await prepareImportWith(new File([step.file], short), (bytes, fileName) => host.kernel.stepSplit(bytes, fileName), async (_file, fileName) => backParts(step.file, await host.kernel.stepSplitFile(step.file, fileName, step.path)));
    if (res.kind === "unsupported") throw new Error(res.message);
    if (res.kind === "assembly") return { doc: res.doc, file: step.name, note: res.note };
  }
  let f: Awaited<ReturnType<typeof host.inputs.read>>;
  try {
    f = await host.inputs.read(name);
  } catch (e) {
    if (!sh.maybeCode(name)) throw e;
    // soubor toho jména není: kód odkazu složený jen z písmen
    try {
      return await shared(name, tr("sdílený odkaz"));
    } catch (e2) {
      throw sh.surelyCode(name) ? e2 : e;
    }
  }
  if (sh.IMAGE_RE.test(f.name) && sh.isImage(f.data)) return shared(await sh.linkFromImage(f.data, f.name), f.name);
  const ext = ownExt((/\.([^.]+)$/.exec(f.name)?.[1] ?? "").toLowerCase());
  const base = f.name.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "") || f.name;
  if (ext === "mcad" || ext === "json") {
    let raw: unknown;
    try {
      raw = JSON.parse(await readProjectText(f.data));
    } catch (e) {
      throw new Error(tr("„{0}“ není platný JSON dokumentu: {1}", name, errText(e)));
    }
    if (!isDocJson(raw)) throw new Error(tr("„{0}“ není dokument MCAD (chybí název nebo prvky)", name));
    host.projectReports?.(raw);
    const shapes = await import("../w28rychlost/file-shapes");
    shapes.noteShapes(raw);
    // revize modelu patří souboru (engine/project-json.ts); dokument otevřený ze souboru z disku (otevřít, CLI --open, HTTP
    // open) nese text, který agent v tomto běhu nevytvořil – původ „loaded“ (vlna 23, D1: ⚠, ne ✗; co agent změní, je jeho),
    // ať JSON tvrdí cokoli („by":"user" v souboru nekoupí víc než ⚠)
    const doc = stampAgentNotes(internBlobs(stripModelRev(raw)), "loaded");
    if (host.kernel.asmKnow) await shapes.partShape(doc, host.kernel.asmKnow); // těžký díl: jádro začne hotovým tělesem
    return { doc, file: f.name };
  }
  if (as === "sketch" && ext !== "dxf" && ext !== "dwg") throw new Error(tr("„{0}“: jako skicu jde otevřít jen DXF nebo DWG", f.name));
  if (ext === "dxf" || ext === "dwg") {
    if (as === "sketch") {
      if (ext === "dwg") f = { ...f, name: f.name.replace(/\.dwg$/i, ".dxf"), data: await dwgToDxf(f.name, f.data) };
    } else {
      const { draftImport } = await import("../draft/io");
      const { emptyDraftDoc, normalizeDraftDoc } = await import("../draft/doc");
      const r = await draftImport(f.name, f.data, { worker: false });
      const doc = normalizeDraftDoc({ ...emptyDraftDoc(base), draft: r.model });
      const hint = ext === "dxf" ? ` ${tr("Obrys do dílu: otevřít \"{0}\" jako skicu.", f.name)}` : "";
      return { doc, file: f.name, note: `${r.note}${hint}` };
    }
  }
  const file = new File([f.data as BlobPart], f.name.replace(/^.*[\\/]/, ""));
  const res = await prepareImportWith(file, (bytes, fileName) => host.kernel.stepSplit(bytes, fileName));
  if (res.kind === "unsupported") throw new Error(res.message);
  if (res.kind === "assembly") return { doc: res.doc, file: f.name, note: res.note };
  if (res.kind === "body") {
    const feat: Feature = { id: uid(), name: `Import ${res.fileName}`, type: "import", fileName: res.fileName, format: res.format, data: res.data, ...(res.ref ? { ref: true } : {}) };
    return { doc: { ...emptyDoc(base), kind: "part", ...paintDoc(res.paint), features: [feat] }, file: f.name, ...(res.note ? { note: res.note } : {}) };
  }
  const sk: Feature = { id: uid(), name: res.name, type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: res.entities };
  return { doc: { ...emptyDoc(base), kind: "part", features: [sk] }, file: f.name, ...(res.note ? { note: res.note } : {}) };
}
