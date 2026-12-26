/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-05): běh v pracovní složce se značkou zakázky dostane `host.agentJob` – řádek
 * `zakázka konec` ve skriptu pak skončí ✗ `job.end-agent` (zakázku ukončí jen člověk, `mncad end`) a `zakázka začít`
 * ✗ `job.active`. Automatické hlášení ✗ odešle jako každou jinou chybu běhu.
 */
import { findJobMarker } from "../w25hook/kit-hook-check";

export function agentJobReq(cwd: string): { agentJob?: string } {
  try {
    const m = findJobMarker(cwd)?.marker;
    return m?.job ? { agentJob: m.job } : {};
  } catch {
    return {};
  }
}
