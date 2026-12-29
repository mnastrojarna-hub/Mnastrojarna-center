"use client";
/** OP28: kde obrys není uzavřený – červená kolečka přímo ve skicáři a okno s opravou. */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import type { SketchConstraint, SketchDim, SketchEntity, Vec2 } from "@/cad/types";
import { profileSpots, repairProfile, type ProfileSpot } from "@/cad/w28profil/profile-spots";
import { SpotList, btnMain, btnPlain } from "./spot-list";

type Geo = { entities: SketchEntity[]; constraints: SketchConstraint[]; dims: SketchDim[] };
export function useSpots(entities: SketchEntity[], drawing: boolean): { spots: ProfileSpot[]; loops: number } {
  const st = useMemo(() => profileSpots(entities), [entities]);
  // rozkreslený obrys má vždy dva volné konce – při kreslení se značí jen to, co je opravdu vedle
  return useMemo(() => ({ loops: st.loops, spots: drawing ? st.spots.filter((s) => !s.key.startsWith("open:")) : st.spots }), [st, drawing]);
}

export function SpotMarks({ spots, toPx }: { spots: ProfileSpot[]; toPx: (p: Vec2) => Vec2 }) {
  return (
    <g pointerEvents="none" data-sketch-spots={spots.length}>
      {spots.map((s) => {
        const [x, y] = toPx(s.at);
        return (
          <g key={s.key} data-sketch-spot={s.key} transform={`translate(${x} ${y})`}>
            <circle r={12} fill="rgba(220,38,38,.10)" stroke="#fff" strokeWidth={5} />
            <circle r={12} fill="none" stroke="#dc2626" strokeWidth={3} />
          </g>
        );
      })}
    </g>
  );
}

export function SpotBox({ spots, loops, geo, onZoom, onChange, onNote }: { spots: ProfileSpot[]; loops: number; geo: Geo; onZoom: (s: ProfileSpot) => void; onChange: (g: Geo) => void; onNote: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!spots.length) return null;
  const fix = (key?: string) => {
    const r = repairProfile(geo, { key });
    if (!r.done.length) return onNote(tr("Tohle místo je potřeba opravit ručně."));
    onChange({ entities: r.entities, constraints: r.constraints ?? [], dims: r.dims ?? [] });
    onNote(r.left ? tr("Dopojeno, zbývá míst: {0}.", r.left) : tr("Obrys je uzavřený."));
  };
  return (
    <div data-sketch-open className="absolute right-3 top-14 z-20 w-[min(19rem,calc(100%-1.5rem))] rounded-lg border border-red-300 bg-red-50/95 p-2 shadow-lg">
      <button type="button" aria-expanded={open} data-sketch-open-toggle onClick={() => setOpen(!open)} className="flex min-h-[32px] w-full items-center gap-2 text-left text-[12.5px] font-semibold text-red-800">
        <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[3px] border-[#dc2626]" aria-hidden />
        <span className="flex-1">{loops ? tr("Místa k opravě: {0}", spots.length) : tr("Obrys není uzavřený · míst: {0}", spots.length)}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="mt-1.5 max-h-[45vh] space-y-2 overflow-y-auto">
          <SpotList spots={spots} onZoom={onZoom} onFix={(s) => fix(s.key)} />
          <div className="flex flex-wrap gap-1.5">
            {spots.some((s) => s.fix) && (
              <button type="button" data-sketch-fix-all className={btnMain} onClick={() => fix()}>
                {tr("Dopojit vše automaticky")}
              </button>
            )}
            <button type="button" className={btnPlain} onClick={() => setOpen(false)}>
              {tr("Nechat, jak je")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
