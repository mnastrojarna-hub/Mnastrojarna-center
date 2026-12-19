/**
 * Vlna 25 kolo 13 (A21, stopa a21j – cizí agent, T02): zástupná hodnota kóty, kterou doplní zákazník (`kóta aN doplní
 * zákazník`) nebo je odhadem (`kóta aN odhad`), nese s sebou i polohu, která z ní plyne. Zástupná hloubka kapsy 5 v desce 10
 * staví odebraný kvádr se středem v 10 − 5/2 = 7,5 – to není „doplněno agentem“, ale důsledek kóty „?“, kterou potvrdí
 * zákazník (předání je kvůli ní K POTVRZENÍ tak jako tak). Odvozují se jen polohy L − v/2, L − v a v/2 od čísel L zadání.
 */
import type { DimRow, DimSrcEntry } from "../dim-source";

/** hodnota z textu kóty v okamžiku zápisu („↧5?“, „Ø45?“) – zástupná kóta zákazníka hodnotu jinak nenese */
const labelNum = (l?: string): number | undefined => {
  const m = /(\d+(?:[.,]\d+)?)\s*\?/.exec(l ?? "");
  return m ? Number(m[1].replace(",", ".")) : undefined;
};
const NUM = /(?<![\d.,])\d+(?:[.,]\d+)?(?![\d])/g;

export function placeholderDerived(entries: readonly DimSrcEntry[], rows: readonly DimRow[], briefs: readonly string[]): number[] {
  const ph = (s: unknown) => s === "customer" || s === "estimate";
  const vs = [...new Set([
    ...entries.flatMap((e) => (ph(e.src) && !e.part ? [e.value ?? labelNum(e.label)].filter((x): x is number => typeof x === "number" && x > 0) : [])),
    ...rows.flatMap((r) => (ph(r.src) && typeof r.value === "number" && r.value > 0 ? [r.value] : [])),
  ])];
  if (!vs.length) return [];
  const ls = [...new Set(briefs.flatMap((t) => (t.match(NUM) ?? []).map((x) => Number(x.replace(",", ".")))))].filter((x) => x > 0);
  const out: number[] = [];
  for (const v of vs) {
    out.push(v / 2);
    for (const l of ls) if (l > v) out.push(l - v / 2, l - v);
  }
  return out;
}
