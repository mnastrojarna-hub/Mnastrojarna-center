/**
 * Vlna 25 kolo 10 (stopa msg2, V9-8): `předat` po chybném řádku téhož běhu (✗ parse.error, pád výkresu …) dřív řeklo
 * HOTOVO – chyby počítala jen brána předání. Model ale nemusí odpovídat skriptu (řádek se neprovedl), J říká cmd=fail.
 * Každé ✗ dřívějšího řádku je proto otevřený bod předání (text shodný s bodem navíc zprávy – w25msg/msg-truth.ts
 * extraOpenItems ho podruhé nepočítá); předání je BLOKOVÁNO, dokud agent řádek neopraví a nepředá znovu.
 */
import type { Entry } from "../engine/protocol-types";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** ✗ dřívějších řádků běhu jako otevřené body předání („✗ L4 parse.error: …“) */
export function priorErrorPoints(entries: readonly Entry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (e.level !== "error") continue;
    const code = e.code ?? "msg.error";
    const t = norm(e.text.replace(/^✗\s*/, ""));
    const where = e.lines?.length ? e.lines.map((n) => `L${n}`).join(",") : e.line ? `L${e.line}` : "";
    out.push(`✗ ${where ? `${where} ` : ""}${code}${(e.count ?? 1) > 1 ? ` ×${e.count}` : ""}: ${t}`);
  }
  return out;
}
