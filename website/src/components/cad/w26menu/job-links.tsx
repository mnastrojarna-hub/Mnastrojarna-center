"use client";
/** Vlna 26, AU26-06: odkazy z okna výkresu do panelu Zakázka a předání (zdroje kót, ověření výstupu, předání). */
import { UI } from "@/cad/w26menu/gui-advice-job";
import { openJobPanel, type JobTab } from "./store";

const LINKS: { tab: JobTab; label: () => string }[] = [
  { tab: "dims", label: UI.sources },
  { tab: "checks", label: UI.checks },
  { tab: "handover", label: UI.handover },
];
export function JobLinks() {
  return (
    <div className="mt-1 grid grid-cols-3 gap-1">
      {LINKS.map((x) => (
        <button key={x.tab} type="button" data-job-link={x.tab} onClick={() => openJobPanel(x.tab)} className="min-h-[30px] rounded-md border border-[#cfd6de] bg-white px-1.5 py-1 text-[11.5px] hover:bg-[#f3f6f9]">
          {x.label()}
        </button>
      ))}
    </div>
  );
}
