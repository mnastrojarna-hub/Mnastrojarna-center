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
import { noteRunState, sealHandover } from "../w25r24m/handover-seal";
import { answerDiffLines } from "../w25r24z/answer-diff";
import { recordFacts } from "../w25r24x/turn-facts";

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
  const j = report.agent?.header?.[0] ?? null;
  try {
    recordFacts(outDir, report, j); // kolo 12 (r24x): objem, hmotnost, materiál zakázky pro kontrolu textu v tahu (R24)
  } catch (bug0) {
    noteBug(bug0, "answer-check.handoverAfterRun");
    /* bez fakt kontrola tahu čísla nepřijme – nikdy tiché ✓ */
  }
  if (!d) {
    // vlna 25 kolo 9 (r24m, V8-2): zpráva se nemaže – deník předání si zapíše stav modelu; změna revize = zpráva zastaralá
    try {
      noteRunState(outDir, j);
    } catch (bug0) {
      noteBug(bug0, "answer-check.handoverAfterRun.2");
      /* nic */
    }
    return null;
  }
  const rel = relTo(cwd);
  const text = handoverMessage(d, report.files, { path: (f) => (f.path ? rel(f.path) : f.name), j, file: rel(file), entries: report.entries });
  try {
    if (sink) sink.writeFixed(HANDOVER_FILE, text);
    else fs.writeFileSync(file, text);
  } catch (bug0) {
    noteBug(bug0, "answer-check.handoverAfterRun.3");
    /* zpráva zůstane jen na stdout */
  }
  try {
    sealHandover(outDir, text, j); // vlna 25 kolo 9 (r24m, V8-1): podpis zprávy do deníku předání
  } catch (bug0) {
    noteBug(bug0, "answer-check.handoverAfterRun.4");
    /* bez deníku kontrola odpovědi zprávu nepřijme (✗) – nikdy tiché ✓ */
  }
  return messageBlock(text, rel(file));
}

export type AnswerResult = ReturnType<typeof checkAnswer>;

/** text výsledku kontroly odpovědi – vlna 25 kolo 10 (r24z): přesná shoda, při neshodě přesný rozdíl (w25r24z/answer-diff.ts) */
export function answerReport(r: AnswerResult, file: string): string {
  if (r.ok) return tr("✓ odpověď = předávací zpráva MNCADu ({0}) beze změny", file);
  return answerDiffLines(r, file).join("\n");
}

export type { AnswerArgs } from "../cli/args";
import type { AnswerArgs } from "../cli/args";
import { noteBug } from "../w28hlaseni/quiet";

/** `mncad odpoved <soubor|-> [--zprava predani.txt] [--out DIR] [--json] [--stop]` – vzor je podepsaná zpráva (w25r24m/answer-gate.ts) */
export async function cmdAnswer(a: AnswerArgs, io: { cwd: string; env?: Record<string, string | undefined>; version?: string; stdout(s: string): void; stderr(s: string): void; readStdin(max?: number): Promise<string> }): Promise<number> {
  const { runGate } = await import("../w25r24m/answer-gate");
  const g = await runGate({ answer: a.answer, ...(a.message !== undefined ? { message: a.message } : {}), out: a.out, json: a.json, ...(a.stop ? { stop: true } : {}), ...(a.before !== undefined ? { before: a.before } : {}), ...(a.final ? { final: true } : {}) }, io);
  if (a.json) io.stdout(JSON.stringify(g.json));
  else if (g.state === "none" || g.state === "error") for (const l of g.lines) io.stderr(l);
  else io.stdout(g.lines.join("\n"));
  return g.code;
}
