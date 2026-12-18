/**
 * Vlna 25 kolo 10 (stopa r24z): text rozdílu odpovědi a podepsané zprávy pro `mncad odpoved` a hák Stop.
 * Odpověď = zpráva beze změny a nic jiného: rozdíl je přesný seznam „odstraň: …“ (řádek odpovědi navíc) a
 * „doplň: …“ (řádek zprávy chybí nebo je změněný), v pořadí odpovědi.
 */
import { tr } from "../i18n";
import type { AnswerCheck } from "../w25h/answer-core.mjs";
import { visibleLine } from "./answer-exact.mjs"; // kolo 15 (r24x): neviditelné znaky viditelně

/** nejvýš tolik řádků rozdílu ve výpisu (zbytek jako počet) */
export const DIFF_SHOW = 12;

const cut = (s0: string) => {
  const s = visibleLine(s0);
  return s.length > 160 ? `${s.slice(0, 158)}…` : s;
};

/** řádky rozdílu: „odstraň: „…““ / „doplň: „…““ */
export function diffLines(r: Pick<AnswerCheck, "missing" | "extra" | "diff">): string[] {
  const ops = r.diff ?? [...r.extra.map((x, i) => ({ op: "remove" as const, line: x.text, at: i + 1 })), ...r.missing.map((l, i) => ({ op: "add" as const, line: l, at: i + 1 }))];
  const out = ops.slice(0, DIFF_SHOW).map((d) => (d.op === "remove" ? tr("  odstraň: „{0}“", cut(d.line)) : tr("  doplň: „{0}“", cut(d.line))));
  if (ops.length > DIFF_SHOW) out.push(tr("  … a dalších {0} rozdílů", ops.length - DIFF_SHOW));
  return out;
}

/** celý výpis neshody */
export function answerDiffLines(r: Pick<AnswerCheck, "missing" | "extra" | "diff">, file: string): string[] {
  return [
    tr("✗ odpověď se liší od předávací zprávy MNCADu ({0}) – R24: odpověď = zpráva beze změny a nic jiného", file),
    ...diffLines(r),
    tr("Odpověz uživateli jen zprávou {0} beze změny – nic nepřidávej (pozdrav, otázky ani shrnutí); otázky ke kótám „?“ už ve zprávě jsou. Ověřuje MNCAD protokolem, ne uživatel.", file),
  ];
}
