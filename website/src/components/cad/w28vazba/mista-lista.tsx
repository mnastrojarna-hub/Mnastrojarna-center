"use client";
/** ZV28-08: místa chyb posledního běhu pod protokolem – klik najede na místo v modelu nebo na výkrese. */
import { useMemo } from "react";
import { tr } from "@/cad/i18n";
import type { Entry } from "@/cad/engine/protocol-types";
import { shortText, spotsOf, whereText, type Spot } from "@/cad/w28vazba/misto";
import { showSpot } from "./misto-okna";

export function SpotList({ entries, onShow }: { entries: readonly Entry[]; /** zavře to, co místo zakrývá (konzole na mobilu) */ onShow?: () => void }) {
  const spots = useMemo(() => spotsOf(entries).slice(0, 30), [entries]);
  if (!spots.length) return null;
  return (
    <div data-spots={spots.length} className="mb-1 max-h-28 overflow-auto rounded border border-amber-300 bg-amber-50 p-1.5 text-[11.5px]">
      <p className="mb-1 font-medium">{tr("Kde to je: kliknutím se místo ukáže")}</p>
      <div className="flex flex-wrap gap-1">
        {spots.map((s) => (
          <button key={s.no} type="button" data-spot={s.code} title={s.text} onClick={() => (showSpot(s), onShow?.())} className="min-h-8 rounded border border-amber-400 bg-white px-1.5 py-0.5 text-left hover:border-brand">
            {`${s.no}. ${shortText(s.text)} ${whereText(s)}`}
          </button>
        ))}
      </div>
    </div>
  );
}

/** lišta nad modelem / listem: co je označené a zavření */
export function SpotBar({ spot }: { spot: Spot }) {
  return (
    <div data-spot-bar={spot.code} role="status" className="pointer-events-auto flex max-w-[min(92vw,40rem)] items-start gap-2 rounded-lg border border-brand bg-white px-3 py-2 text-[12.5px] shadow">
      <div className="min-w-0">
        <b>{`${tr("místo {0}", spot.no)}: ${shortText(spot.text, 80)}`}</b> <span className="whitespace-nowrap">{whereText(spot)}</span>
        <p className="line-clamp-3 break-words text-[#4a5664]">{spot.text}</p>
      </div>
      <button type="button" data-spot-close aria-label={tr("Zavřít")} onClick={() => showSpot(null)} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded text-lg hover:bg-[#f1f3f5]">
        ×
      </button>
    </div>
  );
}

/** kroužky na listu výkresu */
export function SheetSpots({ spot, sheetId, tf, w, h }: { spot: Spot; sheetId?: string; tf: { x: number; y: number; z: number }; w: number; h: number }) {
  const l = (spot.sheet ?? []).filter((p) => !p.sheetId || p.sheetId === sheetId);
  if (!l.length) return null;
  return (
    <svg data-sheet-spots={l.length} className="pointer-events-none absolute left-0 top-0 overflow-visible" width={w * tf.z} height={h * tf.z} style={{ transform: `translate(${tf.x}px,${tf.y}px)` }} viewBox={`0 0 ${w} ${h}`}>
      {l.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={Math.max(5, Math.hypot(p.box[2] - p.box[0], p.box[3] - p.box[1]) / 2 + 2)} fill="none" stroke="#E03930" strokeWidth={Math.max(0.6, 3 / tf.z)} />
      ))}
    </svg>
  );
}
