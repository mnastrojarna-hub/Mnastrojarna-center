/**
 * MAT-O2 (vlna 25, kolo 2): celkový úhel kruhového pole ve formuláři – stejná pravidla jako text `pole kruhové N úhel A`.
 * Záporný úhel = opačný smysl otáčení (od vlny 25 v jádře, feat/pattern.ts). Nula ani |úhel| > 360° nedávají smysl.
 */
import { tr } from "./i18n";

/** chyba pole „Celkový úhel“ (null = platné) */
export function circularAngleError(v: number): string | null {
  if (!Number.isFinite(v)) return tr("úhel musí být číslo");
  if (v === 0) return tr("úhel nesmí být 0 – záporný = opačný smysl otáčení");
  if (Math.abs(v) > 360) return tr("úhel musí být mezi −360° a 360°");
  return null;
}
