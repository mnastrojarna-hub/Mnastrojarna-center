/**
 * Vlna 25 kolo 9 (stopa msg): doplnění dat předávací zprávy v `předat` (engine/ops/handover.ts jen volá) – odkaz, když ho
 * předání samo nepředalo, a výchozí údaje razítka. Logika je v msg-truth.ts.
 */
import type { OpCtx } from "../engine/ops/util";
import type { CadDoc } from "../types";
import { messageLinkFallback, titleDefaultsOf, type MsgDefaults, type MsgLink } from "./msg-truth";

export async function msgExtras(ctx: OpCtx, doc: CadDoc, state: string, hasLink: boolean): Promise<{ link?: MsgLink; defaults?: MsgDefaults }> {
  const link = hasLink ? null : await messageLinkFallback({ doc, state, entries: ctx.report.finish().entries });
  const defaults = await titleDefaultsOf(doc);
  return { ...(link ? { link } : {}), ...(defaults.length ? { defaults } : {}) };
}
