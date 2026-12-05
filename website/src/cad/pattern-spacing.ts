/**
 * Lineární pole: přepnutí „Vzdálenost zadaná jako“ (Krok mezi kusy ↔ Celková délka) převede hodnotu, aby pole zůstalo
 * stejné (VER4-ux-U6 / REG4-3-4, vlna 24 kolo 6): 5 kusů s roztečí 20 = celková délka 80, ne 20 (dřív se jen přejmenovalo pole
 * a z rozteče 20 se potichu stala celková délka 20 = rozteč 5). Stavba čte hodnotu v cad/feat/pattern.ts (linearInstances).
 */
export type SpacingMode = "step" | "total";
type LinearSpacing = { count: number; spacing: number; count2?: number; spacing2?: number; spacingMode?: SpacingMode };

const conv = (v: number, n: number, to: SpacingMode) => (n > 1 ? (to === "total" ? v * (n - 1) : v / (n - 1)) : v);
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** změna prvku pro nový režim vzdálenosti – stejné polohy kusů před i po přepnutí */
export function spacingModePatch(f: LinearSpacing, to: SpacingMode): { spacingMode: SpacingMode; spacing?: number; spacing2?: number } {
  const from: SpacingMode = f.spacingMode ?? "step";
  if (from === to) return { spacingMode: to };
  const n1 = Math.max(1, Math.round(f.count));
  const n2 = Math.max(1, Math.round(f.count2 ?? 1));
  const out: { spacingMode: SpacingMode; spacing?: number; spacing2?: number } = { spacingMode: to, spacing: r6(conv(f.spacing, n1, to)) };
  // směr 2 bez vlastní hodnoty bere hodnotu směru 1 – po převodu ji zapsat zvlášť (jinak by převzal převedenou hodnotu směru 1)
  if (n2 > 1) out.spacing2 = r6(conv(f.spacing2 ?? f.spacing, n2, to));
  return out;
}
