/**
 * Vlna 25 kolo 9 (stopa msg, cizí agent T03/T04): hlavička J `open=` a „Otevřené body (N)“ předávací zprávy jsou tentýž
 * seznam. Konec běhu s `předat` doplní do dat zprávy (záznam `=` předání) body navíc – ✗ / ⚠ běhu, které předání neshrnuje
 * – a vrátí jejich počet spolu s body předání. Bez předání v běhu null (J počítá jako dřív).
 */
import type { Entry, RunReport } from "../engine/protocol-types";
import type { HandoverMsgData } from "../w25h/handover-message";
import { extraOpenItems, protocolMismatchItem } from "./msg-truth";

const isData = (d: unknown): d is HandoverMsgData => !!d && typeof d === "object" && (d as { mncadHandover?: unknown }).mncadHandover === 1;

/** počet otevřených bodů zprávy (body předání + ✗ / ⚠ navíc); zapíše `extra` do dat posledního předání běhu */
export function handoverOpenCount(r: Pick<RunReport, "entries">, resolvedStale: number, protocolMismatch: number): number | null {
  let d: HandoverMsgData | null = null;
  for (let i = r.entries.length - 1; i >= 0 && !d; i--) {
    const e: Entry = r.entries[i];
    if (e.level === "measure" && isData(e.data)) d = e.data;
  }
  if (!d) return null;
  const extra = extraOpenItems(r.entries, d.open, resolvedStale);
  const pm = protocolMismatchItem(protocolMismatch, [...d.open, ...extra]);
  if (pm) extra.push(pm);
  if (extra.length) d.extra = extra;
  else delete d.extra;
  return d.open.length + extra.length;
}
