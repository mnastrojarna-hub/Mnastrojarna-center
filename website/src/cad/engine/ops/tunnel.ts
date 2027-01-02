/** `tunel …` (vlna 28, SI28-04) – obtékání dílu nebo sestavy: odpor, vztlak, tlak na povrchu, nejistota. Model nemění. */
import { tr } from "../../i18n";
import { strengthPicture } from "../../w28pevnost/picture";
import { bodyOf, deskFor, mediumOf, paOf, runTunnel, tunnelReq } from "../../w28tunel/request";
import { judge, tunnelKv, tunnelLines, tunnelWhy } from "../../w28tunel/text";
import { runOf } from "../run-doc";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const tunnelOp: OpHandler<"tunnel"> = async (op, ctx) => {
  const { cmd } = op;
  const d = runOf(ctx).doc;
  const m = mediumOf(cmd.fluid);
  const body = await bodyOf(ctx.host.kernel, d);
  const r = await runTunnel(tunnelReq(cmd, m, body, deskFor(ctx.host.until)), { signal: (ctx.opts as { signal?: AbortSignal } | undefined)?.signal, progress: (part) => ctx.host.calc?.("tunnel", part) });
  if (r.why) throw new Error(tunnelWhy(r.why));
  const v = judge(r, cmd, m);
  sayKv(ctx, tunnelKv(r, cmd, m, v), ...tunnelLines(r, cmd, m, v, d.name, body.names));
  sayProof(ctx, "tunnel", tunnelKv(r, cmd, m, v));
  if (v.state === "bad") coded(ctx, "tunnel.fail", { args: [v.text.replace(/^[^:]+: /, "")] });
  else if (v.state === "warn") coded(ctx, "tunnel.warn", { args: [v.text.replace(/^[^:]+: /, "")] });
  if (!cmd.picture || !r.map) return;
  const pa = { ...r.map, vm: r.map.vm.map((x) => paOf(x, m, cmd.speed)) };
  const png = await strengthPicture({ map: pa }, { unit: "Pa", lo: pa.vm.reduce((a, b) => Math.min(a, b), Infinity) });
  if (!png) return;
  const f = await ctx.host.files.write({ name: `${d.name}_${tr("tunel")}.png`, mime: "image/png", data: png, doc: d.name, format: "png" });
  ctx.report.ok(ctx.line, `${tr("Obrázek tlaku")}: ${f.name}`, d.name);
  ctx.log?.body.push({ line: ctx.line, text: `✓ ${tr("Obrázek tlaku")}: ${f.name}` });
};
