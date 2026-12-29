/** `výkres`: otevře výkres dokumentu v záložce aplikace; bez 3D okna (CLI) ℹ `ui.no-view`. */
import { tr } from "../../i18n";
import { flush, runOf } from "../run-doc";
import { coded, say, type OpHandler } from "./util";

export const drawingOp: OpHandler<"drawing"> = async (_op, ctx) => {
  await flush(ctx);
  const open = ctx.host.ui?.openDrawing;
  if (!open) return coded(ctx, "ui.no-view", { args: [tr("výkres")] });
  // otevře se po doběhnutí běhu (engine/run.ts) – dřív hned, a aplikace pokyn zahodila, když běh ještě počítal výsledek
  const r = runOf(ctx);
  [r.openDrawingAfter, r.closeDrawingAfter, r.openDrawingOf] = [true, false, r.doc.name];
  say(ctx, tr("✓ výkres dokumentu se otevře v záložce"));
};
