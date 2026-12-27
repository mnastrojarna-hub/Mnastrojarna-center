/** TV27-02: `vložit "Díl"` v otevřeném dílu – otevřený díl nebo normálie jako další těleso (v sestavě komponenta, engine/ops/insert.ts). */
import type { AgentOp } from "../agent";
import { tr } from "../i18n";
import { makeFromText, pushLibRecent } from "../library";
import { insertAtBar } from "../rollback";
import { runOf } from "../engine/run-doc";
import type { OpCtx } from "../engine/ops/registry";
import { say } from "../engine/ops/util";
import { insertFeature } from "./insert";

type InsertOp = Extract<AgentOp, { k: "insert" }>;

export function insertAsBody(op: InsertOp, ctx: OpCtx): void {
  const r = runOf(ctx);
  if (op.fixed) throw new Error(tr("vložit … ukotvit patří do sestavy – otevřený dokument je díl, vložený díl je jeho další těleso"));
  if (op.tab.trim().toLowerCase() === r.doc.name.trim().toLowerCase()) throw new Error(tr("díl „{0}“ nejde vložit sám do sebe – kopii tělesa udělá: kopie těleso 1 posun 50 0 0", r.doc.name));
  const open = ctx.ws.findPart(op.tab);
  const made = open ? null : makeFromText(op.tab);
  const src = open ?? made?.doc;
  if (!src) throw new Error(tr("vložit: díl „{0}“ není mezi otevřenými záložkami ani v knihovně normálií – otevřené díly: {1}. Díl ze souboru nejdřív otevřete (otevřít \"soubor.step\").", op.tab, ctx.ws.partNames().filter((n) => n !== r.doc.name).join(", ") || "—"));
  if (made) pushLibRecent({ familyId: made.result.family.id, values: made.result.values, designation: made.result.designation });
  const f = insertFeature(r.doc, src, open ? "tab" : "library", { body: op.alias, place: { position: op.at, rotation: op.rotation } });
  insertAtBar(r.doc.features, f);
  r.added.push(f);
  r.changed = true;
  r.currentBody = null;
  say(ctx, tr("✓ díl „{0}“ vložen jako těleso „{1}“", src.name, f.body ?? ""));
}
