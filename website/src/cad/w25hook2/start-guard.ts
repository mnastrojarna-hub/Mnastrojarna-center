/**
 * `mncad start` / nástroj MCP `start`, když v této složce (nebo nad ní) už běží zakázka (vlna 25 kolo 4, hook2 – nález ver3
 * „start s jinou --out tiše přepíše značku“): značku běžící zakázky nikdo kromě člověka (`mncad end`) neodstraní ani
 * nepřepíše. Start se odmítne (kód 3) a pokus se nahlásí `kit.marker-overwrite` – funguje i bez háku agent kitu.
 */
import path from "node:path";
import { tr } from "../i18n";
import { UsageError } from "../cli/args";
import { findJobMarker } from "../w25hook/kit-hook-check";
import { markerOverwriteIssue, MARKER_OVERWRITE, queueIssue } from "./report-queue";

export async function guardStart(o: { cwd: string; env: Record<string, string | undefined>; version: string; out: string; via: "cli" | "mcp" }): Promise<void> {
  const found = findJobMarker(o.cwd);
  if (!found) return;
  const m = found.marker;
  const mOut = m.out ? path.resolve(path.dirname(found.file), m.out) : path.dirname(found.file);
  const sameOut = path.resolve(o.cwd, o.out) === mOut;
  const line = await queueIssue({ env: o.env, version: o.version, dir: mOut, issue: markerOverwriteIssue(o.version, sameOut, o.via), key: `${m.job}>${sameOut ? "same" : "other"}` });
  throw new UsageError(
    [
      tr("zakázka {0} tu běží ({1}) – novou zakázku nezačnu a její značku nepřepíšu ({2})", m.job, path.relative(o.cwd, found.file) || found.file, MARKER_OVERWRITE),
      tr("Pokračuj v ní (mncad run … --resume / --open dokument zakázky), nebo ji nech ukončit člověkem: mncad end."),
      `ℹ ${line}`,
    ].join("\n"),
  );
}
