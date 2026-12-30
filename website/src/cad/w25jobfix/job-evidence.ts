/**
 * Vlna 25 kolo 8 (jobfix, nález ver7 N4): zakázku jde poznat i bez značky `.mcad-zakazka.json`.
 *
 * Ověření kola 7: smazaná (nebo přesunutá) značka v pracovní složce + `MCAD_REPORT=0` / `--no-report` tiše vypnuly
 * automatické hlášení – zámek hlášení (w25f/job-report-lock.ts) zakázku poznával jen podle značky. Výstupní složka zakázky
 * ale nese další stopy, které agent bez háku smazat nemusí (a hák je chrání):
 *
 *  - ZÁLOHA ZNAČKY `<výstupní složka>/.mcad-zakazka.zaloha.json` – zapisuje ji `writeJobMarker` spolu se značkou, s týmž
 *    podepsaným snímkem hlášení (w25jobfix/job-seal.ts); `mcad end` ji odstraní spolu se značkou;
 *  - DENÍK ZAKÁZKY v dokumentech složky (`*.mcad`, relace `session.mcad-ws`): `job.id` bez `job.ended` = běžící zakázka
 *    (`mcad end` zapíše `ended` do všech dokumentů složky – w25hook2/end-job.ts);
 *  - evidence výstupů `.mcad-vystupy.json` a fronta hlášení `mcad-reports.json` (jen podpůrné stopy do hlášení).
 *
 * Složka se zálohou nebo s dokumentem běžící zakázky = zakázka běží, i když značka chybí: vypnutí hlášení se nepřijme
 * a zařadí se `kit.marker-missing` (+ `kit.report-disabled` u pokusu o vypnutí).
 */
import fs from "node:fs";
import path from "node:path";
import type { JobMarker } from "../cli/job-marker";
import { noteBug } from "../w28hlaseni/quiet";
import { projectFileText } from "../w28rychlost/pack-file-node";

export const JOB_MARKER_BACKUP = ".mcad-zakazka.zaloha.json";
const LEDGER = ".mcad-vystupy.json";
const QUEUE = "mcad-reports.json";
const SESSION = "session.mcad-ws";
/** nejvýš tolik dokumentů a bajtů se při hledání deníku přečte (velké složky nezdrží každý běh) */
const MAX_DOCS = 40;
const MAX_BYTES = 48 * 1024 * 1024;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

export type JobEvidence = {
  /** ID zakázky (ze zálohy značky, jinak z deníku dokumentu) */
  job: string;
  /** záloha značky (podepsaný snímek hlášení), je-li */
  backup: JobMarker | null;
  /** stopy, podle kterých se zakázka poznala (krátké tokeny do hlášení a do varování) */
  signals: string[];
};

/** zapíše zálohu značky do výstupní složky (atomicky; chyba nevadí – záloha je pojistka) */
export function writeMarkerBackup(m: JobMarker): void {
  if (!m.out) return;
  try {
    fs.mkdirSync(m.out, { recursive: true });
    const file = path.join(m.out, JOB_MARKER_BACKUP);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(m, null, 2) + "\n");
    fs.renameSync(tmp, file);
  } catch (bug0) {
    noteBug(bug0, "job-evidence.writeMarkerBackup");
    /* záloha je pojistka */
  }
}

/** odstraní zálohu značky (`mcad end`) */
export function removeMarkerBackup(out: string | undefined): void {
  if (!out) return;
  try {
    fs.rmSync(path.join(out, JOB_MARKER_BACKUP), { force: true });
  } catch (bug0) {
    noteBug(bug0, "job-evidence.removeMarkerBackup");
    /* nic */
  }
}

export function readMarkerBackup(dir: string): JobMarker | null {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, JOB_MARKER_BACKUP), "utf8")) as JobMarker;
    return m && m.v === 1 && typeof m.job === "string" && m.job ? m : null;
  } catch (bug0) {
    noteBug(bug0, "job-evidence.readMarkerBackup");
    return null;
  }
}

/** zakázky v deníku dokumentu (běžící a ukončené) */
function jobsInDoc(raw: unknown, active: Set<string>, ended: Set<string>): void {
  const one = (d: unknown) => {
    if (!isObj(d) || !isObj(d.job) || typeof d.job.id !== "string" || !d.job.id) return;
    (d.job.ended ? ended : active).add(d.job.id);
  };
  if (isObj(raw) && Array.isArray(raw.tabs)) raw.tabs.forEach(one);
  else one(raw);
}

/** stopy zakázky ve výstupní složce `dir` (null = žádná běžící zakázka) */
export function jobEvidence(dir: string | null | undefined): JobEvidence | null {
  if (!dir) return null;
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch (bug0) {
    noteBug(bug0, "job-evidence.jobEvidence");
    return null;
  }
  const backup = readMarkerBackup(dir);
  const active = new Set<string>();
  const ended = new Set<string>();
  const docSignals: string[] = [];
  let bytes = 0;
  let docs = 0;
  for (const n of names.filter((x) => x === SESSION || /\.mn?cad$/i.test(x)).sort()) {
    if (docs >= MAX_DOCS) break;
    const f = path.join(dir, n);
    try {
      const st = fs.lstatSync(f);
      if (!st.isFile() || bytes + st.size > MAX_BYTES) continue;
      bytes += st.size;
      docs++;
      const before = active.size;
      jobsInDoc(JSON.parse(projectFileText(fs.readFileSync(f))), active, ended);
      if (active.size > before) docSignals.push(n === SESSION ? "session" : "journal");
    } catch (bug0) {
      noteBug(bug0, "job-evidence.jobEvidence.2");
      continue;
    }
  }
  // zakázka ze zálohy platí, dokud ji dokumenty složky neukazují jako ukončenou (`mcad end`)
  let job: string | null = null;
  if (backup && !(ended.has(backup.job) && !active.has(backup.job))) job = backup.job;
  else if (active.size) job = [...active].sort()[0];
  if (!job) return null;
  const signals = [...(backup && backup.job === job ? ["marker-backup"] : []), ...new Set(docSignals)];
  if (names.includes(LEDGER)) signals.push("output-ledger");
  if (names.includes(QUEUE)) signals.push("report-queue");
  return { job, backup: backup && backup.job === job ? backup : null, signals };
}
