/** `let …` – let letadla v šesti stupních volnosti (vlna 28, LT28-09). Model nemění a nepotřebuje ho. */
import { tr } from "../../i18n";
import { runFlight } from "../../w28let/run";
import { attach, tell } from "./pneu";
import { type OpHandler } from "./util";

export const flightOp: OpHandler<"flight"> = async (op, ctx) => {
  const r = runFlight(op.cmd, { ms: 300_000 });
  await tell(ctx, r, "flight", op.cmd.chart ? { title: tr("Graf letu"), file: tr("let") } : null);
  const log = op.cmd.record ? r.log() : null;
  if (log) await attach(ctx, { title: tr("Záznam letu"), file: tr("let_záznam") }, "json", "application/json", JSON.stringify(log));
};
