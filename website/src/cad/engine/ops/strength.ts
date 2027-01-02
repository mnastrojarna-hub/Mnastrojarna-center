/** `pevnost …` (vlna 28, MO28-08) – výpočet napětí, posunutí, bezpečnosti, únavy a vlastních kmitů dílu. Model nemění. */
import { selectFaces } from "../../agent";
import { tr } from "../../i18n";
import { noteBug } from "../../w28hlaseni/quiet";
import { mechOf } from "../../w28pevnost/material";
import type { Rule } from "../../w28pevnost/parse";
import { strengthPicture } from "../../w28pevnost/picture";
import { strengthReq } from "../../w28pevnost/request";
import { noMechText, strengthKv, strengthLines, unsettled, verdictOf, whyText } from "../../w28pevnost/text";
import { runOf } from "../run-doc";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const strengthOp: OpHandler<"strength"> = async (op, ctx) => {
  const { cmd } = op;
  const d = runOf(ctx).doc;
  if (d.kind === "assembly") throw new Error(tr("pevnost: počítá se jeden díl – otevřete ho (otevřít \"{0}\")", d.components?.[0]?.name ?? "A"));
  if (d.kind === "draft") throw new Error(tr("pevnost: otevřený dokument je 2D výkres, počítá se model dílu"));
  const m = mechOf(d, cmd.given);
  if (!m) throw new Error(noMechText(d.materialName ?? d.material ?? "?"));
  const k = ctx.host.kernel;
  const t = await k.topology(d);
  if (!t) throw new Error(whyText("empty"));
  const faces = (rule: Rule): number[] => {
    const i = selectFaces(rule, t.faces, t.bbox, (w) => coded(ctx, "select.fallback", { args: [w] }));
    if (!i.length) throw new Error(tr("pevnost: žádná plocha neodpovídá „{0}“ (ploch celkem {1}) – čísla ploch ukáže: měřit plocha vše", rule.join(" "), t.faces.length));
    return i;
  };
  const r = await k.strength(d, strengthReq(cmd, m, faces));
  if (r.why) throw new Error(whyText(r.why, r.bad));
  const v = verdictOf(r, m, cmd);
  sayKv(ctx, strengthKv(r, m, cmd, v), ...strengthLines(r, m, cmd, v, d.name));
  sayProof(ctx, "strength", strengthKv(r, m, cmd, v));
  if (v) {
    if (v.safety === undefined) coded(ctx, "strength.no-limit", { args: [m.name] });
    else if (v.safety < 1) coded(ctx, "strength.overload", { args: [v.safety.toFixed(2)] });
    if (v.fatigue && v.fatigue.cycles < (cmd.cycles ?? 0)) coded(ctx, "strength.fatigue", { args: [v.fatigue.cycles.toPrecision(2), cmd.cycles] });
    if (unsettled(r, v)) coded(ctx, "strength.mesh", { args: [(100 * Math.max(Math.abs(v.trend ?? 0), r.runs.at(-1)!.error)).toFixed(0)] });
  }
  if (!cmd.picture) return;
  try {
    const png = await strengthPicture(r, r.stat ? {} : { unit: "x" });
    if (png) {
      const name = `${d.name}_${tr("pevnost")}.png`;
      const f = await ctx.host.files.write({ name, mime: "image/png", data: png, doc: d.name, format: "png" });
      ctx.report.ok(ctx.line, `${tr("Obrázek napětí")}: ${f.name}`, d.name);
      ctx.log?.body.push({ line: ctx.line, text: `✓ ${tr("Obrázek napětí")}: ${f.name}` });
    }
  } catch (bug0) {
    noteBug(bug0, "strength.picture");
    throw bug0;
  }
};
