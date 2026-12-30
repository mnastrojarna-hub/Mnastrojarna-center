/** `rozvin …` (vlna 27, RZ27-06 a 07) – výpis rozvinu stáčeného tvaru, soubory DXF / SVG / PDF 1:1, 2D výkres a rozvin plochy modelu. */
import { emptyDraftDoc } from "../../draft/doc";
import { tr } from "../../i18n";
import { flatFileBase } from "../../w25shdx17/sheet-layout";
import { develop } from "../../w27rozvin/develop";
import { patternFile, patternModel, patternOf, type Pattern } from "../../w27rozvin/draft";
import { facePattern, faceReport } from "../../w27rozvin/face-flat";
import { shapeHelp, type DevelopCmd } from "../../w27rozvin/parse";
import { reportKvOf, reportText } from "../../w27rozvin/report";
import { resolveShape, shapesOf, sketchOf } from "../../w27rozvin/source";
import { SHAPES } from "../../w27rozvin/spec";
import type { CadDoc } from "../../types";
import { kv } from "../kv";
import { recordOutput } from "../outputs-ops";
import { modelRev } from "../result-key";
import { flush, runOf } from "../run-doc";
import { coded, say, sayKv, type OpCtx, type OpHandler } from "./util";

/** vybraný stáčený tvar dílu; víc tvarů bez názvu = poslední s poznámkou */
function shapeOf(ctx: OpCtx, doc: CadDoc, name?: string) {
  const all = shapesOf(doc);
  if (!all.length) throw new Error(tr("rozvin: v dílu není žádný stáčený tvar – vytvořte ho třeba příkazem rozvin kužel d1=400 d2=200 h=300 t=1, nebo rozviňte plochu: rozvin plocha F3"));
  const f = name === undefined ? all[all.length - 1] : all.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!f) throw new Error(tr("rozvin: tvar „{0}“ v dílu není – jsou tu: {1}", name ?? "", all.map((x) => `„${x.name}“`).join(", ")));
  if (name === undefined && all.length > 1) say(ctx, tr("ℹ v dílu je víc tvarů, beru poslední „{0}“ (další: {1})", f.name, all.slice(0, -1).map((x) => `„${x.name}“`).join(", ")));
  return { name: f.name, dv: develop(resolveShape(f.data ?? {}, sketchOf(doc))) };
}

/** zapíše soubor rozvinu; u aplikace stažení, v CLI výstupní složka */
export async function writePattern(ctx: OpCtx, doc: CadDoc, pt: Pattern, format: "dxf" | "svg" | "pdf", paper: string, base: string, /** zdroj a příkaz, který rozvin zopakuje (BD28-17) */ src?: { name: string; cmd?: string }) {
  const out = await patternFile(pt, format, flatFileBase(base), paper);
  for (const w of out.warnings) coded(ctx, "msg.warn", { args: [w] });
  const f = await ctx.host.files.write({ name: out.name, mime: out.mime, data: out.data, doc: doc.name, format });
  f.modelRev = modelRev(doc);
  if (src) recordOutput(ctx, { what: "sketch", format, file: f.name, src });
  say(ctx, tr("✓ rozvin {0}: {1} – {2}", format.toUpperCase(), f.name, out.note));
}
/** 2D výkres rozvinu jako nová záložka */
async function openDrawing(ctx: OpCtx, pt: Pattern) {
  await flush(ctx);
  const d = emptyDraftDoc(tr("{0} – rozvin", pt.title));
  d.draft = patternModel(pt).model;
  await ctx.ws.openInTab(d, { origin: "new" });
  say(ctx, tr("✓ 2D výkres „{0}“ v nové záložce (rozvin s kótami, 1:1)", d.name));
}

export const developOp: OpHandler<"develop"> = async (op, ctx) => {
  const cmd: DevelopCmd = op.cmd;
  if (cmd.op === "shapes") return say(ctx, tr("Stáčené tvary (rozvin <tvar> klíč=hodnota …; společné: t, k, ref, seam, seamW, parts, lines, sheetW, sheetH):"), ...(cmd.shape ? [cmd.shape] : SHAPES).map((s) => `  ${shapeHelp(s)}`));
  const doc = runOf(ctx).doc;
  if (doc.kind === "assembly" || doc.kind === "draft") throw new Error(tr("rozvin: otevřený dokument není díl – otevřete díl se stáčeným tvarem nebo plochou"));
  if (cmd.op === "tube") {
    const { tubeOp } = await import("../../w28trubky/op");
    return tubeOp(cmd, ctx, doc, { write: (pt, format, paper, base, src) => writePattern(ctx, doc, pt, format, paper, base, src), open: (pt) => openDrawing(ctx, pt) });
  }
  if (cmd.op === "face") {
    const u = await ctx.host.kernel.unroll(doc, cmd.faces, { t: cmd.t ?? 0, ...(cmd.k !== undefined ? { k: cmd.k } : {}) });
    const [st, cm] = [Math.max(...u.parts.map((p) => p.stretch)), Math.max(...u.parts.map((p) => p.compress))];
    sayKv(ctx, kv([["faces", cmd.faces.map((i) => `F${i + 1}`).join(",")], ["exact", u.parts.every((p) => p.exact) ? "yes" : "no"], ["stretch", Number((st * 100).toFixed(3))], ["compress", Number((cm * 100).toFixed(3))], ["area", Math.round(u.parts.reduce((s, p) => s + p.area, 0))]]), ...faceReport(u));
    for (const w of u.warnings) coded(ctx, "msg.warn", { args: [w] });
    const pt = facePattern(u, `${doc.name} ${cmd.faces.map((i) => `F${i + 1}`).join("+")}`);
    if (cmd.format) await writePattern(ctx, doc, pt, cmd.format, cmd.paper, pt.title, { name: pt.title });
    if (cmd.drawing) await openDrawing(ctx, pt);
    return;
  }
  const { name, dv } = shapeOf(ctx, doc, cmd.name);
  if (cmd.op === "status") sayKv(ctx, reportKvOf(dv), ...reportText(dv, name));
  for (const w of dv.warnings) coded(ctx, "msg.warn", { args: [w] });
  if (cmd.op === "export") await writePattern(ctx, doc, patternOf(dv, name), cmd.format, cmd.paper, name, { name, cmd: `rozvin export ${cmd.format}${cmd.format === "pdf" && cmd.paper ? ` ${cmd.paper}` : ""} "${name}"` });
  if (cmd.op === "drawing") await openDrawing(ctx, patternOf(dv, name));
};
