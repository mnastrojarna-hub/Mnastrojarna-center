"use client";
/**
 * Telefon: lišty nesmí brát místo modelu. Lišty mají čtyři stupně a mění se tažením za úchyt pod nimi:
 *   0 = nic, jen úchyt; 1 = karty; 2 = karty a nástroje; 3 = všechno i s hlavičkou a řádkem souborů.
 * První příkaz schová hlavičku (stupeň 2); co si člověk nastaví sám, to zůstane.
 * Klepnutí na úchyt nástroje ukáže nebo schová. Při otevřeném formuláři prvku se lišty schovají samy. Na šířku (nízký displej)
 * zůstávají jen karty; nástroje se po klepnutí na kartu vysunou přes model a po výběru příkazu zase zmizí. Na počítači beze změny.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { noteBug } from "@/cad/w28hlaseni/quiet";

/** nízký dotykový displej – telefon otočený na šířku (stejná podmínka je v w27okna/okna.css) */
export const LOW_Q = "(pointer: coarse) and (min-width: 640px) and (max-height: 520px)";
const KEY = "mncad.w28.listy";
const ALL = 3;
const clamp = (l: number) => Math.max(0, Math.min(ALL, l));

export function useLowScreen(): boolean {
  const [low, setLow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(LOW_Q);
    const on = () => setLow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return low;
}

export type PhoneBar = {
  phone: boolean;
  /** kolik lišt je vidět (0–3) */
  level: number;
  tabs: boolean;
  shown: boolean;
  /** hlavička a řádek souborů */
  files: boolean;
  /** nástroje se vysunuly jen na chvíli – leží přes model a obraz se nepřepočítává */
  over: boolean;
  set: (l: number) => void;
  /** klepnutí na kartu */
  show: () => void;
  toggle: () => void;
  /** spustil se příkaz */
  used: () => void;
};

/** `form` = otevřený formulář prvku; `at` = co se právě upravuje (změna dočasně ukázané lišty schová) */
export function usePhoneBar(narrow: boolean, low: boolean, form: boolean, at: string): PhoneBar {
  const phone = narrow || low;
  const key = low ? `${KEY}.sirka` : KEY;
  const [kept, setKept] = useState<Record<string, number>>({});
  const [peek, setPeek] = useState<number | null>(null);
  /** člověk už začal kreslit – hlavička uvolní místo modelu */
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    if (form) setBegun(true);
  }, [form]);
  useEffect(() => {
    try {
      const n = Number(localStorage.getItem(key) ?? NaN);
      if (Number.isInteger(n)) setKept((k) => ({ ...k, [key]: clamp(n) }));
    } catch (bug0) {
      noteBug(bug0, "phone-bar.usePhoneBar");
      /* bez úložiště platí výchozí stupeň */
    }
  }, [key]);
  useEffect(() => setPeek(null), [at, low]);
  const base = form ? 0 : (kept[key] ?? (low ? 1 : begun ? 2 : ALL));
  const level = phone ? (peek ?? base) : ALL;
  const set = useCallback(
    (l0: number) => {
      const l = clamp(l0);
      if (form) return setPeek(l || null);
      setPeek(null);
      setKept((k) => ({ ...k, [key]: l }));
      try {
        localStorage.setItem(key, String(l));
      } catch (bug0) {
        noteBug(bug0, "phone-bar.set");
        /* volba platí jen do zavření */
      }
    },
    [form, key],
  );
  const show = useCallback(() => setPeek(2), []);
  const used = useCallback(() => setPeek(null), []);
  const toggle = () => {
    if (level < 2) return setPeek(2);
    if (peek !== null && base < 2) return setPeek(null);
    set(form ? 0 : 1);
  };
  return { phone, level, tabs: level > 0, shown: level > 1, files: level > 2, over: phone && peek !== null && peek > 1 && base < 2, set, show, toggle, used };
}

