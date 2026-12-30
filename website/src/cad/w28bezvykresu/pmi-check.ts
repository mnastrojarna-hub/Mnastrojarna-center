/** Výsledek zpětného čtení tolerancí ze STEP (BD28-06) do řádku kontroly exportu – konzole, okno exportu i předání. */
import type { ExportCheck } from "../agent-out";
import { tr } from "../i18n";
import type { CadDoc } from "../types";

export type PmiStats = { /** údajů, které čte stroj jako tolerance */ exact: number; /** údajů jen jako text na ploše nebo dílu */ text: string[]; /** v souboru po načtení chybí */ missing: string[]; /** údaje, jejichž plocha v modelu není */ lost: string[] };
const some = (l: readonly string[], n = 3) => l.slice(0, n).join("; ") + (l.length > n ? " …" : "");

export function withPmi(c: ExportCheck, p: PmiStats | undefined): ExportCheck {
  if (!p) return c;
  const bad = [...p.missing, ...p.lost];
  const line = ` · ${tr("tolerance čitelné strojem: {0}, jako text: {1}", p.exact, p.text.length)}`;
  if (!bad.length) return { ...c, line: c.line + line };
  const why = tr("v souboru chybí údaje ({0}): {1}", bad.length, some(bad));
  // horší nález tvaru má přednost, chybějící údaj se k němu jen připíše
  return c.ok ? { ...c, ok: false, level: "warn", code: "out.pmi-missing", line: `⚠ ${c.line.replace(/^[✓ℹ⚠✗]\s*/, "")}${line} · ${why}` } : { ...c, line: `${c.line}${line} · ${why}` };
}
/** sestava údaje svých dílů do STEP nenese – ať se to nezamlčí */
export function asmPmiNote(doc: CadDoc): string {
  const has = (d: CadDoc, k: number): boolean => k < 8 && (d.components ?? []).some((c) => (c.source.kind === "asm" ? has(c.source.doc, k + 1) : c.source.kind === "part" && !!c.source.doc.functional?.length));
  return doc.kind === "assembly" && has(doc, 0) ? ` · ${tr("tolerance dílů soubor sestavy nenese – pro ně exportujte STEP dílu")}` : "";
}
/** název formátu podle hlavičky souboru: s tolerancemi AP242, jinak AP214 */
export const stepLabel = (bytes: Uint8Array): string => (new TextDecoder("latin1").decode(bytes.subarray(0, 4096)).includes("AP242_") ? "STEP AP242" : "STEP AP214");
