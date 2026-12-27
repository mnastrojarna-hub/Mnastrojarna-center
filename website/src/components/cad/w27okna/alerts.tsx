"use client";
/**
 * Chyby a varování v okně, které je právě sbalené (telefon: nízké okno nebo list za jiným, počítač: panel v hlavičce), nesmí
 * zmizet. Hlášení v obsahu nesou `data-vystraha="chyba|pozor"` (nebo role="alert"); hlavička a záložka podle nich ukážou značku.
 */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";

export type AlertLevel = "chyba" | "pozor" | null;
export const ALERT = '[data-vystraha], [role="alert"]';

const levelOf = (el: HTMLElement): AlertLevel => {
  const all = [...el.querySelectorAll(ALERT)].filter((x) => x.textContent?.trim());
  return all.length ? (all.some((x) => x.getAttribute("data-vystraha") !== "pozor") ? "chyba" : "pozor") : null;
};

export function useAlerts(get: () => HTMLElement | null, off = false): AlertLevel {
  const [level, setLevel] = useState<AlertLevel>(null);
  useEffect(() => {
    const el = get();
    if (!el || off) return setLevel(null);
    let raf = 0;
    const read = () => {
      raf = 0;
      setLevel(levelOf(el));
    };
    const mo = new MutationObserver(() => (raf ||= requestAnimationFrame(read)));
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-vystraha", "role"] });
    read();
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off]);
  return level;
}

export function AlertMark({ level }: { level: AlertLevel }) {
  if (!level) return null;
  const t = level === "chyba" ? tr("V okně je chyba") : tr("V okně je upozornění");
  return (
    <span data-okno-znacka={level} role="img" aria-label={t} title={t} className="cad-znacka">
      !
    </span>
  );
}
