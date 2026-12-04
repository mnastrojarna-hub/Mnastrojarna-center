"use client";

/**
 * TXT-09: legenda mapy křivosti jako prvek stránky (ne kresba ve 3D okně) – je vidět i v softwarovém náhledu bez WebGL.
 * Barevný pruh shodný s `curvatureColors` (modrá vydutá – zelená rovina – červená vypuklá), meze plné barvy ± `range`
 * a výsledek analýzy (hlavní křivost, nejmenší poloměry, zvlášť střední křivost).
 */
import { tr } from "@/cad/i18n";
import { fmtNum } from "@/lib/mesh-metrics";

/** barvy `curvatureColors` v bodech t = −1, −0,5, 0, 0,5, 1 (0,15 + 0,85 · složka) */
const STOPS = "rgb(38,38,255), rgb(38,255,255), rgb(38,255,38), rgb(255,255,38), rgb(255,38,38)";

export function CurvLegend({ info, range, soft }: { info?: string; range?: number; soft?: boolean }) {
  return (
    <div data-curv-legend className="space-y-1 rounded border border-[#e3e8ee] bg-white px-2 py-1.5">
      <div className="h-2.5 w-full rounded-sm" style={{ background: `linear-gradient(to right, ${STOPS})` }} aria-hidden />
      <div className="flex justify-between font-mono text-[10.5px] text-[#4a5664]">
        <span>
          {range !== undefined ? `−${fmtNum(range, 4)}` : "−"} {tr("vydutá")}
        </span>
        <span>0 {tr("rovinná")}</span>
        <span>
          {tr("vypuklá")} {range !== undefined ? `+${fmtNum(range, 4)}` : "+"}
        </span>
      </div>
      {info && (
        <p data-curv-info className="text-[11px] leading-snug text-[#26303b]">
          {info}
        </p>
      )}
      {soft && <p className="text-[10.5px] leading-snug text-[#6b7785]">{tr("Softwarový náhled: barvy mapy po trojúhelnících (zjednodušeně), hodnoty výše platí přesně.")}</p>}
    </div>
  );
}
