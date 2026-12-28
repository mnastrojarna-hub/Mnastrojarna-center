/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-07): `mncad overit` s nesouladem původu (`origin.mismatch` – výstup neodpovídá
 * deníku, např. ručně upravený STEP) se nahlásí jako podezření na obejití. Ověření dál nic jiného neodesílá (verdikt
 * NATIVNÍ / S IMPORTEM není zádrhel). V zakázce jde hlášení do její fronty (a schránky), mimo zakázku jen z paměti procesu.
 * Obsah: kód, formát výstupu a zakázka – nikdy názvy souborů ani cesty.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fingerprint } from "../auto-report";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { findJobMarker } from "../w25hook/kit-hook-check";
import { fpKey } from "./vault";
import { noteBug } from "../w28hlaseni/quiet";

export const ORIGIN_MISMATCH = "origin.mismatch";

export function mismatchIssue(ext: string, job: string | null, version: string, code: string): CadIssueReport {
  const e = ext.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8) || "-";
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad overit <output.${e}> <journal> · path=cli`,
    expected: "the delivered output matches the job journal replayed by MNCAD (NATIVE)",
    actual: `bypass.suspected · ${code} · output .${e} differs from the replayed journal · job=${job ? job.replace(/[^A-Za-z0-9-]+/g, "").slice(0, 40) : "-"}`,
    code: "bypass.suspected",
  };
}

/** po `mncad overit`: nesoulad původu → hlášení; vrací řádek pro stderr nebo null */
export async function reportVerify(o: { cwd: string; env: Record<string, string | undefined>; version: string; output: string; text: string }): Promise<string | null> {
  const m = /origin\.(mismatch|not-latest)/.exec(o.text);
  if (!m) return null;
  const code = `origin.${m[1]}`;
  try {
    const found = findJobMarker(o.cwd)?.marker ?? null;
    const dir = found?.out ? path.resolve(o.cwd, found.out) : null;
    const { cliReporter } = await import("../cli/auto-report-cli");
    const rep = cliReporter({ env: o.env, version: o.version, dir, source: "cli", cwd: o.cwd });
    if (!rep) return tr("ℹ nesoulad původu ({0}) – automatické hlášení je vypnuté, nahlaste ručně: mncad report \"{0}\"", code);
    const ext = path.extname(o.output).slice(1);
    let sha = "-";
    try {
      sha = crypto.createHash("sha256").update(fs.readFileSync(path.resolve(o.cwd, o.output))).digest("hex").slice(0, 16);
    } catch (bug0) {
      noteBug(bug0, "verify-report.reportVerify.2");
      /* soubor zmizel – otisk podle kódu */
    }
    rep.note(fingerprint("bypass.suspected", code, o.version, fpKey(`${found?.job ?? "-"}>${ext}>${sha}`)), mismatchIssue(ext, found?.job ?? null, o.version, code));
    const sent = await rep.flush(5);
    return tr("ℹ nesoulad původu ({0}) je nahlášen jako podezření na obejití (odesláno {1}, ve frontě {2})", code, sent, rep.pending);
  } catch (bug0) {
    noteBug(bug0, "verify-report.reportVerify");
    return null;
  }
}
