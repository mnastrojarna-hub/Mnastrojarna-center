/**
 * Jádro se začne stahovat hned, jak je program stránky na místě (VE28-11) – ne až po vykreslení rozhraní. Musí to být
 * PRVNÍ import v cad-app.tsx: moduly se spouštějí v pořadí importů a než se spustí a vykreslí zbytek, uběhne na slabším stroji
 * i přes vteřinu, kdy linka nic nestahuje. Stejný požadavek pak pošle aplikace znovu a ta řeší chyby (okno, opakování).
 */
import { cad } from "../client";
import { getLang } from "../i18n";
import { quiet } from "../w28hlaseni/quiet";

if (typeof window !== "undefined" && typeof Worker !== "undefined") {
  void cad.setLang(getLang()).catch((bug0) => quiet(bug0, "warm-start.lang", undefined));
  void cad.init().catch((bug0) => quiet(bug0, "warm-start.init", undefined)); // stejnou chybu dostane a ukáže aplikace (cad-app startCore)
}
