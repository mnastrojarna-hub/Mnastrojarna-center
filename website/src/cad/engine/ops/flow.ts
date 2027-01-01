/** `potrubí …` a `hydraulika válec …` (vlna 28, SI28-02) – tlaková ztráta, čerpadlo, hydraulický válec. Model nemění a nepotřebuje ho. */
import { tr } from "../../i18n";
import { curveChart } from "../../w28potrubi/curve";
import { solveCylinder } from "../../w28potrubi/cylinder";
import { solvePipe } from "../../w28potrubi/flow";
import { cylKv, cylLines, pipeKv, pipeLines, verdictOf } from "../../w28potrubi/text";
import { withTube } from "../../w28potrubi/tube";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const flowOp: OpHandler<"flow"> = async (op, ctx) => {
  const { cmd } = op;
  const say = (state: string, text: string) => {
    if (state === "bad") coded(ctx, "flow.fail", { args: [text.replace(/^[^:]+: /, "")] });
    else if (state === "warn") coded(ctx, "flow.warn", { args: [text.replace(/^[^:]+: /, "")] });
  };
  if (cmd.k === "cylinder") {
    const r = solveCylinder(cmd.in);
    sayKv(ctx, cylKv(r, cmd.in), ...cylLines(r, cmd.in));
    sayProof(ctx, "flow", cylKv(r, cmd.in));
    const v = verdictOf(r.checks);
    return say(v.state, v.text);
  }
  const doc = ctx.run.doc;
  const t = withTube(cmd.in, doc);
  const r = solvePipe(t.in);
  if (t.note) r.notes.unshift(t.note);
  sayKv(ctx, pipeKv(r), ...pipeLines(r, t.in));
  sayProof(ctx, "flow", pipeKv(r));
  const v = verdictOf(r.checks);
  say(v.state, v.text);
  if (!cmd.chart) return;
  const f = await ctx.host.files.write({ name: `${doc?.name ?? "MCAD"}_${tr("potrubi")}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(curveChart(r, t.in)), doc: doc?.name ?? "", format: "svg" });
  ctx.report.ok(ctx.line, `${tr("Graf ztráty")}: ${f.name}`, doc?.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${tr("Graf ztráty")}: ${f.name}` });
};
