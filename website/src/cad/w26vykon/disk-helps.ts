/**
 * Zrychlí uložení na disk příští otevření? (vlna 27, VS27-02) Z disku se berou spočítané sítě RŮZNÝCH dílů. Má-li sestava jen pár
 * drobných dílů v tisících kusů, není co ušetřit: 30 000 šroubů (2 různé díly) 11,9 s bez uložení, 11,7 s z disku. 3 000 různých dílů 63 → 11 s.
 */
import type { BuildResult } from "../types";

export const HELP_PARTS = 20;
export const HELP_TRIS = 200_000;

export function diskHelps(keys: string[], resultOf: (key: string) => BuildResult | null | undefined): boolean {
  if (keys.length >= HELP_PARTS) return true;
  return keys.reduce((s, k) => s + (resultOf(k)?.mesh?.triangles.length ?? 0) / 3, 0) >= HELP_TRIS;
}
