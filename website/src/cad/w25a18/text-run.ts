/**
 * Vlna 25, stopa a18 (A18): textová cesta matice na skutečném jádře v procesu – `runScript` je týž stroj, který používá
 * konzole aplikace, `window.mncad.run`, CLI `mncad run` i MCP nástroj `run`. Záznamy se převedou na text jako v
 * `mncad run --full` (symbol, text, podrobnosti), aby je četl stejný `parseMetrics` jako ostatní cesty.
 */
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { Entry } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { kernel } from "../w25mat/kernel-harness";

const SYM: Record<string, string> = { error: "✗", warn: "⚠", ok: "✓", note: "ℹ", measure: "=" };

export const entriesText = (entries: Entry[]): string =>
  entries.map((e) => `${SYM[e.level] ?? "·"} ${e.code ? `${e.code} ` : ""}${e.text}${e.detail ? `\n${e.detail}` : ""}`).join("\n");

/** spustí skript v čisté relaci a vrátí text protokolu */
export async function runText(script: string): Promise<string> {
  const k = await kernel();
  const host: EngineHost = { kernel: k, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
  const r = await runScript(new MemoryWorkspace(), script, host);
  return entriesText(r.entries);
}
