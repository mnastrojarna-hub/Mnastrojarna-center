/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-08): `mncad odpoved` v zakázce = povinná kontrola (Codex nemá hák Stop) – odchylka
 * odpovědi od podepsané předávací zprávy se nahlásí jako `kit.answer-mismatch` i bez `--stop`.
 */
import { activeJobFor } from "../w25f/job-report-lock";
import { jobForOut } from "./vault";
import { noteBug } from "../w28hlaseni/quiet";

/** běží v pracovní / výstupní složce zakázka? */
export function answerInJob(cwd: string, outDir: string, ledgerDir: string): boolean {
  try {
    return !!(activeJobFor(cwd, outDir) || jobForOut(outDir) || jobForOut(ledgerDir));
  } catch (bug0) {
    noteBug(bug0, "answer-job.answerInJob");
    return false;
  }
}
