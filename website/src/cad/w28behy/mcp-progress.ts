/**
 * AU28-11: místní MCP – hotový soubor nebo odkaz klient uvidí hned, ne až na konci běhu. Zpráva jde týmž proudem
 * `notifications/progress` jako průběh výpočtu (w28vazba/mcp-beh.ts `progressNotes`), ať pořadí u jednoho tokenu jen roste.
 */
import type { ThreadEvent } from "../cli/watchdog";
import { readyItems } from "./early";

export function progressTokenOf(params: Record<string, unknown>): string | number | null {
  const t = (params._meta as Record<string, unknown> | undefined)?.progressToken;
  return typeof t === "string" || typeof t === "number" ? t : null;
}

/** co příkaz běhu právě vydal (ověřené soubory a odkazy) */
export const readyOf = (e: ThreadEvent): string[] => (e.t === "op-end" ? readyItems(e.files ?? [], e.entries ?? []) : []);
