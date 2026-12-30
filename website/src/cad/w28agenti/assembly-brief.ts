/**
 * Sestava proti zadání (vlna 28, AG28-01). Geometrii zadání (`geomFindings`) porovnává `předat` jen u dílu; u sestavy tak
 * „deska 80 × 60 × 12“ s modelem tloušťky 14 dala HOTOVO. Tady: rozměr, který zadání výslovně uvádí a který se v žádném
 * příkazu zakázky neobjevil, je bod K POTVRZENÍ (ne NESHODA – výšku mohl agent složit ze dvou těles).
 *
 * Zakázka s díly ze souborů (otevřít / STEP) rozměry v příkazech nemá – tam se nic netvrdí. Čistá funkce bez jádra.
 */
import { tr } from "../i18n";
import { briefFacts } from "../w25a21/brief-facts";
import type { GeomFinding } from "../w25a21/brief-geom";

const HEAD = /^\s*(?:zadání|zadani|brief|aufgabe|výkres|vykres|drawing|zeichnung|předat|predat|deliver|übergeben|zakázka|zakazka|job|auftrag|nový|nová|new|neue?s?|název|name)(?=\s|$)/iu;
const FROM_FILE = /^\s*(?:otevřít|otevrit|open|öffnen|import\w*)\s/iu;
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const SIGN = { dia: "Ø", rad: "R", thread: "M" } as const;

export function assemblyFindings(briefs: readonly string[], lines: readonly string[]): GeomFinding[] {
  if (!briefs.length || lines.some((l) => FROM_FILE.test(l))) return [];
  const used = lines.filter((l) => !HEAD.test(l)).flatMap((l) => [...l.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", "."))));
  if (!used.length) return [];
  const has = (v: number) => used.some((u) => Math.abs(u - v) <= 0.011 || Math.abs(2 * u - v) <= 0.011 || Math.abs(u - 2 * v) <= 0.011);
  const miss = briefFacts(briefs).toks.filter((t) => t.role in { len: 1, dia: 1, rad: 1, thread: 1 } && t.v > 0 && !has(t.v));
  const names = [...new Set(miss.map((t) => `${t.role in SIGN ? SIGN[t.role as keyof typeof SIGN] : ""}${fmt(t.v)}`))];
  return names.length ? [{ kind: "added", text: tr("rozměry zadání {0} se v žádném dílu sestavy neobjevily", names.join(", ")) }] : [];
}
