/**
 * Vlna 26 N20-04: deník zakázky zapsaný do souboru je doprovodný soubor, ne geometrie. Ověřuje se přečtením zpět a porovnáním
 * otisku revize s deníkem zakázky (F `check=ok`); dřív kontrolu neměl vůbec, takže ověřený STEP spadl na `J verified=0
 * export=unchecked` a MNCAD radil „kontrola přesně step“ pro textový soubor. Rozdíl = ✗ out.check-failed.
 */
import type { CadJob } from "../job";
import { tr } from "../i18n";
import { journalFingerprint, parseJournalText, runsFingerprint } from "../provenance";

export function checkJournalText(job: CadJob, text: string): { ok: boolean; text: string } {
  try {
    const back = parseJournalText(text);
    const want = journalFingerprint(job);
    const got = runsFingerprint(back.id ?? "-", back.runs);
    if (back.id === job.id && got === want) return { ok: true, text: tr("kontrola deníku: soubor přečten zpět – {0} řádků, otisk {1} = deník zakázky {2}", back.lines, got, job.id) };
    return { ok: false, text: tr("kontrola deníku: soubor přečtený zpět nesouhlasí s deníkem zakázky (otisk {0} × {1})", got, want) };
  } catch (e) {
    return { ok: false, text: tr("kontrola deníku: soubor přečtený zpět nejde rozebrat – {0}", (e as Error).message) };
  }
}
