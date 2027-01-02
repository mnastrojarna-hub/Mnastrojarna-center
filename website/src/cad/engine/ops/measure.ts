/** `měřit …`: údaje o F/E/V, vzdálenost a úhel dvou entit, těleso, díry, válce – výsledek do protokolu (jádro hostitele). */
import { noteExactMeasure } from "../../w25pravda19/exact-measure";
import { measureLines } from "../../agent-measure";
import { runMeasure } from "../../agent-measure-run";
import { measureKv } from "../kv";
import { noteResult, resultId } from "../result-key";
import { docKeyOf, runOf } from "../run-doc";
import { tr } from "../../i18n";
import { datumMeasure } from "./feature";
import { coded, sayKv, type OpHandler } from "./util";
import { holesFromEntryPlane } from "../../w25a21g/hole-entry-op";

export const measureOp: OpHandler<"measure"> = async (op, ctx) => {
  const d = runOf(ctx).doc;
  if (op.cmd.kind === "datums") {
    // MOD-csys: `měřit pomocné` – každá pomocná osa, bod a souřadný systém s polohou a směry (i u načteného dokumentu)
    const list = d.features.filter((f) => !f.suppressed && (f.type === "datumAxis" || f.type === "datumPoint" || f.type === "csys"));
    if (!list.length) return sayKv(ctx, "datums=0", tr("Pomocné osy, body ani souřadné systémy díl nemá."));
    for (const f of list) if (!(await datumMeasure(ctx, f.id, f.name))) coded(ctx, "msg.warn", { text: tr("{0}: polohu nelze určit (odkaz pomocného prvku se nepodařilo vyřešit)", f.name) });
    return;
  }
  const rep = await holesFromEntryPlane(ctx.host.kernel, d, await runMeasure(ctx.host.kernel, d, op.cmd));
  // měření platí pro tuto revizi dokumentu – po pozdější změně ho `stav` a řádek D označí jako neplatné (engine/result-key.ts)
  noteResult(ctx.ws, resultId("measure", docKeyOf(ctx), d, { line: ctx.line ?? null }));
  // kolo 19 (pravda, N19-15): přesné měření tělesa dílu má u téže revize přednost před odhadem ze sítě ve `stav`
  if (rep.kind === "body" && !("comp" in op.cmd && op.cmd.comp)) noteExactMeasure(ctx.ws, docKeyOf(ctx), d, rep.body);
  // stručný protokol: čísla s tečkou a klíče stejné v cs/en/de; konzole: lokalizovaný řádek měření jako dřív
  sayKv(ctx, measureKv(rep, "comp" in op.cmd ? op.cmd.comp : undefined), ...measureLines(rep));
  const cut = (rep as { truncated?: { shown: number; total: number } }).truncated;
  if (cut) coded(ctx, "measure.truncated", { args: [cut.shown, cut.total] });
};
