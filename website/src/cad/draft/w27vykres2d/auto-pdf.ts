/** PDF bez ptaní (převod víc souborů najednou, agenti): listy z výkresu, jinak model na vhodný papír v normalizovaném měřítku. */
import { tr } from "../../i18n";
import type { DraftModel } from "../model";
import { plotPages, type PlotRequest } from "../layout/cmd-plot";
import { loadPdfFont, pagesToPdf } from "../layout/pdf";
import { layoutsOf } from "../layout/sheets";
import { shopNumber } from "./measure";
import { pickSheet } from "./sheet";

export async function autoPdf(m: DraftModel, name: string): Promise<{ data: Uint8Array; text: string }> {
  // prázdné „Layout1“ z AutoCADu (jen výřez bez rámečku) se netiskne
  const drawn = layoutsOf(m).filter((l) => l.entities.some((e) => e.type !== "viewport"));
  const s = pickSheet(m);
  const req: PlotRequest[] = drawn.length ? drawn.map((l) => ({ format: "pdf", style: "mono", target: { kind: "layout", id: l.id } })) : [{ format: "pdf", style: "mono", target: { kind: "model" }, explicitModel: true, size: s.size, landscape: s.landscape, ratio: s.ratio }];
  const pages = req.flatMap((r) => plotPages(m, r));
  const data = await pagesToPdf(pages, { title: name, font: (await loadPdfFont()) ?? null });
  return { data, text: tr("{0} stran, první {1} × {2} mm, měřítko {3}", pages.length, shopNumber(pages[0].w, 0), shopNumber(pages[0].h, 0), pages[0].ratio.replace(".", ",")) };
}
