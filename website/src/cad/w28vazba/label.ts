/** Popis právě běžícího kroku výpočtu – stejný pro okno, CLI i pluginy (ZV28-03). */
import { tr } from "../i18n";
import { drawStepText } from "../w27velky/progress";
import { workText } from "../w28pevnost/progress";

export type LabelStep = { op: string; phase: "feature" | "mesh" | "start"; index: number; total: number; name?: string; type?: string; id?: string };

/** popis běžící operace pro ukazatel i automatizaci */
export function progressLabel(p: LabelStep): string {
  if (p.op === "interference" && p.phase === "feature") return tr("Kontroluji kolize – dvojice {0} z {1}", p.index + 1, p.total);
  if (p.op === "asm:motion" && p.phase === "feature") return tr("Počítám pohyb – poloha {0} z {1}", p.index + 1, p.total);
  if (p.op === "compare" && p.phase === "feature" && p.type === undefined && p.id === undefined) return tr("Porovnání {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.op === "compare" && p.phase === "start") return tr("Porovnávám s referenčním modelem…");
  if (p.op === "stepSplit" && p.type === "index") return tr("Čtu soubor STEP – {0} z {1} MB", Math.max(0, p.index + 1), p.total);
  if (p.op === "example") return tr("Stahuji ukázku – {0} z {1} MB", ((p.index + 1) / 1048576).toFixed(1).replace(".", ","), (p.total / 1048576).toFixed(1).replace(".", ","));
  if (p.op === "stepSplit") return p.phase === "feature" ? tr("Čtu strukturu sestavy STEP – díl {0}/{1}", p.index + 1, p.total) : tr("Čtu strukturu sestavy STEP…");
  if (p.op === "asmParts" && p.phase === "feature") return tr("Načítám díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  // vlna 26 (A8): velká sestava po dílech ve více jádrech
  if (p.type === "asm" && p.op === "export") return tr("Exportuji díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.type === "asm") return tr("Přesně kontroluji díl {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  // kroky uvnitř převodu STEP (bod 22h kolo 7, formats/export.ts writeStepFile): přenos tvaru / zápis textu / čtení souboru
  if (p.op === "export" && p.phase === "feature") return tr("Export – krok {0}/{1} převodu{2}", p.index + 1, p.total, p.name ? ` (${p.name})` : "");
  if ((p.op === "validity" || p.op === "exportStats") && p.phase === "feature") return tr("Přesná kontrola: plocha {0}/{1}", p.index + 1, p.total);
  if ((p.op === "strength" || p.op === "heat") && p.phase === "feature") return workText(p.op, p.type ?? "heat", p.total ? Math.round((100 * p.index) / p.total) : 0);
  if (p.op === "drawing" && p.phase === "feature" && p.type) return drawStepText(p.type, p.index, p.total);
  if (p.phase === "feature") return !p.name ? tr("Počítám prvek {0}/{1}", p.index + 1, p.total) : tr("Počítám prvek {0}/{1}: {2}", p.index + 1, p.total, p.name);
  if (p.phase === "mesh") return tr("Počítám síť modelu…");
  if (p.op === "drawing") return tr("Počítám pohledy výkresu…");
  if (p.op === "export") return tr("Připravuji export…");
  if (p.op === "validity") return tr("Přesná kontrola platnosti…");
  if (p.op === "interference") return tr("Počítám kolize…");
  if (p.op === "clashDetail") return tr("Třídím kolize (šroub v závitu / skutečné)…");
  if (p.op === "asmParts") return tr("Počítám díly sestavy…");
  // ZV28-01: bez vlastního popisu by čekající viděl jen „Počítám model…“
  if (p.op === "topology") return tr("Čtu plochy a hrany…");
  if (p.op === "measure") return tr("Měřím…");
  if (p.op === "check") return tr("Kontroluji model…");
  if (p.op === "dfm") return tr("Posuzuji vyrobitelnost…");
  if (p.op === "strength") return tr("Počítám pevnost…");
  if (p.op === "heat") return tr("Počítám teplo…");
  if (p.op === "unroll" || p.op === "sheetFlat") return tr("Počítám rozvin…");
  if (p.op === "clashAdvice") return tr("Hledám příčinu kolize a posun…");
  if (p.op === "clearance") return tr("Měřím vůle mezi díly…");
  if (p.op === "process") return tr("Počítám otisk nebo střih nástroje…");
  if (p.op === "exportStats") return tr("Kontroluji zapsaný soubor…");
  return tr("Počítám model…");
}
