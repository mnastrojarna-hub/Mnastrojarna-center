"use client";
/**
 * Pás výkresu (vlna 27, VM27-09): všechny nástroje pohledů, řezů, kót a značek jako velké ikony nad listem – na počítači i na
 * telefonu (posouvá se do strany). Nástroje samotné zůstávají v drawing-workspace.tsx a drawing-views-panel.tsx.
 */
import { STANDARD_SCALES, scaleLabel, type DrawingOptions, type SheetName } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { askText } from "../ask-dialog";
import { CadIcon, type CadIconName } from "../cad-icons";
import { TipBox, microTipsEnabled } from "../micro-tip";

export type BarItem = { id: string; icon: CadIconName; label: string; hint: string; kbd?: string; on?: boolean; run: () => void; data?: Record<string, string>; tip: string };
export type BarGroup = { label: string; items: BarItem[] };

function BarBtn({ t }: { t: BarItem }) {
  return (
    <TipBox tip={{ id: t.tip, ctx: "drawing-ws", label: t.label, kbd: t.kbd, hint: t.hint }} className="flex">
      <button type="button" {...t.data} data-dw={t.id} aria-pressed={!!t.on} title={microTipsEnabled() ? undefined : t.kbd ? `${t.hint} (${t.kbd})` : t.hint} onClick={t.run} className="cad-volba cad-dw-btn">
        <CadIcon name={t.icon} className="h-8 w-8" />
        <span>{t.label}</span>
      </button>
    </TipBox>
  );
}

export function DrawingBar({ groups, opts, set }: { groups: BarGroup[]; opts: DrawingOptions; set: <K extends keyof DrawingOptions>(k: K, v: DrawingOptions[K]) => void }) {
  return (
    <div data-drawing-bar className="cad-okno-telo cad-dw-bar">
      {groups.map((g) => (
        <div key={g.label} role="group" aria-label={g.label} className="cad-dw-skupina">
          <div className="flex">
            {g.items.map((t) => (
              <BarBtn key={t.id} t={t} />
            ))}
          </div>
          <p>{g.label}</p>
        </div>
      ))}
      <div role="group" aria-label={tr("List")} className="cad-dw-skupina">
        <div className="flex flex-1 flex-col justify-center gap-1 px-1">
          <SheetScale value={opts.scale} onChange={(v) => set("scale", v)} auto={tr("Měřítko auto")} label={tr("Měřítko listu")} data="sheet" />
          <select data-dw-format aria-label={tr("Formát listu")} value={opts.sheet} onChange={(e) => set("sheet", e.target.value as DrawingOptions["sheet"])} className="cad-dw-pole">
            <option value="auto">{tr("Formát auto")}</option>
            {(["A4", "A3", "A2", "A1", "A0"] as SheetName[]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <p>{tr("List")}</p>
      </div>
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
