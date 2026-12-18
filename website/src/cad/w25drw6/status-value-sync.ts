/**
 * Vlna 25 kolo 15 (stopa drw6, bod 4 – ver14-report kap. 4): po předání HOTOVO ukazoval nástroj MCP `stav`
 * (i `mncad run` se `zakázka stav`) dva různé údaje o téže věci: výpis `= value … job=… export=none link=none`
 * (verdikty TOHOTO běhu, engine/ops/job.ts) a pod ním `J … export=ok link=verified` (převzaté z podepsané předávací
 * zprávy, w25msg4/carry-handover.ts). Jeden zdroj pravdy: když carryHandoverVerdicts převezme verdikty do J, přepíše
 * se jimi i výpis `zakázka stav` téže zakázky – strojová část (`export=`, `link=`) i lokalizovaný řádek „verdikty: …“.
 *
 * Totéž u původu: CLI `mncad run --resume` přehraje deník zakázky až na konci běhu (cli/out-dedupe.ts → ensureProof), takže
 * výpis uprostřed běhu tvrdil `origin=undetermined` a J téže odpovědi `origin=native`. Původ je vlastnost stavu modelu, ne
 * okamžiku: když výpis mluví o TÉŽE zakázce a revizi modelu jako J (`rev=` shodné), převezme původ z J (alignJobStatusWithJ).
 * Verdikt příkazu ani export/odkaz se nepřepisují (ty výpis uvádí „do teď“; export/odkaz jen z předání výše).
 */
import type { RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";

const field = (s: string, k: string): string | null => new RegExp(`(?:^|\\s)${k}=(\\S+)`).exec(s)?.[1] ?? null;
const unq = (v: string | null): string | null => (v === null ? null : v.replace(/^"|"$/g, ""));
const put = (s: string, k: string, v: string): string => s.replace(new RegExp(`((?:^|\\s)${k}=)\\S+`), `$1${v}`);

/** lokalizovaný řádek verdiktů výpisu `zakázka stav` (stejné znění jako engine/ops/job.ts) z jeho strojové části */
const verdictLine = (kv: string): string =>
  tr("verdikty: příkaz {0} · těleso {1} · původ {2} · export {3} · odkaz {4} · poslední platná revize {5}", field(kv, "cmd") ?? "-", field(kv, "solid") ?? "-", field(kv, "origin") ?? "-", field(kv, "export") ?? "-", field(kv, "link") ?? "-", unq(field(kv, "rev")) ?? "-");

/** sjednotí výpisy `zakázka stav` zakázky `job` s verdikty export / odkaz v J; vrací počet přepsaných výpisů */
export function syncJobStatusValues(report: RunReport, job: string, verdicts: { export?: string; link?: string }): number {
  let n = 0;
  for (const e of report.entries) {
    if (e.level !== "measure" || field(e.text, "job") !== job || field(e.text, "export") === null || field(e.text, "link") === null) continue;
    const [first, ...rest] = e.text.split("\n");
    let kv = first;
    if (verdicts.export) kv = put(kv, "export", verdicts.export);
    if (verdicts.link) kv = put(kv, "link", verdicts.link);
    if (kv === first) continue;
    if (e.detail) e.detail = e.detail.replace(verdictLine(first), verdictLine(kv));
    e.text = [kv, ...rest].join("\n");
    n++;
  }
  return n;
}

/** výpisy `zakázka stav` téže zakázky a revize jako J převezmou původ z J; vrací počet přepsaných výpisů */
export function alignJobStatusWithJ(report: RunReport): number {
  const j = report.agent?.header[0];
  if (!j) return 0;
  const job = field(j, "job");
  const rev = unq(field(j, "rev"));
  const origin = field(j, "origin");
  if (!job || job === "-" || !rev || rev === "-" || !origin) return 0;
  let n = 0;
  for (const e of report.entries) {
    if (e.level !== "measure" || field(e.text, "job") !== job || unq(field(e.text, "rev")) !== rev || field(e.text, "export") === null) continue;
    const [first, ...rest] = e.text.split("\n");
    const kv = put(first, "origin", origin);
    if (kv === first) continue;
    if (e.detail) e.detail = e.detail.replace(verdictLine(first), verdictLine(kv));
    e.text = [kv, ...rest].join("\n");
    n++;
  }
  return n;
}
