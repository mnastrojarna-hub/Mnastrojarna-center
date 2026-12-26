/**
 * Vlna 25 kolo 7 (A21, stopa a21d – bod 4): verdikt pro nejednoznačnou změnu bez Ø („místo 40 bude 42“, kde 40 je tloušťka
 * i poloha díry). Zkusí se každý výklad (change-resolve.ts); platí ten s nejméně NESHODAMI (pak s nejméně doplněnými).
 * Protože výklad zvolil MNCAD, ne uživatel, přidá se vždy „doplněno“ s otázkou → K POTVRZENÍ (nikdy HOTOVO, ale ani
 * falešné BLOKOVÁNO, když model odpovídá některému výkladu). Model, který neodpovídá žádnému výkladu, je dál NESHODA.
 */
import { tr } from "../i18n";
import type { BriefFacts } from "../w25a21/brief-facts";
import type { GeomFinding } from "../w25a21/brief-geom";

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

export function bestVariant(facts: BriefFacts, run: (f: BriefFacts) => GeomFinding[]): GeomFinding[] {
  const vs = facts.variants ?? [facts];
  let best: GeomFinding[] | null = null;
  const score = (g: GeomFinding[]) => [g.filter((x) => x.kind === "mismatch").length, g.length];
  for (const v of vs) {
    const g = run(v);
    if (!best) best = g;
    else {
      const [a, b] = score(g);
      const [c, d] = score(best);
      if (a < c || (a === c && b < d)) best = g;
    }
  }
  const q = (facts.ambiguous ?? []).map((a) => tr("změna {0} → {1} neuvádí, kterého rozměru se týká ({2}) – MNCAD zvolil výklad podle modelu, potvrď ho u uživatele (R23)", fmt(a.from), fmt(a.to), a.options.join(" / ")));
  // kolo 8 (a21e): čísla bez jednotky v zadání s jednotkami – výklad zvolil MNCAD podle modelu, potvrdí uživatel
  const u = (facts.unitQ ?? []).map((x) => tr("čísla bez jednotky v zadání s jednotkou {0} ({1}) – mm, nebo {0}? MNCAD zvolil výklad podle modelu, potvrď ho u uživatele (R23)", x.unit, x.nums.join(", ")));
  return [...(best ?? []), ...[...q, ...u].map((text) => ({ kind: "added" as const, text }))];
}
