/**
 * Kolo 18 (fronta, NS18-06): výslovné číslo normy v dotazu knihovny („ISO 4026 M8x10“, „DIN 912 M8x30“) rozhoduje.
 * Dřív vyhrála rodina, jejíž parser dal stejné skóre jen za závit a délku (ISO 4026 → ISO 4762 bez varování). Rodina, která
 * normu uvádí ve `standards`, dostane přednost; rodina, která uvádí jiné normy a tuto ne, se potlačí.
 */
import { norm } from "../library/parse-util";

/** normy v (normalizovaném) dotazu: „iso 4026“, „din 912“, „en 10025“, „csn 02 1143“ → „iso 4026“ … */
export function stdTokens(q: string): string[] {
  const out: string[] = [];
  for (const m of q.matchAll(/(?:^|[^a-z])(iso|din|en|csn)\s?(\d{2,5}(?: \d{3,4})?)(?!\d)/g)) out.push(`${m[1]} ${m[2]}`);
  return out;
}

/** upravené skóre rodiny podle shody norem (beze změny, když dotaz normu nemá) */
export function stdAdjust(q: string, standards: readonly string[], score: number, toks = stdTokens(q)): number {
  if (!toks.length || score <= 0) return score;
  const own = standards.map((s) => norm(s).replace(/-/g, " "));
  if (toks.some((t) => own.some((s) => s === t || s.startsWith(`${t} `) || s.startsWith(`${t}-`)))) return Math.min(1, Math.max(score, 0.6) + 0.3);
  // rodina s vlastními normami téhož systému (ISO/DIN…), ale ne touto: jiná součást
  return own.some((s) => toks.some((t) => s.split(" ")[0] === t.split(" ")[0])) ? score * 0.5 : score;
}
