/** `let …` a `kabina …` – let letadla v šesti stupních volnosti a údaje přístrojů (vlna 28, LT28-09 a 11). Model nemění; `let drak` si vezme letadlo z otevřeného draku. */
import { tr } from "../../i18n";
import { breathe } from "../../w28rychlost/breathe";
import { weigh } from "../../w28drak/weigh";
import { resolveFlight, type Drawn } from "../../w28let/craft";
import { FlightError } from "../../w28let/plane";
import { runFlight } from "../../w28let/run";
import { craftJob } from "../../w28kabina/craft";
import { cockpitProof, runCockpit } from "../../w28kabina/run";
import { ensureLeaves } from "../asm-status";
import { runOf } from "../run-doc";
import { attach, picture, tell } from "./pneu";
import { asmHooks, sayKv, type OpCtx, type OpHandler } from "./util";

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

export const cockpitOp: OpHandler<"cockpit"> = async (op, ctx) => {
  let { cmd } = op;
  if (cmd.craft) {
    // stejné letadlo jako `let drak`: bez něj by kabina potichu letěla s výchozím
    const f = craftJob(cmd.craft, await drawnOf(ctx));
    await breathe();
    cmd = { ...cmd, craft: undefined, job: f.job, notes: [...new Set([...cmd.notes, ...f.notes])] };
  }
  const r = runCockpit(cmd, { ms: 300_000 });
  const [head, ...at] = r.says;
  await tell(ctx, { ...head, verdict: r.verdict, chart: r.picture }, "flight", null, { kind: "cockpit", kv: cockpitProof(r.says) });
  for (const q of at) sayKv(ctx, q.kv, ...q.lines);
  if (op.cmd.chart) await picture(ctx, { title: tr("Přístrojová deska"), file: tr("kabina") }, r.picture());
  if (op.cmd.record) await attach(ctx, { title: tr("Záznam letu"), file: tr("let_záznam") }, "json", "application/json", JSON.stringify(r.log));
};
