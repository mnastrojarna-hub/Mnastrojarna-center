/** `teplo …` (vlna 28, SI28-03) – teplota v dílu ustálená i v čase, tepelná roztažnost a napětí. Model nemění. */
import { selectFaces } from "../../agent";
import { tr } from "../../i18n";
import { mechOf } from "../../w28pevnost/material";
import type { Rule } from "../../w28pevnost/parse";
import { strengthPicture } from "../../w28pevnost/picture";
import { thermOf } from "../../w28teplo/material";
import { heatReq } from "../../w28teplo/request";
import { heatChart, heatKv, heatLines, heatWhy, judge, noMechText, noThermText } from "../../w28teplo/text";
import { runOf } from "../run-doc";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const heatOp: OpHandler<"heat"> = async (op, ctx) => {
  const { cmd } = op;
  const d = runOf(ctx).doc;
  if (d.kind === "assembly") throw new Error(tr("teplo: počítá se jeden díl – otevřete ho (otevřít \"{0}\")", d.components?.[0]?.name ?? "A"));
  if (d.kind === "draft") throw new Error(tr("teplo: otevřený dokument je 2D výkres, počítá se model dílu"));
  const own = cmd.stress && !cmd.stress.free ? cmd.stress.cmd.given : {};
  const name = d.materialName ?? d.material ?? "?";
  const th = thermOf(d, { ...own, ...cmd.given });
  if (!th) throw new Error(noThermText(name));
  const mech = cmd.stress ? mechOf(d, own) : null;
  if (cmd.stress && !mech) throw new Error(noMechText(name));
  const k = ctx.host.kernel;
  const t = await k.topology(d);
  if (!t) throw new Error(heatWhy("empty"));
  const faces = (rule: Rule): number[] => {
    const i = selectFaces(rule, t.faces, t.bbox, (w) => coded(ctx, "select.fallback", { args: [w] }));
    if (!i.length) throw new Error(tr("teplo: žádná plocha neodpovídá „{0}“ (ploch celkem {1}) – čísla ploch ukáže: měřit plocha vše", rule.join(" "), t.faces.length));
    return i;
  };
  const p = heatReq(cmd, th, mech, t.faces.length, faces);
  const r = await k.heat(d, p.req);
  if (r.why) throw new Error(heatWhy(r.why));
  const v = judge(r, cmd, th, mech);
  sayKv(ctx, heatKv(r, cmd, th, v), ...heatLines(r, cmd, th, v, p, d.name));
  sayProof(ctx, "heat", heatKv(r, cmd, th, v));
  if (v.state === "bad") coded(ctx, "heat.fail", { args: [v.text.replace(/^[^:]+: /, "")] });
  else if (v.state === "warn") coded(ctx, "heat.warn", { args: [v.text.replace(/^[^:]+: /, "")] });
  const put = async (label: string, file: string, mime: string, data: Uint8Array) => {
    const f = await ctx.host.files.write({ name: `${d.name}_${file}`, mime, data, doc: d.name, format: file.split(".").pop()! });
    ctx.report.ok(ctx.line, `${label}: ${f.name}`, d.name);
    ctx.log?.body.push({ line: ctx.line, text: `✓ ${label}: ${f.name}` });
  };
  if (cmd.picture) {
    const png = await strengthPicture(r, { unit: "°C", lo: r.min.v });
    if (png) await put(tr("Obrázek teploty"), `${tr("teplo")}.png`, "image/png", png);
  }
  const svg = cmd.chart ? heatChart(r, cmd) : null;
  if (svg) await put(tr("Graf teploty v čase"), `${tr("teplo")}.svg`, "image/svg+xml", new TextEncoder().encode(svg));
};
