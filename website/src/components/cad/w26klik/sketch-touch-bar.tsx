"use client";
/**
 * Vlna 26, stopa KLIK (AU26-13): ovládání kreslicích nástrojů skici bez klávesnice. Na telefonu není Enter, Tab ani pravé
 * tlačítko, takže nešlo zadat přesný rozměr, ukončit lomenou čáru ani potvrdit výběr pro přesun, kopii nebo zrcadlení.
 * Lišta nad spodním okrajem plátna ukáže číselná pole právě kresleného prvku (stejná, jaká jsou na PC u kurzoru) a tlačítka
 * dalšího kroku. Jen dotykové ovládání; na PC zůstává zadání u kurzoru.
 */
import { tr } from "@/cad/i18n";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { CadIcon, type CadIconName } from "../cad-icons";

export type TouchField = { key: string; label: string; suffix?: string; text: string; live: string };
export type TouchAction = { id: string; label: string; hint: string; icon: CadIconName; primary?: boolean; onClick: () => void };

export function SketchTouchBar({ fields, onText, onConfirm, actions }: { fields: TouchField[]; onText: (i: number, v: string) => void; onConfirm: () => void; actions: TouchAction[] }) {
  if (!fields.length && !actions.length) return null;
  return (
    <div data-sketch-touch-bar className="absolute inset-x-2 bottom-20 z-10 flex flex-wrap items-end gap-1.5 rounded-lg border border-[#cfd6de] bg-white/95 p-1.5 shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
      {fields.map((f, i) => (
        <label key={f.key} className="flex min-w-0 flex-1 basis-16 flex-col text-[11px] text-[#6b7785]">
          <span className="truncate">{f.suffix ? `${f.label} (${f.suffix})` : f.label}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            aria-label={f.label}
            title={f.label}
            // pole bere vzorce i proměnné; nečitelný zápis je vidět hned, ne až po potvrzení
            aria-invalid={(f.text.trim() !== "" && !evalNumText(f.text, getNumScope()).ok) || undefined}
            value={f.text}
            placeholder={f.live}
            onChange={(e) => onText(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              onConfirm();
            }}
            className="h-10 w-full min-w-0 rounded border border-[#cfd6de] bg-white px-2 text-[15px] text-[#1f2933] aria-[invalid]:border-red-500"
          />
        </label>
      ))}
      {fields.length > 0 && (
        <button type="button" title={tr("Potvrdit zadaná čísla")} disabled={!fields.some((f) => f.text.trim())} onClick={onConfirm} className="flex h-10 items-center gap-1 rounded bg-[#2563eb] px-3 text-[13px] font-semibold text-white disabled:opacity-40">
          <CadIcon name="check" className="h-4 w-4" /> {tr("Zadat")}
        </button>
      )}
      {actions.map((a) => (
        <button key={a.id} type="button" data-sketch-touch={a.id} title={a.hint} onClick={a.onClick} className={`flex h-10 items-center gap-1 rounded px-3 text-[13px] font-semibold ${a.primary ? "bg-[#2563eb] text-white" : "border border-[#cfd6de] bg-white text-[#26303b]"}`}>
          <CadIcon name={a.icon} className="h-4 w-4" /> {a.label}
        </button>
      ))}
    </div>
  );
}
