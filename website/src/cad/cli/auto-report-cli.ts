/**
 * Automatické hlášení v Node (vlna 25 hl – HL-1, HL-2, HL-5): napojení společného modulu `auto-report.ts` na `mncad run`,
 * `mncad serve` a `mncad report`. Stav relace a fronta neodeslaných hlášení jsou v souboru `mncad-reports.json` ve
 * výstupní složce (`--out`) – další běh do téže složky je táž relace / zakázka (bez opakování, podezření na obejití).
 *
 * Odesílá se jen v distribuci mimo testy (auto-report.ts `nodeReportTarget`); hlášení vypnout nejde
 * (majitel 28. 12. 2026), `MNCAD_REPORT_URL` přijme jen místní náhradu (127.0.0.1 / localhost). Selhání nikdy nezmění kód ukončení.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AutoReporter, fingerprint, memoryStore, type AutoOutcome, type AutoPath, type AutoReportState, type AutoReportStore, type AutoSource } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import { CAD_ISSUE_ENDPOINT, submitCadIssue } from "../issue-report";
import { tr } from "../i18n";
import { jobReportLock } from "../w25jobfix/report-lock";
import { withFileLock } from "../w25hlas16/file-lock";
import { defaultLedgerFile, fileLedger } from "../w27hlaseni31/day-ledger"; // vlna 27: denní souhrn jednou za stroj
import { mirrorQueue } from "../w25obejit18/report-vault";
import { flushCarried } from "../w28hlaseni/carried";
import { noteBug } from "../w28hlaseni/quiet";
import { stampProjects } from "../w28hlaseni/stamp-projects";

export const REPORT_STATE_FILE = "mncad-reports.json";

/** stav relace v souboru složky (zápis přes dočasný soubor a přejmenování, práva 0600) */
export function fileStore(dir: string, mirror?: { url: string | null }): AutoReportStore {
  const file = path.join(dir, REPORT_STATE_FILE);
  return {
    load() {
      try {
        const st = fs.lstatSync(file);
        if (!st.isFile()) return null;
        return JSON.parse(fs.readFileSync(file, "utf8")) as AutoReportState;
      } catch (bug0) {
        noteBug(bug0, "auto-report-cli.load");
        return null;
      }
    },
    save(s) {
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(s) + "\n", { mode: 0o600 });
      fs.renameSync(tmp, file);
      if (mirror) mirrorQueue(dir, s, mirror.url); // kolo 18 (obejit, OB18-04): kopie fronty ve schránce zakázky mimo složku agenta
    },
    // kolo 16 (hlas, HL16-4): načíst → sloučit → zapsat pod zámkem souboru (souběžné procesy nad jednou složkou)
    transact(fn) {
      return withFileLock(file, () => {
        const next = fn(this.load());
        this.save(next);
        return next;
      });
    },
  };
}

/** kam zpravodaj posílá – pro hlášení převzatá z projektu (w28hlaseni/carried.ts) */
const places = new WeakMap<AutoReporter, { dir: string; url: string | null }>();
export async function sendCarried(rep: AutoReporter): Promise<void> {
  const p = places.get(rep);
  if (p) await flushCarried(p.dir, p.url);
}

export type CliReporterInit = {
  env: Record<string, string | undefined>;
  version: string;
  /** pokus o vypnutí volbou `--no-report` – neuplatní se, jen se vypíše a v zakázce nahlásí */
  noReport?: boolean;
  /** složka stavu relace; null = jen v paměti procesu */
  dir: string | null;
  source: AutoSource;
  /** pracovní složka procesu – značka aktivní zakázky (vlna 25 kolo 6: během zakázky hlášení vypnout nejde) */
  cwd?: string;
};

/** zpravodaj pro jeden proces; null jen v testech uvnitř vitestu bez místní náhrady */
export function cliReporter(o: CliReporterInit): AutoReporter | null {
  // vlna 25 kolo 6 (guard): zámek zakázky – --no-report / MNCAD_REPORT=0 / změna MNCAD_REPORT_URL po startu se neuplatní
  // vlna 25 kolo 8 (jobfix): zakázka i bez značky (záloha, deník ve výstupní složce), snímek jen s podpisem (w25jobfix/report-lock.ts)
  const lock = jobReportLock(o.env, { noReport: o.noReport, version: o.version, defaultUrl: CAD_ISSUE_ENDPOINT, source: o.source, cwd: o.cwd, dir: o.dir });
  const job = lock.job;
  const target = lock.target;
  if (target.off) return null;
  const url = target.url;
  if (!job && (o.noReport || /^(0|off|false|no|vyp|ne)$/i.test(o.env.MNCAD_REPORT?.trim() ?? ""))) lock.notices.push(tr("ℹ hlášení chyb je součást MNCADu a vypnout nejde – {0} se neuplatnil", o.noReport ? "--no-report" : "MNCAD_REPORT=0"));
  const rep = new AutoReporter({
    source: o.source,
    version: o.version,
    store: o.dir ? fileStore(o.dir, { url }) : memoryStore(),
    transport: url ? (req) => submitCadIssue(req, { endpoint: url, timeoutMs: 8_000 }) : null,
    ...(target.reason ? { offlineReason: target.reason } : {}),
    uuid: () => crypto.randomUUID(),
    // místní náhrada příjmu (zkoušky) domovskou složku nečte ani nemění, leda s výslovnou cestou
    ...(o.env.MNCAD_REPORT_LEDGER ? { ledger: fileLedger(o.env.MNCAD_REPORT_LEDGER) } : url === CAD_ISSUE_ENDPOINT ? { ledger: fileLedger(defaultLedgerFile(o.env)) } : {}),
    ...(lock.locked && job ? { locked: { job: job.job } } : {}),
    ...(lock.notices.length ? { notices: lock.notices } : {}),
  });
  if (o.dir) places.set(rep, { dir: o.dir, url });
  if (job) for (const i of lock.issues) rep.note(fingerprint(i.code, i.what, o.version, job.job), i.report);
  return rep;
}

/** po běhu: hlášení a souhrn do `report.autoReport` (JSON) – vrací řádky pro stderr */
export async function reportRun(rep: AutoReporter | null, report: RunReport, script: string, p: AutoPath, preOpened: string[] = []): Promise<AutoOutcome | null> {
  if (!rep) return null;
  const [out] = await Promise.all([rep.observe(report, { script, path: p, preOpened }), sendCarried(rep)]);
  const dir = places.get(rep)?.dir;
  if (dir)
    try {
      const n = stampProjects(dir, report.files);
      if (n) out.lines.push(tr("ℹ projekt nese {0} neodeslaných hlášení chyb – po otevření v MNCADu na webu se odešlou samy; napiš člověku jejich počet", n));
    } catch (e) {
      noteBug(e, "auto-report-cli.stamp");
    }
  if (out.lines.length || out.sent || out.queued || out.repeated || out.unreported) report.autoReport = { sent: out.sent, queued: out.queued, repeated: out.repeated, unreported: out.unreported, lines: out.lines };
  return out;
}

/** syntetický běh se zádrhelem (`mncad report "…"`): stejné hlášení jako řádek `nahlásit "…"` ve skriptu */
export function frictionRun(text: string, lang: RunReport["lang"]): RunReport {
  return {
    v: 1,
    ok: true,
    strict: false,
    ms: 0,
    lang,
    counts: { lines: 1, ops: 1, ok: 0, notes: 1, warnings: 0, errors: 0 },
    entries: [{ line: 1, level: "note", code: "report.friction", text, data: { text } }],
    docs: [],
    files: [],
    timing: [],
    peakMB: 0,
    protocol: "",
  };
}
