"use client";
/**
 * Přepínač automatického hlášení chyb v okně Nastavení (vlna 25 hl – HL-2). Platí hned (jako `nahlásit vyp|zap` v konzoli)
 * a zůstane uložený v prohlížeči; stav, odesláno a fronta neodeslaných jsou v nápovědě přepínače.
 */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { browserReporter } from "./auto-report-browser";
import { Toggle } from "./ui";

export function AutoReportToggle() {
  const rep = browserReporter();
  const [on, setOn] = useState(rep.enabled);
  return (
    <div data-auto-report-toggle>
      <Toggle
        label={tr("Automaticky hlásit chyby MNCADu (anonymizovaně)")}
        hint={`${tr("Při ✗, ⚠, STOP a pádu odešle verzi, kód a příkaz bez názvů a řetězců – žádné soubory, geometrii ani názvy. Platí hned.")} ${rep.statusLine()}`}
        checked={on}
        onChange={(v) => {
          rep.setEnabled(v);
          setOn(v);
        }}
      />
    </div>
  );
}
