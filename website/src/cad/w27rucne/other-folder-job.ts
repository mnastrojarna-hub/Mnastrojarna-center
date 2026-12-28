/**
 * MG27-15: opakovaný běh do stejné výstupní složky z JINÉ pracovní složky. Zakázka (značka `.mncad-zakazka.json`) leží tam,
 * kde začala, a dál platí – hlášení `kit.marker-missing` („značka smazána“) bylo plané. Zakázka se pozná ze zálohy značky ve
 * výstupní složce, když značka v její domovské složce (`home`) existuje, patří téže zakázce a míří na tutéž výstupní složku.
 */
import fs from "node:fs";
import path from "node:path";
import type { JobMarker } from "../cli/job-marker";
import { tr } from "../i18n";
import { jobEvidence } from "../w25jobfix/job-evidence";
import { noteBug } from "../w28hlaseni/quiet";

export function otherFolderJob(cwd: string | undefined, dir: string | null): JobMarker | null {
  if (!cwd || !dir) return null;
  const b = jobEvidence(dir)?.backup;
  if (!b?.home || path.resolve(b.home) === path.resolve(cwd)) return null;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(b.home, ".mncad-zakazka.json"), "utf8")) as JobMarker;
    return m.v === 1 && m.job === b.job && path.resolve(b.home, m.out) === path.resolve(dir) ? m : null;
  } catch (bug0) {
    noteBug(bug0, "other-folder-job.otherFolderJob");
    return null;
  }
}

export const otherFolderNotice = (m: JobMarker): string =>
  tr("ℹ výstupní složka patří zakázce {0}, která běží v pracovní složce {1} – běh k ní patří; pokračuj odtamtud (--resume {2}), jinou zakázku zakládej do jiné --out", m.job, m.home ?? "?", path.join(m.out, "session.mncad-ws"));
