/** `proudění …` (vlna 28, SI28-05) – tekutina uvnitř dílu: tlaková ztráta, rozdělení průtoku, rychlost a tlak. Model nemění. */
import { tr } from "../../i18n";
import { cavityOf, channelReq, mediumFor, runChannel } from "../../w28kanaly/request";
import { channelKv, channelLines, channelWhy, judge, listKv, listLines, paIn } from "../../w28kanaly/text";
import { strengthPicture } from "../../w28pevnost/picture";
import { deskFor } from "../../w28tunel/request";
import { runOf } from "../run-doc";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const channelOp: OpHandler<"channel"> = async (op, ctx) => {
  const { cmd } = op;
  const d = runOf(ctx).doc;
  const body = await cavityOf(ctx.host.kernel, d);
  if (cmd.k === "list") return sayKv(ctx, listKv(body.openings), ...listLines(body.openings));
  const f = mediumFor(cmd);
  const q = channelReq(cmd, f, body, deskFor(ctx.host.until));
  const r = await runChannel(q, { signal: (ctx.opts as { signal?: AbortSignal } | undefined)?.signal, progress: (part) => ctx.host.calc?.("channel", part) });
  if (r.why) throw new Error(channelWhy(r));
  const v = judge(r, cmd, f);
  sayKv(ctx, channelKv(r, q.ports, f, v), ...channelLines(r, cmd, f, v, d.name, body.openings, q.ports));
  sayProof(ctx, "channel", channelKv(r, q.ports, f, v));
  if (v.state === "bad") coded(ctx, "flow.channel-fail", { args: [v.text.replace(/^[^:]+: /, "")] });
  else if (v.state === "warn") coded(ctx, "flow.channel-warn", { args: [v.text.replace(/^[^:]+: /, "")] });
  if (!cmd.picture || !r.map) return;
  const pa = { ...r.map, vm: r.map.vm.map((x) => paIn(x, r, f.rho)) };
  const png = await strengthPicture({ map: pa }, { unit: "Pa", lo: pa.vm.reduce((a, b) => Math.min(a, b), Infinity) });
  if (!png) return;
  const w = await ctx.host.files.write({ name: `${d.name}_${tr("proudění")}.png`, mime: "image/png", data: png, doc: d.name, format: "png" });
  ctx.report.ok(ctx.line, `${tr("Obrázek tlaku")}: ${w.name}`, d.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${tr("Obrázek tlaku")}: ${w.name}` });
};
