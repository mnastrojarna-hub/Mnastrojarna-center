/** `pneumatika …` a `hydraulika …` v čase (vlna 28, LT28-02, LT28-03, PN28-05). Model nemění a nepotřebují ho. */
import { tr } from "../../i18n";
import { runHydro } from "../../w28hydro/run";
import { runPneu, type PneuDone } from "../../w28pneu/run";
import { coded, sayKv, type OpCtx, type OpHandler } from "./util";

type Said = Pick<PneuDone, "kv" | "lines" | "verdict" | "chart">;
export async function tell(ctx: OpCtx, r: Said, code: "pneu" | "hydro" | "system" | "turbo", graph: { title: string; file: string } | null): Promise<void> {
  sayKv(ctx, r.kv, ...r.lines);
  const v = r.verdict;
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, `${code}.fail`, { args: [why] });
  else if (v.state === "warn") coded(ctx, `${code}.warn`, { args: [why] });
  if (graph && r.chart) await picture(ctx, graph, r.chart());
}
/** obrázek SVG k výsledku jako soubor */
export async function picture(ctx: OpCtx, graph: { title: string; file: string }, svg: string): Promise<void> {
  const doc = ctx.run.doc;
  const f = await ctx.host.files.write({ name: `${doc?.name ?? "MCAD"}_${graph.file}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(svg), doc: doc?.name ?? "", format: "svg" });
  ctx.report.ok(ctx.line, `${graph.title}: ${f.name}`, doc?.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${graph.title}: ${f.name}` });
}
export const pneuOp: OpHandler<"pneu"> = (op, ctx) => tell(ctx, runPneu(op.cmd), "pneu", op.cmd.chart ? { title: tr("Graf pneumatiky"), file: tr("pneumatika") } : null);
export const hydroOp: OpHandler<"hydro"> = (op, ctx) => tell(ctx, runHydro(op.cmd), "hydro", op.cmd.chart ? { title: tr("Graf hydrauliky"), file: tr("hydraulika") } : null);
