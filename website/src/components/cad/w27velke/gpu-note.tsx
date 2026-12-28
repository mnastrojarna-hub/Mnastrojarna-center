"use client";
/**
 * Jednorázové vysvětlení (vlna 27, P0): prohlížeč nemá přístup ke grafické kartě, MNCAD přešel na rychlé kreslení procesorem.
 * Ukáže se jednou v prohlížeči, jen u velké sestavy na počítači a až nevisí jiná otázka; jeden řádek, návod je na rozkliknutí.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { tr } from "@/cad/i18n";
import { cpuDrawing, onCpuDrawing } from "@/cad/w27cpu/cpu-use";
import { CadIcon } from "../cad-icons";
import { noteBug } from "@/cad/w28hlaseni/quiet";

const KEY = "mncad.gpu-note-v1";
/** menší sestava běží plynule i bez karty – nemá cenu uživatele vyrušovat */
export const NOTE_PARTS = 300;

export function GpuNote({ parts, active }: { parts: number; active: boolean }) {
  const cpu = useSyncExternalStore(onCpuDrawing, cpuDrawing, () => false);
  const [open, setOpen] = useState(false);
  // na telefonu by karta zakryla model a rada o ovladačích tam nepatří
  const want = cpu && active && parts >= NOTE_PARTS && typeof window !== "undefined" && window.innerWidth >= 640;
  useEffect(() => {
    if (!want || open) return;
    try {
      if (localStorage.getItem(KEY)) return;
    } catch (bug0) {
      noteBug(bug0, "gpu-note.GpuNote");
      return; // bez úložiště by vyskakovalo pokaždé
    }
    const t = setInterval(() => {
      if (document.querySelector("[data-cloud-card],[data-slow-card]")) return;
      localStorage.setItem(KEY, "1");
      setOpen(true);
    }, 3000);
    return () => clearInterval(t);
  }, [want, open]);
  if (!open || !cpu) return null;
  return (
    <div data-gpu-note role="status" className="absolute bottom-3 right-3 z-[34] max-h-[calc(100%-24px)] w-[320px] max-w-[calc(100%-24px)] overflow-y-auto rounded-lg border border-[#d5dbe2] bg-white px-3 py-2 text-[12px] leading-relaxed text-[#26303b]">
      <div className="flex items-start gap-2">
        <details data-gpu-help className="min-w-0 flex-1">
          <summary className="cursor-pointer font-medium">{tr("MNCAD kreslí bez grafické karty")}</summary>
          <p className="mt-1 text-[#4a5664]">{tr("Prohlížeč se ke grafické kartě nedostal, proto MNCAD přešel na rychlé kreslení procesorem. S kartou bude otáčení plynulejší a podrobnější.")}</p>
          <p className="mt-2 font-medium">{tr("Jak kartu zapnout")}</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[#4a5664]">
            <li>{tr("Windows: Správce zařízení → Grafické adaptéry. Není některá karta zakázaná nebo s vykřičníkem? Zakázanou povolte, u vykřičníku přeinstalujte ovladač od výrobce počítače.")}</li>
            <li>{tr("Chrome a Edge: Nastavení → Systém → zapněte grafickou (hardwarovou) akceleraci a prohlížeč spusťte znovu.")}</li>
            <li>{tr("Připojení přes vzdálenou plochu kartu často nepoužije.")}</li>
          </ul>
        </details>
        <button type="button" onClick={() => setOpen(false)} aria-label={tr("Zavřít")} className="-mr-1 rounded p-1 text-[#6b7785] hover:bg-[#f3f6f9]">
          <CadIcon name="x" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
