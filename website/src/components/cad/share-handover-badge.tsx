"use client";
/**
 * Stav předání ve sdílecím pruhu (vlna 25 a15b, A21): odkaz na výkres K POTVRZENÍ (kóty „?“ – odhad / dodá zákazník)
 * nebo BLOKOVÁNO se příjemci nikdy neukáže jako hotový. Stav počítá cad/share-handover.ts z dokumentu v odkazu.
 */
import { tr } from "@/cad/i18n";
import { sharedHandoverText, type SharedHandover } from "@/cad/share-handover";

export function ShareHandoverBadge({ h }: { h?: SharedHandover | null }) {
  if (!h) return null;
  const tone = h.state === "hotovo" ? "border-[#b7dfc3] bg-[#effaf2] text-[#1e6b3a]" : h.state === "k-potvrzeni" ? "border-[#f0d38a] bg-[#fff8e6] text-[#7a5600]" : "border-[#f3c6c2] bg-[#fff1f0] text-[#a3231b]";
  return (
    <span role="note" data-handover={h.state} title={sharedHandoverText(h)} className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-semibold ${tone}`}>
      {h.state === "k-potvrzeni" ? tr("K POTVRZENÍ · {0}× „?“", h.pending) : h.state === "hotovo" ? tr("HOTOVO") : tr("BLOKOVÁNO")}
    </span>
  );
}
