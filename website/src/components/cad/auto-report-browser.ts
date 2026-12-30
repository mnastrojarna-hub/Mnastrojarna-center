/**
 * Automatické hlášení v prohlížeči (vlna 25 hl – HL-1, HL-2): konzole a window.mcad volají po každém běhu enginu
 * `browserAutoReport` – společný modul `cad/auto-report.ts` sestaví hlášení bez tajemství a kontaktů a odešle ho.
 *
 * * Relace = otevřená stránka (otisky a selhání v paměti); fronta neodeslaných, oznámení v localStorage.
 * * Skutečný příjem jen na mnastrojarna.cz (i v prohlížeči ovládaném asistentem); místní stránka a e2e
 *   bez náhrady jen ukládají do fronty. Náhrada příjmu (e2e) = localStorage `mcad.report.url`, jen 127.0.0.1 / localhost.
 * * Odeslání čeká nejvýš `WAIT_MS` – běh se nikdy nezdrží déle a chyba sítě ho nezastaví (fronta, příště).
 */
import { AutoReporter, browserReportTarget, type AutoOutcome, type AutoPath, type AutoReportState, type AutoReportStore } from "@/cad/auto-report";
import { CAD_VERSION } from "@/cad/diagnostics";
import type { RunReport } from "@/cad/engine/protocol-types";
import { CAD_ISSUE_ENDPOINT, submitCadIssue } from "@/cad/issue-report";
import { isCancelled } from "@/cad/kernel-client";
import { getLang } from "@/cad/i18n";
import { noteBug, quiet } from "@/cad/w28hlaseni/quiet";
import { drewSomething } from "@/cad/w28pocitadlo/usage";
import { countUse } from "./w28pocitadlo";
import { deliverSealed, type SealedReport } from "@/cad/w28hlaseni/sealed";

const KEY = "mcad.auto-report.v1";
export const REPORT_URL_KEY = "mcad.report.url";
const WAIT_MS = 5_000;

function ls(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch (bug0) {
    noteBug(bug0, "auto-report-browser.ls");
    return null;
  }
}

/** trvale jen fronta a oznámení; otisky a selhání patří relaci stránky */
const browserStore: AutoReportStore = {
  load() {
    try {
      const raw = ls()?.getItem(KEY);
      if (!raw) return null;
      const p = JSON.parse(raw) as Partial<AutoReportState>;
      return { v: 1, seen: {}, failures: [], bypassed: [], runs: 0, queue: Array.isArray(p.queue) ? p.queue : [], ...(p.noticeShown ? { noticeShown: true } : {}) };
    } catch (bug0) {
      noteBug(bug0, "auto-report-browser.load");
      return null;
    }
  },
  save(s) {
    try {
      ls()?.setItem(KEY, JSON.stringify({ v: 1, queue: s.queue, ...(s.noticeShown ? { noticeShown: true } : {}) }));
    } catch (bug0) {
      noteBug(bug0, "auto-report-browser.save");
      /* úložiště plné nebo zakázané – stav zůstane v paměti stránky */
    }
  },
};

let reporter: AutoReporter | null = null;

/**
 * Vlna 25 kolo 7 (guard2): zakázka otevřená v GUI zamkne hlášení jako značka zakázky v CLI / MCP – `nahlásit vyp`
 * ho nevypne (vypnout nejde nikdy), pokus se zařadí jako kit.report-disabled (AutoReporter.setLocked).
 */
export function setBrowserJobLock(job: string | null): void {
  browserReporter().setLocked(job ? { job } : null);
}

/** adresa příjmu pro tuto stránku; null = odsud se neposílá (místní stránka, zkouška bez náhrady) */
function pageTarget(): ReturnType<typeof browserReportTarget> {
  const override = ls()?.getItem(REPORT_URL_KEY) ?? null;
  return typeof window === "undefined" ? { url: null, reason: "no window" } : browserReportTarget(window.location, override, CAD_ISSUE_ENDPOINT);
}

