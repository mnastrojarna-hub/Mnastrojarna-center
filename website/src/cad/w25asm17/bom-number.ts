/**
 * Kolo 17 (asm, S17-05): číslo výkresu patří dílu, ne výskytu. `sestava komponenta "K48" číslo "MN-2"` u jednoho ze dvou
 * výskytů téhož dílu dřív rozdělilo díl v kusovníku na dva řádky („Čep | MN-2 | 1“ a „Čep | | 1“) a ⚠ „Čep (bez čísla)“.
 * Teď číslo dostanou i ostatní výskyty téhož dílu (stejná kopie dílu – geometrie a název zdroje), které měly stejné
 * dřívější číslo; výskyt s jiným vlastním číslem se nemění (záměrně jiná položka) – řekne to protokol.
 */
import { sourceKey } from "../assembly";
import { originName } from "../asm-refresh";
import type { AsmComponent, CadDoc } from "../types";

const samePart = (a: AsmComponent, b: AsmComponent): boolean =>
  a.source.kind === "part" && b.source.kind === "part" && (originName(a) ?? "").toLowerCase() === (originName(b) ?? "").toLowerCase() && sourceKey(a.source) === sourceKey(b.source);

export const refOf = (c: AsmComponent, doc: CadDoc): string => (c.alias ? c.alias : `#${(doc.components ?? []).indexOf(c) + 1}`);

/** číslo `number` i dalším výskytům téhož dílu jako `id`, které měly číslo `prev` → nový dokument, změněné a ponechané výskyty */
export function shareNumber(doc: CadDoc, id: string, prev: string | undefined, number: string | undefined): { doc: CadDoc; shared: string[]; kept: string[] } {
  const comps = doc.components ?? [];
  const c = comps.find((x) => x.id === id);
  if (!c || c.source.kind !== "part") return { doc, shared: [], kept: [] };
  const shared: string[] = [];
  const kept: string[] = [];
  const next = comps.map((x) => {
    if (x.id === id || !samePart(x, c)) return x;
    if ((x.number ?? "") !== (prev ?? "")) {
      if ((x.number ?? "") !== (number ?? "")) kept.push(refOf(x, doc));
      return x;
    }
    shared.push(refOf(x, doc));
    return { ...x, number };
  });
  return { doc: shared.length ? { ...doc, components: next } : doc, shared, kept };
}
