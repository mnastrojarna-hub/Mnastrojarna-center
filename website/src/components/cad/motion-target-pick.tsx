"use client";
/**
 * QA3-U133 (vlna 24 kolo 3, z2): cíl lineárního motoru kliknutím na geometrii. Dva kliky v modelu – bod řízeného dílu
 * (čelo, hrana, vrchol) a cíl (plocha, hrana, vrchol jiného dílu) – a volitelná mezera; konec motoru se spočte podél osy
 * pohybu motoru (cad/geo-pick.ts motorTargetValue). Číselné zadání zůstává; tohle ho jen vyplní.
 */
import { useState } from "react";
import { fmtPt, motorTargetValue } from "@/cad/geo-pick";
import { fmt } from "@/cad/agent-asm";
import { tr } from "@/cad/i18n";
import type { Vec3 } from "@/cad/types";
import { AsmPickButton } from "./asm-pick";
import { Num } from "./props";

export function MotorTargetPick({ axisDir, current, mover, onValue }: { /** světový směr posunu řízeného dílu, když hodnota motoru roste */ axisDir: Vec3 | null; current: number; /** id řízené komponenty */ mover: string | null; onValue: (v: number, text: string) => void }) {
  const [from, setFrom] = useState<{ p: Vec3; text: string } | null>(null);
  const [gap, setGap] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  if (!axisDir || !mover)
    return (
      <p data-motor-target-wait className="text-[10.5px] text-[#6b7785]">
        {tr("Cíl kliknutím: čekám na směr pohybu motoru (kontrola motoru)…")}
      </p>
    );
  return (
    <div data-motor-target className="space-y-1 rounded border border-[#d5dbe2] bg-[#f8fafc] p-1.5">
      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4a5664]">{tr("Konec kliknutím na geometrii")}</p>
      <div className="grid grid-cols-2 gap-1">
        <AsmPickButton pick="motor-from" want="point" comp={mover} label={tr("Bod řízeného dílu")} onPick={(g) => setFrom({ p: g.point, text: g.text })}>
          {tr("1. Bod dílu")}
        </AsmPickButton>
        <AsmPickButton
          pick="motor-to"
          want="point"
          label={tr("Cíl motoru")}
          onPick={(g) => {
            if (!from) return tr("Nejdřív vyberte bod řízeného dílu (1. Bod dílu).");
            const v = motorTargetValue({ current, axisDir, from: from.p, to: g.point, ...(g.kind === "plane" && g.plane ? { toNormal: g.plane.normal } : {}), gap });
            const text = tr("{0} → {1}", from.text, g.text);
            setLast(tr("konec {0} mm ({1})", fmt(v, 3), text));
            onValue(v, text);
          }}
        >
          {tr("2. Cíl")}
        </AsmPickButton>
      </div>
      <p data-motor-target-from className="truncate text-[10.5px] text-[#4a5563]" title={from?.text}>
        {from ? tr("bod dílu: {0}", fmtPt(from.p)) : tr("bod dílu: nevybrán")}
      </p>
      <Num label={tr("Mezera k cíli")} value={gap} min={0} step={0.5} suffix="mm" onChange={setGap} />
      {last && (
        <p data-motor-target-result className="text-[10.5px] text-[#1f6f43]">
          ✓ {last}
        </p>
      )}
    </div>
  );
}