const SEALED_KEY = "mcad.sealed-reports.v1";
/** zašifrovaná hlášení z projektu (HL28-02) předá příjmu tak, jak jsou; bez sítě počkají v úložišti prohlížeče */
export function deliverSealedHere(fresh: readonly SealedReport[]): Promise<{ sent: number; left: number }> {
  let mem: unknown = null; // zakázané úložiště: aspoň tahle stránka
  const store = {
    read() {
      try {
        return JSON.parse(ls()?.getItem(SEALED_KEY) ?? "null") ?? mem;
      } catch (e) {
        return quiet(e, "auto-report-browser.sealed-read", mem);
      }
    },
    write(v: unknown) {
      mem = v;
      try {
        ls()?.setItem(SEALED_KEY, JSON.stringify(v));
      } catch (e) {
        noteBug(e, "auto-report-browser.sealed-write");
      }
    },
  };
  const { url } = pageTarget();
  const post = url && (async (r: SealedReport) => (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_sealed: r }), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true, signal: AbortSignal.timeout(15_000) })).status);
  return deliverSealed(fresh, store, post || null);
}

/** zpravodaj stránky (jeden na kartu) */
export function browserReporter(): AutoReporter {
  if (reporter) return reporter;
  const target = pageTarget();
  const url = target.url;
  reporter = new AutoReporter({
    source: "browser",
    version: CAD_VERSION,
    store: browserStore,
    transport: url ? (req) => submitCadIssue(req, { endpoint: url, timeoutMs: 8_000 }) : null,
    ...(target.reason ? { offlineReason: target.reason } : {}),
    uuid: () => crypto.randomUUID(),
  });
  return reporter;
}

/**
 * Po běhu konzole / window.mcad: sestaví a odešle hlášení, výsledek zapíše do `report.autoReport` (JSON protokol) a vrátí
 * řádky pro textový protokol. Čeká nejvýš `WAIT_MS`; odeslání pak doběhne na pozadí.
 */
export async function browserAutoReport(report: RunReport, script: string, path: AutoPath): Promise<string[]> {
  if (drewSomething(report)) countUse(path === "console" ? "clovek" : "agent", path === "mcp" ? "mcp" : "prohlizec");
  const hasIssue = report.entries.some((e) => e.level === "error" || e.level === "warn" || e.code?.startsWith("report.")) || !!report.stopped || !!report.kernelFails?.length;
  const rep = browserReporter();
  // kolo 7: zakázka z hlavičky stavu běhu (otevřená / začatá v tomto běhu) zamkne hlášení ještě před vyhodnocením řádků
  const job = report.agent?.job;
  setBrowserJobLock(job && !job.ended ? job.id : null);
  // bez chyby: jen import (podezření na obejití po dřívějším selhání) a fronta z minula
  if (!hasIssue && !/\.(?:step|stp|brep|brp|stl|iges|igs|obj|3mf|dxf|dwg|pdf|svg)\b/i.test(script) && !rep.pending) return [];
  const work = rep.observe(report, { script, path });
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS));
  const out: AutoOutcome | null = await Promise.race([work, timeout]);
  if (!out) return [];
  if (out.lines.length || out.sent || out.queued || out.repeated || out.unreported) report.autoReport = { sent: out.sent, queued: out.queued, repeated: out.repeated, unreported: out.unreported, lines: out.lines };
  return out.lines;
}

/**
 * Běh skončil výjimkou bez protokolu (pád workeru jádra, zrušení výpočtu před zápisem): hlášení `run.crash` /
 * `run.cancelled` bez textu výjimky (může nést názvy). Na pozadí – nic nečeká.
 */
export function browserCrashReport(e: unknown, script: string, path: AutoPath): void {
  const code = isCancelled(e) ? "run.cancelled" : "run.crash";
  const report: RunReport = {
    v: 1,
    ok: false,
    strict: false,
    ms: 0,
    lang: getLang(),
    counts: { lines: script.split(/\r?\n/).length, ops: 0, ok: 0, notes: 0, warnings: 0, errors: 1 },
    entries: [{ line: null, level: "error", code, text: code }],
    docs: [],
    files: [],
    timing: [],
    peakMB: 0,
    protocol: "",
  };
  void browserReporter()
    .observe(report, { script, path })
    .catch((bug0) => quiet(bug0, "auto-report-browser.browserCrashReport", undefined));
}
