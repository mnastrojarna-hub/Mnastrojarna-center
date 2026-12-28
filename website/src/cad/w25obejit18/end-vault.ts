/**
 * Vlna 25 kolo 18 (stopa obejit): `mncad end` × schránka zakázky (OB18-01, OB18-04, OB18-06, OB18-10).
 *
 * Člověk ukončí zakázku ve SVÉM prostředí: MNCAD porovná frontu složky se schránkou (smazaná / vyprázdněná fronta =
 * ⚠ `kit.queue-tampered`, kód 2), přidá souhrn odmítnutí háku (`bypass.summary`), doručí na příjem člověka vše, co
 * ještě nepotvrdil (i hlášení z doby, kdy zakázka hlásila na vlastní adresu ze startu nebo neměla síť) a nedoručená
 * hlášení vypíše (počet a kódy) – zůstanou ve schránce pro `mncad report --flush`.
 */
import { tr } from "../i18n";
import { CAD_ISSUE_ENDPOINT } from "../issue-report";
import { nodeReportTarget, type AutoReportState } from "../auto-report";
import { fileStore } from "../cli/auto-report-cli";
import { bypassSummaryIssue, BYPASS_SUMMARY } from "./bypass-count";
import { auditQueue, codesOf, deliverVault, QUEUE_TAMPERED, queueTamperedIssue, vaultNote } from "./report-vault";
import { closeVault, readVault } from "./vault";
import { noteBug } from "../w28hlaseni/quiet";

export type EndVaultResult = { lines: string[]; rc: number };

export async function endVault(o: { env: Record<string, string | undefined>; version: string; job: string; out: string; post?: (r: import("../issue-report").CadIssueRequest, url: string) => Promise<unknown> }): Promise<EndVaultResult> {
  const v = readVault(o.job);
  if (!v || v.ended) return { lines: [], rc: 0 };
  const lines: string[] = [];
  let rc = 0;
  const store = fileStore(o.out);
  const st = store.load();
  const audit = auditQueue(v, st);
  if (audit.missing.length) {
    vaultNote(o.job, `${QUEUE_TAMPERED}>${o.job}>${audit.missing.length}`, queueTamperedIssue(o.job, audit.missing.length, audit.total, o.version));
    lines.push(tr("⚠ {0}: ve frontě hlášení zakázky {1} chybí {2} z {3} hlášení (mncad-reports.json smazán nebo vyprázdněn během zakázky) – odesílají se z trvalé schránky zakázky a zásah je nahlášen", QUEUE_TAMPERED, o.job, audit.missing.length, audit.total));
    rc = 2;
  }
  const sum = bypassSummaryIssue(o.job, v.bypass, o.version);
  if (sum) vaultNote(o.job, `${BYPASS_SUMMARY}>${o.job}>${Object.values(v.bypass).reduce((a, b) => a + b, 0)}`, sum);
  const t = nodeReportTarget(o.env, { version: o.version, defaultUrl: CAD_ISSUE_ENDPOINT });
  const url = t.off ? null : t.url;
  const d = await deliverVault(o.job, url, { ...(o.post ? { post: o.post } : {}) });
  // doručené pryč i z fronty složky (další `report --flush` je neposílá znovu)
  const now = readVault(o.job);
  if (now && url) {
    const done = new Map(now.reports.filter((r) => r.to.includes(url)).map((r) => [r.request.p_request_id, r]));
    if (done.size)
      try {
        store.transact?.((cur: AutoReportState | null) => {
          if (!cur) return { v: 1, seen: {}, queue: [], failures: [], bypassed: [], runs: 0 } as AutoReportState;
          for (const q of cur.queue) if (done.has(q.request.p_request_id)) (cur.seen[q.fp] ??= { count: 1 }).id = q.request.p_request_id;
          cur.queue = cur.queue.filter((q) => !done.has(q.request.p_request_id));
          return cur;
        });
      } catch (bug0) {
        noteBug(bug0, "end-vault.endVault");
        /* fronta složky je jen kopie */
      }
  }
  if (d.sent) lines.push(tr("ℹ mncad end: doručeno {0} hlášení zakázky {1}", d.sent, o.job));
  if (d.pending.length) lines.push(tr("⚠ mncad end: {0} hlášení zakázky {1} NEDORUČENO ({2}; {3}) – zůstávají v trvalé schránce ~/.mncad/jobs a odešle je mncad report --flush; počet napiš člověku, uložený projekt .mncad je nese s sebou a po otevření v MNCADu na webu se odešlou samy", d.pending.length, o.job, codesOf(d.pending), url ? tr("příjem nedostupný") : t.off ? tr("hlášení vypnuté v tomto prostředí") : (t.reason ?? "-")));
  closeVault(o.job, new Date().toISOString());
  return { lines, rc };
}
