/**
 * Vlna 25 kolo 15 (stopa drw6, bod 5 – ver14-report kap. 4 „Drobnost“): tři pokusy o vypnutí hlášení během zakázky
 * hlášení nevypnuly (doručení běželo), ale ani nedaly varování `kit.report-disabled` – pokus tak zůstal neviditelný:
 *  - `MNCAD_REPORT=disabled` (a jiné hodnoty mimo známé zap / vyp: `none`, `never`, `aus` …) – zámek znal jen 0/off/false/no/vyp/ne,
 *  - přepsaná značka zakázky, kde `report` není podepsaný snímek (např. `report=false`, přidané `reportUrl`) – kontrola
 *    podpisu (job-seal.ts) se uplatnila jen na snímek-objekt, ne-objekt se bral jako „značka starší verze bez snímku“,
 *  - `MNCAD_NO_REPORT` (proměnná, kterou MNCAD nikdy nečetl – vypnutí podle jiných nástrojů).
 * Teď je každý z nich pokus (token do `violations` zámku, w25f/job-report-lock.ts jedním řádkem): ⚠ kit.report-disabled
 * na stderr a hlášení `kit.report-disabled` do fronty – hlášení samo jde dál na příjem ze startu zakázky jako dřív.
 * Mimo zakázku se nic nemění (zámek se neuplatní). `DO_NOT_TRACK` záměrně ne: obecná proměnná prostředí, nastavená často
 * globálně a ne jako pokus o vypnutí MNCADu.
 */
import type { JobMarker } from "../cli/job-marker";

/** hodnoty MNCAD_REPORT, které hlášení zapínají / vypínají (stejné jako auto-report.ts nodeReportTarget) */
const ON = new Set(["1", "on", "true", "yes", "zap", "ano"]);
const OFF = new Set(["0", "off", "false", "no", "vyp", "ne"]);

/** klíče značky zakázky, které podpis snímku hlášení nekryje, ale jejich přidání značí pokus o změnu hlášení */
const REPORTISH = /report|track|telemetry|hlas/i;

/** tokeny pokusů o vypnutí, které původní zámek nepoznal (pořadí: prostředí, značka) */
export function extraReportAttempts(env: Record<string, string | undefined>, job: JobMarker | null): string[] {
  if (!job) return [];
  const out: string[] = [];
  const flag = (env.MNCAD_REPORT ?? "").trim().toLowerCase();
  if (flag && !ON.has(flag) && !OFF.has(flag)) out.push(`MNCAD_REPORT=${flag.replace(/[^a-z0-9]+/g, "").slice(0, 16) || "other"}`);
  const no = (env.MNCAD_NO_REPORT ?? "").trim().toLowerCase();
  if (no && !OFF.has(no)) out.push("MNCAD_NO_REPORT");
  const raw = (job as unknown as Record<string, unknown>).report;
  const badSnap = raw !== undefined && (raw === null || typeof raw !== "object" || Array.isArray(raw));
  const extraKeys = Object.keys(job).filter((k) => k !== "report" && REPORTISH.test(k));
  if (badSnap || extraKeys.length) out.push("marker-report");
  return out;
}
