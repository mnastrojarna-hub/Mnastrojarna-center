/**
 * Vlna 25 kolo 8 (jobfix, ver7 P3 + zkouška cizího agenta kola 7): kód ukončení `mncad report "…"`.
 *
 * Dřív: odeslání selhalo (síť, místní příjem 127.0.0.1:9) → kód 1, i když zádrhel bezpečně ležel ve frontě
 * `<out>/mncad-reports.json` a odešel by příště. Agent to četl jako chybu a hlášení opakoval nebo vzdal.
 * Teď: odesláno nebo bezpečně zařazeno ve frontě v souboru složky (nebo stejné hlášení už ve frontě / nahlášené) = kód 0
 * a jasná hláška „ve frontě, odejde později“; kód ≠ 0 jen tehdy, když se hlášení nepodařilo ani zařadit (fronta jen
 * v paměti procesu – výstupní složka neexistuje – nebo se soubor fronty nezapsal).
 */
import fs from "node:fs";
import path from "node:path";
import type { AutoOutcome, AutoReporter } from "../auto-report";
import { tr } from "../i18n";
import type { Io } from "../cli/main";
import { REPORT_STATE_FILE } from "../cli/auto-report-cli";
import { noteBug } from "../w28hlaseni/quiet";

/** počet hlášení ve frontě souboru složky (null = soubor fronty chybí nebo je nečitelný) */
export function queuedOnDisk(dir: string | null): number | null {
  if (!dir) return null;
  try {
    const st = JSON.parse(fs.readFileSync(path.join(dir, REPORT_STATE_FILE), "utf8")) as { queue?: unknown[] };
    return Array.isArray(st.queue) ? st.queue.length : null;
  } catch (bug0) {
    noteBug(bug0, "report-exit.queuedOnDisk");
    return null;
  }
}

/** výsledek `mncad report "…"` bez úspěšného odeslání: 0 = bezpečně ve frontě (nebo už nahlášeno), 1 = nezařazeno */
export function queuedExit(io: Io, rep: AutoReporter, res: AutoOutcome | null, dir: string | null): number {
  const onDisk = queuedOnDisk(dir);
  const safe = onDisk !== null && (onDisk >= Math.max(1, rep.pending) || (res?.repeated ?? 0) > 0);
  if (safe) {
    if (res && !res.queued && res.repeated) io.stderr(tr("ℹ stejný zádrhel už je nahlášený nebo ve frontě – započítáno, znovu se neposílá"));
    else io.stderr(tr("✓ zádrhel je bezpečně ve frontě hlášení ({0} neodeslaných v {1}) – odeslání teď neprošlo, odejde později samo (další běh MNCADu) nebo příkazem mncad report --flush", rep.pending, path.join(dir!, REPORT_STATE_FILE)));
    io.stdout(JSON.stringify({ sent: 0, queued: rep.pending, file: path.join(dir!, REPORT_STATE_FILE) }));
    return 0;
  }
  io.stderr(tr("✗ zádrhel se nepodařilo odeslat ani zařadit do fronty na disku (výstupní složka {0} neexistuje nebo nejde zapsat) – založte ji (mncad start … --out DIR) nebo pošlete hlášení znovu s --out DIR", dir ?? "mncad-out"));
  return 1;
}
