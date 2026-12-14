/**
 * Vlna 25 kolo 13 (A21, stopa a21j): obsluha `zadání doplnit "…"` (doplněk zadání – pokyn zákazníka ke změně). Volá
 * w25gui/brief-op.ts jedním řádkem. Logika připojení je čistá v brief-amend.ts.
 */
import type { CadJob, JobLogEntry } from "../job";
import { tr } from "../i18n";
import { kv } from "../engine/kv";
import { sayKv, type OpCtx } from "../engine/ops/util";
import { parseBriefLine } from "../w25gui/brief-check";
import { briefsOfLines } from "./brief-amend";

const lineOf = (e: JobLogEntry) => (e.src ?? e.cmd).trim();

export async function amendOp(ctx: OpCtx, job: CadJob | null | undefined, text: string): Promise<void> {
  // bez zakázky (i přehrání deníku v čisté relaci) se doplněk jen přečte – deník není
  if (!job) return sayKv(ctx, kv([["amend", 1], ["job", "none"]]), tr('ℹ doplněk zadání bez zakázky se s ničím neporovná – patří do zakázky: zakázka začít model "název", zadání "…", pak zadání doplnit "…"'));
  const { pendingOf } = await import("../engine/provenance-replay");
  const { texts: briefs } = briefsOfLines([...job.journal, ...(await pendingOf(ctx))].map(lineOf), parseBriefLine);
  if (!briefs.length) throw new Error(tr('zadání doplnit: zakázka zatím nemá zadání, není co doplnit – nejdřív zapiš zadání uživatele doslova: zadání "…", pokyn zákazníka pak zadání doplnit "…"'));
  sayKv(ctx, kv([["amend", 1], ["job", job.id]]),
    tr("✓ doplněk zadání zapsán do deníku zakázky {0} – připojen za zadání, původní text zadání zůstává celý", job.id),
    tr("Předat porovná model se zadáním včetně doplňku (změnu z doplňku musí model mít, jinak NESHODA) a doplněk doslova vypíše v předávací zprávě v oddílu Změny zadání."));
}
