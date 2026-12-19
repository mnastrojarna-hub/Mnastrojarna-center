/**
 * Vlna 25 kolo 17 (stopa verd, AG17-08 – průzkum agenta kola 17): PROVEDENÝ DOPLNĚK ZADÁNÍ = ZÁMĚRNÁ ZMĚNA V SOUHRNU I V REVIZI.
 *
 * Doplněk „Středový otvor zvětšit z Ø40 na Ø42 H7“ správně provedený skončil HOTOVO, ale souhrn protokolu „ZMĚNA 0“ vedle
 * oddílu „Změny zadání (1)“ a razítko nového PDF „Rev. –“ stejně jako původní výkres Ø40 – dva různé výkresy pod stejnou
 * revizí (plán 4d.1: záměrná změna má stav ZÁMĚRNÁ ZMĚNA v protokolu i v revizi výkresu).
 *
 *  - Souhrn: ZMĚNA = větší z počtu kót se zdrojem „změna“ (`kóta aN změna …`) a počtu provedených změn zadání (doplněk,
 *    který něco mění, a pozdější zadání, které přepsalo hodnoty) – tatáž změna zapsaná oběma cestami se nepočítá dvakrát.
 *  - Revize: když předání není BLOKOVÁNO a zakázka má provedený doplněk zadání, každý výrobní list, který není vydaný
 *    z nynější revize modelu, se vydá jako další revize (A, B …) s popisem „doplněk zadání č. N: …“ (doc-outputs.ts
 *    issueSheet – stejná cesta jako `výkres vydat`). List už vydaný z nynějšího modelu zůstane beze změny.
 * Čisté funkce.
 */
import { tr } from "../i18n";
import { issueSheet, modelId, sameModel } from "../doc-outputs";
import { isControlSheet } from "../reference/print";
import type { CadDoc } from "../types";

export type AmendSummary = { n: number; notes: string[] };

/** provedené změny zadání: doplňky, které něco mění (`diff` = w25a21g/brief-diff changeDiff), a pozdější přepisy zadání */
export function amendSummary(amends: readonly { text: string; before: string[] }[], diff: (before: string[], text: string) => string[], rewrites: number): AmendSummary {
  const notes: string[] = [];
  amends.forEach((a, i) => {
    const ch = diff(a.before, a.text);
    if (ch.length) notes.push(tr("doplněk zadání č. {0}: {1}", i + 1, ch.join("; ")));
  });
  return { n: notes.length + rewrites, notes };
}

/** ZMĚNA souhrnu: kóty „změna“ a provedené změny zadání (tatáž změna oběma cestami jen jednou) */
export const changeCount = (dimChanges: number, sum: AmendSummary | undefined): number => Math.max(dimChanges, sum?.n ?? 0);

/**
 * vydá výrobní listy nevydané z nynějšího modelu jako další revizi s popisem doplňku; null = nic (bez doplňku, nebo vše vydané)
 */
export function amendRevision(doc: CadDoc, sum: AmendSummary | undefined, at: string): { doc: CadDoc; lines: string[] } | null {
  if (!sum?.notes.length || doc.kind === "draft" || !doc.drawings?.length) return null;
  const id = modelId(doc);
  const note = sum.notes.join(" · ").replace(/["„“”]/g, "").slice(0, 160);
  const drawings = [...doc.drawings];
  const lines: string[] = [];
  drawings.forEach((s, i) => {
    if (isControlSheet(doc, s) || (s.issued && sameModel(s.issued, id))) return;
    try {
      const r = issueSheet(doc, s, { note, at });
      if (r.unchanged) return;
      drawings[i] = r.sheet;
      lines.push(tr("Revize výkresu: list „{0}“ vydán jako rev. {1} – {2} (ZÁMĚRNÁ ZMĚNA podle doplňku zadání)", s.name, r.rev, note));
    } catch (e) {
      lines.push(tr("Revize výkresu: list „{0}“ – novou revizi nešlo vydat ({1}); výkres vydat …", s.name, e instanceof Error ? e.message : String(e)));
    }
  });
  return lines.length ? { doc: { ...doc, drawings }, lines } : null;
}
