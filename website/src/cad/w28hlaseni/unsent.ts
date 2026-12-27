/**
 * Neodeslaná hlášení v projektu `.mncad` (vlna 28). Agent v uzavřeném prostředí hlášení často neodešle a člověk soubor
 * `mncad-reports.json` vývojářům neposílá. Projekt proto nese čekající hlášení s sebou a aplikace po otevření nabídne jejich
 * odeslání (components/cad/w28hlaseni/unsent-card.tsx). Odesílá až člověk, nebo jeho trvalá volba – zákaz odesílání v
 * prostředí agenta mohl být úmyslný, proto se hlášení nepřidávají ani ke sdílenému odkazu.
 *
 * Údaj patří souboru, ne dokumentu: při otevření se odebere (`stripModelRev`) a do revize modelu se nepočítá. Opakované
 * odeslání téhož souboru nevadí, příjem pozná stejné `p_request_id`.
 */
import type { AutoReportState } from "../auto-report";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";

export const UNSENT_MAX = 50;

/** hlášení čekající ve frontě relace; vypnuté hlášení = nic */
export function unsentOf(state: AutoReportState | null): CadIssueRequest[] {
  if (!state || state.disabled || !Array.isArray(state.queue)) return [];
  return valid(state.queue.map((q) => q?.request));
}

/** hlášení ze souboru projektu – cizí data, každé projde stejnou kontrolou jako odesílané hlášení */
export function unsentIn(raw: unknown): CadIssueRequest[] {
  const v = raw && typeof raw === "object" ? (raw as { unsentReports?: unknown }).unsentReports : undefined;
  return Array.isArray(v) ? valid(v) : [];
}

function valid(list: unknown[]): CadIssueRequest[] {
  const out = new Map<string, CadIssueRequest>();
  for (const r of list) {
    if (out.size >= UNSENT_MAX) break;
    try {
      const q = parseCadIssue(r);
      out.set(q.p_request_id, q);
    } catch {
      /* neplatné hlášení se vynechá */
    }
  }
  return [...out.values()];
}
