/**
 * `mncad start` / nástroj MCP `start`, když v této složce (nebo nad ní) už běží zakázka (vlna 25 kolo 4, hook2 – nález ver3
 * „start s jinou --out tiše přepíše značku“): značku běžící zakázky nikdo kromě člověka (`mncad end`) neodstraní ani
 * nepřepíše. Start se odmítne (kód 3) a pokus se nahlásí `kit.marker-overwrite` – funguje i bez háku agent kitu.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import { UsageError } from "../cli/args";
import { findJobMarker } from "../w25hook/kit-hook-check";
import { markerOverwriteIssue, MARKER_OVERWRITE, queueIssue } from "./report-queue";
import { noteBug } from "../w28hlaseni/quiet";

/** id zakázky dokumentu `file` (jen běžící – ukončená zakázka se znovu otevře = nová značka) */
function runningJobOf(file: string): string | null {
  try {
    const j = (JSON.parse(fs.readFileSync(file, "utf8")) as { job?: { id?: unknown; ended?: unknown } }).job;
    return j && typeof j.id === "string" && !j.ended ? j.id : null;
  } catch (bug0) {
    noteBug(bug0, "start-guard.runningJobOf");
    return null;
  }
}

export async function guardStart(o: { cwd: string; env: Record<string, string | undefined>; version: string; out: string; via: "cli" | "mcp"; open?: string }): Promise<void> {
  const found = findJobMarker(o.cwd);
  if (!found) return;
  const m = found.marker;
  const mOut = m.out ? path.resolve(path.dirname(found.file), m.out) : path.dirname(found.file);
  const sameOut = path.resolve(o.cwd, o.out) === mOut;
  // `start --open` dokumentu TÉŽE běžící zakázky do TÉŽE složky = pokračování (značka se nemění), ne nová zakázka
  if (o.open !== undefined && sameOut && runningJobOf(path.resolve(o.cwd, o.open)) === m.job) return;
  const line = await queueIssue({ env: o.env, version: o.version, dir: mOut, issue: markerOverwriteIssue(o.version, sameOut, o.via), key: `${m.job}>${sameOut ? "same" : "other"}` });
  throw new UsageError(
    [
      tr("zakázka {0} tu běží ({1}) – novou zakázku nezačnu a její značku nepřepíšu ({2})", m.job, path.relative(o.cwd, found.file) || found.file, MARKER_OVERWRITE),
      tr("Pokračuj v ní (mncad run … --resume / --open dokument zakázky), nebo ji nech ukončit člověkem: mncad end."),
      `ℹ ${line}`,
    ].join("\n"),
  );
}
