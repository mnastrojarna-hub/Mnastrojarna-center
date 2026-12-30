/** TR28 – `trubka stav | kontrola | csv | rozvin …` nad otevřeným dílem (i tlačítka okna trubky). */
import { flatFileBase } from "../w25shdx17/sheet-layout";
import { coded, say, sayKv, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Pattern } from "../w27rozvin/pattern";
import type { PatternFormat } from "../w27rozvin/draft";
import { checkTube } from "./check";
import { cutEnds, tubePattern } from "./pattern";
import { benderCsv, checkText, findingText, pointsText, tubeKv, tubeText } from "./report";
import { sketchIn, tubesOf, tubeSpec } from "./spec";
import type { TubeCmd } from "./text";

export type PatternOut = { write: (pt: Pattern, format: PatternFormat, paper: string, base: string, src?: { name: string; cmd?: string }) => Promise<void>; open: (pt: Pattern) => Promise<void> };
export async function tubeOp(cmd: TubeCmd, ctx: OpCtx, doc: CadDoc, out: PatternOut) {
  const all = tubesOf(doc);
  if (!all.length) throw new Error(tr("trubka: v dílu není žádná ohýbaná trubka – vytvořte ji třeba příkazem trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 200 0 300"));
  const f = cmd.name === undefined ? all[all.length - 1] : all.find((x) => x.name.toLowerCase() === cmd.name!.toLowerCase());
  if (!f) throw new Error(tr("trubka: „{0}“ v dílu není – jsou tu: {1}", cmd.name ?? "", all.map((x) => `„${x.name}“`).join(", ")));
  if (cmd.name === undefined && all.length > 1) say(ctx, tr("ℹ v dílu je víc trubek, beru poslední „{0}“", f.name));
  const spec = tubeSpec(f.data ?? {}, sketchIn(doc));
  if (cmd.what === "status") return sayKv(ctx, tubeKv(spec, doc), ...tubeText(spec, f.name, doc), ...pointsText(spec));
  if (cmd.what === "check") {
    const g = checkTube(spec, doc).findings;
    sayKv(ctx, tubeKv(spec, doc), checkText(spec, f.name, doc)[0], ...g.filter((x) => x.level === "info").map((x) => `  ℹ ${findingText(x)}`));
    for (const x of g) if (x.level !== "info") coded(ctx, "msg.warn", { args: [findingText(x)] });
    return;
  }
  if (cmd.what === "csv") {
    const o = await ctx.host.files.write({ name: `${flatFileBase(f.name)}_ohyby.csv`, mime: "text/csv", data: new TextEncoder().encode("\ufeff" + benderCsv(spec, f.name, doc)), doc: doc.name, format: "csv" });
    o.modelRev = modelRev(doc);
    return say(ctx, tr("✓ tabulka ohybů: {0}", o.name));
  }
  // papír = šablony řezaných konců, soubor pro laser = celý plášť
  const which = cmd.which ?? (cmd.format === "pdf" && cutEnds(spec).length ? "ends" : "all");
  const pt = tubePattern(spec, f.name, which);
  if (!cmd.format && !cmd.drawing) return say(ctx, pt.title, ...pt.sub, ...pt.parts.flatMap((p) => [p.name, ...p.info.map((x) => `  ${x}`)]));
  if (cmd.format) await out.write(pt, cmd.format, cmd.paper, `${f.name}${which === "all" ? "" : `_${{ a: tr("zacatek"), b: tr("konec"), ends: tr("konce") }[which]}`}`, { name: f.name, cmd: `trubka rozvin ${cmd.format}${cmd.which && cmd.which !== "ends" ? ` ${{ a: "začátek", b: "konec", all: "celá" }[cmd.which]}` : ""}${cmd.format === "pdf" && cmd.paper ? ` ${cmd.paper}` : ""} "${f.name}"` });
  if (cmd.drawing) await out.open(pt);
}
