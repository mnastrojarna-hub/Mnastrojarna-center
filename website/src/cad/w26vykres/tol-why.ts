/**
 * Vlna 26 (N22-06): doložená výjimka z R10. Číselná tolerance (Ø5,4 ±0,005) nebo nepřednostní pole (m6) je u střihových nástrojů
 * správně – průstřih, vedení, uložení nakupovaného dílu. Důvod se zapíše ke kótě (`výkres tolerance Ø5,4 ±0,005 důvod "průstřih"`),
 * kontrola ho ukáže jako ℹ a dál kótu nehlásí jako vadu. Prázdný důvod výjimku nedá.
 */
import { tr } from "../i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const WHY_W = new Set(["duvod", "vyjimka", "reason", "because", "grund", "ausnahme"]);

/** oddělí `důvod "…"` z konce příkazu tolerance */
export function splitWhy(tokens: readonly string[]): { rest: string[]; why?: string } {
  const i = tokens.findIndex((t) => WHY_W.has(fold(t.replace(/[=:].*$/, ""))));
  if (i < 0) return { rest: [...tokens] };
  const why = [tokens[i].replace(/^[^=:]*[=:]?/, ""), ...tokens.slice(i + 1)].join(" ").trim().replace(/^"|"$/g, "").trim();
  if (why.length < 3) throw new Error(tr("důvod výjimky tolerance je prázdný – napište, proč číselná tolerance platí: výkres tolerance Ø5,4 ±0,005 důvod \"průstřih 0,05 na stranu\""));
  return { rest: tokens.slice(0, i), why };
}
export const whyText = (w: string): string => tr("doložená výjimka z R10 – {0}", w);
