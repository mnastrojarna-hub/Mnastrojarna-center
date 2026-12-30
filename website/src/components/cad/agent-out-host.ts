/**
 * Výstupy pro `window.mcad` v aplikaci (agent-api-host.ts): `window.mcad.save(název)` a poslední sdílený odkaz.
 * Textové výstupní příkazy (`uložit`, `export`, `výkres export`, `skica export`, `sdílet`, `odkaz`) provádí engine
 * (cad/engine/ops/out.ts – stejně v prohlížeči i v CLI, soubory jdou hostiteli `host.files`, v aplikaci stažení bez dialogu
 * přes `writeSaved`); zde zůstává jen to, co volá API aplikace mimo textové příkazy.
 */
import type { FileShapes } from "@/cad/w28rychlost/file-shapes";
import { tr } from "@/cad/i18n";
import { fileLogLine, formatLabel, type OutFileInfo } from "@/cad/agent-out";
import { codeText } from "@/cad/engine/codes";
import { projectFile } from "@/cad/engine/files";
import { projectFileName } from "@/cad/w25g/project-name";
import type { CadDoc } from "@/cad/types";
import { writeSaved } from "@/lib/save-file";
import { packProject } from "@/cad/w28rychlost/pack-file";

export { lastShareLink, rememberLink, type LastLink } from "@/cad/engine/share-out";

/** co uložení potřebuje od aplikace (podmnožina ApiHost) */
export type OutHost = {
  /** dokument byl uložen (neuložené změny = žádné) */
  markSaved?: (d: CadDoc) => void;
  /** hotové tvary dílů sestavy do souboru (VE28-08) */
  shapes?: (d: CadDoc) => Promise<FileShapes | undefined>;
};

/** projekt .mcad do Stažených bez dialogu (`window.mcad.save`); kontrola: soubor jde zpět přečíst jako projekt */
export async function saveProjectFile(d: CadDoc, name: string | undefined, host?: OutHost, what = tr("uloženo")): Promise<OutFileInfo> {
  await (await import("@/cad/blobs")).ensureDocBlobs(d); // vlna 26: sestava z mezipaměti – data dílů se dotahují na pozadí
  const p = projectFile(d, projectFileName(name, d.name), [], await host?.shapes?.(d));
  p.data = await packProject(p.data);
  await writeSaved({ name: p.name, handle: null }, p.data as BlobPart, p.mime);
  host?.markSaved?.(d);
  const log = [fileLogLine(what, p.name, p.data.length, formatLabel("mcad")), tr("  ✓ kontrola: projekt jde znovu otevřít – „{0}“, {1} {2}", p.docName, p.count, p.asm ? tr("komponent") : tr("prvků"))];
  const warning = p.lost.length ? codeText("out.lost-imports", p.lost.join(", ")) : undefined;
  if (warning) log.push(`⚠ ${warning}`);
  return { name: p.name, mime: p.mime, bytes: p.data.length, format: "mcad", log, modelRev: p.modelRev, ...(warning ? { warning } : {}) };
}
