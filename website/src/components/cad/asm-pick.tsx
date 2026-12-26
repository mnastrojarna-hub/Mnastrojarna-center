"use client";
/**
 * Výběr z geometrie kliknutím v SESTAVĚ (vlna 24, kolo 3, stopa z2) – společná schopnost pro panely sestavy (pružina, motor,
 * stopa bodu…). Panel požádá o výběr (`request`), aplikace přepne 3D okno do výběru (WebGL i softwarový náhled), klik
 * na plochu / hranu / vrchol komponenty převede na světový prvek (cad/geo-pick.ts) a předá ho panelu. Esc výběr zruší.
 *
 * Člověk tak nepíše souřadnice: „Vybrat v modelu“ = klik na čelo, osu válce, střed kružnice, vrchol.
 */
import { createContext, useContext, useEffect, useId, useRef } from "react";
import type { PickGeo, PickWant } from "@/cad/geo-pick";
import { wantText } from "@/cad/geo-pick";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";

export type AsmPickTarget = {
  id: string;
  want: PickWant;
  /** text do stavového řádku („Sedlo A pružiny“) */
  label: string;
  /** jen komponenta (id nejvyšší úrovně) – jinak hláška */
  comp?: string;
  /** vybraný prvek; vrácený text = chyba (výběr pokračuje), jinak hotovo */
  onPick: (g: PickGeo) => string | void | Promise<string | void>;
};

export const AsmPickContext = createContext<{ target: AsmPickTarget | null; request: (t: AsmPickTarget | null) => void } | null>(null);

/** Text výzvy ve stavovém řádku. */
export const asmPickPrompt = (t: AsmPickTarget) => tr("{0}: klikněte v modelu na {1} · Esc zruší", t.label, wantText(t.want));

/** Esc zruší rozpracovaný výběr. */
export function useAsmPickEscape(target: AsmPickTarget | null, cancel: () => void) {
  const ref = useRef(cancel);
  ref.current = cancel;
  useEffect(() => {
    if (!target) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        ref.current();
      }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [target]);
}

/**
 * Tlačítko „Vybrat v modelu“: první klik zahájí výběr, druhý ho zruší. `pick` = data atribut pro testy
 * (`data-asm-pick="…"`, během výběru `data-asm-pick-active`).
 */
export function AsmPickButton({ want, label, comp, onPick, pick, children, className, title }: { want: PickWant; label: string; comp?: string; onPick: AsmPickTarget["onPick"]; pick: string; children?: React.ReactNode; className?: string; title?: string }) {
  const ctx = useContext(AsmPickContext);
  const id = useId();
  const active = ctx?.target?.id === id;
  if (!ctx) return null;
  return (
    <button
      type="button"
      data-asm-pick={pick}
      data-asm-pick-active={active ? "1" : undefined}
      aria-pressed={active}
      title={title ?? asmPickPrompt({ id, want, label, onPick })}
      onClick={() => ctx.request(active ? null : { id, want, label, comp, onPick })}
      className={cn("inline-flex items-center justify-center gap-1 rounded border px-2 py-1 text-[11.5px] font-medium", active ? "border-brand bg-brand/10 text-brand" : "border-[#2563eb] bg-[#eff5ff] text-[#1d4ed8] hover:bg-[#dbe8ff]", className)}
    >
      <span aria-hidden>⌖</span>
      {active ? tr("Klikněte v modelu… (Esc)") : (children ?? tr("Vybrat v modelu"))}
    </button>
  );
}
