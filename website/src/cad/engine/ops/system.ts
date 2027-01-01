/** `soustava …` – systémová simulace (vlna 28, LT28-06). Model nemění; potřebuje ho, jen když se hmota bere z dílu. */
import { tr } from "../../i18n";
import { fillMasses, wantsPart } from "../../w28soustava/mass";
import { SysError } from "../../w28soustava/model";
import type { SystemCmd } from "../../w28soustava/parse";
import { runSystem } from "../../w28soustava/run";
import { makeAsmEnv } from "../asm-env";
import { picture, tell } from "./pneu";
import { asmHooks, type OpCtx, type OpHandler } from "./util";

async function filled(cmd: SystemCmd, ctx: OpCtx): Promise<SystemCmd> {
  if (!wantsPart(cmd.sys.els)) return cmd;
  const doc = ctx.run.doc;
  if (!doc) throw new SysError(tr("soustava"), tr("hmota se bere z dílu, ale žádný není otevřený"), tr("otevři díl nebo sestavu, nebo napiš číslo"));
  const f = await fillMasses(cmd.sys.els, doc, makeAsmEnv(ctx.ws, ctx.host.kernel, asmHooks(ctx)), (d) => ctx.host.kernel.build(d));
  return { ...cmd, sys: { ...cmd.sys, els: f.els }, notes: [...f.notes, ...cmd.notes] };
}
export const systemOp: OpHandler<"system"> = async (op, ctx) => {
  const r = runSystem(await filled(op.cmd, ctx), { ms: 300_000 });
  await tell(ctx, r, "system", op.cmd.chart ? { title: tr("Graf soustavy"), file: tr("soustava") } : null);
  if (op.cmd.scheme) await picture(ctx, { title: tr("Schéma soustavy"), file: tr("schéma") }, r.scheme());
};
