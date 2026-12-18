/**
 * Vlna 25 kolo 9 (stopa msg): doplnění dat předávací zprávy v `předat` (engine/ops/handover.ts jen volá) – odkaz, když ho
 * předání samo nepředalo, a výchozí údaje razítka. Logika je v msg-truth.ts.
 */
import type { OpCtx } from "../engine/ops/util";
import type { CadDoc } from "../types";
import { messageLinkFallback, titleDefaultsOf, type MsgDefaults, type MsgLink } from "./msg-truth";

export async function msgExtras(ctx: OpCtx, doc: CadDoc, state: string, hasLink: boolean): Promise<{ link?: MsgLink; defaults?: MsgDefaults; linkFail?: string }> {
  const link = hasLink ? null : await messageLinkFallback({ doc, state, entries: ctx.report.finish().entries, store: ctx.host.share?.store ?? null });
  await (await import("../w25msg4/blocked-link")).syncBlockedLink(doc, link); // kolo 13 (msg4): J = odkaz zprávy BLOKOVÁNO
  const defaults = await titleDefaultsOf(doc);
  // kolo 13 (msg4, N2): bez odkazu zpráva nezapomene dřívější selhání sdílení v zakázce (w25msg4/share-failure.ts)
  const linkFail = !hasLink && !link ? (await import("../w25msg4/share-failure")).shareFailureNote(doc) : null;
  return { ...(link ? { link } : {}), ...(defaults.length ? { defaults } : {}), ...(linkFail ? { linkFail } : {}) };
}
