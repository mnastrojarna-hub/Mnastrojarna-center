/** `normálie <označení>`: v dílu nová záložka s normálií, v sestavě komponenta. */
import { partComponent } from "../../assembly";
import { tr } from "../../i18n";
import { makeFromText, pushLibRecent } from "../../library";
import { flush, runOf } from "../run-doc";
import { startRunDoc } from "../runs";
import { say, type OpHandler } from "./util";

export const libraryOp: OpHandler<"library"> = async (op, ctx) => {
  const r = runOf(ctx);
  const made = makeFromText(op.query);
  if (!made) throw new Error(tr("normálii „{0}“ knihovna nezná – zkuste např. M8x30, ložisko 6204, pero 8x7x40", op.query));
  // a2 (kolo 4, CAT-005): vložení textem přibude do „Nedávno použité“ jako vložení z okna Normálie
  pushLibRecent({ familyId: made.result.family.id, values: made.result.values, designation: made.result.designation });
  if (r.doc.kind === "assembly") {
    // válec s pohyblivou pístnicí: dvě komponenty a vazby se zdvihem, v kusovníku jeden řádek (PN28-01)
    if (made.result.family.slide) {
      const name = await (await import("./pneu-parts")).insertSlide(ctx, made.result.family, made.result.values, op.at ?? [0, 0, 0]);
      if (name) return say(ctx, tr("✓ normálie „{0}“ vložena do sestavy, pístnice se vysouvá o zdvih", name));
    }
    r.doc = { ...r.doc, components: [...(r.doc.components ?? []), partComponent(made.doc, { position: op.at ?? [0, 0, 0] }, { group: "Normálie", number: made.doc.props?.number, color: made.doc.color ?? "#b9c2cc" })] };
    r.changed = true;
    say(ctx, tr("✓ normálie „{0}“ vložena do sestavy jako komponenta", made.result.designation));
  } else {
    await flush(ctx);
    r.currentBody = null;
    const st = await startRunDoc(ctx, made.doc, { origin: "new" }); // opakovaný běh: záložka téže normálie z dřívějšího běhu (engine/runs.ts)
    say(ctx, st.reused ? tr("✓ normálie „{0}“ – znovu použitá záložka z dřívějšího běhu", made.result.designation) : tr("✓ normálie „{0}“ – nová záložka", made.result.designation));
    st.report();
  }
};
