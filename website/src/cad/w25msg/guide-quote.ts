/**
 * Vlna 25 kolo 9 (stopa msg, ověření kola 8 P3): text kapitol návodu v odpovědi `zakázka začít` / `mncad start` / MCP
 * `start` je citace – žádný jeho řádek nesmí začínat značkou protokolu (✗ ⚠ ℹ ✓ = J P Σ MNCAD/1 ?), jinak ho filtr agenta
 * přečte jako skutečnou chybu běhu (dřív řádek „✗ `job.active`; …“ ze zalomeného odstavce). Takové řádky dostanou odsazení.
 */
const MARKER = /^(?:✗|⚠|ℹ|✓|Σ|= |J |P |\? |MNCAD\/1\b)/u;

/** řádek citace, který začíná značkou protokolu, se odsadí dvěma mezerami */
export function quoteGuideText(text: string): string {
  return text
    .split("\n")
    .map((l) => (MARKER.test(l) ? `  ${l}` : l))
    .join("\n");
}

/** začíná řádek značkou protokolu? */
export const startsWithMarker = (l: string): boolean => MARKER.test(l);
