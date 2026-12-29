/**
 * `mcad start --open <dokument.mcad> [--out DIR]` (vlna 25 kolo 4, hook2 – T05 zkoušky cizího agenta): ÚPRAVA existujícího
 * dokumentu jde v zakázce, takže platí značka zakázky (hák kitu), deník a doklad původu.
 *
 *  - dokument má běžící zakázku → pokračuje se v ní (dokument se nemění, značka ukazuje na něj);
 *  - dokument má ukončenou zakázku (`mcad end` / `zakázka konec`) → zakázka se znovu otevře: zmizí `ended`, čas se zapíše
 *    do `reopened`; deník pokračuje, takže přehrání v čisté relaci postaví celou historii a štítek NATIVNÍ zůstává možný;
 *  - dokument bez zakázky → nová zakázka s počátkem deníku (job-genesis.ts); obsah, který dokument měl už předtím, v deníku
 *    není → přehrání ho nepostaví a původ zůstane NEOVĚŘENO (obejití importem cizího dokumentu se nevyplatí).
 *
 * Změněný dokument se zapíše do výstupní složky (uvnitř ní na místo, jinak jako nový soubor bez přepsání cizího) a do
 * záznamu výstupů (out-ledger.ts). Odpověď = táž jako `mcad start` (pravidla, otisky, kapitoly, `Pokračuj: …`).
 */
import fs from "node:fs";
import path from "node:path";
import { AGENT_RULES_SHORT, AGENT_RULES_URL, rulesStamp, type PolicyLang } from "../agent-strict-policy";
import { getLang, tr } from "../i18n";
import { jobOf, parseJobLine, type CadJob } from "../job";
import { jobChapters, jobStartText, newJob } from "../job-start";
import { withGenesis } from "../job-genesis";
import type { CadDoc } from "../types";
import { UsageError, type StartArgs } from "../cli/args";
import { prepareOutDir, isInside } from "../cli/file-sink";
import type { StartResult } from "../cli/start";
import { recordOutput, sha256 } from "./out-ledger";
import { markStartFile } from "../cli/out-revisions";
import { noteBug } from "../w28hlaseni/quiet";
import { projectFileText } from "../w28rychlost/pack-file-node";

export type OpenMode = "continue" | "reopen" | "new";

type JobWithReopen = CadJob & { reopened?: string[] };

/** zakázka nad dokumentem `a.open`; vrací text / JSON odpovědi a režim */
export function startOpenFile(a: StartArgs, cwd: string, now = Date.now()): { text: string; result: StartResult & { mode: OpenMode }; file: string } {
  const src = path.resolve(cwd, a.open ?? "");
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(projectFileText(fs.readFileSync(src))) as Record<string, unknown>;
  } catch (e) {
    throw new UsageError(tr("mcad start --open: dokument „{0}“ nelze načíst: {1}", a.open ?? "", (e as Error).message));
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || typeof raw.name !== "string" || (!Array.isArray(raw.features) && !Array.isArray(raw.components) && !raw.draft))
    throw new UsageError(tr("mcad start --open: „{0}“ není dokument MCADu (.mcad)", a.open ?? ""));
  const doc = raw as unknown as CadDoc;
  const at = new Date(now).toISOString();
  const cur = jobOf(doc) as JobWithReopen | null;
  let job: JobWithReopen;
  let mode: OpenMode;
  if (cur && !cur.ended) {
    job = cur;
    mode = "continue";
  } else if (cur) {
    const { ended: _e, ...rest } = cur;
    void _e;
    job = { ...rest, reopened: [...(Array.isArray(cur.reopened) ? cur.reopened : []), at] };
    mode = "reopen";
  } else {
    let cmd;
    try {
      const words = a.words.map((w, i) => (i === a.words.length - 1 && a.words.length > 1 ? `"${w.replace(/"/g, "")}"` : w));
      cmd = parseJobLine(["zakázka", "začít", ...words].join(" "));
    } catch (e) {
      throw new UsageError((e as Error).message);
    }
    if (!cmd || cmd.op !== "start") throw new UsageError(tr("mcad start [model|výkres|sestava|překreslení] [\"název\"] --open dokument.mcad"));
    job = withGenesis(newJob(cmd.kind, cmd.title ?? doc.name, now), doc);
    mode = "new";
  }
  const dir = prepareOutDir(path.resolve(cwd, a.out));
  let file = src;
  if (mode !== "continue") {
    const json = JSON.stringify({ ...raw, job }, null, 1);
    let real = src;
    try {
      real = fs.realpathSync(src);
    } catch (bug0) {
      noteBug(bug0, "start-open.startOpenFile");
      /* níže */
    }
    if (isInside(dir, real)) {
      const tmp = path.join(path.dirname(real), `.${path.basename(real)}.${process.pid}.tmp`);
      fs.writeFileSync(tmp, json);
      fs.renameSync(tmp, real);
      file = real;
    } else {
      // cizí soubor mimo výstupní složku se nepřepisuje: kopie zakázky do výstupní složky (bez přepsání existujícího)
      const base = path.basename(src).replace(/\.(?:json|mncad)$/i, ".mcad");
      const stem = base.replace(/\.mn?cad$/i, "");
      file = path.join(dir, base);
      for (let i = 2; fs.existsSync(file) && i < 10000; i++) file = path.join(dir, `${stem} (${i}).mcad`);
      fs.writeFileSync(file, json, { flag: "wx" });
    }
    recordOutput(dir, file, sha256(json));
    if (isInside(dir, file)) markStartFile(dir, file, sha256(json), doc.name); // vlna 25 kolo 5 (job): evidence výstupů
  }
  const lang: PolicyLang = (["cs", "en", "de"] as const).includes(getLang() as PolicyLang) ? (getLang() as PolicyLang) : "cs";
  const rel = path.relative(cwd, file) || file;
  const next = `mcad run skript.txt --open ${JSON.stringify(rel)} --out ${JSON.stringify(a.out)}`;
  const result = { job: job.id, kind: job.kind, ...(job.title ? { title: job.title } : {}), rules: rulesStamp(), docs: job.docs, short: AGENT_RULES_SHORT[lang], url: AGENT_RULES_URL[lang], chapters: jobChapters(job.kind), file: rel, next, mode };
  const modeLine =
    mode === "continue"
      ? tr("ℹ dokument už má běžící zakázku {0} – pokračuje se v ní (deník pokračuje)", job.id)
      : mode === "reopen"
        ? tr("ℹ zakázka {0} dokumentu byla ukončena – znovu otevřena pro úpravu (deník pokračuje, doklad původu zůstává přehratelný)", job.id)
        : tr("⚠ dokument nemá zakázku – nová zakázka {0}; obsah dokumentu z doby před zakázkou v deníku není, původ výstupů bude NEOVĚŘENO", job.id);
  const text = [...jobStartText(job, lang), "", modeLine, tr("Dokument se zakázkou: {0}", rel), tr("Pokračuj: {0}", next)].join("\n");
  return { text, result, file };
}
