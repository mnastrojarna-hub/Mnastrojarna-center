/**
 * Hlášení, která po konci běhu neodešla, doplní do projektů `.mcad` ve výstupní složce (HL28-04) – jen Node. Projekt se ukládá
 * dřív, než běh skončí a jeho chyby se zapíší do fronty; bez tohohle by agent, který vše udělá jedním během bez sítě, předal
 * projekt bez nich. Totéž platí pro balík celého projektu (.zip). Mění se jen platné projekty, které sem zapsal MCAD a od té doby je nikdo nezměnil (otisk v evidenci).
 */
import fs from "node:fs";
import path from "node:path";
import { OUT_MANIFEST, readManifest } from "../cli/out-revisions";
import type { OutFile } from "../engine/host";
import { recordOutput, sha256 } from "../w25hook2/out-ledger";
import { projectText } from "../w28rychlost/shared-sources";
import { noteBug } from "./quiet";
import { sealedIn } from "./sealed";
import { stampZip } from "./stamp-zip";
import { unsentFrom } from "./unsent-dir";
import { unsentIn } from "./unsent";
import { projectFileBytes, projectFileText } from "../w28rychlost/pack-file-node";

function replace(p: string, text: string | Buffer): void {
  const tmp = path.join(path.dirname(p), `.${path.basename(p)}.${process.pid}.${Date.now().toString(36)}.tmp`);
  fs.writeFileSync(tmp, text, { flag: "wx", mode: 0o644 });
  fs.renameSync(tmp, p);
}

/** vrací počet hlášení, která projekty nesou (0 = nic nečeká nebo tu žádný projekt není); `files` = soubory běhu, opraví se jim velikost a otisk */
export function stampProjects(dir: string, files: readonly OutFile[] = [], unsent = unsentFrom(dir)()): number {
  const list: readonly unknown[] = "reports" in unsent ? unsent.reports : unsent;
  if (!list.length) return 0;
  const idOf = (r: unknown) => (r as { id?: string }).id ?? (r as { p_request_id?: string }).p_request_id ?? "";
  const want = list.map(idOf).sort().join();
  const man = readManifest(dir);
  const edit = (text: string): string | null => {
    const { unsentReports: old, ...doc } = JSON.parse(text) as Record<string, unknown>;
    const has = [...sealedIn({ unsentReports: old }), ...unsentIn({ unsentReports: old })];
    return has.map(idOf).sort().join() === want ? null : projectText({ ...doc, unsentReports: unsent });
  };
  let carried = 0;
  let changed = false;
  for (const [name, row] of Object.entries(man)) {
    if ((row.format !== "mcad" && row.format !== "zip") || row.superseded || row.start || name !== path.basename(name)) continue;
    const p = path.join(dir, name);
    try {
      if (!fs.existsSync(p) || !fs.lstatSync(p).isFile()) continue;
      const was = fs.readFileSync(p);
      if (sha256(was) !== row.sha256) continue; // změnil ho někdo jiný
      const next = row.format === "zip" ? stampZip(was, edit) : edit(projectFileText(was));
      if (next === undefined) continue; // balík bez projektu
      carried = list.length;
      if (next === null) continue;
      const data = typeof next === "string" ? projectFileBytes(next) : next;
      const sha = sha256(data);
      replace(p, data);
      recordOutput(dir, name, sha);
      row.sha256 = sha;
      changed = true;
      for (const f of files) if (f.name === name && f.format === row.format) Object.assign(f, { bytes: data.length, sha256: sha });
    } catch (e) {
      noteBug(e, "stamp-projects"); // projekt zůstane, jak byl; hlášení dál čekají ve frontě
    }
  }
  if (changed) {
    const text = JSON.stringify(man, null, 1);
    replace(path.join(dir, OUT_MANIFEST), text);
    recordOutput(dir, OUT_MANIFEST, sha256(text));
  }
  return carried;
}
