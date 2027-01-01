/** `stroj …` – točivé stroje (vlna 28, SI28-08). Model nemění; potřebuje ho, jen když se lopatky měří z dílu. */
import { tr } from "../../i18n";
import { TurboError } from "../../w28stroje/gas";
import { fillBlades, partOf, wantsPart } from "../../w28stroje/measure";
import { runTurbo } from "../../w28stroje/run";
import { bothSvg } from "../../w28stroje/view";
import { picture, tell } from "./pneu";
import type { OpHandler } from "./util";

export const turboOp: OpHandler<"turbo"> = async (op, ctx) => {
  let [cmd, notes] = [op.cmd, [] as string[]];
  if (wantsPart(cmd)) {
    const doc = ctx.run.doc;
    if (!doc) throw new TurboError(tr("rozměry lopatek se měří z dílu, ale žádný není otevřený"), tr("otevři díl, nebo napiš průměr, tětivy a úhly"));
    ({ cmd, notes } = fillBlades(cmd, await partOf(ctx.host.kernel, doc)));
  }
  const r = runTurbo(cmd);
  await tell(ctx, { kv: r.kv, lines: [...r.lines.slice(0, 1), ...notes, ...r.lines.slice(1)], verdict: r.verdict }, "turbo", null);
  const svg = cmd.chart ? bothSvg(r) : null;
  if (svg) await picture(ctx, { title: tr("Graf stroje"), file: tr("stroj") }, svg);
};
