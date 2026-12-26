"use client";
/**
 * U1 (vlna 24, kolo 4, stopa ux2): poloha komponenty sestavy kliknutím – „Umístit kliknutím“. Dva kliky v modelu: bod této
 * komponenty (vrchol, střed kružnice, bod hrany / plochy) a cílové místo na jiné komponentě; komponenta se posune o vektor
 * od bodu k bodu (natočení se nemění). Stejný účinek má text `sestava komponenta "X" posun dx dy dz`. Čísla „Poloha [mm]“
 * zůstávají jako doplněk; trvalé umístění dávají vazby (Kontakt, Souosost…) a tažení gizmem (G).
 */
import { useState } from "react";
import { fmtPt } from "@/cad/geo-pick";
import { tr } from "@/cad/i18n";
import type { AsmComponent, Vec3 } from "@/cad/types";
import { AsmPickButton } from "./asm-pick";

const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;

/** Nová poloha komponenty: posun o vektor od bodu `from` (na komponentě) k bodu `to` (svět). */
export function placeByPoints(position: Vec3, from: Vec3, to: Vec3): Vec3 {
  return [r4(position[0] + to[0] - from[0]), r4(position[1] + to[1] - from[1]), r4(position[2] + to[2] - from[2])];
}

export function CompPlacePick({ c, onMove }: { c: AsmComponent; onMove: (position: Vec3, text: string) => void }) {
  const [from, setFrom] = useState<{ p: Vec3; text: string } | null>(null);
  const [last, setLast] = useState<string | null>(null);
  return (
    <div data-comp-place className="space-y-1 rounded border border-[#d5dbe2] bg-[#f8fafc] p-1.5">
      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4a5664]">{tr("Umístit kliknutím")}</p>
      <div className="grid grid-cols-2 gap-1">
        <AsmPickButton pick="place-from" want="point" comp={c.id} label={tr("Bod komponenty")} onPick={(g) => {
          setFrom({ p: g.point, text: g.text });
          setLast(null);
        }}>
          {tr("1. Bod komponenty")}
        </AsmPickButton>
        <AsmPickButton
          pick="place-to"
          want="point"
          label={tr("Cílové místo")}
          onPick={(g) => {
            if (!from) return tr("Nejdřív vyberte bod této komponenty (1. Bod komponenty).");
            if (g.compId === c.id) return tr("Cílové místo vyberte na jiné komponentě.");
            const next = placeByPoints(c.placement.position, from.p, g.point);
            const text = tr("{0} → {1}", from.text, g.text);
            onMove(next, text);
            setLast(tr("posunuto do {0} ({1})", fmtPt(next), text));
            setFrom(null);
          }}
        >
          {tr("2. Cílové místo")}
        </AsmPickButton>
      </div>
      <p data-comp-place-from className="truncate text-[10.5px] text-[#4a5563]" title={from?.text}>
        {from ? tr("bod komponenty: {0}", fmtPt(from.p)) : tr("bod komponenty: nevybrán · natočení se nemění · trvale: vazby níže")}
      </p>
      {last && (
        <p data-comp-place-result className="text-[10.5px] text-[#1f6f43]">
          ✓ {last}
        </p>
      )}
    </div>
  );
}
