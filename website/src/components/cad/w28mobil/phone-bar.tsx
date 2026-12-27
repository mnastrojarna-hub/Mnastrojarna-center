"use client";
/**
 * Telefon: pás nástrojů nesmí brát místo modelu. Při otevřeném formuláři prvku se schová sám, jinak ho schová šipka na konci
 * řádku karet (volba se pamatuje). Klepnutí na kartu ho kdykoliv ukáže; po výběru příkazu se zase schová. Na počítači beze změny.
 */
import { useCallback, useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";

const KEY = "mncad.w28.pas";

export type PhoneBar = { /** pás s příkazy je vidět */ shown: boolean; /** řádek souborů a výstupů je vidět */ files: boolean; show: () => void; toggle: () => void; /** spustil se příkaz */ used: () => void };

/** `form` = otevřený formulář prvku; `at` = co se právě upravuje (změna dočasně ukázaný pás schová) */
export function usePhoneBar(narrow: boolean, form: boolean, at: string): PhoneBar {
  const [off, setOff] = useState(false);
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    try {
      setOff(localStorage.getItem(KEY) === "0");
    } catch {
      /* bez úložiště začíná pás ukázaný */
    }
  }, []);
  useEffect(() => setPeek(false), [at]);
  const shown = !narrow || peek || !(off || form);
  const show = useCallback(() => setPeek(true), []);
  const used = useCallback(() => setPeek(false), []);
  const toggle = () => {
    if (!shown && form) return setPeek(true);
    if (!shown || !(peek && (off || form))) {
      setOff(shown);
      try {
        localStorage.setItem(KEY, shown ? "0" : "1");
      } catch {
        /* volba platí jen do zavření */
      }
    }
    setPeek(false);
  };
  return { shown, files: !narrow || !(off || form), show, toggle, used };
}

/** šipka na konci řádku karet – drží u pravého kraje i při posunutých kartách */
export function BarToggle({ bar }: { bar: PhoneBar }) {
  const what = bar.shown ? tr("Skrýt nástroje – víc místa na model") : tr("Ukázat nástroje");
  return (
    <button type="button" data-pas-skryt aria-expanded={bar.shown} title={what} aria-label={what} onClick={bar.toggle} className="sticky right-0 z-10 grid w-11 shrink-0 place-items-center border-b border-l border-[#d5dbe2] bg-[#dfe5eb] text-[#26303b] shadow-[-6px_0_8px_-6px_rgba(15,23,42,.35)] sm:hidden">
      <CadIcon name="chevronDown" className={cn("h-6 w-6", bar.shown && "rotate-180")} />
    </button>
  );
}
