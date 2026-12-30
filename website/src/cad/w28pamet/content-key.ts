import { hashPair } from "../assembly";

/**
 * Krátký klíč obsahu pro mezipaměti (VE28-13): zadání velké sestavy má jako text 33 MB a mezipaměť listů držela šestnáct takových
 * klíčů – půl gigabajtu jen na porovnávání. Stejný otisk jako `sourceKey` (dvojice 32 bitů a délka).
 */
export const contentKey = (v: unknown): string => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  const [a, b] = hashPair(s);
  return `${a.toString(36)}.${b.toString(36)}.${s.length}`;
};
