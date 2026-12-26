"use client";
/** Vlna 27 – náhled rozvinu: tentýž výkres, který jde do DXF, SVG a PDF (cad/w27rozvin/draft.ts), s přiblížením. */
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import type { Pattern } from "@/cad/w27rozvin/draft";
import { reportGuiError } from "../gui-error-report";

export function PatternView({ pt, big, className }: { pt: Pattern; big?: boolean; className?: string }) {
  const [src, setSrc] = useState("");
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    let live = true;
    void import("@/cad/w27rozvin/draft")
      .then((d) => d.patternSvg(pt, big ? { page: 260 } : { page: 110, dims: false, texts: false }))
      .then((s) => live && setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`))
      .catch((e) => reportGuiError("model.shape-preview", e));
    return () => {
      live = false;
    };
  }, [pt, big]);
  const btn = "grid min-h-9 min-w-9 place-items-center rounded border border-[#cfd6de] bg-white px-2 text-[14px] font-medium hover:bg-[#f3f6f9]";
  return (
    <div className={cn("flex flex-col", className)} data-pattern-view={src ? "ready" : "busy"}>
      <div className="min-h-0 w-full flex-1 overflow-auto rounded-lg border border-[#e3e8ee] bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- vektorový náhled z paměti */}
        {src && <img src={src} alt={tr("Rozvin plechu")} className="block object-contain" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, maxWidth: "none" }} />}
      </div>
      {big && (
        <div className="mt-1.5 flex items-center gap-2 text-[12px]">
          <button type="button" className={btn} aria-label={tr("Zmenšit")} onClick={() => setZoom((z) => Math.max(1, z / 1.5))}>−</button>
          <button type="button" data-pattern-zoom className={btn} aria-label={tr("Zvětšit")} onClick={() => setZoom((z) => Math.min(12, z * 1.5))}>+</button>
          <button type="button" className={btn} onClick={() => setZoom(1)}>{tr("Celé")}</button>
          <span className="text-[11px] leading-tight text-[#5b6776]">{tr("modrá = čáry stáčení, červená = ohyb, zelená = šev; čísla jsou stejná jako na tvaru")}</span>
        </div>
      )}
    </div>
  );
}
