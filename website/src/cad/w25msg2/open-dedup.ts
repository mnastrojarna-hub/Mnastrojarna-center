/**
 * Vlna 25 kolo 10 (stopa msg2, cizí agent T04-2): ⚠ běhu, jehož obsah už předání převzalo jiným uvozením, se ve zprávě
 * nepočítá podruhé. Příklad: ⚠ drawing.overlap „překryv na listu List 1: 1 překryvů – text × rám 1; …“ a bod brány předání
 * „překryvy na listu: 1 překryvů – text × rám 1; …“ – dřív dva body (protokol open=4, J open=5, překryv ve zprávě dvakrát).
 * Shoda = text za prvním „: “ (bez uvození, aspoň 24 znaků) je obsažen v bodu předání.
 */
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

export function coveredByOpen(text: string, open: readonly string[]): boolean {
  const t = norm(text);
  const i = t.indexOf(": ");
  const body = i >= 0 ? t.slice(i + 2) : "";
  if (body.length < 24) return false;
  return open.some((x) => norm(x).includes(body));
}
