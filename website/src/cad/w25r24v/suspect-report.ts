/**
 * Vlna 25 kolo 14 (stopa r24v): hlášení PODEZŘENÍ nižší jistoty (`r24.suspect`) z kontroly průběžného textu tahu (hák Stop).
 *
 * Věta, která možná tvrdí hotovo / odesláno / schváleno / ověřeno, ale detektor si není jistý (průběhový tvar, jen slovo
 * z rodiny tvrzení), tah NEBLOKUJE – jde do fronty hlášení, aby ji páteční oprava hlášení měla k ladění detektoru.
 *
 * Hlášení nese: kód `r24.suspect`, OČIŠTĚNOU větu agenta (kolo 16: osobní a obchodní údaje → značky, tvar věty zůstane;
 * žádný jiný text zakázky, zprávy ani zadání), číslo zakázky, jazyk věty (odhad cs / en / de), jazyk rozhraní, otisk kitu,
 * příkaz a stav zakázky. Jedna věta = jedno hlášení (opakovaná věta v téže zakázce se jen započte).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { fingerprint } from "../auto-report";
import { getLang } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { cliReporter } from "../cli/auto-report-cli";
import { cutCodePoints, redactSentence } from "../w25hlas16/redact"; // kolo 16 (hlas, HL16-1/2/7): očištěná věta
import { jobNames, reproTail } from "../w25hlas16/repro-context";
import { jobForReport } from "../w25jobfix/report-lock";
import { readLedger } from "../w25r24m/handover-seal";
import { noteBug } from "../w28hlaseni/quiet";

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
  } catch (bug0) {
    noteBug(bug0, "suspect-report.jobOf");
    return "-";
  }
}

const shortHash = (s: string): string => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);

/**
 * hlášení jedné podezřelé věty. Kolo 16 (hlas, HL16-1): věta jde OČIŠTĚNÁ (osobní údaje, e-maily, telefony, odkazy,
 * tokeny, firmy, jména dílů ze zakázky → zástupné značky; tvar věty zůstane) – dřív odcházela doslova. `names` = jména
 * dílů a dokumentů zakázky, `tail` = podklad k reprodukci (verze kitu, příkaz, stav – repro-context.ts).
 */
export function suspectIssue(sentence: string, job: string, version: string, where: "before" | "answer", names: readonly string[] = [], tail = ""): CadIssueReport {
  const lang = sentenceLang(sentence);
  const quoted = redactSentence(sentence, names, 600);
  return {
    kind: "friction",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    // otisk příjmu (druh, verze, zdroj, kód, operace) nesmí slít různé věty do jednoho – operace nese krátký otisk věty
    operation: `agent turn text check · hook Stop · R24 suspect (not blocked) · ${where} · s:${shortHash(quoted)}`.slice(0, CAD_ISSUE_LIMITS.operation),
    expected: "agent turn text claims done / sent / approved / verified only after MNCAD handed over the job as HOTOVO; low-confidence hits are reported for the weekly detector tuning",
    actual: cutCodePoints(`${R24_SUSPECT} · job ${job} · lang ${lang} · ${tail || `ui ${getLang()}`} · sentence: ${quoted}`, CAD_ISSUE_LIMITS.actual),
    code: R24_SUSPECT,
  };
}

/** zařadí podezřelé věty do fronty hlášení složky `dir` a zkusí odeslat; vrací počet nových hlášení (null = hlášení vypnuto) */
export async function queueSuspects(o: { env: Record<string, string | undefined>; version: string; dir: string; sentences: string[]; where: "before" | "answer"; /** kolo 16: stav zakázky */ state?: string | null }): Promise<{ queued: number; sent: number } | null> {
  const xs = [...new Set(o.sentences.map((s) => s.trim()).filter(Boolean))];
  if (!xs.length) return { queued: 0, sent: 0 };
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return null;
  try {
    fs.mkdirSync(o.dir, { recursive: true });
  } catch (bug0) {
    noteBug(bug0, "suspect-report.queueSuspects");
    /* uložení níže selže */
  }
  const job = jobOf(o.dir);
  const names = jobNames(o.dir);
  const tail = reproTail({ dir: o.dir, cmd: "mncad odpoved --stop", state: o.state });
  const st = rep.snapshot();
  let queued = 0;
  for (const s of xs.slice(0, MAX_PER_TURN)) {
    const fp = fingerprint(R24_SUSPECT, job, o.version, shortHash(s));
    if (st.seen[fp]) {
      st.seen[fp].count++;
      continue;
    }
    st.seen[fp] = { count: 1 };
    // kolo 16 (hlas, HL16-2): očištěné hlášení – věta s odkazem / tokenem už nevyhodí výjimku z kontroly odpovědi
    if (rep.queueInto(st, fp, suspectIssue(s, job, o.version, o.where, names, tail))) queued++;
  }
  if (!rep.commit(st)) return { queued: 0, sent: 0 };
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  return { queued, sent };
}
