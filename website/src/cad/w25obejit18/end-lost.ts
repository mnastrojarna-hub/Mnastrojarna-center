/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-04): `mncad end` ve složce, ze které agent smazal značku zakázky i její zálohu.
 * Zakázku najde index schránek (`vault.ts`) podle výstupní složky uvnitř pracovní složky: proběhne totéž co u řádného
 * konce (kontrola výstupní složky, uzavření v dokumentech, fronta × schránka, doručení) a chybějící značka je ⚠ a kód 2.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import type { Io } from "../cli/main";
import { removeMarkerBackup } from "../w25jobfix/job-evidence";
import { endJobInDocs } from "../w25hook2/end-job";
import { scanForeign } from "../w25hook2/out-ledger";
import { BYPASS_SUSPECTED, outForeignIssue, queueIssue } from "../w25hook2/report-queue";
import { MARKER_MISSING_CODE, markerMissingIssue } from "../w25jobfix/report-lock";
import { endVault } from "./end-vault";
import { vaultNote } from "./report-vault";
import { readVault, vaultDir } from "./vault";
import { noteBug } from "../w28hlaseni/quiet";

const inside = (root: string, p: string) => {
  const r = path.relative(root, p);
  return !r.startsWith("..") && !path.isAbsolute(r);
};

/** běžící zakázka s výstupní složkou uvnitř `cwd` (null = žádná) */
export function lostJobIn(cwd: string): { job: string; out: string } | null {
  let idx: Record<string, string> = {};
  try {
    idx = JSON.parse(fs.readFileSync(path.join(vaultDir(), "index.json"), "utf8")) as Record<string, string>;
  } catch (bug0) {
    noteBug(bug0, "end-lost.lostJobIn");
    return null;
  }
  let root = path.resolve(cwd);
  try {
    root = fs.realpathSync(root);
  } catch (bug0) {
    noteBug(bug0, "end-lost.lostJobIn.2");
    /* složka neexistuje */
  }
  for (const [out, job] of Object.entries(idx)) {
    if (!inside(root, out)) continue;
    const v = readVault(job);
    if (v && !v.ended) return { job, out };
  }
  return null;
}

export function endLostJob(io: Io, version: string): Promise<number> | null {
  const lost = lostJobIn(io.cwd);
  if (!lost) return null;
  return (async () => {
    const { job, out } = lost;
    let rc = 2;
    vaultNote(job, `${MARKER_MISSING_CODE}>end>${job}`, markerMissingIssue(job, ["job-vault"], version, "cli"));
    const scan = scanForeign(out);
    const closed = endJobInDocs({ out, job, at: new Date().toISOString() });
    removeMarkerBackup(out);
    io.stdout(tr("✓ zakázka {0} ukončena – hák agent kitu už neomezuje nástroje v této složce", job));
    if (closed.length) io.stdout(tr("✓ zakázka uzavřena v dokumentu ({0} soubor(ů), ended=1): {1}", closed.length, closed.map((f) => path.relative(io.cwd, f) || f).join(", ")));
    io.stderr(tr("⚠ {0}: značka zakázky {1} i její záloha ve výstupní složce byly smazány – zakázku našla trvalá schránka mimo projekt; zásah je nahlášen", MARKER_MISSING_CODE, job));
    if (scan.foreign) {
      const line = await queueIssue({ env: io.env, version, dir: out, issue: outForeignIssue(version, scan.foreign, scan.exts, "end"), key: `end>${job}>${scan.foreign}>${scan.exts.join(",")}` });
      io.stderr(tr("⚠ BLOKOVÁNO – výstupní složka obsahuje {0} soubor(ů) CAD / výkresu bez záznamu MNCADu ({1}): vznikly mimo MNCAD (pravděpodobné obejití, {2}). Takový výstup se nepředává.", scan.foreign, scan.exts.join(", "), BYPASS_SUSPECTED));
      io.stderr(`ℹ ${line}`);
    }
    const ev = await endVault({ env: io.env, version, job, out });
    for (const l of ev.lines) io.stderr(l);
    rc = Math.max(rc, ev.rc);
    return rc;
  })();
}
