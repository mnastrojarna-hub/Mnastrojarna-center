/**
 * Vlna 25 kolo 10 (stopa r24z, V9-3 / V9-9): texty agenta, které jdou do PODEPSANÉ předávací zprávy, projdou při zadání
 * detektorem žádostí (w25r24z/agent-text.ts). Zachycený text = ✗ `handover.agent-text` (v zakázce se ✗ samo nahlásí –
 * auto-report) a do zprávy se nedostane:
 *  - název dílu (`nový díl "…"`, `název …`, a při `předat` znovu – název mohl vzniknout jinou cestou: CLI start, GUI, soubor):
 *    ve zprávě místo něj „(název nepřevzat – R24)“ a otevřený bod → předání BLOKOVÁNO, dokud agent díl nepřejmenuje;
 *  - důvod `předat blokováno "…"`: ve zprávě „důvod do zprávy nepřevzat“ (stav je BLOKOVÁNO tak jako tak);
 *  - poznámka `předat "…"` (do zprávy se nedostává nikdy): ✗ a otevřený bod.
 */
import { tr } from "../i18n";
import { heldNameOut } from "./held-name";
import { coded, type OpCtx } from "../engine/ops/util";
import { agentRequests, fieldLabel, type AgentField } from "./agent-text";

const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/**
 * ✗ při zadání; vrací true, když text žádá o kontrolu / přenáší odpovědnost.
 * `early` (kolo 10, integrace): včasná kontrola názvu u `nový díl` / `název` – bez vrstvy „pokyn čtenáři“ (věta v rozkazu /
 * infinitivu bez slova kontroly: „Otevřít výkres“, „Kalit a popustit“); taková věta není žádost o kontrolu a řádek by měl
 * ✓ i ✗ (korpus 21-drawing-open, invariant 22i). Při `předat` se název kontroluje celým detektorem znovu (do zprávy nepřevzat,
 * BLOKOVÁNO) – na tom, co se dostane do podepsané zprávy, se nic nemění.
 */
export function flagAgentText(ctx: OpCtx, field: AgentField, text: string | null | undefined, early = false): boolean {
  if (!text) return false;
  const imperative = tr("pokyn čtenáři");
  const hits = agentRequests(text, field === "name" ? "name" : "field").filter((h) => !early || !h.startsWith(imperative));
  if (!hits.length) return false;
  coded(ctx, "handover.agent-text", { args: [fieldLabel(field), cut(text.replace(/\s+/g, " ").trim()), hits.slice(0, 2).join("; ")] });
  return true;
}

/** název dílu do předávací zprávy (nebo zástupný text) */
export { NAME_HELD } from "./held-name";

/** otevřený bod předání za text agenta se žádostí */
export const heldOpenPoint = (field: AgentField): string =>
  field === "name"
    ? tr("název dílu žádá o kontrolu nebo přenáší odpovědnost – do zprávy nepřevzat (R24): přejmenuj díl (název …) a předat znovu")
    : tr("poznámka předání žádala o kontrolu nebo přenášela odpovědnost (R24) – předat znovu bez ní");

/** kontrola textů agenta při `předat`: ✗ a otevřené body; `nameHeld` = název do zprávy nepřevzít */
export function deliverAgentText(ctx: OpCtx, docName: string, note: string | null | undefined, blocked: string | null, docOpen: readonly string[] = []): { open: string[]; nameHeld: boolean; scrub: <T>(data: T) => T } {
  const open: string[] = [...docOpen]; // kolo 11 (r24y): texty dokumentu do PDF (w25r24y/doc-texts.ts)
  const nameHeld = flagAgentText(ctx, "name", docName);
  if (nameHeld) open.push(heldOpenPoint("name"));
  if (flagAgentText(ctx, "note", note)) open.push(heldOpenPoint("note"));
  flagAgentText(ctx, "blocked", blocked);
  return { open, nameHeld, scrub: (data) => (nameHeld ? { ...scrubName(data, docName), heldName: docName } : data) };
}

/**
 * Data předávací zprávy bez zachyceného názvu: název se do zprávy dostává i jinudy (bod původu „… dokument „název““,
 * razítko, soubory) – každý výskyt v řetězcích dat nahradí „(název nepřevzat – R24)“.
 */
export function scrubName<T>(data: T, name: string): T {
  const walk = (v: unknown): unknown =>
    typeof v === "string" ? heldNameOut(v, name) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  return name ? (walk(data) as T) : data;
}