/** Zpět a celá hlavička na konci řádku karet, když je hlavička schovaná */
export function BarMore({ bar, undo, canUndo, close }: { bar: PhoneBar; undo?: () => void; canUndo?: boolean; /** zavřít výkres */ close?: () => void }) {
  if (!bar.phone || bar.files) return null;
  const cls = "grid w-11 shrink-0 place-items-center border-b border-[#d5dbe2] bg-[#dfe5eb] text-[#26303b] disabled:text-[#26303b]/35";
  const all = tr("Ukázat všechny lišty");
  return (
    <div className="sticky right-0 z-10 flex shrink-0 shadow-[-6px_0_8px_-6px_rgba(15,23,42,.35)]">
      {undo && <button type="button" data-lista-zpet className={cls} disabled={!canUndo} onClick={undo} title={tr("Zpět")} aria-label={tr("Zpět")}>
        <CadIcon name="undo" className={cn("h-6 w-6", !canUndo && "opacity-35")} />
      </button>}
      {close && <button type="button" data-lista-zavrit className={cn(cls, "text-[24px] leading-none")} onClick={close} title={tr("Zpět do 3D (Esc)")} aria-label={tr("Zavřít")}>
        ×
      </button>}
      <button type="button" data-lista-vse className={cls} onClick={() => bar.set(ALL)} title={all} aria-label={all}>
        <CadIcon name="chevronDown" className="h-6 w-6" />
      </button>
    </div>
  );
}

/** úchyt pod lištami: tažení mění stupeň po jednom, klepnutí ukáže nebo schová nástroje */
export function BarHandle({ bar }: { bar: PhoneBar }) {
  const from = useRef<{ y: number; level: number; moved: boolean } | null>(null);
  if (!bar.phone) return null;
  const what = bar.shown ? tr("Skrýt nástroje – víc místa na model") : tr("Ukázat nástroje");
  return (
    <button
      type="button"
      data-pas-skryt
      data-tap="wide"
      data-stupen={bar.level}
      aria-expanded={bar.shown}
      title={what}
      aria-label={what}
      className="relative z-10 flex h-5 w-full shrink-0 cursor-grab touch-none select-none items-center justify-center border-b border-[#c9d1da] bg-[#dfe5eb] after:absolute after:inset-x-1/4 after:-bottom-6 after:top-0 after:content-['']"
      onPointerDown={(e) => {
        from.current = { y: e.clientY, level: bar.level, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f) return;
        const dy = e.clientY - f.y;
        if (Math.abs(dy) > 12) f.moved = true;
        const l = clamp(f.level + Math.trunc(dy / 38));
        if (f.moved && l !== bar.level) bar.set(l);
      }}
      onPointerCancel={() => (from.current = null)}
      onClick={() => {
        const f = from.current;
        from.current = null;
        if (!f?.moved) bar.toggle();
      }}
    >
      <CadIcon name="chevronDown" className={cn("pointer-events-none absolute left-1/2 ml-8 h-4 w-4 text-[#5b6776]", bar.shown && "rotate-180")} />
      <span className="pointer-events-none h-1.5 w-12 rounded-full bg-[#8b97a5]" />
    </button>
  );
}

const NONE: PhoneBar = { phone: false, level: ALL, tabs: true, shown: true, files: true, over: false, set: () => {}, show: () => {}, toggle: () => {}, used: () => {} };
/** stupeň lišt sdílí model, výkres i 2D výkres */
export const PhoneBarCtx = createContext<PhoneBar>(NONE);
export const useBar = () => useContext(PhoneBarCtx);

/** pás nástrojů a úchyt pod ním; `covered` = přes tenhle pás leží jiná plocha (výkres), nevysouvá se */
export function BarTools({ bar, covered, children }: { bar: PhoneBar; covered?: boolean; children: ReactNode }) {
  const over = bar.over && !covered;
  const pick = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest("[data-ribbon] button");
    if (b && !b.matches("[data-variants-open], [data-ribbon-scroll], [aria-haspopup]")) bar.used();
  };
  return (
    <div className={over ? "relative z-40 h-5 shrink-0" : "contents"}>
      <div className={over ? "absolute inset-x-0 top-0 shadow-[0_10px_24px_-8px_rgba(15,23,42,.45)]" : "contents"}>
        <div className={bar.shown ? "contents" : "hidden"} onClick={pick}>
          {children}
        </div>
        <BarHandle bar={bar} />
      </div>
    </div>
  );
}
