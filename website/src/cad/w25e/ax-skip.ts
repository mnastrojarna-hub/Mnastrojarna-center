import type { DimCompleteResult } from "../dim-complete";

/** rozměr kvádru, který Chytré kóty vynechaly („kótujte ručně“): prvek, osa modelu, interval na ose a text hlášení */
export type AxSkip = { featureId: string; axis: 0 | 1 | 2; lo: number; hi: number; text: string };

/**
 * Vlna 25, kolo 5 (T02): rozměr kvádru, který Chytré kóty neumějí okótovat (žádná viditelná hrana v pohledech – typicky hloubka
 * kapsy viditelná jen v řezu), hlásí „kótujte ručně“. Dřív hlášení zůstalo, i když ho uživatel ručně okótoval (kóta v řezu) –
 * list zůstal PRACOVNÍ a předání BLOKOVÁNO. Teď odpadne, když ho kontrola kót (R8) má splněný: položka velikosti kvádru
 * `box:<id>:<osa>`, nebo (kontrola z ploch tělesa) každá plocha kapsy uvnitř dílu na té ose (`brep:plane:<osa>:<souřadnice>`).
 * Kóta s „?“ (doplní zákazník) položku splní – K POTVRZENÍ hlídá R23 zvlášť.
 */
export function axSkipCovered(sk: readonly AxSkip[] | undefined, dc: DimCompleteResult | null): Set<string> {
  const out = new Set<string>();
  if (!dc || !sk?.length) return out;
  const eq = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  for (const s of sk) {
    const box = dc.items.find((x) => x.id === `box:${s.featureId}:${s.axis}`);
    if (box) {
      if (box.status === "ok") out.add(s.text);
      continue;
    }
    const planes = dc.items.filter((x) => x.id.startsWith("brep:plane:") && x.axis === s.axis);
    const span = dc.items.find((x) => x.id === `overall:${s.axis}`)?.span;
    const ends = [s.lo, s.hi].filter((c) => !span || (!eq(c, span[0]) && !eq(c, span[1])));
    if (ends.length && ends.every((c) => planes.some((q) => eq(q.value, c) && q.status === "ok"))) out.add(s.text);
  }
  return out;
}
