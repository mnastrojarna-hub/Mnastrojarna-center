/** Nové pole řádků, nebo předchozí, když jsou všechny řádky stejné (stejný objekt nebo stejné hodnoty položek). */
export function sameRows<T extends object>(prev: T[], next: T[]): T[] {
  if (prev.length !== next.length) return next;
  return next.every((x, i) => same(prev[i], x)) ? prev : next;
}
function same(a: object, b: object): boolean {
  if (a === b) return true;
  const ka = Object.keys(a) as (keyof typeof a)[];
  return ka.length === Object.keys(b).length && ka.every((k) => k in b && Object.is(a[k], b[k]));
}
