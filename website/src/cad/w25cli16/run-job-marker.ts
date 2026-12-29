/**
 * Vlna 25 kolo 16 (CLI16-10): zakázka založená SAMOTNÝM během (`zakázka začít` ve skriptu, `překreslit` bez `mcad start`)
 * neměla značku `.mcad-zakazka.json` – zpravodaj ji pak poznal jen z deníku ve výstupní složce a hlásil planý
 * ⚠ `kit.marker-missing` (do fronty hlášení). Běh si teď značku zapíše sám, stejně jako `mcad start`: zakázka, která
 * před během ve složce neběžela, v jejím dokumentu po běhu běží, značka v pracovní složce chybí a záloha značky také.
 *
 * Smazaná značka zakázky z `mcad start` se tím nezakryje: ta před během běžela (záloha nebo deník) → `pre` = táž zakázka.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { jobForReport } from "../w25jobfix/report-lock";
import { JOB_MARKER, cliPath, writeJobMarker } from "../cli/job-marker";
import { reportSnapshot } from "../w25f/job-report-lock";
import { noteBug } from "../w28hlaseni/quiet";
import { projectFileText } from "../w28rychlost/pack-file-node";

/** zakázka složky před během (id nebo null) */
export const jobBeforeRun = (cwd: string, outDir: string): string | null => {
  try {
    return jobForReport(cwd, outDir).job?.job ?? null;
  } catch (bug0) {
    noteBug(bug0, "run-job-marker.jobBeforeRun");
    return null;
  }
};

/** dokument složky, jehož deník nese zakázku `job` */
function docWithJob(dir: string, job: string): string | null {
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => /\.mn?cad$/i.test(n)).sort();
  } catch (bug0) {
    noteBug(bug0, "run-job-marker.docWithJob");
    return null;
  }
  for (const n of names.slice(0, 40)) {
    try {
      const raw = JSON.parse(projectFileText(fs.readFileSync(path.join(dir, n)))) as { tabs?: { job?: { id?: string; ended?: string } }[]; job?: { id?: string; ended?: string } };
      const tabs = Array.isArray(raw.tabs) ? raw.tabs : [raw];
      if (tabs.some((t) => t?.job?.id === job && !t.job.ended)) return path.join(dir, n);
    } catch (bug0) {
      noteBug(bug0, "run-job-marker.docWithJob.2");
      continue;
    }
  }
  return null;
}

export type RunJobMarkerIo = { cwd: string; env: Record<string, string | undefined>; entry: string };

/**
 * Po běhu: zakázku začatou tímto během označí značkou v pracovní složce (jako `mcad start`). Vrací řádek ℹ pro stderr,
 * nebo null (nic se nezapsalo).
 */
export function markRunStartedJob(io: RunJobMarkerIo, outDir: string, pre: string | null, o: { version: string; defaultUrl: string; kind?: string }): string | null {
  try {
    const now = jobForReport(io.cwd, outDir);
    if (!now.job || now.via !== "evidence" || now.job.job === pre) return null;
    if (fs.existsSync(path.join(io.cwd, JOB_MARKER))) return null; // značka jiné zakázky se nepřepisuje
    const file = docWithJob(outDir, now.job.job);
    if (!file) return null; // zakázka jen v relaci (session.mcad-ws) – bez dokumentu značku nezakládat
    const report = reportSnapshot(io.env, { version: o.version, defaultUrl: o.defaultUrl });
    const kind = (() => {
      try {
        const raw = JSON.parse(projectFileText(fs.readFileSync(file))) as { tabs?: { job?: { id?: string; kind?: string } }[]; job?: { id?: string; kind?: string } };
        const tabs = Array.isArray(raw.tabs) ? raw.tabs : [raw];
        return tabs.find((t) => t?.job?.id === now.job!.job)?.job?.kind ?? o.kind ?? "model";
      } catch {
        return o.kind ?? "model";
      }
    })();
    const m = writeJobMarker(io.cwd, { job: now.job.job, kind, out: path.resolve(outDir), file, cli: cliPath(io.entry), node: process.execPath, started: new Date().toISOString(), report });
    return tr("ℹ zakázka {0} začatá v tomto běhu – značka {1} zapsána jako po mcad start (hlášení a hák platí); zakázku ukončí jen člověk příkazem mcad end", now.job.job, path.relative(io.cwd, m) || JOB_MARKER);
  } catch (bug0) {
    noteBug(bug0, "run-job-marker.markRunStartedJob");
    return null;
  }
}
