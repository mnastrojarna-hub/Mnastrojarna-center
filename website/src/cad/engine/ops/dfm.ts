/** `vyrobitelnost …` (vlna 26, AU26-11) – kontrola vyrobitelnosti dílu: fakta z jádra, meze, výpis. Model nemění. */
import { tr } from "../../i18n";
import { loadSettings } from "../../settings";
import { flattenLeaves } from "../../asm-flatten";
import { leafByRef } from "../../leaf-ref";
import type { CadDoc } from "../../types";
import { checkDfm } from "../../w26vyroba/dfm-check";
import { limitsOf, limitsOfTech, LIMIT_KEYS } from "../../w26vyroba/dfm-types";
import { limitText, reportKv, reportLines } from "../../w26vyroba/dfm-text";
import { runOf } from "../run-doc";
import { say, sayKvAs, type OpCtx, type OpHandler } from "./util";

/** díl, o který v příkazu jde: otevřený, nebo podle názvu (i komponenta sestavy); `head` = slovo příkazu do hlášky */
export function partDoc(ctx: OpCtx, part: string | undefined, head: string): CadDoc {
  const d = runOf(ctx).doc;
  if (part !== undefined) {
    if (d.kind === "assembly") {
      const { source, name } = leafByRef(d, flattenLeaves(d), part).comp;
      if (source.kind !== "part") throw new Error(tr("{0}: komponenta „{1}“ není díl s historií", head, name));
      return source.doc;
    }
    const doc = ctx.ws.findPart(part);
    if (!doc) throw new Error(tr("díl „{0}“ není mezi otevřenými záložkami – dostupné: {1}", part, ctx.ws.partNames().join(", ") || "—"));
    return doc;
  }
  if (d.kind === "draft") throw new Error(tr("{0}: otevřený dokument je 2D výkres, počítá se model dílu", head));
  if (d.kind === "assembly") throw new Error(tr("{0}: v sestavě zvolte díl – {0} díl \"{1}\"", head, d.components?.[0]?.name ?? "A"));
  return d;
}

export const dfmOp: OpHandler<"dfm"> = async (op, ctx) => {
  const { cmd } = op;
  const saved = loadSettings().dfm;
  const limits = limitsOf({ ...saved?.limits, ...cmd.limits });
  if (cmd.op === "limits") return say(ctx, tr("Meze kontroly vyrobitelnosti (trvale se mění v panelu Nástroje › Vyrobitelnost):"), ...(cmd.tech === "auto" ? LIMIT_KEYS : limitsOfTech(cmd.tech)).map((k) => `  ${limitText(k, limits[k])}`));
  const doc = partDoc(ctx, cmd.part, tr("vyrobitelnost"));
  const facts = await ctx.host.kernel.dfm(doc);
  if (facts.why === "empty") throw new Error(tr("vyrobitelnost: díl nemá žádné těleso"));
  const rep = checkDfm(doc, facts, cmd.tech, limits);
  sayKvAs(ctx, doc.name, reportKv(rep), ...reportLines(rep, doc.name));
};
