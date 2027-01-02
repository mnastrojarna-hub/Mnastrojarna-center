/** `souběh …` (vlna 28, SI28-10 a 14) – proudění rovnou zatíží díl tlakem a teplotou; kontrola zadání a závěr. Model nemění. */
import { selectFaces } from "../../agent";
import { tr } from "../../i18n";
import { mechOf } from "../../w28pevnost/material";
import type { Rule } from "../../w28pevnost/parse";
import { strengthPicture } from "../../w28pevnost/picture";
import { checkInput } from "../../w28soubeh/check";
import { couple } from "../../w28soubeh/couple";
import { coupleKv, coupleLines, inputKv, inputVerdict, judge } from "../../w28soubeh/text";
import { thermOf } from "../../w28teplo/material";
import { deskFor } from "../../w28tunel/request";
import { runOf } from "../run-doc";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const coupleOp: OpHandler<"couple"> = async (op, ctx) => {
  const { cmd } = op;
  const d = runOf(ctx).doc;
  const k = ctx.host.kernel;
  const t = d.kind === "assembly" || d.kind === "draft" ? null : await k.topology(d);
  const faces = (rule: Rule): number[] => {
    if (!t) return [];
    const i = selectFaces(rule, t.faces, t.bbox, (w) => coded(ctx, "select.fallback", { args: [w] }));
    if (!i.length) throw new Error(tr("souběh: žádná plocha neodpovídá „{0}“ (ploch celkem {1}) – čísla ploch ukáže: měřit plocha vše", rule.join(" "), t.faces.length));
    return i;
  };
  const mech = mechOf(d, cmd.strength.given);
  const therm = thermOf(d, { ...cmd.strength.given, ...(cmd.heat?.given ?? {}) });
  const list = checkInput(cmd, { doc: d, mech, therm, faces, count: t?.faces.length ?? 0, box: t ? { min: t.bbox[0], max: t.bbox[1] } : null });
  const input = inputVerdict(list);
  if (cmd.check) {
    sayKv(ctx, inputKv(list), input.text, ...list.map((q) => `  ${{ ok: "✓", warn: "⚠", bad: "✗" }[q.state]} ${q.text}`));
    if (input.state === "bad") coded(ctx, "couple.input", { args: [input.text.replace(/^[^:]+: /, "")] });
    return;
  }
  if (input.state === "bad" || !mech) throw new Error(tr("souběh: {0}", input.text.replace(/^[^:]+: /, "")));
  const r = await couple(k, { doc: d, cmd, mech, therm, faces, count: t!.faces.length, budget: deskFor(ctx.host.until) }, { signal: (ctx.opts as { signal?: AbortSignal } | undefined)?.signal, progress: (_phase, part) => ctx.host.calc?.("couple", part) });
  const v = judge(r, cmd, mech, therm);
  const line = coupleKv(r, cmd, mech, v);
  sayKv(ctx, line, ...coupleLines(r, v, d.name));
  sayProof(ctx, "couple", line);
  if (v.state === "bad") coded(ctx, "couple.fail", { args: [v.text.replace(/^[^:]+: /, "")] });
  else if (v.state === "warn") coded(ctx, "couple.warn", { args: [v.text.replace(/^[^:]+: /, "")] });
  if (!cmd.picture) return;
  const put = async (label: string, name: string, png: Uint8Array | null) => {
    if (!png) return;
    const f = await ctx.host.files.write({ name: `${d.name}_${name}.png`, mime: "image/png", data: png, doc: d.name, format: "png" });
    ctx.report.ok(ctx.line, `${label}: ${f.name}`, d.name);
    ctx.log?.body.push({ line: ctx.line, text: `✓ ${label}: ${f.name}` });
  };
  await put(tr("Obrázek tlaku"), tr("tlak"), await strengthPicture({ map: r.press }, { unit: "Pa", lo: r.lo }));
  await put(tr("Obrázek napětí"), tr("napětí"), await strengthPicture(r.strength));
  if (r.heat) await put(tr("Obrázek teploty"), tr("teplo"), await strengthPicture(r.heat, { unit: "°C", lo: r.heat.min.v }));
};
