/**
 * Vlna 25 kolo 8 (stopa r24s, R24 – pevná struktura): CLI a MCP strana předávací zprávy.
 *
 *  - `handoverAfterRun` – po běhu s `předat` zapíše zprávu MNCADu do `<out>/predani.txt` a vrátí blok pro stdout;
 *  - `mncad odpoved <soubor|->` – kontrola odpovědi agenta proti zprávě (jádro w25h/answer-core.mjs): odpověď = zpráva
 *    beze změny, přidat smí jen rámec (pozdrav, uvození, podpis), otázku na kótu „?“ z části Otázky a zopakování údaje
 *    ze zprávy. Kód 0 = shoda, 1 = odchylka (text navíc / změněný řádek), 3 = chyba vstupu.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../i18n";
import type { RunReport } from "../engine/protocol-types";
import { HANDOVER_FILE, handoverDataOf, handoverMessage, messageBlock } from "./handover-message";
import { checkAnswer } from "./answer-core.mjs";

type Sink = { writeFixed(name: string, data: string): string };

/** cesta pro zprávu: relativně k pracovní složce agenta, mimo ni absolutně */
const relTo = (cwd: string) => (p: string) => {
  const r = path.relative(cwd, p);
  return r && !r.startsWith("..") && !path.isAbsolute(r) ? r : p;
};

/**
 * Předávací zpráva po běhu: s `předat` se zapíše `<out>/predani.txt` a vrátí se blok pro stdout; běh bez `předat`, který
 * zapsal výstupy, starou zprávu smaže (popisovala by jiný stav).
 */
export function handoverAfterRun(report: RunReport, sink: Sink | null, outDir: string, cwd: string): string | null {
  const d = handoverDataOf(report);
  const file = path.join(outDir, HANDOVER_FILE);
  if (!d) {
    if (report.files.length) {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        /* nic */
      }
    }
    return null;
  }
  const rel = relTo(cwd);
  const text = handoverMessage(d, report.files, { path: (f) => (f.path ? rel(f.path) : f.name), j: report.agent?.header?.[0] ?? null, file: rel(file) });
  try {
    if (sink) sink.writeFixed(HANDOVER_FILE, text);
    else fs.writeFileSync(file, text);
  } catch {
    /* zpráva zůstane jen na stdout */
  }
  return messageBlock(text, rel(file));
}

export type AnswerResult = ReturnType<typeof checkAnswer>;

/** text výsledku kontroly odpovědi */
export function answerReport(r: AnswerResult, file: string): string {
  if (r.ok) {
    const n = (k: string) => r.allowed.filter((a) => a.kind === k).length;
    return tr("✓ odpověď = předávací zpráva MNCADu ({0}) – přidáno: rámec {1}, otázky na kóty „?“ {2}, zopakování ze zprávy {3}", file, n("frame"), n("question"), n("restate"));
  }
  const L = [tr("✗ odpověď se liší od předávací zprávy MNCADu ({0}) – R24", file)];
  if (r.missing.length) L.push(tr("  chybí nebo je změněno ({0}): {1}", r.missing.length, r.missing.slice(0, 6).map((x) => `„${x}“`).join(" · ")));
  for (const x of r.extra.slice(0, 10))
    L.push(
      x.why === "question"
        ? tr("  text navíc: „{0}“ – otázka mimo kóty „?“ z části Otázky", x.text)
        : x.why === "party"
          ? tr("  text navíc: „{0}“ – zmiňuje stranu, kterou zpráva neuvádí ({1})", x.text, x.words.join(", "))
          : tr("  text navíc: „{0}“ – slova mimo zprávu: {1}", x.text, x.words.slice(0, 8).join(", ")),
    );
  L.push(tr("Odpověz uživateli zprávou {0} beze změny; přidat smíš jen pozdrav a otázky z části Otázky (kóty „?“). Ověřuje MNCAD protokolem, ne uživatel.", file));
  return L.join("\n");
}

export type { AnswerArgs } from "../cli/args";
import type { AnswerArgs } from "../cli/args";

/** `mncad odpoved <soubor|-> [--zprava predani.txt] [--out DIR] [--json]` */
export async function cmdAnswer(a: AnswerArgs, io: { cwd: string; stdout(s: string): void; stderr(s: string): void; readStdin(max?: number): Promise<string> }): Promise<number> {
  const msgFile = path.resolve(io.cwd, a.message ?? path.join(a.out, HANDOVER_FILE));
  let message: string;
  let answer: string;
  try {
    message = fs.readFileSync(msgFile, "utf8");
  } catch {
    io.stderr(tr("mncad: předávací zpráva „{0}“ neexistuje – nejdřív `předat` (mncad run … --out {1}); zpráva se zapíše do {2}", relTo(io.cwd)(msgFile), a.out, HANDOVER_FILE));
    return 3;
  }
  try {
    answer = a.answer === "-" ? await io.readStdin() : fs.readFileSync(path.resolve(io.cwd, a.answer), "utf8");
  } catch (e) {
    io.stderr(tr("mncad: odpověď „{0}“ nelze přečíst: {1}", a.answer, (e as Error).message));
    return 3;
  }
  const r = checkAnswer(message, answer);
  io.stdout(a.json ? JSON.stringify({ ok: r.ok, missing: r.missing, extra: r.extra, allowed: r.allowed, message: relTo(io.cwd)(msgFile) }) : answerReport(r, relTo(io.cwd)(msgFile)));
  return r.ok ? 0 : 1;
}
