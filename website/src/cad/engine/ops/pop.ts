/** `smazat poslední`: odebere poslední prvek historie (nad posuvníkem stromu). */
import { rollIndex } from "../../rollback";
import { tr } from "../../i18n";
import { runOf } from "../run-doc";
import { say, type OpHandler } from "./util";

export const popOp: OpHandler<"pop"> = async (_op, ctx) => {
  const r = runOf(ctx);
  // posuvník stromu (rollback.ts): „poslední“ = poslední prvek NAD posuvníkem (naposledy vložený), ne vrácený prvek pod ním
  const k = rollIndex(r.doc.features);
  const f = k > 0 ? r.doc.features.splice(k - 1, 1)[0] : undefined;
  r.changed = r.changed || !!f;
  say(ctx, f ? tr("✓ odstraněn prvek „{0}“", f.name) : tr("✗ není co odstranit"));
};
