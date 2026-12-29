/** Kolo 17 (asm, S17-06): provedení `vložit "sestava"` – otevřená sestava jako podsestava (viz insert-asm.ts). */
import type { AgentOp } from "../agent";
import { insertExtras, insertNote } from "../agent-asm";
import { asmComponent } from "../assembly";
import { jobOf } from "../job";
import { subOrigin } from "../asm-refresh";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { OpCtx } from "../engine/ops/registry";
import { runOf } from "../engine/run-doc";
import { say } from "../engine/ops/util";
import { containsAsm, findOpenAssembly } from "./insert-asm";

type InsertOp = Extract<AgentOp, { k: "insert" }>;

/** vloží otevřenou sestavu `op.tab` jako podsestavu; false = taková sestava otevřená není */
export function insertSubassembly(op: InsertOp, ctx: OpCtx): boolean {
  const r = runOf(ctx);
  if (op.tab.trim().toLowerCase() === r.doc.name.trim().toLowerCase()) throw new Error(tr("sestavu „{0}“ nelze vložit do sestavy „{1}“ – obsahuje ji (cyklus podsestav)", r.doc.name, r.doc.name));
  const sub = findOpenAssembly(ctx.ws, op.tab);
  if (!sub) return false;
  if (containsAsm(sub, r.doc.name)) throw new Error(tr("sestavu „{0}“ nelze vložit do sestavy „{1}“ – obsahuje ji (cyklus podsestav)", sub.name, r.doc.name));
  if (!sub.components?.length) throw new Error(tr("sestava „{0}“ je prázdná – nejdřív do ní vložte díly", sub.name));
  const copy = JSON.parse(JSON.stringify(sub)) as CadDoc;
  r.doc = { ...r.doc, components: [...(r.doc.components ?? []), asmComponent(copy, { position: op.at, rotation: op.rotation }, { ...insertExtras(r.doc, op), origin: subOrigin(copy) }, jobOf(r.doc)?.id)] };
  r.changed = true;
  say(ctx, tr("✓ sestava „{0}“ vložena jako podsestava ({1} komponent){2} – kopie: po změně sestavy „{0}“ zadej sestava obnovit vše", sub.name, sub.components.length, insertNote(op)));
  return true;
}
