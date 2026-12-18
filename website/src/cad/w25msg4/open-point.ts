/**
 * Vlna 25 kolo 13 (stopa msg4) – JEDNO pravidlo přísného režimu: **otevřený bod k potvrzení není chyba**.
 *
 * Nález z ověření kol 11 a 12 i cizího agenta kola 12: přísný režim posuzoval stejnou situaci různě – ⚠ handover.pending
 * (R23, kóty „?“) běh nezastavil, ⚠ handover.unsourced (A21, rozměr bez zdroje) a ⚠ kit.brief-changed (nové zadání
 * zákazníka) ano; zpráva pak hlásila „BLOKOVÁNO – nepředáno … J cmd=stop“, i když šlo o K POTVRZENÍ. A u výkresu
 * rozhodovalo pořadí řádků: `výkres tolerance a4 H7` a pak `kóta a4 doplní zákazník poloha` zastavilo na R9c dřív, než
 * „?“ začal platit; opačné pořadí prošlo.
 *
 * Pravidlo (platí pro CLI, MCP, HTTP/window.mncad i konzoli – všechny se ptají `StrictState.hit` / `stopEntry`):
 *  1. **Chyba** = ⚠/✗, kterou má opravit agent v MNCADu → přísný režim zastaví (STOP).
 *  2. **Otevřený bod k potvrzení** = ⚠, jejímž jediným správným vyřešením je rozhodnutí člověka (zákazník / uživatel),
 *     ne další práce agenta: K POTVRZENÍ předání (R23 `handover.pending`, A21 `handover.unsourced`), změna zadání
 *     (`kit.brief-changed` → předání vždy K POTVRZENÍ, w25a21h/brief-guard.ts) a výslovné BLOKOVÁNO agentem
 *     (`handover.blocked` se značkou agenta, w25msg3/agent-block.ts). Přísný režim na něm NIKDY nezastaví; ⚠ zůstává
 *     v protokolu, zakázka je K POTVRZENÍ / BLOKOVÁNO a bod je ve zprávě (Otevřené body).
 *  3. **Stav listu výkresu se posuzuje po celém bloku úprav listu**: blok = po sobě jdoucí `výkres …` A `kóta aN …`
 *     (zdroj kóty, „?“ R23 mění list stejně jako příkaz výkresu). Pořadí `výkres tolerance` × `kóta … doplní zákazník`
 *     uvnitř bloku tak nerozhoduje – posoudí se stav po obou.
 */
import type { AgentOp } from "../agent";
import type { Entry } from "../engine/protocol-types";
import { agentBlockEntry } from "../w25msg3/agent-block";
import { DRW6_OPEN_POINTS } from "../w25drw6/open-point-audit";

/** ⚠ kódy otevřených bodů k potvrzení (pravidlo 2) – přísný režim je nikdy nezastaví */
export const OPEN_POINT_CODES: ReadonlySet<string> = new Set(["handover.pending", "handover.unsourced", "kit.brief-changed", ...DRW6_OPEN_POINTS /* kolo 15 (drw6): revize všech kódů K POTVRZENÍ */]);

/** záznam je otevřený bod k potvrzení (ne chyba): kód z `OPEN_POINT_CODES` nebo BLOKOVÁNO agentem */
export function openPointEntry(e: Pick<Entry, "code" | "data">): boolean {
  return (e.code !== undefined && OPEN_POINT_CODES.has(e.code)) || agentBlockEntry(e);
}

/** `kóta aN …` (zdroj / „?“ / změna / zrušit) – mění list výkresu, do otevřeného bloku výkresu patří (pravidlo 3) */
export function sheetDimOp(op: AgentOp): boolean {
  return op.k === "handover" && op.cmd.op === "dimsrc" && op.cmd.cmd.op !== "show";
}

/**
 * Vlna 25 kolo 14 (drw5, bod 7): řádek, který nemění model ani list (`zadání …` – text zadání, `přísně …` – stav režimu),
 * blok výkresu neuzavře. Pořadí `výkres tolerance a4 H7` · `zadání "…"` · `kóta a4 doplní zákazník poloha` (TZM) jinak
 * posoudilo list mezi T a M (R9c ⚠ dřív, než „?“ začal platit) a přísný režim zastavil; ostatní pořadí prošla.
 */
export function blockNeutralOp(op: AgentOp): boolean {
  return op.k === "strict" || (op.k === "handover" && op.cmd.op === "brief");
}
