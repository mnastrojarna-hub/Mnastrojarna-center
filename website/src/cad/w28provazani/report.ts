/** BD28-18: konec běhu, který změnil model, tolerance nebo výkres → ℹ co mu neodpovídá. Jednou za stav, nikdy nic nepřepíše. */
import { modelId } from "../doc-outputs";
import type { OpCtx } from "../engine/ops/util";
import { docKeyOf, runOf } from "../engine/run-doc";
import type { CadDoc } from "../types";
import { outdated, outdatedText } from "./links";
import { handTols } from "./plan";

/** Sdílení (BD28-16): co v odkazu neodpovídá modelu – řekne se při každém odeslání. */
export function tellOutdated(ctx: OpCtx, doc: CadDoc): void {
  const list = doc.kind === "draft" ? [] : outdated(doc);
  if (list.length) emit(ctx, doc, list, [], ctx.line);
}

function emit(ctx: OpCtx, doc: CadDoc, list: ReturnType<typeof outdated>, hand: readonly string[] = [], line: number | null = null): void {
  const args = [[...(list.length ? [outdatedText(list)] : []), ...hand.slice(0, 3), ...(hand.length > 3 ? [`… +${hand.length - 3}`] : [])].join(", ")];
  if (ctx.log) ctx.log.coded(line, "outputs.outdated", { doc: doc.name, args });
  else ctx.report.code("outputs.outdated", { line, doc: doc.name, args });
}

/** stav, za kterým se hlásilo naposled (podle prostoru a dokumentu) */
const said = new WeakMap<object, Map<string, { now: string; anns: unknown[] }>>();

export async function reportOutdated(ctx: OpCtx, doc: CadDoc): Promise<void> {
  if (doc.kind === "draft" || (!doc.drawings?.length && !doc.outputs?.length && !doc.reference)) return;
  let m = said.get(ctx.ws.asm);
  if (!m) said.set(ctx.ws.asm, (m = new Map()));
  const key = docKeyOf(ctx);
  const id = modelId(doc);
  const list = outdated(doc);
  const now = `${id.sig}|${id.tol ?? ""}|${list.map((x) => `${x.kind}${x.ref ?? ""}`).join(",")}`;
  const anns = doc.drawings?.map((s) => s.annotations) ?? [];
  const had = m.get(key);
  const same = !!had && had.anns.length === anns.length && had.anns.every((a, i) => a === anns[i]);
  if (had?.now === now && same) return;
  m.set(key, { now, anns });
  // příkaz `aktualizovat výstupy` právě řekl totéž podrobněji
  const last = runOf(ctx).lastOp as { k?: string; cmd?: { kind?: string } } | null;
  if (last?.k === "out" && last.cmd?.kind === "links") return;
  const hand = !same ? await handTols(ctx, doc) : [];
  if ((list.length && had?.now !== now) || hand.length) emit(ctx, doc, list, hand);
}
