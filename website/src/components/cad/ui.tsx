"use client";

import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "./cad-icons";

export { WinRow as Row, WinPanel as FloatPanel, WinDialog as Modal } from "./w27okna/win"; // společný základ oken (vlna 27)

export function Btn({ children, onClick, primary, submit, danger, disabled, title, className }: { children: React.ReactNode; onClick?: () => void; primary?: boolean; submit?: boolean; danger?: boolean; disabled?: boolean; title?: string; className?: string }) {
  return (
    <button
      type={submit ? "submit" : "button"}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "cad-btn rounded-lg px-3 py-1.5 text-[13px] font-medium transition disabled:opacity-40",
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
    <label className="flex cursor-pointer items-start gap-3 py-1.5 max-sm:min-h-[44px] max-sm:py-2.5">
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
    <div className="cad-seg">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={cn("cad-seg-btn", size === "sm" && "cad-seg-sm")}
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
