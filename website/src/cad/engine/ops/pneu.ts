/** `pneumatika …` a `hydraulika …` v čase (vlna 28, LT28-02, LT28-03, PN28-05). Model nemění a nepotřebují ho. */
import { tr } from "../../i18n";
import { runHydro } from "../../w28hydro/run";
import type { CalcKind } from "../../w28protokol/proof";
import { runPneu, type PneuDone } from "../../w28pneu/run";
import { coded, sayKv, sayProof, type OpCtx, type OpHandler } from "./util";

type Said = Pick<PneuDone, "kv" | "lines" | "verdict" | "chart">;
/** výsledek, závěr s kódem a protokol; `proof` = řádek pro protokol, když ho nenese hlavní řádek (kabina) */
export async function tell(ctx: OpCtx, r: Said, code: "pneu" | "hydro" | "system" | "flight" | "turbo" | "print", graph: { title: string; file: string } | null, proof: { kind: CalcKind; kv: string } = { kind: code, kv: r.kv }): Promise<void> {
  sayKv(ctx, r.kv, ...r.lines);
  sayProof(ctx, proof.kind, proof.kv);
  const v = r.verdict;
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, `${code}.fail`, { args: [why] });
  else if (v.state === "warn") coded(ctx, `${code}.warn`, { args: [why] });
  if (graph && r.chart) await picture(ctx, graph, r.chart());
}
/** obrázek SVG k výsledku jako soubor */
export const picture = (ctx: OpCtx, graph: { title: string; file: string }, svg: string): Promise<void> => attach(ctx, graph, "svg", "image/svg+xml", svg);
/** textový soubor k výsledku do výstupů */
export async function attach(ctx: OpCtx, graph: { title: string; file: string }, format: "svg" | "json", mime: string, text: string): Promise<void> {
  const doc = ctx.run.doc;
  const f = await ctx.host.files.write({ name: `${doc?.name ?? "MCAD"}_${graph.file}.${format}`, mime, data: new TextEncoder().encode(text), doc: doc?.name ?? "", format });
  ctx.report.ok(ctx.line, `${graph.title}: ${f.name}`, doc?.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${graph.title}: ${f.name}` });
}
export const pneuOp: OpHandler<"pneu"> = (op, ctx) => tell(ctx, runPneu(op.cmd), "pneu", op.cmd.chart ? { title: tr("Graf pneumatiky"), file: tr("pneumatika") } : null);
export const hydroOp: OpHandler<"hydro"> = (op, ctx) => tell(ctx, runHydro(op.cmd), "hydro", op.cmd.chart ? { title: tr("Graf hydrauliky"), file: tr("hydraulika") } : null);
