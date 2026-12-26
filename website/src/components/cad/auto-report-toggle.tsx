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
  const [lockNote, setLockNote] = useState<string | null>(null);
  return (
    <div data-auto-report-toggle>
      <Toggle
        label={tr("Automaticky hlásit chyby MNCADu (bez tajemství a kontaktů)")}
        hint={`${tr("Při ✗, ⚠, STOP a pádu odešle verzi, kód a příkaz bez názvů a řetězců – žádné soubory, geometrii ani názvy. Platí hned.")} ${rep.statusLine()}`}
        checked={on}
        onChange={(v) => {
          // kolo 7 (guard2): během zakázky vypnutí neplatí – zařadí se jako kit.report-disabled
          const applied = rep.setEnabled(v);
          setOn(applied ? v : rep.enabled);
          setLockNote(applied ? null : tr("⚠ kit.report-disabled: během zakázky {0} automatické hlášení vypnout nejde – pokus je ve frontě hlášení.", rep.locked?.job ?? "-"));
        }}
      />
      {lockNote && (
        <p data-auto-report-locked className="mt-1 text-xs text-amber-600 dark:text-amber-400">
          {lockNote}
        </p>
      )}
    </div>
  );
}
