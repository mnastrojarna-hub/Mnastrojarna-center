/**
 * `vložit "díl" [jako "K48"]`: komponenta z dílu otevřeného v záložce nebo vytvořeného tímto během (kopie dílu); `jako` =
 * přezdívka instance pro vazby místo #k (vlna 15, B15 – agent-asm.ts `insertExtras`, kolize přezdívek = chyba).
 */
import { insertExtras, insertNote } from "../../agent-asm";
import { partComponent } from "../../assembly";
import { copyOrigin } from "../../asm-refresh";
import { tr } from "../../i18n";
import type { CadDoc } from "../../types";
import { runOf } from "../run-doc";
import { findOpenAssembly } from "../../w25asm17/insert-asm";
import { byFileText, docNameOfFile } from "../../w28audit/file-names";
import { isEmptyPart } from "../../w25asm17/empty-part";
import { coded, say, type OpHandler } from "./util";

export const insertOp: OpHandler<"insert"> = async (op0, ctx) => {
  const r = runOf(ctx);
  let op = op0;
  if (!ctx.ws.findPart(op.tab) && !findOpenAssembly(ctx.ws, op.tab)) {
    const named = docNameOfFile(ctx.ws, op.tab);
    if (named) {
      say(ctx, byFileText(op.tab, named));
      op = { ...op0, tab: named };
    }
  }
  if (r.doc.kind !== "assembly") return (await import("../../w27tvary/insert-op")).insertAsBody(op, ctx); // TV27-02: do dílu = další těleso
  const src = ctx.ws.findPart(op.tab);
  // kolo 17 (asm, S17-06): otevřená sestava = podsestava (w25asm17/insert-asm.ts)
  if (!src && (await import("../../w25asm17/insert-op")).insertSubassembly(op, ctx)) return;
  if (!src || src.kind === "assembly") throw new Error(tr("díl „{0}“ není mezi otevřenými záložkami – otevřené díly: {1}", op.tab, ctx.ws.partNames().join(", ") || "—"));
  // otisk dílu v okamžiku vložení: pozdější změna dílu v záložce (číslo, materiál, geometrie) = ⚠ kopie starší než díl (asm-refresh.ts)
  // kolo 18 (NS18-02): otisk z čerstvé kopie – otisk `src` z mezipaměti (asm-refresh geoSig podle objektu) mohl patřit dřívějšímu
  // stavu téhož objektu dílu (prvek přidaný na místě) → falešné ⚠ asm.stale-copy „upraveno i v sestavě – geometrie“
  const copy = JSON.parse(JSON.stringify(src)) as CadDoc;
  const origin = copyOrigin(copy);
  r.doc = { ...r.doc, components: [...(r.doc.components ?? []), partComponent(copy, { position: op.at, rotation: op.rotation }, { ...(copy.color ? { color: copy.color } : {}), ...insertExtras(r.doc, op), origin })] }; // barva dílu jako při vložení z aplikace
  r.changed = true;
  (r.inserted ??= new Map()).set(src.name.trim().toLowerCase(), { line: op.line, origin }); // komponenta = kopie dílu (5.2 č. 19)
  // kolo 17 (asm, S17-07): prázdný díl = ⚠ asm.empty-part, ne ✓ (w25asm17/empty-part.ts)
  if (isEmptyPart(src)) coded(ctx, "asm.empty-part", { args: [src.name], text: tr("komponenta „{0}“ vložena do sestavy{1}, ale díl „{0}“ nemá těleso (žádný prvek) – kusovník a kolize s ní nepočítají; postav díl a pak sestava obnovit \"{0}\"", src.name, insertNote(op)) });
  else say(ctx, tr("✓ komponenta „{0}“ vložena do sestavy{1}", src.name, insertNote(op)));
};
