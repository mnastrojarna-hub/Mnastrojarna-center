/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-05): běh v pracovní složce se značkou zakázky dostane `host.agentJob` – řádek
 * `zakázka konec` ve skriptu pak skončí ✗ `job.end-agent` (zakázku ukončí jen člověk, `mncad end`) a `zakázka začít`
 * ✗ `job.active`. Automatické hlášení ✗ odešle jako každou jinou chybu běhu.
 */
import { otherFolderJob } from "../w27rucne/other-folder-job";
import { findJobMarker } from "../w25hook/kit-hook-check";
import { noteBug } from "../w28hlaseni/quiet";

export function agentJobReq(cwd: string, out: string | null = null): { agentJob?: string } {
  try {
    const m = findJobMarker(cwd)?.marker ?? otherFolderJob(cwd, out); // MG27-15: i z jiné pracovní složky téže výstupní složky
    return m?.job ? { agentJob: m.job } : {};
  } catch (bug0) {
    noteBug(bug0, "agent-job.agentJobReq");
    return {};
  }
}
