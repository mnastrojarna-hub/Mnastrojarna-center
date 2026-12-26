/**
 * Vlna 25 kolo 17 (shdx, S17-10): akce rozšíření, které v aplikaci dávají soubor nebo tabulku, i bez aplikace (CLI, serve):
 *  - `akce sheet.dxf` / `akce sheet.svg` – rozvin plechu jako soubor (řádek F, stejný název jako tlačítko aplikace),
 *  - `akce tabulka ohybů` (sheet.table) – tabulka ohybů do protokolu,
 *  - `svar tabulka` (weld.weldTable) – tabulka svarů do protokolu + CSV jako v aplikaci.
 * Dřív v CLI ✗ host.app-only, ačkoli příklad návodu je používal. Výpočet je tentýž jako v aplikaci (sheet-layout.ts,
 * ext/sheetmetal-flat.ts, ext/weld-table.ts). Upozornění rozvinu (úleva ohybu se nekreslí…) = ⚠ msg.warn, ne tichá zelená.
 */
import { baseFeatureIndex, bendTable, flatToDxf, flatToSvg } from "../ext/sheetmetal-flat";
import { weldTableCsv, weldTableText } from "../ext/weld-table";
import { tr } from "../i18n";
import type { OpCtx } from "../engine/ops/util";
import { coded, say } from "../engine/ops/util";
import { runOf } from "../engine/run-doc";
import { modelRev } from "../engine/result-key";
import { writePattern } from "../engine/ops/develop";
import { develop } from "../w27rozvin/develop";
import { patternOf } from "../w27rozvin/draft";
import { reportText } from "../w27rozvin/report";
import { resolveShape, shapesOf, sketchOf } from "../w27rozvin/source";
import { flatFileBase, sheetLayout } from "./sheet-layout";

export const CLI_ACTIONS: ReadonlySet<string> = new Set(["sheet.dxf", "sheet.svg", "sheet.table", "weld.weldTable"]);

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** Provede akci bez aplikace; false = tuto akci neumí (zůstane původní cesta). */
export async function cliAction(id: string, ctx: OpCtx): Promise<boolean> {
  if (!CLI_ACTIONS.has(id)) return false;
  const r = runOf(ctx);
  const doc = r.doc;
  if (doc.kind === "assembly" || doc.kind === "draft") throw new Error(tr("akce {0}: otevřený dokument není díl – otevřete plechový / svařovaný díl", id));
  const k = ctx.host.kernel;
  if (id === "weld.weldTable") {
    const res = await k.build(doc);
    const text = weldTableText(doc, res.status);
    say(ctx, tr("✓ Tabulka svarů"), ...text.split("\n").map((l) => `  ${l}`));
    if (!text.startsWith(tr("Žádné"))) {
      const f = await ctx.host.files.write({ name: `${flatFileBase(doc.name)}_tabulka_svaru.csv`, mime: "text/csv;charset=utf-8", data: new TextEncoder().encode(weldTableCsv(doc, res.status)), doc: doc.name, format: "csv" });
      f.modelRev = modelRev(doc);
    }
    return true;
  }
  // stáčené tvary (vlna 27): tatáž tlačítka a akce dají rozvin tvaru; plech z ohybů se přidá, jen když v dílu je
  const shapes = shapesOf(doc);
  for (const s of shapes) {
    const dv = develop(resolveShape(s.data ?? {}, sketchOf(doc)));
    for (const w of dv.warnings) coded(ctx, "msg.warn", { args: [w] });
    if (id === "sheet.table") say(ctx, ...reportText(dv, s.name));
    else await writePattern(ctx, doc, patternOf(dv, s.name), id === "sheet.dxf" ? "dxf" : "svg", "A4", s.name);
  }
  if (shapes.length && baseFeatureIndex(doc) < 0) return true;
  const lay = await sheetLayout(doc, k);
  for (const w of lay.warnings) coded(ctx, "msg.warn", { args: [w] });
  if (id === "sheet.table") {
    say(ctx, tr("✓ Tabulka ohybů"), ...bendTable(lay).split("\n").map((l) => `  ${l}`));
    return true;
  }
  const dxf = id === "sheet.dxf";
  const data = new TextEncoder().encode(dxf ? flatToDxf(lay, doc.name) : flatToSvg(lay, doc.name));
  const f = await ctx.host.files.write({ name: `${flatFileBase(doc.name)}_rozvin.${dxf ? "dxf" : "svg"}`, mime: dxf ? "application/dxf" : "image/svg+xml", data, doc: doc.name, format: dxf ? "dxf" : "svg" });
  f.modelRev = modelRev(doc);
  const w = lay.bbox[1][0] - lay.bbox[0][0];
  const h = lay.bbox[1][1] - lay.bbox[0][1];
  say(ctx, tr("✓ rozvin {0}: {1} – {2} ohybů, {3} × {4} mm", dxf ? "DXF" : "SVG", f.name, lay.bends.length, fmt(w), fmt(h)));
  if (lay.forms.length) coded(ctx, "msg.warn", { args: [tr("{0} tvářených prvků je v rozvinu jen jako značky ve vrstvě FORM – jejich tvar ani protažení materiálu rozvin nezahrnuje", lay.forms.length)] });
  return true;
}
