"use client";
/** Nápověda běžícího příkazu nad plátnem (DD27-04): co teď udělat, volby jako tlačítka, Hotovo a Zrušit. */
import { tr } from "@/cad/i18n";
import { kwLabel, type Prompt } from "@/cad/draft/commands";
import { cn } from "@/lib/cn";
import type { DraftNav } from "../draft-canvas";

export function HintBar({ prompt, title, nav, onKeyword, onEnter, onCancel, win }: { prompt: Prompt | null; title: string | null; nav: DraftNav; onKeyword: (id: string) => void; onEnter: () => void; onCancel: () => void; /** vlevo je otevřené okno */ win: boolean }) {
  if (!prompt && !nav) return null;
  const msg = nav === "zoom" ? tr("Lupa: táhněte obdélník kolem místa, které chcete zvětšit") : nav === "pan" ? tr("Posun: táhněte výkresem") : prompt!.msg;
  const kws = !nav && prompt && "kw" in prompt ? (prompt.kw ?? []).filter((k) => !k.quiet) : [];
  const enter = !nav && !!prompt && (prompt.k === "select" || ("none" in prompt && !!prompt.none));
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 top-2 z-[14] flex justify-center px-2", win && "sm:pl-[372px]")}>
      <div data-draft-hint className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[#272425] px-3 py-1.5 text-white shadow-lg max-sm:gap-y-0 max-sm:px-2.5 max-sm:py-1">
        <span className="min-w-0 text-[14px] font-medium leading-snug max-sm:text-[13px]">
          {title && !nav && <span className="mr-1.5 text-[#ff9d97] max-sm:hidden">{title}</span>}
          {msg}
        </span>
        <span className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {kws.slice(0, 12).map((k) => (
            <button key={k.id} type="button" data-hint-kw={k.id} onClick={() => onKeyword(k.id)} className="min-h-[32px] shrink-0 rounded-lg bg-white/15 px-2.5 text-[13px] hover:bg-white/25 max-sm:min-h-[44px]">
              {kwLabel(k).replace(/-/g, " ")}
            </button>
          ))}
          {enter && (
            <button type="button" data-hint-done onClick={onEnter} className="min-h-[32px] shrink-0 rounded-lg bg-[#c92e26] px-3 text-[13px] font-bold hover:bg-[#b3271f] max-sm:min-h-[44px]">
              {tr("Hotovo")}
            </button>
          )}
          <button type="button" data-hint-cancel onClick={onCancel} className="min-h-[32px] shrink-0 rounded-lg px-2.5 text-[13px] text-white/80 hover:bg-white/15 max-sm:min-h-[44px]">
            {tr("Konec (Esc)")}
          </button>
        </span>
      </div>
    </div>
  );
}
