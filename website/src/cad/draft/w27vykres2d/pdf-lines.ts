/** PDF jako čáry (DD27-11, druhá dávka): vektorové PDF se otevře jako výkres v mm papíru, čáry podle druhu na vlastních vrstvách. */
import { tr } from "../../i18n";
import { PDF_THIN, pdfPagesToDraft, readPdfPages, type PdfJsLike } from "../../reference/pdf";
import { registerCommand } from "../commands";
import type { DraftEntity, DraftLayer, DraftModel } from "../model";
import { fileBytes, pdfReader, pickFiles } from "./attach-files";

const LAYERS: [string, number, string, number][] = [["OBRYS", 7, "Continuous", 0.5], ["TENKÉ", 8, "Continuous", 0.18], ["OSY", 1, "CENTER", 0.25], ["SKRYTÉ", 5, "HIDDEN", 0.25], ["TEXTY", 3, "Continuous", 0.25]];

/** rozdělí čáry na vrstvy podle druhu */
export function layered(m: DraftModel): DraftModel {
  const of = (e: DraftEntity) => (e.type === "text" ? "TEXTY" : e.linetype === "CENTER" ? "OSY" : e.linetype === "HIDDEN" ? "SKRYTÉ" : e.layer === PDF_THIN ? "TENKÉ" : "OBRYS");
  const used = new Set<string>();
  const entities = m.entities.map((e) => {
    const { linetype: _l, ...r } = e;
    const layer = of(e);
    used.add(layer);
    return { ...r, layer } as DraftEntity;
  });
  const base = m.layers.find((l) => l.name === "0")!;
  const layers: DraftLayer[] = [base, ...LAYERS.filter(([n]) => used.has(n)).map(([name, color, linetype, lineweight]) => ({ ...base, name, color, linetype, lineweight }) as DraftLayer)];
  const { source: _s, pdfPages: _p, ...ext } = (m.ext ?? {}) as Record<string, unknown>;
  return { ...m, layers, entities, ext: ext as DraftModel["ext"] };
}

registerCommand({
  id: "PDFIMPORT",
  names: { cs: ["pdf-jako-čáry"], en: ["pdfimport"], de: ["pdf-als-linien"] },
  group: "output",
  readonly: true,
  desc: () => tr("otevře PDF z CADu jako výkres z čar v nové záložce: obrys, tenké čáry, osy, skryté a texty na vlastních vrstvách; sken čáry nemá, ten podložte jako fotku"),
  usage: () => tr("pdf-jako-čáry \"deska.pdf\" [base64]"),
  async: async (c, a) => {
    if (!a[0]) {
      if (c.interactive && pickFiles(".pdf,application/pdf", false, "PDFIMPORT")) return;
      throw new Error(tr("pdf-jako-čáry: chybí název souboru"));
    }
    const bytes = await fileBytes(a[0], a[1]);
    const r = await pdfReader();
    let pages;
    try {
      pages = await readPdfPages(r.lib as PdfJsLike, bytes, { maxPages: 20, docOptions: r.docOptions });
    } catch (e) {
      throw new Error(/password/i.test(String((e as Error)?.name)) ? tr("PDF „{0}“ je zamčené heslem", a[0]) : tr("PDF „{0}“ nejde přečíst", a[0]));
    }
    const m = layered(pdfPagesToDraft(pages));
    const lines = m.entities.filter((e) => e.type !== "text").length;
    if (!lines) throw new Error(tr("„{0}“ je sken nebo jen text, čáry v něm nejsou – použijte Podložit fotku (z obrázku JPG nebo PNG)", a[0]));
    c.out("newModel", m);
    c.out("name", a[0].split(/[\\/]/).pop()!.replace(/\.pdf$/i, ""));
    c.out("pdf", { pages: pages.length, lines, texts: m.entities.length - lines });
    c.log(tr("✓ {0}: stran {1}, čar {2}, textů {3}", a[0], pages.length, lines, m.entities.length - lines));
    c.log(tr("Rozměry jsou jako na papíru. Je-li výkres v měřítku, opravte je tlačítkem Opravit měřítko podle jedné známé kóty."));
  },
});
