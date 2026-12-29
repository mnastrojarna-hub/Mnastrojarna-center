"use client";
/** Okno 2D výkresu (DD27): na počítači vlevo nad plátnem, na telefonu spodní list. Vzhled podle společného základu oken. */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "../../cad-icons";
import { CloseBtn, WinPanel } from "../../w27okna/win";

export function Win2D({ id, title, icon, onClose, children, footer, extra, wide }: { id: string; title: string; icon: CadIconName; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; /** do záhlaví malého okna */ extra?: React.ReactNode; wide?: boolean }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[data-cad-menu]")) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, []);
  // společný základ oken (OK27-02): malé okno = panel, který jde přetáhnout; velké (náhled skici, tabulka) stojí na místě
  if (!wide)
    return (
      <WinPanel title={title} icon={icon} onClose={onClose} closeMark="data-draft-win-close" width={348} zIndex={30} winId={`2d-${id}`} attrs={{ role: "dialog", "aria-label": title, "data-draft-win": id }} footer={footer} extra={extra}>
        {children}
      </WinPanel>
    );
  return (
    <div role="dialog" aria-label={title} data-draft-win={id} className="cad-okno-telo cad-okno-velke absolute z-30 flex flex-col overflow-hidden max-sm:inset-0 sm:bottom-3 sm:left-3 sm:top-3 sm:w-[min(860px,calc(100%-84px))] sm:rounded-xl">
      <div className="cad-okno-hlava">
        <CadIcon name={icon} className="h-8 w-8 shrink-0" />
        <p className="cad-okno-titul">{title}</p>
        <CloseBtn onClose={onClose} mark="data-draft-win-close" />
      </div>
      <div className="cad-panel-obsah flex-1">{children}</div>
      {footer && <div className="cad-panel-pata">{footer}</div>}
    </div>
  );
}

/** hlavní červené tlačítko okna */
export const WIN_OK = "flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#c92e26] px-4 text-[14px] font-bold text-white hover:bg-[#b3271f] disabled:opacity-40";
export const WIN_BTN = "flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#d3cfd0] bg-white px-3 text-[13px] font-medium hover:bg-[#f3f2f2] disabled:opacity-40";
export const WIN_LABEL = "mb-1 mt-3 block text-[12px] font-semibold text-[#5a5859] first:mt-0";
export const WIN_WARN = "rounded-lg border border-[#e8c67a] bg-[#fff8e6] px-2.5 py-2 text-[12.5px] leading-snug text-[#7a4a00]";

/** volba velkými dlaždicemi */
export function Choices<T extends string>({ value, items, onPick, attr, small }: { value: T; items: { id: T; label: string; sub?: string; pic?: React.ReactNode; disabled?: boolean; why?: string }[]; onPick: (v: T) => void; attr: string; small?: boolean }) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-1.5" data-choices={attr}>
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          role="radio"
          aria-checked={value === i.id}
          disabled={i.disabled}
          title={i.disabled ? i.why : undefined}
          data-choice={i.id}
          onClick={() => onPick(i.id)}
          className={cn(
            "flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1 text-center leading-tight disabled:opacity-35",
            small ? "basis-[52px]" : "basis-[84px]",
            value === i.id ? "border-[#c92e26] bg-[#fdf0ef] font-bold text-[#272425]" : "border-[#d3cfd0] text-[#46434a] hover:bg-[#f3f2f2]",
          )}
        >
          {i.pic}
          <span className="text-[13px]">{i.label}</span>
          {i.sub && <span className="text-[11px] font-normal text-[#6c6d6f]">{i.sub}</span>}
        </button>
      ))}
    </div>
  );
}
