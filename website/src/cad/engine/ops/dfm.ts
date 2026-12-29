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
import { say, sayKvAs, type OpHandler } from "./util";

export const dfmOp: OpHandler<"dfm"> = async (op, ctx) => {
  const { cmd } = op;
  const saved = loadSettings().dfm;
  const limits = limitsOf({ ...saved?.limits, ...cmd.limits });
  if (cmd.op === "limits") return say(ctx, tr("Meze kontroly vyrobitelnosti (trvale se mění v panelu Nástroje › Vyrobitelnost):"), ...(cmd.tech === "auto" ? LIMIT_KEYS : limitsOfTech(cmd.tech)).map((k) => `  ${limitText(k, limits[k])}`));
  const d = runOf(ctx).doc;
  let doc: CadDoc | undefined | null = d;
  if (cmd.part !== undefined) {
    if (d.kind === "assembly") {
      const { source, name } = leafByRef(d, flattenLeaves(d), cmd.part).comp;
      if (source.kind !== "part") throw new Error(tr("vyrobitelnost: komponenta „{0}“ není díl s historií", name));
      doc = source.doc;
    } else doc = ctx.ws.findPart(cmd.part);
    if (!doc) throw new Error(tr("díl „{0}“ není mezi otevřenými záložkami – dostupné: {1}", cmd.part, ctx.ws.partNames().join(", ") || "—"));
  } else if (d.kind === "draft") throw new Error(tr("vyrobitelnost: otevřený dokument je 2D výkres, kontroluje se model dílu"));
  else if (d.kind === "assembly") throw new Error(tr("vyrobitelnost: v sestavě zvolte díl – vyrobitelnost díl \"{0}\"", d.components?.[0]?.name ?? "A"));
  const facts = await ctx.host.kernel.dfm(doc);
  if (facts.why === "empty") throw new Error(tr("vyrobitelnost: díl nemá žádné těleso"));
  const rep = checkDfm(doc, facts, cmd.tech, limits);
  sayKvAs(ctx, doc.name, reportKv(rep), ...reportLines(rep, doc.name));
};
