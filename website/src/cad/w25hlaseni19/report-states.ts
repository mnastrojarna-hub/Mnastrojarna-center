/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-13, AG1-17): stavy hlášení a deduplikace pro agenta.
 *
 * Agent nevěděl, zda hlášení „došlo“, kdy je převezme vývoj a proč počet ID ≠ počet závad – potřeboval ruční
 * `report --flush`. `mncad report --status` teď vypíše druhý řádek se stavy:
 *   ve frontě (čeká na odeslání; odejde při dalším běhu nebo `mncad report --flush`)
 *   → přijato (příjem potvrdil ID – jediný stav viditelný agentovi; opakované odeslání se stejným ID nic nezdvojí)
 *   → převzato / opraveno / zamítnuto (vidí jen správce: páteční oprava, `new → triaged → resolved | dismissed`).
 * Počet událostí (každý výskyt) ≠ počet různých závad (otisk: kód, typ prvku, verze, příkaz) – obojí zvlášť.
 * Izomorfní, bez Node API.
 */
import type { AutoReportState } from "../auto-report";
import { tr } from "../i18n";

export function reportStates(st: Pick<AutoReportState, "seen" | "queue"> & { dead?: unknown[] }): { queued: number; accepted: number; dead: number; events: number; distinct: number } {
  const seen = Object.values(st.seen ?? {});
  return {
    queued: st.queue?.length ?? 0,
    accepted: seen.filter((x) => !!x.id).length,
    dead: Array.isArray(st.dead) ? st.dead.length : 0,
    events: seen.reduce((s, x) => s + (Number(x.count) || 0), 0),
    distinct: seen.length,
  };
}

/** druhý řádek `mncad report --status` */
export function statesLine(st: Pick<AutoReportState, "seen" | "queue"> & { dead?: unknown[] }): string {
  const s = reportStates(st);
  const flush = s.queued ? tr(" · odeslat hned: mncad report --flush") : "";
  return (
    tr("stavy hlášení: ve frontě {0} → přijato {1} (příjem potvrdil ID; stejné ID nic nezdvojí) → převzato / opraveno vidí jen správce (páteční oprava) · událostí {2}, různých závad {3}", s.queued, s.accepted, s.events, s.distinct) +
    (s.dead ? tr(" · odloženo {0}", s.dead) : "") +
    flush
  );
}
