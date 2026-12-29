/** Předání dílu bez výkresu (BD28-08): nálezy kontroly jako otevřené body protokolu předání. */
import { runOf } from "../engine/run-doc";
import { modelRev } from "../engine/result-key";
import type { OpCtx } from "../engine/ops/util";
import { mbdGeo } from "../engine/ops/functional";
import { tr } from "../i18n";
import { findings, stops } from "./check";
import { topoOf } from "./op";

export async function bareOpenPoints(ctx: OpCtx): Promise<string[]> {
  const d0 = runOf(ctx).doc;
  // plochy označené na starší revizi se dohledají jen pro kontrolu – předání model nemění
  const d = d0.functional?.some((m) => m.face && m.rev && m.rev !== modelRev(d0)) ? (await mbdGeo(ctx).refind(d0)).doc : d0;
  return stops(findings(d, (await topoOf(ctx, d)).faces)).map((x) => tr("bez výkresu: {0}", x.text));
}
