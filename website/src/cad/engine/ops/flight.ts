/** `let …` – let letadla v šesti stupních volnosti (vlna 28, LT28-09). Model nemění; `let drak` si vezme letadlo z otevřeného draku. */
import { tr } from "../../i18n";
import { breathe } from "../../w28rychlost/breathe";
import { weigh } from "../../w28drak/weigh";
import { resolveFlight, type Drawn } from "../../w28let/craft";
import { FlightError } from "../../w28let/plane";
import { runFlight } from "../../w28let/run";
import { ensureLeaves } from "../asm-status";
import { runOf } from "../run-doc";
import { attach, tell } from "./pneu";
import { asmHooks, type OpCtx, type OpHandler } from "./util";

/** zadání a zvážený model otevřeného draku */
export async function drawnOf(ctx: OpCtx): Promise<Drawn> {
  const doc = runOf(ctx).doc;
  const g = doc?.kind === "assembly" && doc.generator?.kind === "airframe" ? doc.generator : null;
  if (!g) throw new FlightError(tr("otevřený dokument není drak"), tr("postav ho příkazem: drak ukázka"));
  const { total, model, given, cog, I, bad } = weigh(await ensureLeaves(ctx.ws, ctx.host.kernel, doc, asmHooks(ctx)), (k) => ctx.ws.asm.cache.get(k));
  return { text: String(g.params.text ?? ""), w: { total, model, given, cog, I, bad } };
}
export const flightOp: OpHandler<"flight"> = async (op, ctx) => {
  let { cmd } = op;
  if (cmd.craft) {
    const d = await drawnOf(ctx);
    await breathe();
    cmd = resolveFlight(cmd, d);
  }
  const r = runFlight(cmd, { ms: 300_000 });
  await tell(ctx, r, "flight", cmd.chart ? { title: tr("Graf letu"), file: tr("let") } : null);
  const log = cmd.record ? r.log() : null;
  if (log) await attach(ctx, { title: tr("Záznam letu"), file: tr("let_záznam") }, "json", "application/json", JSON.stringify(log));
};
