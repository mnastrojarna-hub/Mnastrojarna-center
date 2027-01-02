/**
 * AU28-11: místní MCP – nástroj `run` odpoví až na konci běhu. Klient, který pošle `_meta.progressToken`, dostane za běhu
 * `notifications/progress`: hotový soubor nebo odkaz hned, řádek skriptu nejvýš jednou za `everyMs`. Bez tokenu se nic neposílá.
 */
import type { ThreadEvent } from "../cli/watchdog";
import { tr } from "../i18n";
import { readyItems } from "./early";

type Json = Record<string, unknown>;
export type RunProgress = { script(text: string): void; event(e: ThreadEvent): void };

export function progressTokenOf(params: Json): string | number | null {
  const t = (params._meta as Json | undefined)?.progressToken;
  return typeof t === "string" || typeof t === "number" ? t : null;
}

export function runProgress(token: string | number, send: (m: Json) => void, now: () => number = Date.now, everyMs = 1000): RunProgress {
  let n = 0;
  let last = -Infinity;
  let lines: string[] = [];
  // `progress` musí podle protokolu MCP růst s každou zprávou – je to pořadí, ne procento
  const tell = (message: string) => send({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: ++n, message } });
  return {
    script: (text) => void (lines = text.split("\n")),
    event(e) {
      if (e.t === "op-end") for (const x of readyItems(e.files ?? [], e.entries ?? [])) tell(tr("✓ hotovo (běh ještě kontroluje a počítá dál): {0}", x));
      if (e.t !== "op-start" || !e.line || now() - last < everyMs) return;
      last = now();
      tell(tr("řádek {0} z {1}: {2}", e.line, lines.length, (lines[e.line - 1] ?? "").trim().slice(0, 120)));
    },
  };
}
