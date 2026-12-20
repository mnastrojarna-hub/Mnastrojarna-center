"use client";
/**
 * Vlna 25 kolo 16 (stopa drwm): výkres a skica na telefonu (390 × 844).
 *  - GUI16-02: v hlavičce výkresu se tlačítka exportu překrývala (DWG pod DXF, výběr verze DWG pod SVG / Tisk) a „Zavřít“
 *    bylo uříznuté; na úzkém displeji zůstane v hlavičce PDF, výběr „Export…“ (DWG, DXF, SVG, Tisk, kusovník) a Zavřít.
 *    Panel listu je spodní list (jako panel prvku ve 3D), list přes celou šířku; tlačítko „Panel listu“ ho otevře.
 *  - GUI16-03: ve skice na telefonu ležel štítek „SKICA · XY“ přes lišty uchopení a „Dokončit skicu“ bylo v pásu karet
 *    mimo obrazovku; na úzkém displeji je štítek, Zavřít a Dokončit skicu v plovoucí liště vpravo nahoře.
 */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";

export type NarrowExportItem = { id: string; label: string; disabled?: boolean; run: () => void };

/** výběr exportu do hlavičky výkresu na úzkém displeji (místo řady tlačítek DWG / DXF / SVG / Tisk) */
export function NarrowExport({ items }: { items: NarrowExportItem[] }) {
  return (
    <select
      data-narrow-export
      aria-label={tr("Další formáty exportu")}
      value=""
      onChange={(e) => {
        const it = items.find((x) => x.id === e.target.value);
        e.target.value = "";
        if (it && !it.disabled) it.run();
      }}
      className="w-[96px] shrink-0 rounded-md border border-ink-700/15 bg-white px-2 py-1.5 text-[12.5px] font-medium text-ink-700 outline-none sm:hidden"
    >
      <option value="" disabled>
        {tr("Export…")}
      </option>
      {items.map((x) => (
        <option key={x.id} value={x.id} disabled={x.disabled}>
          {x.label}
        </option>
      ))}
    </select>
  );
}

/** tlačítko, které na úzkém displeji otevře spodní list s panelem listu (kóty, formát, razítko) */
export function PanelOpenButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  if (open) return null;
  return (
    <button
      type="button"
      data-drawing-panel-open
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onOpen}
      className="absolute bottom-3 left-3 z-10 rounded-lg bg-white/95 px-3 py-2 text-[12.5px] font-semibold text-ink-700 shadow-lg sm:hidden"
    >
      ☰ {tr("Panel listu")}
    </button>
  );
}

/** dotykové ovládání (hrubý ukazatel) – nápověda pro myš se nezobrazuje */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const on = () => setCoarse(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return coarse;
}

/**
 * Štítek roviny skici a na úzkém displeji (< 1024 px, kde je tlačítko Správce historie vlevo nahoře) plovoucí lišta
 * Zavřít / Dokončit skicu vpravo nahoře – lišta uchopení je o řádek níž (sketcher.tsx), nic se nepřekrývá.
 */
export function SketchBadgeBar({ label, finishLabel, onClose, onFinish, hidden, onFit }: { label: string; finishLabel: string; onClose: () => void; onFinish: () => void; hidden?: boolean; /** kolo 17b (mask): Zobrazit vše skicy */ onFit?: () => void }) {
  return (
    <>
      <div data-sketch-badge className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded bg-[#2563eb] px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-white shadow-lg max-lg:hidden">
        {label}
      </div>
      <div data-sketch-narrow-bar className={cn("absolute right-3 top-3 z-30 flex items-center gap-1.5 lg:hidden", hidden && "hidden")} onPointerDown={(e) => e.stopPropagation()}>
        <span className="pointer-events-none rounded bg-[#2563eb] px-2 py-1 font-mono text-[10.5px] uppercase tracking-wider text-white shadow">{label}</span>
        {/* kolo 17b (mask): předvolba pohledu skici na telefonu – 3D krychle pohledů je pod skicou skrytá (sketchViewCube) */}
        {onFit && (
          <button type="button" onClick={onFit} data-sketch-fit-narrow title={tr("Zobrazit vše")} aria-label={tr("Zobrazit vše")} className="grid h-[30px] w-[30px] place-items-center rounded border border-[#cfd6de] bg-white text-[14px] leading-none shadow-sm">
            ⤢
          </button>
        )}
        <button type="button" onClick={onClose} data-sketch-close-narrow className="rounded border border-[#cfd6de] bg-white px-2.5 py-1.5 text-[12px] shadow-sm">
          {tr("Zavřít")}
        </button>
        <button type="button" onClick={onFinish} data-sketch-finish-narrow title={finishLabel} className="rounded bg-[#16a34a] px-3 py-1.5 text-[12px] font-semibold text-white shadow">
          ✓ {tr("Dokončit")}
        </button>
      </div>
    </>
  );
}

/**
 * Kolo 17b (mask, P3 z ověření kola 16): ve skice leží přes 3D okno neprůhledný skicář, takže krychle pohledů („Pohled:
 * Přední…“) pod ním nic neukazuje a na telefonu byla navíc schovaná pod lištou skici (dotyk ji netrefil, čtečka ji
 * nabízela). Ve skice se krychle skryje (není vidět, není zaměřitelná) a pohled skici ovládá Zobrazit vše v liště skici;
 * po Zavřít / Dokončit je krychle zpět a dosažitelná.
 */
export const sketchViewCube = (show: boolean | undefined, sketching: boolean): boolean => show !== false && !sketching;
