/** `pneumatika …` (vlna 28, LT28-03 a PN28-05) – válec, nádoba, návrh a krokový diagram. Model nemění a nepotřebuje ho. */
import { tr } from "../../i18n";
import { runPneu } from "../../w28pneu/run";
import { coded, sayKv, type OpHandler } from "./util";

export const pneuOp: OpHandler<"pneu"> = async (op, ctx) => {
  const r = runPneu(op.cmd);
  sayKv(ctx, r.kv, ...r.lines);
  const v = r.verdict;
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, "pneu.fail", { args: [why] });
  else if (v.state === "warn") coded(ctx, "pneu.warn", { args: [why] });
  if (!op.cmd.chart || !r.chart) return;
  const doc = ctx.run.doc;
  const title = tr("Graf pneumatiky");
  const f = await ctx.host.files.write({ name: `${doc?.name ?? "MCAD"}_${tr("pneumatika")}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(r.chart()), doc: doc?.name ?? "", format: "svg" });
  ctx.report.ok(ctx.line, `${title}: ${f.name}`, doc?.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${title}: ${f.name}` });
};
