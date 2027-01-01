/** `let …` a `kabina …` – let letadla v šesti stupních volnosti a údaje přístrojů (vlna 28, LT28-09 a 11). Model nemění a nepotřebuje ho. */
import { tr } from "../../i18n";
import { runFlight } from "../../w28let/run";
import { runCockpit } from "../../w28kabina/run";
import { attach, picture, tell } from "./pneu";
import { sayKv, type OpHandler } from "./util";

export const flightOp: OpHandler<"flight"> = async (op, ctx) => {
  const r = runFlight(op.cmd, { ms: 300_000 });
  await tell(ctx, r, "flight", op.cmd.chart ? { title: tr("Graf letu"), file: tr("let") } : null);
  const log = op.cmd.record ? r.log() : null;
  if (log) await attach(ctx, { title: tr("Záznam letu"), file: tr("let_záznam") }, "json", "application/json", JSON.stringify(log));
};

export const cockpitOp: OpHandler<"cockpit"> = async (op, ctx) => {
  const r = runCockpit(op.cmd, { ms: 300_000 });
  const [head, ...at] = r.says;
  await tell(ctx, { ...head, verdict: r.verdict, chart: r.picture }, "flight", null);
  for (const q of at) sayKv(ctx, q.kv, ...q.lines);
  if (op.cmd.chart) await picture(ctx, { title: tr("Přístrojová deska"), file: tr("kabina") }, r.picture());
  if (op.cmd.record) await attach(ctx, { title: tr("Záznam letu"), file: tr("let_záznam") }, "json", "application/json", JSON.stringify(r.log));
};
