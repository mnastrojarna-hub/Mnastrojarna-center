/**
 * Export 2D výkresu klikáním (OK27-08): cíl se vybere hned při kliknutí, převod jde týmž textovým příkazem jako dřív a soubor
 * z něj si vyzvedne `takeDraftExport`. Víc exportů za sebou čeká ve frontě, každý se svým řádkem.
 */
import { tr } from "@/cad/i18n";
import type { DraftExportFormat } from "@/cad/draft/io";
import { pickSaveTarget, type SavedFile } from "@/lib/save-file";
import type { DraftUiApi } from "../draft/ui-ext";
import { saveOp } from "./save-op";
import { quiet } from "@/cad/w28hlaseni/quiet";

type Waiting = { target: SavedFile; give: (data: Promise<BlobPart>) => void };
let waiting: Waiting | null = null;
/** pracovní plocha předá data příkazu `export` čekajícímu řádku; false = nikdo nečeká (příkaz napsaný ručně) */
export function takeDraftExport(data: () => Promise<BlobPart>): boolean {
  const w = waiting;
  waiting = null;
  w?.give(data());
  return !!w;
}

export async function exportDraft(api: DraftUiApi, line: string, fmt: DraftExportFormat, name?: string): Promise<void> {
  const mime = fmt === "dxf" ? "image/vnd.dxf" : "image/vnd.dwg";
  const base = (name ?? "").replace(/["„“”]/g, "").trim() || api.doc.name;
  const target = await pickSaveTarget(`${base.replace(/[\\/:*?"<>|]+/g, "_")}.${fmt}`, mime);
  if (!target) return api.flash(tr("Export {0} zrušen.", fmt.toUpperCase()));
  await saveOp({ lane: "draft", what: fmt.toUpperCase(), target, mime }, async (h) => {
    h.step(undefined, tr("převod do {0}", fmt.toUpperCase()));
    let got: Promise<BlobPart> | null = null;
    waiting = { target, give: (d) => (got = d) };
    try {
      const bad = (await api.run(line)).find((r) => !r.ok);
      if (bad && !bad.ok) throw new Error(bad.error);
      if (!got) throw new Error(tr("soubor nebyl zapsán"));
      return await (got as Promise<BlobPart>);
    } finally {
      waiting = null;
    }
  }, () => undefined).catch((bug0) => quiet(bug0, "draft-save.exportDraft", undefined)); // chyba zůstává ve svém řádku
}
