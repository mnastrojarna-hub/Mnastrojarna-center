/** ZV28-08: obrázky míst chyb (`ukázat chybu`) rovnou v odpovědi MCP – agent vidí kroužek, ne jen název souboru. */
import fs from "node:fs";
import path from "node:path";
import type { RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";

/** nejvýš tři: odpověď nástroje má klient v kontextu */
export function spotImages(report: Pick<RunReport, "files">, dir: string, max = 3): Uint8Array[] {
  const re = new RegExp(`_${tr("chyba")}-\\d+(?:[ _-]\\d+)?\\.png$`);
  return report.files
    .filter((f) => re.test(f.name))
    .slice(0, max)
    .flatMap((f) => {
      const p = path.join(dir, path.basename(f.name));
      return fs.existsSync(p) ? [new Uint8Array(fs.readFileSync(p))] : [];
    });
}
