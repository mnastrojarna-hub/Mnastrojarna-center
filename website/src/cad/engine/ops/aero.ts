/** `součinitele …` (vlna 28, LT28-08) – aerodynamické součinitele draku vírovou mříží; model nemění. */
import { tr } from "../../i18n";
import { breathe } from "../../w28rychlost/breathe";
import { aeroTable, isa } from "../../w28drak/aero";
import { settle } from "../../w28drak/aero-parse";
import { aeroCsv, aeroJson, aeroJudge, aeroKv, aeroLines, aeroSvg, setLastAero, type AeroReport, type RefFrom } from "../../w28drak/aero-text";
import { checkCraft } from "../../w28drak/check";
import { parseCraft } from "../../w28drak/parse";
import { weigh } from "../../w28drak/weigh";
import { ensureLeaves } from "../asm-status";
import { runOf } from "../run-doc";
import { asmHooks, coded, say, sayKv, sayProof, type OpHandler } from "./util";

export const aeroOp: OpHandler<"aero"> = async (op, ctx) => {
  const { cmd } = op;
  const doc = runOf(ctx).doc;
  const g = doc?.kind === "assembly" && doc.generator?.kind === "airframe" ? doc.generator : null;
  const craft = cmd.craft ?? (g ? parseCraft(String(g.params.text ?? "")) : null);
  if (!craft) throw new Error(tr("součinitele: otevřený dokument není drak; postav ho příkazem drak, nebo ho napiš za středník, třeba: součinitele náběh 3; ukázka"));
  checkCraft(craft);
  const set = settle(craft, cmd.set);
  let from: RefFrom = set.ref ? "given" : "quarter";
  if (!set.ref && !cmd.craft) {
    const w = weigh(await ensureLeaves(ctx.ws, ctx.host.kernel, doc, asmHooks(ctx)), (k) => ctx.ws.asm.cache.get(k));
    if (!w.bad.length && w.total > 0) [set.ref, from] = [w.cog, "model"];
    else say(ctx, tr("⚠ díly draku nejsou všechny platné ({0}), těžiště nejde změřit; momenty jsou ke čtvrtině střední tětivy", w.bad.join(", ")));
  }
  if (cmd.speed) set.mach = cmd.speed / isa(set.h).a;
  await breathe();
  const { table: t, map } = aeroTable(craft, set);
  const r: AeroReport = { craft, t, map, from };
  setLastAero(r);
  sayKv(ctx, aeroKv(r), ...aeroLines(r));
  sayProof(ctx, "aero", aeroKv(r));
  const v = aeroJudge(r);
  if (v.state !== "ok") coded(ctx, "aero.warn", { args: [v.text.replace(/^[^:]+: /, "")] });
  const save = async (label: string, ext: string, mime: string, text: string) => {
    const f = await ctx.host.files.write({ name: `${craft.name}_${tr("součinitele")}.${ext}`, mime, data: new TextEncoder().encode(text), doc: craft.name, format: ext });
    ctx.report.ok(ctx.line, `${label}: ${f.name}`, doc?.name);
    ctx.log?.body.push({ line: ctx.line, text: `✓ ${label}: ${f.name}` });
  };
  if (cmd.table) {
    await save(tr("Tabulka součinitelů"), "json", "application/json", aeroJson(t));
    await save(tr("Tabulka součinitelů"), "csv", "text/csv;charset=utf-8", aeroCsv(t));
  }
  if (cmd.picture) await save(tr("Obrázek rozložení vztlaku"), "svg", "image/svg+xml", aeroSvg(r, 760));
};
