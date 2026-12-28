/**
 * Vlna 25 kolo 8 (jobfix, nález ver7 N5): MCP server podle dokumentace = týž výsledek jako CLI.
 *
 * 1. `run` s `předat` (a každý běh v aktivní zakázce) zapíše `.mncad` zakázky jako `mncad run` s výchozím `--formats auto`
 *    (mezikrok zakázky = jen `.mncad`, cli/interim-outputs.ts; s `předat` STEP/PDF/.mncad pod názvy, které `předat` už použil)
 *    – dřív zůstal ve výstupní složce prázdný zárodek ze startu a `mncad overit <STEP> <.mncad>` dal origin.mismatch.
 * 2. Nový proces serveru MCP (restart klienta) zakázku naváže: značka v pracovní složce (nebo její záloha ve výstupní
 *    složce) se stejnou výstupní složkou → relace `session.mncad-ws`, jinak dokument zakázky. Dřív `J job=none`.
 * 3. `export` po `předat` zapíše PDF pod názvem, který už ve složce platí (evidence `.mncad-out.json`), ne druhé PDF
 *    („Deska_vykres.pdf“ i „Deska výkres.pdf“) – jedno jméno jako v CLI (out-dedupe.ts `runAliasSink`).
 */
import fs from "node:fs";
import path from "node:path";
import { activeJob } from "../job";
import { docHasContent } from "../draft/doc";
import type { CadDoc } from "../types";
import type { Formats } from "../cli/args";
import { readJobMarker, type JobMarker } from "../cli/job-marker";
import { readManifest } from "../cli/out-revisions";
import { readMarkerBackup } from "./job-evidence";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

/** formáty závěru běhu nástroje MCP `run`: v aktivní zakázce s obsahem jako CLI (`auto`), jinak beze změny */
export function jobRunFormats(doc: CadDoc | null | undefined, f: Formats): Formats {
  return doc && doc.kind !== "draft" && activeJob(doc) && docHasContent(doc) ? "auto" : f;
}

/** zakázka pro nový proces serveru: značka v `cwd` (nebo záloha ve výstupní složce) se shodnou výstupní složkou */
export function mcpBoundJob(cwd: string, outDir: string): JobMarker | null {
  const same = (m: JobMarker | null) => (m && m.out && path.resolve(cwd, m.out) === path.resolve(outDir) ? m : null);
  return same(readJobMarker(cwd)) ?? same(readMarkerBackup(outDir));
}

/** co nový proces otevře: uložená relace výstupní složky, jinak dokument zakázky (null = nic) */
export function mcpResume(m: JobMarker, outDir: string, sessionFile: string): { session: Uint8Array | null; open: string | null; line: string } | null {
  const ses = path.join(outDir, sessionFile);
  try {
    if (fs.lstatSync(ses).isFile()) return { session: new Uint8Array(fs.readFileSync(ses)), open: null, line: tr("ℹ MCP: navázáno na zakázku {0} (relace {1} z výstupní složky)", m.job, sessionFile) };
  } catch (bug0) {
    noteBug(bug0, "mcp-job.mcpResume");
    /* relace není */
  }
  if (m.file && fs.existsSync(m.file)) return { session: null, open: m.file, line: tr("ℹ MCP: navázáno na zakázku {0} (dokument {1})", m.job, path.basename(m.file)) };
  return null;
}

/** platné výstupy z dřívějších běhů (evidence složky) – pro jednotný název v závěru běhu */
export function priorOutputs(outDir: string): { name: string; doc: string; format: string }[] {
  const man = readManifest(outDir);
  const out: { name: string; doc: string; format: string }[] = [];
  for (const [name, row] of Object.entries(man)) {
    if (!row || row.superseded || row.start || !row.doc || !row.format) continue;
    try {
      if (!fs.lstatSync(path.join(outDir, name)).isFile()) continue;
    } catch (bug0) {
      noteBug(bug0, "mcp-job.priorOutputs");
      continue;
    }
    out.push({ name, doc: row.doc, format: row.format });
  }
  return out;
}
