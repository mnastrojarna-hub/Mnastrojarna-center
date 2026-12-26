"use client";

import { tr } from "@/cad/i18n";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";

/** Řádek „popisek : hodnota“ v panelech a dialozích. */
export function Row({ k, v, strong, mono = true }: { k: string; v: React.ReactNode; strong?: boolean; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#edf1f5] py-1 text-[12px] last:border-0">
      <span className="text-[#6b7785]">{k}</span>
      <span className={cn("text-right", mono && "tabular-nums", strong ? "text-[14px] font-bold text-[#0b1f33]" : "text-[#26303b]")}>{v}</span>
    </div>
  );
}

/** Plovoucí panel v pracovní ploše (měření, řez, analýzy…). Lze přetahovat za záhlaví. */
export function FloatPanel({
  title,
  icon,
  tone = "tool",
  onClose,
  children,
  className,
  width = 272,
  initial = { x: 12, y: 12 },
  dock,
  extra,
}: {
  title: string;
  icon: CadIconName;
  tone?: Tone;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
  width?: number;
  initial?: { x: number; y: number };
  /** kolo 7: ukotvený panel – vykreslí se do sloupce vedle pracovní plochy (celá výška, bez přetahování) */
  dock?: HTMLElement | null;
  /** tlačítka v záhlaví (před Zavřít) */
  extra?: React.ReactNode;
}) {
  const [pos, setPos] = useState(initial);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  if (dock)
    return createPortal(
      <div data-float-docked className={cn("flex h-full flex-col border-l border-[#cfd6de] bg-white", className)} style={{ width }}>
        <div className="flex select-none items-center gap-2 border-b border-[#e3e8ee] px-3 py-1.5">
          <CadIcon name={icon} tone={tone} className="h-6 w-6 shrink-0" />
          <p className="flex-1 text-[12.5px] font-semibold">{title}</p>
          {extra}
          {onClose && (
            <button type="button" onClick={onClose} className="grid h-6 w-6 shrink-0 place-items-center rounded text-[#6b7785] hover:bg-[#e3e9f0] hover:text-[#26303b]" aria-label={tr("Zavřít")}>
              <CadIcon name="x" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {/* obsah na celou výšku sloupce (vnitřní omezení výšky plovoucího panelu se ruší) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 [&>*]:max-h-none">{children}</div>
      </div>,
      dock,
    );
  return (
    <div className={cn("absolute z-20 cad-pop rounded-xl border border-[#cfd6de] bg-white/95 backdrop-blur", className)} style={{ left: pos.x, top: pos.y, width }}>
      <div
        className="flex cursor-move select-none items-center gap-2 border-b border-[#e3e8ee] px-3 py-1.5"
        onPointerDown={(e) => {
          drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => drag.current && setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) })}
        onPointerUp={() => (drag.current = null)}
      >
        <CadIcon name={icon} tone={tone} className="h-6 w-6 shrink-0" />
        <p className="flex-1 text-[12.5px] font-semibold">{title}</p>
        {extra && <span onPointerDown={(e) => e.stopPropagation()}>{extra}</span>}
        {onClose && (
          <button type="button" onClick={onClose} className="grid h-6 w-6 shrink-0 place-items-center rounded text-[#6b7785] hover:bg-[#e3e9f0] hover:text-[#26303b]" aria-label={tr("Zavřít")}>
            <CadIcon name="x" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}

/** Modální dialog. */
export function Modal({ title, icon, tone = "tool", onClose, children, width = "max-w-lg", footer }: { title: string; icon: CadIconName; tone?: Tone; onClose: () => void; children: React.ReactNode; width?: string; footer?: React.ReactNode }) {
  // jeden stálý posluchač: s onClose v závislostech by se při překreslení během téže klávesy (jiný posluchač Esc
  // změní stav) odregistroval dřív, než přijde na řadu, a dialog by zavřel až druhý Esc
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  // Q-X2: zavřít klikem do pozadí jen tehdy, když stisk i uvolnění tlačítka byly na pozadí – tažení (posuvník, výběr
  // textu, posun pole) začaté v dialogu a puštěné mimo něj dialog nezavře (click pak padne na společného předka = pozadí)
  const downOnBackdrop = useRef(false);
  return (
    <div
      className="fixed inset-0 z-[70] grid grid-cols-[minmax(0,1fr)] place-items-center bg-[#1b191a]/40 p-4 max-sm:p-2"
      data-modal-backdrop
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const ok = downOnBackdrop.current && e.target === e.currentTarget;
        downOnBackdrop.current = false;
        if (ok) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className={cn("cad-pop flex max-h-[88vh] w-full min-w-0 flex-col rounded-xl border border-[#cfd6de] bg-white", width)} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 rounded-t-xl border-b border-[#e3e8ee] bg-[#f7f9fb] px-4 py-2">
          <CadIcon name={icon} tone={tone} className="h-7 w-7 shrink-0" />
          <p className="flex-1 text-[14px] font-semibold">{title}</p>
          <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded text-[#6b7785] hover:bg-[#e3e9f0] hover:text-[#26303b]" aria-label={tr("Zavřít")}>
            <CadIcon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-[#e3e8ee] bg-[#f7f9fb] px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Btn({ children, onClick, primary, danger, disabled, title, className }: { children: React.ReactNode; onClick?: () => void; primary?: boolean; danger?: boolean; disabled?: boolean; title?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "rounded px-3 py-1.5 text-[12.5px] font-medium transition disabled:opacity-40",
        primary ? "bg-brand font-semibold text-white hover:bg-brand-600" : danger ? "border border-brand/40 text-brand hover:bg-brand/5" : "border border-[#cfd6de] bg-white hover:bg-[#eef2f6]",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1.5">
      <span className={cn("relative mt-0.5 inline-block h-[18px] w-[32px] shrink-0 rounded-full transition", checked ? "bg-brand" : "bg-[#c9d1da]")}>
        <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className={cn("absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition", checked ? "left-[16px]" : "left-[2px]")} />
      </span>
      <span className="text-[12.5px] leading-snug">
        {label}
        {hint && <span className="block text-[11px] text-[#6b7785]">{hint}</span>}
      </span>
    </label>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block py-1.5">
      <span className="mb-1 flex items-baseline justify-between gap-3 text-[11px] font-medium uppercase tracking-wider text-[#5b6776]">
        {label}
        {hint && <span className="text-right normal-case tracking-normal text-[#8a95a3]">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export const inputCls = "w-full rounded border border-[#cfd6de] bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";
export const selectCls = inputCls;

/** Segmentový přepínač. */
export function Segmented<T extends string | number | boolean>({ value, options, onChange, size = "md" }: { value: T; options: { v: T; l: string; title?: string; icon?: CadIconName }[]; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className="flex rounded-md bg-[#eef2f6] p-0.5">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.v)}
          className={cn("flex-1 rounded px-2 font-medium transition", size === "sm" ? "py-0.5 text-[11.5px]" : "py-1 text-[12.5px]", value === o.v ? "bg-white text-[#1f2933] shadow-sm" : "text-[#5b6776] hover:text-[#1f2933]")}
        >
          {o.icon && <CadIcon name={o.icon} className="mx-auto h-9 w-9" />}
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** Klávesová zkratka jako štítek. */
export function Kbd({ k }: { k: string }) {
  return (
    <span className="inline-flex gap-0.5">
      {k.split("+").map((p, i) => (
        <kbd key={i} className="rounded border border-[#cfd6de] bg-[#f7f9fb] px-1.5 py-px font-mono text-[10.5px] text-[#4a5664] shadow-[0_1px_0_#cfd6de]">
          {p}
        </kbd>
      ))}
    </span>
  );
}
