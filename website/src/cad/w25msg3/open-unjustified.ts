/**
 * Vlna 25 kolo 11 (stopa msg3, ověření kola 10 cz02): NEZDŮVODNĚNÉ kóty (⚠ dim.unjustified) byly ve zprávě a v J jako bod
 * navíc (open=3), ale výpis „Otevřené body (2)“ protokolu předání v běhu je neměl – dva různé seznamy. Teď jsou body
 * NEZDŮVODNĚNÝCH kót přímo bodem předání (týž text jako ⚠ dim.unjustified, který pak zpráva nepočítá podruhé –
 * w25msg/msg-truth.ts `extraOpenItems`): běh, zpráva i J mají jeden seznam.
 */
import { tr } from "../i18n";
import { codeEntry } from "../engine/codes";
import type { DimRow } from "../dim-source";

/** argumenty ⚠ dim.unjustified za každou NEZDŮVODNĚNOU kótu (nejvýš 6, zbytek počtem) – jediný zdroj pro hlášku i bod */
export function unjustifiedArgs(rows: readonly DimRow[]): unknown[][] {
  const bad = rows.filter((x) => x.status === "unjustified" || x.status === "unmarked");
  const out: unknown[][] = bad.slice(0, 6).map((x) => [`${x.ann} ${x.label}`, x.status === "unmarked" ? tr("kóta k potvrzení bez „?“ na výkresu – kóta {0} odhad / doplní zákazník ji označí znovu", x.ann) : (x.note ?? "")]);
  if (bad.length > 6) out.push([tr("a další {0}", bad.length - 6), tr("kóty zdroje")]);
  return out;
}

/** body předání za NEZDŮVODNĚNÉ kóty – přesně text ⚠ dim.unjustified */
export const unjustifiedPoints = (rows: readonly DimRow[]): string[] => unjustifiedArgs(rows).map((args) => codeEntry("dim.unjustified", { args }).text);
