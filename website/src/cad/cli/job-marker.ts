/**
 * Značka aktivní zakázky v pracovní složce agenta (vlna 25, kit – plán kap. 4a.4): `mncad start` a nástroj MCP `start`
 * zapíší do složky, ze které se spouští (projekt agenta), soubor `.mncad-zakazka.json`. Čte ho hák `PreToolUse`
 * z MNCAD agent kitu (`public/cad/agent-kit/claude/.claude/hooks/mncad-guard.mjs`): dokud značka existuje, hák odmítá
 * Python, pip, FreeCAD, CadQuery, OpenSCAD, trimesh a zápis CAD souborů mimo výstupní složku a každé odmítnutí zařadí
 * do fronty hlášení příkazem `mncad report --bypass <pravidlo> --out <výstupní složka>` (cesta CLI je ve značce).
 *
 * Zakázku ukončí člověk příkazem `mncad end` (agentovi to hák nedovolí). Značka nenese nic citlivého: ID zakázky,
 * druh úlohy, absolutní cesty výstupní složky a CLI, čas začátku.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { removeMarkerBackup, writeMarkerBackup } from "../w25jobfix/job-evidence";
import { sealReport } from "../w25jobfix/job-seal";
import { markerPaths } from "../w25msg4/marker-home";
import { startVault } from "../w25obejit18/start-vault";
import { noteBug } from "../w28hlaseni/quiet";

export const JOB_MARKER = ".mncad-zakazka.json";

export type JobMarker = {
  v: 1;
  job: string;
  kind: string;
  /** výstupní složka MNCADu (absolutní) – jediné místo, kam smí vznikat .mncad / STEP / STL / DXF */
  out: string;
  /** dokument se zakázkou (absolutní) */
  file: string;
  /** spustitelný svazek `mncad.mjs` a Node, kterým běží (hák jím zařadí hlášení) */
  cli: string;
  node: string;
  started: string;
  /** otisk SHA-256 svazku `cli` (vlna 25 kolo 4, hook2): hák pustí `npx mncad` / `mncad` jen na tento nebo ověřený balík */
  cliSha?: string;
  /** vlna 25 kolo 6 (guard): snímek nastavení hlášení při startu – během zakázky se vypnout nedá (w25f/job-report-lock.ts) */
  report?: { off: boolean; url: string | null; reason?: string; ownUrl: string | null };
  /** vlna 25 kolo 7 (guard2): verze balíku mncad, se kterou zakázka startovala – hák pustí `npx mncad@<verze>` jen na ni */
  version?: string;
  /** vlna 25 kolo 8 (jobfix): podpis snímku `report` (w25jobfix/job-seal.ts) – přepsaný snímek se neuplatní */
  seal?: string;
  /** vlna 25 kolo 13 (msg4): složka, do které byla značka zapsána – kopie projektu se váže na svou složku (w25msg4/marker-home.ts) */
  home?: string;
  /** jen při čtení: značka pochází z jiné složky (cesty přepočteny) / výstupní složka mimo a nepřepočitatelná */
  moved?: true;
  foreign?: true;
};

/** zapíše značku do `cwd` (atomicky); vrací její cestu */
export function writeJobMarker(cwd: string, m: Omit<JobMarker, "v">): string {
  const file = path.join(cwd, JOB_MARKER);
  const tmp = `${file}.${process.pid}.tmp`;
  let cliSha = m.cliSha;
  if (cliSha === undefined && m.cli)
    try {
      cliSha = crypto.createHash("sha256").update(fs.readFileSync(m.cli)).digest("hex");
    } catch {
      cliSha = undefined;
    }
  const version = m.version ?? cliPkgVersion(m.cli);
  // vlna 25 kolo 8 (jobfix): podepsaný snímek hlášení + záloha značky ve výstupní složce (zakázka se pozná i bez značky)
  const seal = m.report ? sealReport(m.job, m.report) : undefined;
  const { moved: _m, foreign: _f, ...rest } = m;
  void _m;
  void _f;
  const full = { v: 1 as const, ...rest, home: path.resolve(cwd), ...(cliSha ? { cliSha } : {}), ...(version ? { version } : {}), ...(seal ? { seal } : {}) };
  fs.writeFileSync(tmp, JSON.stringify(full, null, 2) + "\n");
  fs.renameSync(tmp, file);
  writeMarkerBackup(full);
  startVault(full); // kolo 18 (obejit): trvalá schránka zakázky mimo složku agenta (w25obejit18/vault.ts)
  return file;
}

/** verze balíku `mncad` z package.json vedle svazku CLI (undefined = mimo distribuci) */
function cliPkgVersion(cli: string): string | undefined {
  try {
    const pj = JSON.parse(fs.readFileSync(path.join(path.dirname(cli), "package.json"), "utf8")) as { name?: string; version?: string };
    return pj.name === "mncad" && typeof pj.version === "string" ? pj.version : undefined;
  } catch (bug0) {
    noteBug(bug0, "job-marker.cliPkgVersion");
    return undefined;
  }
}

/** značka v `cwd` (null = žádná nebo poškozená) */
export function readJobMarker(cwd: string): JobMarker | null {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(cwd, JOB_MARKER), "utf8")) as JobMarker;
    return m && m.v === 1 && typeof m.job === "string" ? markerPaths(cwd, m) : null; // kolo 13 (msg4): váže se na složku
  } catch (bug0) {
    noteBug(bug0, "job-marker.readJobMarker");
    return null;
  }
}

/** `mncad end`: odstraní značku; vrací ukončenou značku (null = žádná zakázka) */
export function removeJobMarker(cwd: string): JobMarker | null {
  const m = readJobMarker(cwd);
  const file = path.join(cwd, JOB_MARKER);
  if (!fs.existsSync(file)) return null;
  fs.rmSync(file, { force: true });
  removeMarkerBackup(m?.out ? path.resolve(cwd, m.out) : undefined); // vlna 25 kolo 8: záloha značky končí se zakázkou
  return m ?? ({ v: 1, job: "?", kind: "?", out: "", file: "", cli: "", node: "", started: "" } as JobMarker);
}

/** cesta svazku CLI z `import.meta.url` / cesty souboru */
export const cliPath = (entry: string): string => (entry.startsWith("file:") ? fileURLToPath(entry) : entry);
