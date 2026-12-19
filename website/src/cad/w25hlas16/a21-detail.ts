/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-7): hlášení A21 (`handover.brief-mismatch`) nese OČIŠTĚNÉ zadání – dřív šablona
 * maskovala celou větu na `* *` a z hlášení nešlo poznat, že spor vznikl třeba z „o polovinu“. Jména dílů a dokumentů
 * běhu se nahradí `<name>`, osobní a obchodní údaje značkami (redact.ts), tvar a čísla zadání zůstanou.
 */
import { redactSentence } from "./redact";

/** dovětek do pole `actual`: `brief: <očištěné zadání> | <doplněk>`; prázdný, když záznam zadání nenese */
export function briefDetail(data: unknown, names: readonly string[]): string {
  const briefs = (data as { briefs?: unknown } | undefined)?.briefs;
  if (!Array.isArray(briefs)) return "";
  const xs = briefs.filter((b): b is string => typeof b === "string" && !!b.trim()).slice(-3).map((b) => redactSentence(b, names, 300));
  return xs.length ? `brief: ${xs.join(" | ")}` : "";
}
