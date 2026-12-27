"use client";
/**
 * Pás výkresu (vlna 27, VM27-09): všechny nástroje pohledů, řezů, kót a značek jako velké ikony nad listem – na počítači i na
 * telefonu (posouvá se do strany). Nástroje samotné zůstávají v drawing-workspace.tsx a drawing-views-panel.tsx.
 */
import { STANDARD_SCALES, scaleLabel, type DrawingOptions, type SheetName } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { askText } from "../ask-dialog";
import type { CadIconName } from "../cad-icons";
import { Ribbon } from "../ribbon";

export type BarItem = { id: string; icon: CadIconName; label: string; hint: string; kbd?: string; on?: boolean; run: () => void; data?: Record<string, string>; tip: string };
export type BarGroup = { label: string; /** kolik prvních je velkých */ big: number; items: BarItem[] };

/** Pás výkresu = stejný pás karet jako u modelu a u 2D výkresu (velké ikony, skupiny, posun do stran). */
export function DrawingBar({ groups, opts, set }: { groups: BarGroup[]; opts: DrawingOptions; set: <K extends keyof DrawingOptions>(k: K, v: DrawingOptions[K]) => void }) {
  return (
    <div data-drawing-bar>
      <Ribbon
        ctx="drawing-ws"
        groups={groups.map((g) => ({ label: g.label, big: g.big, items: g.items.map((t) => ({ id: t.tip, label: t.label, icon: t.icon, hint: t.hint, kbd: t.kbd, active: !!t.on, onClick: t.run, data: { ...t.data, "data-dw": t.id } })) }))}
        right={
          <div role="group" aria-label={tr("List")} className="flex shrink-0 select-none flex-col border-l border-[#d5dbe2] px-2 pt-1">
            <div className="flex flex-1 flex-col justify-center gap-1.5">
              <SheetScale value={opts.scale} onChange={(v) => set("scale", v)} auto={tr("Měřítko auto")} label={tr("Měřítko listu")} data="sheet" />
              <select data-dw-format aria-label={tr("Formát")} value={opts.sheet} onChange={(e) => set("sheet", e.target.value as DrawingOptions["sheet"])} className="cad-dw-pole">
                <option value="auto">{tr("Formát auto")}</option>
                {(["A4", "A3", "A2", "A1", "A0"] as SheetName[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-0.5 border-t border-[#d5dbe2]/80 pb-1 pt-1 text-center text-[13px] font-semibold tracking-wide text-[#3f4a57]">{tr("List")}</p>
          </div>
        }
      />
    </div>
  );
}

const scaleOf = (t: string): number | null => {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*[:/]\s*(\d+(?:[.,]\d+)?)\s*$/.exec(t);
  const n = m ? Number(m[1].replace(",", ".")) / Number(m[2].replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};
/** Volba měřítka: normalizovaná řada, vlastní hodnota (dotazem) a „auto“. */
export function SheetScale({ value, onChange, auto, label, data, className }: { value: number | "auto"; onChange: (v: number | "auto") => void; auto: string; label: string; data: string; className?: string }) {
  const custom = value !== "auto" && !STANDARD_SCALES.some((s) => Math.abs(s - value) < 1e-9);
  return (
    <select
      data-dw-scale={data}
      aria-label={label}
      value={value === "auto" ? "auto" : String(value)}
      onChange={(e) => {
        const v = e.target.value;
        if (v !== "vlastni") return onChange(v === "auto" ? "auto" : Number(v));
        void askText(tr("Vlastní měřítko, např. 1:3 nebo 4:1"), value === "auto" ? "1:3" : scaleLabel(value), { check: (t) => (scaleOf(t) ? null : tr("Napište měřítko jako 1:3 nebo 4:1.")) }).then((t) => {
          const n = scaleOf(t ?? "");
          if (n) onChange(n);
        });
      }}
      className={cn("cad-dw-pole", className)}
    >
      <option value="auto">{auto}</option>
      {custom && <option value={String(value)}>{scaleLabel(value as number)}</option>}
      {STANDARD_SCALES.map((s) => (
        <option key={s} value={String(s)}>
          {scaleLabel(s)}
        </option>
      ))}
      <option value="vlastni">{tr("Vlastní…")}</option>
    </select>
  );
}
