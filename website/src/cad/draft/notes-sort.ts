/**
 * Vlna 25 (A14): nálezy pravidel textu 2D výkresu utříděné po skupinách. Načtený list s desítkami ⚠ dřív dal jen počet a
 * „První: …“ (pořadí entit v souboru) – kdo list opravuje, nevěděl, kolik je v razítku, v kótách a ve volném textu.
 * Pořadí: limity celého výkresu → razítko → volný text → odkazy → kóty → drsnost → GD&T; v každé skupině údaj razítka před
 * stylem a pak abecedně. Stejný text z opakovaných vložení bloku = jeden řádek „×N“.
 */
import { tr } from "../i18n";
import type { DraftNotesFinding } from "./agent-notes";

type Kind = NonNullable<DraftNotesFinding["kind"]> | "limit";
const ORDER: Kind[] = ["limit", "attr", "free", "leader", "dim", "surf", "gdt"];
const CODE_ORDER: DraftNotesFinding["code"][] = ["drawing.notes-limit", "drawing.leaders-limit", "drawing.note-title-data", "drawing.note-style"];

const kindOf = (f: DraftNotesFinding): Kind => (f.count !== undefined ? "limit" : (f.kind ?? "free"));
export const kindLabel = (k: Kind): string =>
  ({ limit: tr("limit výkresu"), attr: tr("razítko"), free: tr("volný text"), leader: tr("odkazy"), dim: tr("kóty"), surf: tr("drsnost"), gdt: tr("GD&T") })[k];
const codeLabel = (c: DraftNotesFinding["code"]): string =>
  c === "drawing.note-title-data" ? tr("údaj razítka") : c === "drawing.note-style" ? tr("styl") : c === "drawing.leaders-limit" ? tr("počet odkazů") : tr("počet řádků");

export type SortedFinding = DraftNotesFinding & { group: Kind; times: number };

/** utříděné nálezy (skupina, kód, text) se sloučením stejných textů */
export function sortDraftFindings(list: readonly DraftNotesFinding[]): SortedFinding[] {
  const merged = new Map<string, SortedFinding>();
  for (const f of list) {
    const g = kindOf(f);
    const k = `${g}|${f.code}|${f.by}|${f.text}`;
    const m = merged.get(k);
    if (m) m.times++;
    else merged.set(k, { ...f, group: g, times: 1 });
  }
  return [...merged.values()].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || CODE_ORDER.indexOf(a.code) - CODE_ORDER.indexOf(b.code) || a.text.localeCompare(b.text, "cs"));
}

/** souhrn po skupinách: „razítko 6 (údaj razítka 4, styl 2) · kóty 3 (styl 3)“ – skupiny v pevném pořadí */
export function draftFindingsSummary(list: readonly DraftNotesFinding[]): string {
  const by = new Map<Kind, Map<DraftNotesFinding["code"], number>>();
  for (const f of list) {
    const g = kindOf(f);
    const m = by.get(g) ?? new Map();
    m.set(f.code, (m.get(f.code) ?? 0) + 1);
    by.set(g, m);
  }
  return ORDER.filter((g) => by.has(g))
    .map((g) => {
      const m = by.get(g)!;
      const n = [...m.values()].reduce((a, b) => a + b, 0);
      const parts = CODE_ORDER.filter((c) => m.has(c)).map((c) => `${codeLabel(c)} ${m.get(c)}`);
      return g === "limit" ? `${kindLabel(g)} ${n}` : `${kindLabel(g)} ${n} (${parts.join(", ")})`;
    })
    .join(" · ");
}

/** řádky do `2d stav`: každý nález jednou, utříděný, nejvýš `max` (zbytek počtem) */
export function draftFindingsLines(list: readonly DraftNotesFinding[], max = 30): string[] {
  const s = sortDraftFindings(list);
  if (!s.length) return [];
  // výpis stavu nesmí začínat ✗ / ⚠ – řádek by se počítal jako další hláška běhu; původ je v závorce
  const src = (f: SortedFinding) => (f.by === "agent" ? tr("agent") : f.by === "loaded" ? tr("ze souboru") : tr("člověk"));
  const out = s.slice(0, max).map((f) => `  · [${kindLabel(f.group)}, ${src(f)}] ${f.text}${f.times > 1 ? ` (×${f.times})` : ""}`);
  if (s.length > max) out.push(tr("  … a dalších {0}", s.length - max));
  return [tr("Nálezy textu ({0}) po skupinách: {1}", list.length, draftFindingsSummary(list)), ...out];
}

/** text ⚠ drawing.notes-loaded 2D výkresu: počet, souhrn po skupinách a první nález v utříděném pořadí */
export function loadedDraftText(loaded: readonly DraftNotesFinding[]): string {
  const first = sortDraftFindings(loaded)[0];
  return tr("text 2D výkresu ze souboru otevřeného z disku porušuje pravidla pro agenty ({0} nálezů: {1}) – agent ho nezměnil, export je povolen; seznam po skupinách: 2d stav. První: {2}", loaded.length, draftFindingsSummary(loaded), first?.text ?? "");
}
