/** Popis běžícího výpočtu jádra pro řádek zásobníku (w27oznameni/stack.tsx) i automatizaci. */
import type { CadProgress } from "@/cad/client";
import { tr } from "@/cad/i18n";
import { drawStepText } from "@/cad/w27velky/progress";

/** popis běžící operace pro ukazatel i automatizaci */
export function progressLabel(p: CadProgress): string {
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
  if (p.op === "drawing" && p.phase === "feature" && p.type) return drawStepText(p.type, p.index, p.total);
  if (p.phase === "feature") return tr("Počítám prvek {0}/{1}: {2}", p.index + 1, p.total, p.name ?? "");
  if (p.phase === "mesh") return tr("Počítám síť modelu…");
  if (p.op === "drawing") return tr("Počítám pohledy výkresu…");
  if (p.op === "export") return tr("Připravuji export…");
  if (p.op === "validity") return tr("Přesná kontrola platnosti…");
  if (p.op === "interference") return tr("Počítám kolize…");
  if (p.op === "clashDetail") return tr("Třídím kolize (šroub v závitu / skutečné)…");
  if (p.op === "asmParts") return tr("Počítám díly sestavy…");
  return tr("Počítám model…");
}
