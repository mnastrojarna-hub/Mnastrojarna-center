/**
 * Vlna 25 kolo 18 (pravda, AG1-05): kontext pole razítka místo shody vzoru.
 *
 * Falešné zákazy z fronty: „C01“ v názvu bráno jako materiál (C + číslice je ocel jen jako C10…C100 – „C01“ je pořadové
 * označení dílu) a „Ø14/10“ v názvu bráno jako číslo listu „…/2“ (díl poznámek k jinému dílu). Číslo listu je „i/n“
 * s i ≤ n, bez značky průměru a bez desetinného čísla před lomítkem; „Ø14/10“, „14/10“ (vnější / vnitřní průměr),
 * „M8/20“ jsou rozměr.
 */

/** název končí číslem listu „…/n“ (ne rozměrem „Ø14/10“) */
export function endsWithSheetNumber(t: string): boolean {
  const m = /(?:^|[^\d.,Ø⌀øM])(\d{1,3})?\s*\/\s*(\d{1,3})\s*$/u.exec(t.trim());
  if (!m) return false;
  if (m[1] === undefined) return true; // „Deska /2“
  const i = Number(m[1]);
  const n = Number(m[2]);
  return i >= 1 && i <= n;
}
