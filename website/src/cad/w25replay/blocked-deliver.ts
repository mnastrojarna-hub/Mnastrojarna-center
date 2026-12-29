/**
 * Vlna 25 kolo 6 (stopa replay): hák `předat` (engine/ops/handover.ts) pro trvalé BLOKOVÁNO (w25replay/blocked-state.ts).
 *
 *  - `předat blokováno "důvod"` → důvod se zapíše do zakázky dokumentu a platí i v dalších bězích;
 *  - `předat odblokovat` → blokace se zruší, předání pokračuje běžně (ℹ v protokolu, že byla zrušena);
 *  - jinak `předat …` → platí uložená blokace (stav BLOKOVÁNO, důvod první otevřený bod).
 *
 * Vrací důvod blokace pro toto předání, nebo null.
 */
import { tr } from "../i18n";
import type { HandoverCmd } from "../handover-parse";
import { runOf } from "../engine/run-doc";
import { say, type OpCtx } from "../engine/ops/util";
import { withdrawRefused } from "../w26menu/refused-sheet";
import { blockedOf, withBlocked } from "./blocked-state";

export async function deliverBlocked(ctx: OpCtx, cmd: Extract<HandoverCmd, { op: "deliver" }>): Promise<string | null> {
  const r = runOf(ctx);
  const at = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  if (cmd.blocked) {
    r.doc = withBlocked(r.doc, cmd.blocked, at);
    r.changed = true;
    return cmd.blocked;
  }
  const had = blockedOf(r.doc);
  if (cmd.unblock) {
    // vlna 26 (AU26-03): výslovný ústup od zamítnutých změn výkresu – vyjmenují se v protokolu, příkaz zůstane v deníku
    const gone = withdrawRefused(ctx.ws, r.doc, ctx.line);
    if (gone.length) say(ctx, tr("→ zamítnuté změny výkresu se už nepožadují a na listu NEJSOU: {0}", gone.map((x) => `„${x}“`).join(", ")));
    if (had) {
      r.doc = withBlocked(r.doc, null, at);
      r.changed = true;
      say(ctx, tr("→ BLOKOVÁNO zrušeno (předat odblokovat) – dřívější důvod: {0}", had.reason));
    } else if (!gone.length) say(ctx, tr("→ zakázka blokovaná nebyla – předat odblokovat nic nemění"));
    return null;
  }
  return had?.reason ?? null;
}
