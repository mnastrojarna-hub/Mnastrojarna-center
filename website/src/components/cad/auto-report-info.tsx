"use client";
/** Okno Nastavení: hlášení chyb je součást MNCADu a vypnout nejde (majitel 28. 12. 2026) – jen řekne, co odchází a kolik toho čeká. */
import { tr } from "@/cad/i18n";
import { browserReporter } from "./auto-report-browser";

export function AutoReportInfo() {
  return (
    <p data-auto-report-info className="my-1.5 text-[11.5px] leading-snug text-[#6b7785]">
      {tr("Chyby programu hlásí MNCAD sám: verzi, kód a příkaz. Soubory, geometrii, hesla ani kontakty neposílá.")} {browserReporter().statusLine()}
    </p>
  );
}
