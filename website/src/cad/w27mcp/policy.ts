/**
 * Co smí skript z odkazu asistenta (vlna 27). Odkaz může vyrobit kdokoli, proto stejnou bránu používá vzdálený server
 * (skript odmítne dřív, než vydá odkaz) i MNCAD v prohlížeči (skript nespustí). Běh sám je navíc oddělený: vlastní paměťový
 * prostor bez záložek, souborů a nastavení člověka (script-run.ts) – tato pravidla jsou druhá pojistka a srozumitelná hláška.
 */
import type { AgentOp } from "../agent";

/** důvod odmítnutí (klíč textu v texts.ts), null = povoleno */
export type Blocked = "settings" | "report" | "files" | "cloud" | "app" | "link";

export function blockedOp(op: AgentOp): Blocked | null {
  switch (op.k) {
    case "issue":
      return "report"; // `nahlásit vyp` by vypnulo hlášení, `nahlásit "…"` patří nástroji nahlasit
    case "open":
    case "reference":
      return "files";
    case "cloud":
      return "cloud";
    case "strict":
      return op.on ? null : "report"; // přísný režim určuje MNCAD, ne skript
    case "out": {
      const k = op.cmd.kind;
      return k === "share" || k === "link" ? "link" : null; // sdílí člověk tlačítkem
    }
    case "handover":
      return op.cmd.op === "redraw" ? "files" : null;
    case "api": {
      const k = op.cmd.kind;
      if (k === "settings" || k === "viewPref" || k === "snap") return "settings"; // trvalé nastavení prohlížeče člověka
      return k === "app" || k === "example" ? "app" : null;
    }
    default:
      return null;
  }
}
