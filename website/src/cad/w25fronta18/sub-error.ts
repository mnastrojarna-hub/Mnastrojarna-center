/**
 * Kolo 18 (fronta): podpříkaz uvnitř `předat` / `výkres z modelu` (handover.ts `sub`) – výjimka s vlastním kódem
 * (CodedError, např. ✗ drawing.output-mismatch ze zpětného čtení PDF) se zapíše pod SVÝM kódem. Dřív každá výjimka
 * skončila jako ✗ op.failed „příkaz selhal: výkres ověřit výstup pdf dokument: …“: předat pak zastavil (STOP) místo
 * PRACOVNÍ s otevřeným bodem R19 a agent nevěděl, co opravit.
 */
import { CodedError, type Code, type CodeEntryInit } from "../engine/codes";

export function subErrorEntry(text: string, e: unknown): { code: Code; init: CodeEntryInit } {
  if (e instanceof CodedError) return { code: e.code, init: { text: e.message, ...(e.level ? { level: e.level } : {}) } };
  return { code: "op.failed", init: { args: [`${text}: ${e instanceof Error ? e.message : String(e)}`] } };
}
