/**
 * `nahlásit "…"` / `nahlásit stav` / `nahlásit vyp` (nevypne, jen se nahlásí) (agent-issue.ts, vlna 25 hl – HL-5): operace jen
 * zapíše záznam protokolu s kódem `report.*`. Hlášení sestaví a odešle po běhu společný modul auto-report.ts (CLI,
 * `mncad serve`, konzole i window.mncad stejně) – engine nic neposílá a nezná síť.
 */
import { coded, type OpHandler } from "./util";

export const issueOp: OpHandler<"issue"> = async (op, ctx) => {
  const c = op.cmd;
  if (c.op === "friction") coded(ctx, "report.friction", { args: [c.text.length > 80 ? `${c.text.slice(0, 79)}…` : c.text], data: { text: c.text } });
  else if (c.op === "off") coded(ctx, "report.off");
  else if (c.op === "on") coded(ctx, "report.on");
  else coded(ctx, "report.status");
};
