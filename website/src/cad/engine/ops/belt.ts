/** `řemenový pohon …` (vlna 28, RE28-04) – počet řemenů nebo šířka, předpětí a síla na hřídel. Model nemění a nepotřebuje ho. */
import { solveBelt } from "../../w28remen/belt";
import { beltKv, beltLines } from "../../w28remen/text";
import { verdictOf } from "../../w28potrubi/text";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const beltOp: OpHandler<"belt"> = async (op, ctx) => {
  const r = solveBelt(op.cmd);
  const line = beltKv(r, op.cmd);
  sayKv(ctx, line, ...beltLines(r, op.cmd));
  sayProof(ctx, "belt", line);
  const v = verdictOf(r.checks);
  if (v.state === "bad" || v.state === "warn") coded(ctx, v.state === "bad" ? "belt.fail" : "belt.warn", { args: [v.text.replace(/^[^:]+: /, "")] });
};
