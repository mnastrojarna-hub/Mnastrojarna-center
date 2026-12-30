/**
 * Vlna 28 (RZ28-05): kdo smí mít vlastní razítko. Jediné místo rozhodnutí; volá ho výpočet listu, 2D rozvržení, legenda,
 * editor i textové příkazy.
 *
 * - placená verze vypnutá v CRM (nebo vypínač nedostupný): každý, nikde ani slovo o placení;
 * - zapnutá: firma, jejíž platný tarif má `own_sheet` (tarif počítá databáze – po vypršení vrací Zdarma);
 * - přihlášený, o kterém server ještě neodpověděl: jako dosud – výpadek spojení nesmí platícímu změnit výkresy.
 * V CLI a v místním serveru se nikdo nepřihlašuje, vypínač tam není: chová se jako dosud.
 */
import { tr } from "../i18n";
import type { DrawingMeta } from "../drawing";
import { billingSnap, type BillingSnap } from "../w28tarify/api";

export type TitleRight = "own" | "fixed";
export function titleRight(s: Pick<BillingSnap, "on" | "email" | "me"> = billingSnap()): TitleRight {
  if (!s.on) return "own";
  if (!s.email) return "fixed";
  return !s.me || s.me.plan?.own_sheet ? "own" : "fixed";
}

/** údaje listu pro výpočet: bez práva pevné razítko „MCAD software“; dokument se nemění, vlastní razítko v něm zůstává */
export function withTitleRight<M extends Partial<DrawingMeta>>(meta: M, right = titleRight()): M {
  if (right === "own") return meta;
  const { layout: _layout, logo: _logo, ...rest } = meta;
  return { ...rest, fixedTitle: true } as M;
}

/** věta pro editor a protokol, když si firma vlastní razítko nastavit může, ale na výkrese zatím nebude; "" = není co říct */
export const titleRightNote = (right = titleRight()): string => (right === "own" ? "" : tr("Vlastní razítko je součást placeného tarifu. Návrh si můžete připravit a uložit, na výkresech bude do té doby razítko MCAD software."));
/** hláška po použití razítka z okna Vzhled razítka */
export const titleDone = (name?: string): string => (titleRight() === "fixed" ? tr("Návrh razítka je uložený v dokumentu.") + (name ? " " + tr("Šablona „{0}“ uložena.", name) : "") : name ? tr("Vlastní razítko je na výkresu a uložené jako šablona „{0}“.", name) : tr("Vlastní razítko je na výkresu."));
