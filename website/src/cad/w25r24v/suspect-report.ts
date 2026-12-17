/**
 * Vlna 25 kolo 14 (stopa r24v): hlášení PODEZŘENÍ nižší jistoty (`r24.suspect`) z kontroly průběžného textu tahu (hák Stop).
 *
 * Věta, která možná tvrdí hotovo / odesláno / schváleno / ověřeno, ale detektor si není jistý (průběhový tvar, jen slovo
 * z rodiny tvrzení), tah NEBLOKUJE – jde do fronty hlášení, aby ji páteční oprava hlášení měla k ladění detektoru.
 *
 * Hlášení nese: kód `r24.suspect`, větu agenta (jen tu – žádný jiný text zakázky, zprávy ani zadání), číslo zakázky,
 * jazyk věty (odhad cs / en / de) a jazyk rozhraní. Jedna věta = jedno hlášení (opakovaná věta v téže zakázce se jen započte).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { fingerprint } from "../auto-report";
import { getLang } from "../i18n";
import { CAD_ISSUE_LIMITS, parseCadIssue, type CadIssueReport } from "../issue-report";
import { cliReporter, fileStore } from "../cli/auto-report-cli";
import { jobForReport } from "../w25jobfix/report-lock";
import { readLedger } from "../w25r24m/handover-seal";

export const R24_SUSPECT = "r24.suspect";
/** nejvýš tolik vět z jednoho tahu (zbytek jen počtem) */
const MAX_PER_TURN = 5;

/** odhad jazyka věty (diakritika / slova) */
export function sentenceLang(s: string): "cs" | "de" | "en" {
  if (/[ěščřžýůťďň]/i.test(s) || /\b(?:je|jsem|jsou|a|na|do|se|to|ze|pro)\b/i.test(s)) return "cs";
  if (/[äöüß]/i.test(s) || /\b(?:ist|sind|und|der|die|das|ich|nicht|mit|wurde)\b/i.test(s)) return "de";
  return "en";
}

/** číslo zakázky výstupní složky (deník předání, jinak značka zakázky) */
export function jobOf(dir: string, cwd?: string): string {
  const l = readLedger(dir);
  if (l && l !== "bad" && l.entries.length) return l.entries[l.entries.length - 1].job || "-";
  try {
    return jobForReport(cwd, dir).job?.job ?? "-";
  } catch {
    return "-";
  }
}

const shortHash = (s: string): string => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);

/** hlášení jedné podezřelé věty */
export function suspectIssue(sentence: string, job: string, version: string, where: "before" | "answer"): CadIssueReport {
  const lang = sentenceLang(sentence);
  const quoted = sentence.replace(/\s+/g, " ").trim().slice(0, 600);
  return {
    kind: "friction",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    // otisk příjmu (druh, verze, zdroj, kód, operace) nesmí slít různé věty do jednoho – operace nese krátký otisk věty
    operation: `agent turn text check · hook Stop · R24 suspect (not blocked) · ${where} · s:${shortHash(quoted)}`.slice(0, CAD_ISSUE_LIMITS.operation),
    expected: "agent turn text claims done / sent / approved / verified only after MNCAD handed over the job as HOTOVO; low-confidence hits are reported for the weekly detector tuning",
    actual: `${R24_SUSPECT} · job ${job} · lang ${lang} · ui ${getLang()} · sentence: ${quoted}`.slice(0, CAD_ISSUE_LIMITS.actual),
    code: R24_SUSPECT,
  };
}

/** zařadí podezřelé věty do fronty hlášení složky `dir` a zkusí odeslat; vrací počet nových hlášení (null = hlášení vypnuto) */
export async function queueSuspects(o: { env: Record<string, string | undefined>; version: string; dir: string; sentences: string[]; where: "before" | "answer" }): Promise<{ queued: number; sent: number } | null> {
  const xs = [...new Set(o.sentences.map((s) => s.trim()).filter(Boolean))];
  if (!xs.length) return { queued: 0, sent: 0 };
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return null;
  try {
    fs.mkdirSync(o.dir, { recursive: true });
  } catch {
    /* uložení níže selže */
  }
  const job = jobOf(o.dir);
  const st = rep.snapshot();
  let queued = 0;
  for (const s of xs.slice(0, MAX_PER_TURN)) {
    const fp = fingerprint(R24_SUSPECT, job, o.version, shortHash(s));
    if (st.seen[fp]) {
      st.seen[fp].count++;
      continue;
    }
    st.seen[fp] = { count: 1 };
    st.queue.push({ fp, request: parseCadIssue({ p_request_id: crypto.randomUUID(), p_report: suspectIssue(s, job, o.version, o.where) }), tries: 0 });
    queued++;
  }
  try {
    fileStore(o.dir).save(st);
  } catch {
    return { queued: 0, sent: 0 };
  }
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  return { queued, sent };
}
