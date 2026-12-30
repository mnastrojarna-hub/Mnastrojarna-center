/**
 * `mcad start [model|výkres|sestava|překreslení] ["název"] [--out DIR] [--json]` (vlna 25, VS-2 – kap. 4a.1 plánu):
 * založí dokument se zakázkou (cad/job.ts) a zapíše ho do výstupní složky jako `<název>.mcad`. Výstup je stejný jako
 * u textového `zakázka začít` – ID zakázky, závazná pravidla s otiskem, otisk dokumentace a TEXT povinných kapitol návodu;
 * `--json` = { job, rules, docs, chapters: [{ title, text }], file, next }. Další práce: `mcad run skript.txt --open
 * <soubor.mcad>` – deník zakázky se píše do dokumentu a každý protokol končí hlavičkou J / P.
 */
import { agentRequests } from "../w25r24z/agent-text";
import fs from "node:fs";
import path from "node:path";
import { AGENT_RULES_SHORT, AGENT_RULES_URL, rulesStamp, type PolicyLang } from "../agent-strict-policy";
import { getLang, tr } from "../i18n";
import { parseJobLine } from "../job";
import { jobChapters, jobStartText, newJob } from "../job-start";
import { emptyDoc } from "../types";
import { withGenesis } from "../job-genesis";
import { projectJson } from "../engine/project-json";
import { safeFileName } from "../engine/host";
import { UsageError, type StartArgs } from "./args";
import { prepareOutDir } from "./file-sink";
import { recordOutput, sha256 } from "../w25hook2/out-ledger";
import { markStartFile } from "./out-revisions";
import { noteBug } from "../w28hlaseni/quiet";

export type StartResult = { job: string; kind: string; title?: string; rules: string; docs: string; short: string; url: string; chapters: { title: string; text: string }[]; file: string; next: string };

/** zakázka z argumentů CLI → dokument v `out`; vrací text (nebo JSON) odpovědi */
/** rozbor slov `mcad start` (druh, název) – chyba použití = UsageError */
export function parseStartWords(a: Pick<StartArgs, "words">): { op: "start"; kind: import("../job").JobKind; title?: string } {
  let cmd;
  try {
    // vlna 28: slovo za druhem úlohy je vždy název – i „Díl“, „Part“, „Teil“
    // stejný rozbor jako textový příkaz (název v uvozovkách – shell je odebere, proto se doplní zpět)
    const words = a.words.map((w, i) => (i === a.words.length - 1 && a.words.length > 0 && ((i > 0 && parseKind(a.words[0])) || !parseKind(w)) ? `"${w.replace(/"/g, "")}"` : w));
    cmd = parseJobLine(["zakázka", "začít", ...words].join(" "));
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
  if (!cmd || cmd.op !== "start") throw new UsageError(tr("mcad start [model|výkres|sestava|překreslení] [\"název\"]"));
  return cmd;
}

/** ✗ řádek za název dílu se žádostí o kontrolu (do zprávy se nedostane; předat ho zablokuje a nahlásí) */
function agentTextLine(title: string): string | null {
  const hits = agentRequests(title);
  return hits.length ? tr("✗ handover.agent-text: název dílu „{0}“ žádá uživatele o kontrolu nebo přenáší odpovědnost ({1}) – do předávací zprávy se nedostane; přejmenuj díl (název …), jinak předat = BLOKOVÁNO (R24)", title, hits[0]) : null;
}

export function startJobFile(a: StartArgs, cwd: string, now = Date.now()): { text: string; result: StartResult } {
  const cmd = parseStartWords(a);
  const name = cmd.title ?? tr("Nový díl");
  const base = { ...emptyDoc(name), ...(cmd.kind === "assembly" ? { kind: "assembly" as const, components: [] } : {}) };
  // první řádek deníku = nativní založení tohoto prázdného dokumentu (cad/job-genesis.ts) – bez něj přehrání v čisté relaci
  // dokument „<název>“ nenašlo a poctivá práce přes `mcad start` / MCP `start` nikdy nedostala štítek NATIVNÍ
  const job = withGenesis(newJob(cmd.kind, cmd.title, now), base);
  const doc = { ...base, job };
  const dir = prepareOutDir(path.resolve(cwd, a.out));
  const file = path.join(dir, `${safeFileName(name) || "zakazka"}.mcad`);
  const pj = projectJson(doc).json;
  fs.writeFileSync(file, pj);
  recordOutput(dir, file, sha256(pj)); // vlna 25 kolo 4 (hook2): záznam výstupů MCADu (w25hook2/out-ledger.ts)
  markStartFile(dir, file, sha256(pj), name); // vlna 25 kolo 5 (job): další běh ho nahradí bez „(stará revize …)“
  const lang: PolicyLang = (["cs", "en", "de"] as const).includes(getLang() as PolicyLang) ? (getLang() as PolicyLang) : "cs";
  const rel = path.relative(cwd, file) || file;
  const next = `mcad run skript.txt --open ${JSON.stringify(rel)} --out ${JSON.stringify(a.out)}`;
  const result: StartResult = { job: job.id, kind: job.kind, ...(job.title ? { title: job.title } : {}), rules: rulesStamp(), docs: job.docs, short: AGENT_RULES_SHORT[lang], url: AGENT_RULES_URL[lang], chapters: jobChapters(job.kind), file: rel, next };
  // vlna 25 kolo 10 (r24z, V9-3): název dílu jde do předávací zprávy – žádost o kontrolu v něm = ✗ hned při zadání
  const held = cmd.title ? agentTextLine(cmd.title) : null;
  const text = [...jobStartText(job, lang), "", tr("Dokument se zakázkou: {0}", rel), ...(held ? [held] : []), tr("Pokračuj: {0}", next)].join("\n");
  return { text, result };
}

/** slovo druhu úlohy (v kterémkoli jazyce)? */
function parseKind(w: string): boolean {
  try {
    const c = parseJobLine(`zakázka začít ${w}`);
    return !!c && c.op === "start" && !c.title;
  } catch (bug0) {
    noteBug(bug0, "start.parseKind");
    return false;
  }
}
