"use client";
/** Trvale viditelná tlačítka pohledu v rohu plátna (DD27-03): přiblížit, oddálit, celý výkres, lupa oknem, posun. */
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "../../cad-icons";
import type { DraftNav } from "../draft-canvas";

export function ZoomBar({ nav, onNav, onZoom, onFit }: { nav: DraftNav; onNav: (n: DraftNav) => void; onZoom: (k: number) => void; onFit: () => void }) {
  const btn = (id: string, icon: CadIconName, label: string, on: () => void, active = false) => (
    <button
      type="button"
      data-zoom={id}
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={on}
      className={cn("grid h-11 w-11 place-items-center border-b border-[#e7e4e5] last:border-b-0", active ? "bg-[#fdf0ef] shadow-[inset_3px_0_0_#c92e26]" : "hover:bg-[#f3f2f2] active:bg-[#e7e4e5]")}
    >
      <CadIcon name={icon} className="h-7 w-7" />
    </button>
  );
  return (
    <div data-zoom-bar className="absolute bottom-3 right-3 z-[15] overflow-hidden rounded-xl border border-[#d3cfd0] bg-white shadow-lg">
      {btn("in", "zoomIn", tr("Přiblížit"), () => onZoom(1.5))}
      {btn("out", "zoomOut", tr("Oddálit"), () => onZoom(1 / 1.5))}
      {btn("fit", "fit2d", tr("Celý výkres"), onFit)}
      {btn("win", "zoomWin", tr("Lupa: táhněte obdélník kolem místa"), () => onNav(nav === "zoom" ? null : "zoom"), nav === "zoom")}
      {btn("pan", "pan", tr("Posun: táhněte výkresem"), () => onNav(nav === "pan" ? null : "pan"), nav === "pan")}
    </div>
  );
}
