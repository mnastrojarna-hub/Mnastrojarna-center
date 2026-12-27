/**
 * Rady po běhu příkazové řádky (vlna 27) – jen pro agenta, do výsledku ani předávací zprávy nejdou:
 *  - MG27-08: předání bez odkazu = uživatel výsledek ve webovém MNCADu nemá; jak ho tam uložit, když o to požádá,
 *  - MG27-06: ruční kreslení ve 2D, když je v relaci hotový model = výkres bez vazby na model; příkaz, který ho nakreslí z modelu.
 */
import type { RunReport } from "./engine/protocol-types";
import { tr } from "./i18n";
import { handoverDataOf } from "./w25h/handover-message";

/** od kolika kreslicích příkazů `2d …` jde o kreslení, ne o poznámku na listu */
const DRAW_LINES = 10;
/** počet kreslicích příkazů 2D výkresu ve skriptu (řádky `2d …`, víc příkazů na řádku oddělí středník) */
const drawn = (script: string): number =>
  script.split(/\r?\n/).filter((l) => /^\s*(?:2d|draft|zeichnen)\s/i.test(l)).flatMap((l) => l.split(";")).length;

export function runHints(r: Pick<RunReport, "entries" | "docs" | "share" | "shares">, script: string): string[] {
  const out: string[] = [];
  const d = handoverDataOf(r);
  if (d && d.state !== "blokovano" && !d.link?.url && !r.share && !r.shares?.length) out.push(tr("ℹ výsledek je jen v souborech, na webu není. Požádá-li uživatel o odkaz: předat odkaz (krátký odkaz a QR, model se otevře v prohlížeči na počítači i telefonu)"));
  if (r.docs.some((x) => x.kind === "draft") && drawn(script) >= DRAW_LINES) {
    const m = r.docs.find((x) => x.main && x.kind !== "draft" && hasModel(x)) ?? r.docs.find((x) => x.kind === "assembly" && hasModel(x)) ?? r.docs.find((x) => x.kind === "part" && hasModel(x));
    if (m) out.push(tr("ℹ ručně kreslený 2D výkres nemá vazbu na model „{0}“, který je v relaci. Výkres z modelu s kótami, které se změní s ním: záložka \"{0}\" a výkres auto", m.name));
  }
  return out;
}
/** díl nedotčený tímto během se nestavěl a počet prvků nemá – byl otevřený, bere se jako model */
const hasModel = (x: RunReport["docs"][number]): boolean => (x.kind === "assembly" ? (x.components ?? 0) > 0 : x.features ? x.features.ok > 0 : true);
