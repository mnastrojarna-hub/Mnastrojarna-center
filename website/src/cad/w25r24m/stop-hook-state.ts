/**
 * Vlna 25 kolo 9 (stopa r24m): hák Stop MCAD agent kitu (`mcad-stop.mjs`) v nastavení Claude Code.
 *
 * Kontrola odpovědi uživateli je povinná jen tehdy, když ji hostitel spustí sám: Claude Code ji pouští hákem Stop. Start
 * zakázky (w25hook/kit-hook-check.ts) proto bere hák jako aktivní jen s oběma háky kitu – PreToolUse `mcad-guard.mjs`
 * i Stop `mcad-stop.mjs`; chybějící hák Stop = důvod `stop-hook-missing` (varování a hlášení `kit.hook-missing`).
 */
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

type HookEntry = { hooks?: { type?: unknown; command?: unknown }[] };

/** cesty k souboru háku Stop z textů nastavení (záznamy s mcad-stop.mjs) */
export function stopHookPaths(texts: readonly (string | null)[], proj: string): string[] {
  const out: string[] = [];
  for (const t of texts) {
    if (t === null) continue;
    let v: { hooks?: { Stop?: unknown } } | null = null;
    try {
      v = JSON.parse(t) as { hooks?: { Stop?: unknown } };
    } catch (bug0) {
      noteBug(bug0, "stop-hook-state.stopHookPaths");
      continue;
    }
    const list = Array.isArray(v?.hooks?.Stop) ? (v!.hooks!.Stop as HookEntry[]) : [];
    for (const e of list) {
      if (!e || !Array.isArray(e.hooks)) continue;
      for (const h of e.hooks) {
        const cmd = typeof h?.command === "string" ? h.command : "";
        if (!/mcad-stop\.mjs/.test(cmd) || (h.type !== undefined && h.type !== "command")) continue;
        const expanded = cmd.replace(/\$\{?CLAUDE_PROJECT_DIR\}?/g, proj);
        const m = /(?:"([^"]*mcad-stop\.mjs)"|'([^']*mcad-stop\.mjs)'|(\S*mcad-stop\.mjs))/.exec(expanded);
        const p = m?.[1] ?? m?.[2] ?? m?.[3];
        if (p) out.push(path.resolve(proj, p));
      }
    }
  }
  return out;
}
