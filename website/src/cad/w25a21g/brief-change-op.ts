/**
 * Vlna 25 kolo 10 (A21, stopa a21g – V9-7): `zadání "…"` v zakázce, která už zadání má (deník i nezapsané řádky běhu,
 * v témže běhu i v novém procesu). Hodnoty, které nové zadání proti dřívějšímu přepsalo, vypíše ⚠ `kit.brief-changed`
 * (automatické hlášení ho zařadí do fronty) – nové zadání se nikdy tiše nestane jiným zadáním. Volá w25gui/brief-op.ts.
 */
import type { JobLogEntry } from "../job";
import { coded, type OpCtx } from "../engine/ops/util";
import { parseBriefLine } from "../w25gui/brief-check";
import { changeDiff } from "./brief-diff";

const lineOf = (e: JobLogEntry) => (e.src ?? e.cmd).trim();

export async function briefChangedNotice(ctx: OpCtx, journal: readonly JobLogEntry[], text: string): Promise<void> {
  const { pendingOf } = await import("../engine/provenance-replay");
  const earlier = (await import("../w25a21j/brief-amend")).briefsOfLines([...journal, ...(await pendingOf(ctx))].map(lineOf), parseBriefLine).texts; // kolo 13 (a21j): s doplňky
  if (!earlier.length) return;
  const items = changeDiff(earlier, text);
  if (items.length) coded(ctx, "kit.brief-changed", { args: [items.join("; ")] });
}
